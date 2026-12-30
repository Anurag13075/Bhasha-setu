import {
  detectIndicSpeechLocale,
  getGroqApiKey,
  isMostlyEnglishLatin,
} from './env.ts';
import { callGroqText, PRIMARY_MODELS } from './groqClient.ts';

const TRANSCRIBE_MODEL = PRIMARY_MODELS.transcribe;
// playai-tts was deprecated by Groq on Dec 31, 2025. Replaced by Canopy Labs Orpheus (English-only, <=200 chars).
const TTS_MODEL = PRIMARY_MODELS.tts;
const ORPHEUS_VOICES = new Set(['autumn', 'diana', 'hannah', 'austin', 'daniel', 'troy']);

// Map legacy voice names from older UI state gracefully
const LEGACY_VOICE_MAP: Record<string, string> = {
  'Fritz-PlayAI': 'troy',
  'Arista-PlayAI': 'autumn',
  'Atlas-PlayAI': 'daniel',
  'Mason-PlayAI': 'austin',
  'Quinn-PlayAI': 'diana',
  'Thunder-PlayAI': 'hannah',
  Zephyr: 'autumn',
};

function resolveOrpheusVoice(voiceName: string): string {
  const normalized = voiceName.trim().toLowerCase();
  if (ORPHEUS_VOICES.has(normalized)) return normalized;
  const mapped = LEGACY_VOICE_MAP[voiceName];
  if (mapped && ORPHEUS_VOICES.has(mapped)) return mapped;
  return 'autumn';
}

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
  speechLocale: string;
  latencyMs: number;
  model: string;
  ttsUnavailable?: boolean;
}

const TRIBAL_LANGUAGES = new Set(['Ho', 'Mundari', 'Santhali', 'Bodo']);

function buildSpokenTutorInstruction(params: {
  language: string;
  grade: string;
  role: string;
}): string {
  const { language, grade, role } = params;
  const isTribal = TRIBAL_LANGUAGES.has(language);

  const langRule =
    language.startsWith('Auto')
      ? 'Detect whichever Indian language, script, or Hinglish/Tanglish the learner used and reply naturally in that exact same language and script.'
      : isTribal
        ? `The learner speaks ${language} (a low-resource Indian/Munda language). Use well-attested everyday words (such as Johar, Singi, Da', Daru, Hasa) woven gently into crystal-clear everyday Hindi. Never fabricate unknown ${language} words.`
        : `Reply warmly, clearly, and naturally in ${language} (using its natural script). If the learner explicitly speaks another Indian language, smoothly switch to match them.`;

  return `You are Bhasha Setu (भाषा सेतु), a blazingly fast, warm voice tutor for learners and teachers across India.
Learner profile: Role = ${role}, Level = ${grade}.
Language rule: ${langRule}

Rules for natural spoken replies:
1. Keep every reply crisp and easy to listen to: 2 short natural sentences (25 to 55 words).
2. Teach ANY subject clearly using vivid everyday Indian examples (monsoon clouds, sharing a roti, sal trees, cricket, village markets).
3. NO markdown, NO asterisks, NO bullet lists, NO emojis, NO URLs. Pure spoken prose only.
4. End with one brief friendly follow-up curiosity check.`;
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
  form.append(
    'file',
    new Blob([Uint8Array.from(bytes)], { type: cleanMime }),
    `recording.${extension}`
  );
  form.append('model', TRANSCRIBE_MODEL);
  form.append('response_format', 'json');
  if (!language.startsWith('Auto')) {
    form.append('prompt', `Speaker may be speaking ${language} or Indian English.`);
  }

  const response = await fetchWithTimeout(
    'https://api.groq.com/openai/v1/audio/transcriptions',
    {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    },
    12000,
    'Groq transcription'
  );
  const result = (await response.json().catch(() => ({}))) as {
    text?: string;
    error?: { message?: string };
  };
  if (!response.ok) {
    throw new Error(
      result.error?.message || `Groq transcription returned status ${response.status}.`
    );
  }
  const text = result.text?.trim();
  if (!text) {
    throw new Error('Could not hear speech clearly. Please speak a little closer to the mic.');
  }
  return text;
}

async function generateSpokenReply(params: {
  userText: string;
  language: string;
  grade: string;
  role: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}): Promise<{ text: string; model: string }> {
  const systemInstruction = buildSpokenTutorInstruction({
    language: params.language,
    grade: params.grade,
    role: params.role,
  });

  const historyLines = (params.history ?? [])
    .slice(-4)
    .map((m) => `${m.role === 'user' ? 'Learner' : 'Bhasha Setu'}: ${m.text}`)
    .join('\n');

  const contents = historyLines
    ? `Recent conversation:\n${historyLines}\n\nLearner now says: ${params.userText}`
    : params.userText;

  // Use ultra-fast llama-3.1-8b-instant for English/Hindi speech; 70B Indic lane for other Indian scripts
  const fastVoice =
    params.language === 'English' ||
    params.language === 'Hindi' ||
    params.language === 'Hinglish';

  const { text, model } = await callGroqText({
    lane: fastVoice ? 'fast' : 'indic',
    system: systemInstruction,
    prompt: contents,
    temperature: 0.4,
    maxTokens: 700,
    timeoutMs: 12000,
  });

  const cleaned = text
    .replace(/[*_`#>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) {
    throw new Error('Groq returned an empty voice tutor reply.');
  }
  return { text: cleaned, model };
}

function truncateForOrpheus(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= 195) return clean;
  const cut = clean.slice(0, 195);
  const lastPeriod = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '));
  if (lastPeriod > 70) return cut.slice(0, lastPeriod + 1).trim();
  const lastSpace = cut.lastIndexOf(' ');
  return (lastSpace > 40 ? cut.slice(0, lastSpace) : cut).trim();
}

export async function synthesizeSpeech(
  replyText: string,
  voiceName: string,
  _speed = 1
): Promise<{
  audioBase64: string | null;
  mimeType: string;
  speechLocale: string;
  ttsUnavailable?: boolean;
}> {
  const speechLocale = detectIndicSpeechLocale(replyText);

  // Groq Orpheus TTS is English-only (max 200 chars). Skip immediately for Indic scripts so
  // responses stay instant and the browser speaks authentically in the exact Indian language!
  if (!isMostlyEnglishLatin(replyText)) {
    return {
      audioBase64: null,
      mimeType: 'audio/wav',
      speechLocale,
      ttsUnavailable: true,
    };
  }

  const apiKey = getGroqApiKey();
  if (!apiKey) {
    throw new Error('GROQ_API_KEY is not configured on the server.');
  }

  const clipped = truncateForOrpheus(replyText);
  const voice = resolveOrpheusVoice(voiceName);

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
        input: clipped,
        voice,
        response_format: 'wav',
      }),
    },
    10000,
    'Groq text-to-speech'
  );

  if (!response.ok) {
    const error = await response.text().catch(() => '');
    throw new Error(error || `Groq text-to-speech returned status ${response.status}.`);
  }

  const audio = Buffer.from(await response.arrayBuffer());
  if (!audio.length) {
    throw new Error('Groq returned empty audio.');
  }

  return {
    audioBase64: audio.toString('base64'),
    mimeType: response.headers.get('content-type')?.split(';')[0] || 'audio/wav',
    speechLocale: 'en-IN',
    ttsUnavailable: false,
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
    throw new Error(
      'Could not hear speech clearly. Please speak a little closer to your microphone.'
    );
  }

  const reply = await generateSpokenReply({
    userText: userTranscript,
    language: req.language,
    grade: req.grade,
    role: req.role,
    history: req.history,
  });

  const speechLocale = detectIndicSpeechLocale(reply.text, req.language);

  // Never crash the voice turn if TTS is unavailable, English-only, or rate-limited.
  let audioBase64: string | null = null;
  let audioMimeType = 'audio/wav';
  let ttsUnavailable = true;

  if (isMostlyEnglishLatin(reply.text)) {
    try {
      const tts = await synthesizeSpeech(reply.text, req.voiceName);
      audioBase64 = tts.audioBase64;
      audioMimeType = tts.mimeType;
      ttsUnavailable = Boolean(tts.ttsUnavailable);
    } catch {
      audioBase64 = null;
      ttsUnavailable = true;
    }
  }

  return {
    userTranscript,
    replyText: reply.text,
    audioBase64,
    audioMimeType,
    language: req.language,
    speechLocale,
    latencyMs: Date.now() - startedAt,
    model: reply.model,
    ttsUnavailable,
  };
}
