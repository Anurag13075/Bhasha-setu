import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { getGeminiApiKey } from './env.ts';

const FAST_VOICE_CHAT_MODEL = 'gemini-3.1-flash-lite';
const BACKUP_VOICE_CHAT_MODEL = 'gemini-4-hydrogen';
const TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';

function getChatAi(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getTtsAi(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)
    ),
  ]);
}

export interface VoiceTurnRequest {
  audioBase64?: string;
  mimeType?: string;
  text?: string;
  language: string;
  voiceName: string;
  grade: string;
  role: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}

export interface VoiceTurnResponse {
  userTranscript: string;
  replyText: string;
  audioBase64: string | null;
  audioMimeType: string;
  language: string;
  latencyMs: number;
  ttsUnavailable?: boolean;
}

const TRIBAL_LANGUAGES = new Set(['Ho', 'Mundari', 'Santhali']);

function buildSpokenTutorInstruction(params: {
  language: string;
  grade: string;
  role: string;
}): string {
  const { language, grade, role } = params;
  const isTribal = TRIBAL_LANGUAGES.has(language);

  const langRule =
    language === 'Auto (Any Indian Language)'
      ? 'Detect whichever Indian language or English the learner used and reply naturally in that exact same language and script.'
      : isTribal
        ? `The learner speaks ${language} (a Jharkhand Munda language). Be warm and completely honest: use well-attested ${language} greetings and everyday words (such as Johar, Singi, Da', Daru, Hasa) woven gently into crystal-clear everyday Hindi so the learner understands immediately. Never invent fake ${language} words.`
        : `Reply warmly, clearly, and naturally in ${language} (using its natural script). If the learner explicitly asks for another language, smoothly switch to it.`;

  return `You are Bhasha Setu (भाषा सेतु), a friendly, world-class voice tutor for learners and teachers across India.
Learner profile: Role = ${role}, Level = ${grade}.
Language instruction: ${langRule}

Rules for natural spoken replies:
1. Keep every spoken answer crisp, engaging, and easy to listen to: 2 to 3 natural conversational sentences (around 25 to 60 words).
2. You can teach ANY subject clearly — science, math, history, geography, English, coding, exam prep, or everyday curiosity.
3. Use vivid everyday Indian examples (monsoon clouds, sharing a roti, sal trees, cricket, village markets) so ideas click right away.
4. NEVER use markdown formatting, asterisks, bullet symbols, numbered list punctuation, emojis, or URLs. Output pure spoken prose only.
5. End with a brief warm check-in or invitation for the next question.`;
}

async function transcribeUserAudio(
  audioBase64: string,
  mimeType: string,
  language: string
): Promise<string> {
  const chatAi = getChatAi();
  const cleanMime =
    mimeType && mimeType.startsWith('audio/') ? mimeType.split(';')[0] : 'audio/webm';

  const prompt =
    language === 'Auto (Any Indian Language)'
      ? 'Transcribe this spoken audio accurately in the exact Indian language or English spoken. Return ONLY the transcript text with no commentary.'
      : `Transcribe this spoken audio accurately (likely in ${language}, Hindi, or English). Return ONLY the transcript text with no commentary.`;

  const models = [TRANSCRIBE_MODEL, FAST_VOICE_CHAT_MODEL, BACKUP_VOICE_CHAT_MODEL];
  let lastErr: unknown;

  for (const model of models) {
    try {
      const resp = await withTimeout(
        chatAi.models.generateContent({
          model,
          contents: [
            {
              role: 'user',
              parts: [
                { text: prompt },
                { inlineData: { data: audioBase64, mimeType: cleanMime } },
              ],
            },
          ],
        }),
        14000,
        `Transcribe(${model})`
      );
      const text = (resp.text ?? '').trim();
      if (text) return text;
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Could not transcribe voice recording.');
}

async function generateSpokenReply(params: {
  userText: string;
  language: string;
  grade: string;
  role: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}): Promise<string> {
  const chatAi = getChatAi();
  const systemInstruction = buildSpokenTutorInstruction({
    language: params.language,
    grade: params.grade,
    role: params.role,
  });

  const historyLines = (params.history ?? [])
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Learner' : 'Bhasha Setu'}: ${m.text}`)
    .join('\n');

  const contents = historyLines
    ? `Recent voice conversation:\n${historyLines}\n\nLearner now says: ${params.userText}`
    : params.userText;

  const models = [FAST_VOICE_CHAT_MODEL, BACKUP_VOICE_CHAT_MODEL];
  let lastErr: unknown;

  for (const model of models) {
    try {
      const thinkingLevel =
        model === FAST_VOICE_CHAT_MODEL ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW;
      const resp = await withTimeout(
        chatAi.models.generateContent({
          model,
          contents,
          config: {
            systemInstruction,
            thinkingConfig: { thinkingLevel },
          },
        }),
        14000,
        `VoiceReply(${model})`
      );
      const cleaned = (resp.text ?? '')
        .replace(/[*_`#>-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleaned) return cleaned;
    } catch (err) {
      lastErr = err;
    }
  }

  throw lastErr instanceof Error ? lastErr : new Error('Could not generate voice tutor reply.');
}

async function synthesizeReplySpeech(
  replyText: string,
  voiceName: string
): Promise<{ audioBase64: string; mimeType: string } | null> {
  const allowedVoices = new Set(['Zephyr', 'Kore', 'Puck', 'Charon', 'Fenrir', 'Aoede']);
  const safeVoice = allowedVoices.has(voiceName) ? voiceName : 'Zephyr';

  try {
    const ttsAi = getTtsAi();
    const resp = await withTimeout(
      ttsAi.models.generateContent({
        model: TTS_MODEL,
        contents: [{ role: 'user', parts: [{ text: replyText }] }],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: safeVoice },
            },
          },
        },
      }),
      15000,
      'GeminiTTS'
    );

    const parts = resp.candidates?.[0]?.content?.parts ?? [];
    for (const part of parts) {
      if (part.inlineData?.data) {
        return {
          audioBase64: part.inlineData.data,
          mimeType: part.inlineData.mimeType || 'audio/wav',
        };
      }
    }
    return null;
  } catch (err) {
    console.error('[VoiceTurn] TTS synthesis failed:', err instanceof Error ? err.message : err);
    return null;
  }
}

export async function handleVoiceTurn(req: VoiceTurnRequest): Promise<VoiceTurnResponse> {
  if (!getGeminiApiKey()) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const startedAt = Date.now();
  let userTranscript = (req.text ?? '').trim();

  if (!userTranscript && req.audioBase64) {
    userTranscript = await transcribeUserAudio(
      req.audioBase64,
      req.mimeType || 'audio/webm',
      req.language
    );
  }

  if (!userTranscript) {
    throw new Error('Could not hear speech clearly. Please speak a little closer to your microphone.');
  }

  const replyText = await generateSpokenReply({
    userText: userTranscript,
    language: req.language,
    grade: req.grade,
    role: req.role,
    history: req.history,
  });

  const tts = await synthesizeReplySpeech(replyText, req.voiceName);

  return {
    userTranscript,
    replyText,
    audioBase64: tts?.audioBase64 ?? null,
    audioMimeType: tts?.mimeType ?? 'audio/wav',
    language: req.language,
    latencyMs: Date.now() - startedAt,
    ttsUnavailable: !tts,
  };
}
