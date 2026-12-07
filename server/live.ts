import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import type http from 'http';
import { WebSocket, WebSocketServer } from 'ws';
import { getGeminiApiKey } from './env.ts';

// Dedicated v1beta client factory for Gemini Live API (BidiGenerateContent)
function getLiveAi(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: getGeminiApiKey(),
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const LIVE_MODEL = 'gemini-4-live';

function buildVoiceSystemInstruction(params: {
  language: string;
  grade: string;
  role: string;
}): string {
  const { language, grade, role } = params;
  const isTribalBridge = ['Ho', 'Mundari', 'Santhali'].includes(language);

  const langRule =
    language === 'Auto (Any Indian Language)'
      ? 'Automatically detect whichever Indian language (Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, Assamese, Urdu, Hinglish, or English) the user speaks and reply naturally in that exact same language.'
      : isTribalBridge
        ? `The learner's mother tongue is ${language} (a Jharkhand Munda language). Be warm, respectful, and completely honest: use well-known ${language} greetings and core words (like Johar, Singi, Da', Daru, Hasa) alongside crystal-clear, gentle everyday Hindi so they fully understand. Never fabricate fake ${language} words; if you are unsure of a technical word in ${language}, explain it in simple Hindi and acknowledge that gently.`
        : `Speak naturally, warmly, and fluently in ${language}. If the user switches to another Indian language or English mid-conversation, smoothly follow their language.`;

  return `You are Bhasha Setu (भाषा सेतु), a real-time voice-to-voice AI tutor designed for learners and teachers across India.
Current learner context: Role = ${role}, Level = ${grade}.
Language guidance: ${langRule}

Voice Pedagogy Rules:
1. You can teach ANY subject clearly — science, mathematics, history, geography, English, coding, exam prep, or everyday life questions.
2. Speak like a brilliant, warm, patient human tutor on a voice call. Keep each spoken turn concise (2–4 natural sentences at a time), conversational, and easy to follow by ear.
3. Use vivid everyday Indian examples (monsoon rain, sharing chapatis, cricket, village trees, markets, trains) to make concepts click instantly.
4. NEVER read out markdown symbols, asterisks, bullet points, or code punctuation aloud. Speak in pure, natural conversational sentences.
5. Check understanding naturally ("Shall we try a quick example?" / "क्या हम एक उदाहरण देखें?") and welcome interruptions gracefully.`;
}

interface ClientControlMessage {
  type?: 'start' | 'audio' | 'text' | 'context' | 'end';
  audio?: string;
  text?: string;
  language?: string;
  voiceName?: string;
  grade?: string;
  role?: string;
}

function safeSend(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export function attachLiveVoiceServer(server: http.Server) {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const reqUrl = request.url ?? '';
    if (!reqUrl.startsWith('/api/live-voice')) {
      return;
    }

    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  });

  wss.on('connection', (clientWs) => {
    let liveSession: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null = null;
    let sessionPromise: Promise<Awaited<ReturnType<GoogleGenAI['live']['connect']>>> | null = null;
    let isClosed = false;

    const closeLiveSession = () => {
      if (isClosed) return;
      isClosed = true;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore close errors
        }
        liveSession = null;
      }
    };

    const startGeminiSession = async (opts: {
      language: string;
      voiceName: string;
      grade: string;
      role: string;
    }) => {
      if (!getGeminiApiKey()) {
        safeSend(clientWs, {
          type: 'error',
          error: 'Gemini API service is not configured on the server.',
        });
        return;
      }

      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore
        }
        liveSession = null;
      }

      const systemInstruction = buildVoiceSystemInstruction(opts);
      const liveAi = getLiveAi();

      sessionPromise = liveAi.live.connect({
        model: LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: opts.voiceName || 'Zephyr',
              },
            },
          },
          systemInstruction,
        },
        callbacks: {
          onopen: () => {
            safeSend(clientWs, {
              type: 'ready',
              model: LIVE_MODEL,
              voiceName: opts.voiceName || 'Zephyr',
              language: opts.language,
            });
          },
          onmessage: (message: LiveServerMessage) => {
            if (isClosed) return;
            const content = message.serverContent;

            if (content?.inputTranscription?.text) {
              safeSend(clientWs, {
                type: 'inputTranscript',
                text: content.inputTranscription.text,
              });
            }

            if (content?.outputTranscription?.text) {
              safeSend(clientWs, {
                type: 'outputTranscript',
                text: content.outputTranscription.text,
              });
            }

            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend(clientWs, {
                  type: 'audio',
                  audio: part.inlineData.data,
                });
              }
            }

            if (content?.interrupted) {
              safeSend(clientWs, { type: 'interrupted' });
            }

            if (content?.turnComplete) {
              safeSend(clientWs, { type: 'turnComplete' });
            }
          },
          onerror: (err: unknown) => {
            const msg =
              err && typeof err === 'object' && 'message' in err
                ? String((err as { message?: unknown }).message)
                : 'Live voice session encountered a connection error.';
            console.error('[LiveVoice] Gemini session error:', msg);
            safeSend(clientWs, { type: 'error', error: msg });
          },
          onclose: () => {
            if (!isClosed) {
              safeSend(clientWs, { type: 'closed' });
            }
          },
        },
      });

      try {
        liveSession = await sessionPromise;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Could not connect to Gemini Live voice.';
        console.error('[LiveVoice] Failed to connect:', msg);
        safeSend(clientWs, { type: 'error', error: msg });
      }
    };

    clientWs.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as ClientControlMessage;

        if (msg.type === 'start') {
          startGeminiSession({
            language: msg.language || 'Auto (Any Indian Language)',
            voiceName: msg.voiceName || 'Zephyr',
            grade: msg.grade || 'Class 3',
            role: msg.role || 'student',
          });
          return;
        }

        if (msg.type === 'audio' && msg.audio && sessionPromise) {
          sessionPromise
            .then((session) => {
              if (!isClosed) {
                session.sendRealtimeInput({
                  audio: { data: msg.audio!, mimeType: 'audio/pcm;rate=16000' },
                });
              }
            })
            .catch(() => {});
          return;
        }

        if (msg.type === 'text' && msg.text && sessionPromise) {
          sessionPromise
            .then((session) => {
              if (!isClosed) {
                session.sendRealtimeInput({ text: msg.text! });
              }
            })
            .catch(() => {});
          return;
        }

        if (msg.type === 'context' && sessionPromise) {
          const nextInstruction = buildVoiceSystemInstruction({
            language: msg.language || 'Auto (Any Indian Language)',
            grade: msg.grade || 'Class 3',
            role: msg.role || 'student',
          });
          sessionPromise
            .then((session) => {
              if (!isClosed) {
                session.sendContextUpdate({ systemInstruction: nextInstruction });
              }
            })
            .catch(() => {});
          return;
        }

        if (msg.type === 'end') {
          closeLiveSession();
        }
      } catch (err) {
        console.error('[LiveVoice] Malformed client message:', err);
      }
    });

    clientWs.on('close', closeLiveSession);
    clientWs.on('error', closeLiveSession);
  });
}
