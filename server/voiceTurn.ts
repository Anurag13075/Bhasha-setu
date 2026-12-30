import { getGroqApiKey } from './env.ts';

const CHAT_MODEL = 'llama-3.3-70b-versatile';
const TRANSCRIBE_MODEL = 'whisper-large-v3-turbo';
const TTS_MODEL = 'playai-tts';

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  ms: number,
  label: string
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (controller.signal.aborted) {
      throw new Error(`${label} timed out after ${ms}ms.`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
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
  const apiKey = getGroqApiKey();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured on the server.');
  }
  const cleanMime =
    mimeType && mimeType.startsWith('audio/') ? mimeType.split(';')[0] : 'audio/webm';

  const bytes = Buffer.from(audioBase64, 'base64');
  const extension = cleanMime.split('/')[1] || 'webm';
  const form = new FormData();
  form.append('file', new Blob([Uint8Array.from(bytes)], { type: cleanMime }), `recording.${extension}`);
  form.append('model', TRANSCRIBE_MODEL);
  form.append('response_format', 'json');
  if (language !== 'Auto (Any Indian Language)') {
    form.append('prompt', `Transcribe accurately. The speaker may be speaking ${language}.`);
  }

  const response = await fetchWithTimeout(
    'https://api.groq.com/openai/v1/audio/transcriptions',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    },
    14000,
    'Groq transcription'
  );
  const result = (await response.json()) as { text?: string; error?: { message?: string } };
  if (!response.ok) {
    throw new Error(result.error?.message || `Groq transcription returned status ${response.status}.`);
  }
  const text = result.text?.trim();
  if (!text) {
    throw new Error('Groq returned no transcript. Please try recording again.');
  }
  return text;
}

async function generateSpokenReply(params: {
  userText: string;
  language: string;
  grade: string;
  role: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}): Promise<string> {
  const apiKey = getGroqApiKey();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured on the server.');
  }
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

  const response = await fetchWithTimeout(
    'https://api.groq.com/openai/v1/chat/completions',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: CHAT_MODEL,
        messages: [
          { role: 'system', content: systemInstruction },
          { role: 'user', content: contents },
        ],
        temperature: 0.4,
      }),
    },
    14000,
    'Groq voice reply'
  );
  const result = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
    error?: { message?: string };
  };
  if (!response.ok) {
    throw new Error(result.error?.message || `Groq voice reply returned status ${response.status}.`);
  }
  const cleaned = (result.choices?.[0]?.message?.content ?? '')
    .replace(/[*_`#>-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) {
    throw new Error('Groq returned an empty voice tutor reply.');
  }
  return cleaned;
}

export async function synthesizeSpeech(
  replyText: string,
  voiceName: string,
  speed = 1
): Promise<{ audioBase64: string; mimeType: string }> {
  const apiKey = getGroqApiKey();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured on the server.');
  }
  const response = await fetchWithTimeout(
    'https://api.groq.com/openai/v1/audio/speech',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'audio/wav',
      },
      body: JSON.stringify({
        model: TTS_MODEL,
        input: replyText,
        voice: [
          'Fritz-PlayAI',
          'Arista-PlayAI',
          'Atlas-PlayAI',
          'Mason-PlayAI',
          'Quinn-PlayAI',
          'Thunder-PlayAI',
        ].includes(voiceName)
          ? voiceName
          : 'Fritz-PlayAI',
        response_format: 'wav',
        speed: Math.max(0.5, Math.min(1.5, speed)),
      }),
    },
    15000,
    'Groq text-to-speech'
  );
  if (!response.ok) {
    const error = await response.text();
    throw new Error(error || `Groq text-to-speech returned status ${response.status}.`);
  }
  const audio = Buffer.from(await response.arrayBuffer());
  if (!audio.length) {
    throw new Error('Groq returned empty audio.');
  }
  return {
    audioBase64: audio.toString('base64'),
    mimeType: response.headers.get('content-type')?.split(';')[0] || 'audio/wav',
  };
}

export async function handleVoiceTurn(req: VoiceTurnRequest): Promise<VoiceTurnResponse> {
  if (!getGroqApiKey()) {
    throw new Error('GROQ_API_KEY is not configured on the server.');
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

  const tts = await synthesizeSpeech(replyText, req.voiceName);

  return {
    userTranscript,
    replyText,
    audioBase64: tts.audioBase64,
    audioMimeType: tts.mimeType,
    language: req.language,
    latencyMs: Date.now() - startedAt,
    ttsUnavailable: false,
  };
}
