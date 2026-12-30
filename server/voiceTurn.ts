import {
  detectIndicSpeechLocale,
  getGroqApiKey,
  isMostlyEnglishLatin,
} from './env.ts';
import { callGroqText, PRIMARY_MODELS } from './groqClient.ts';

// whisper-large-v3 delivers peak accuracy across ALL world & Indian languages.
const TRANSCRIBE_MODEL = 'whisper-large-v3';
const TTS_MODEL = PRIMARY_MODELS.tts;
const ORPHEUS_VOICES = new Set(['autumn', 'diana', 'hannah', 'austin', 'daniel', 'troy']);

const LEGACY_VOICE_MAP: Record<string, string> = {
  'Fritz-PlayAI': 'troy',
  'Arista-PlayAI': 'autumn',
  'Atlas-PlayAI': 'daniel',
  'Mason-PlayAI': 'austin',
  'Quinn-PlayAI': 'diana',
  'Thunder-PlayAI': 'hannah',
  Zephyr: 'autumn',
};

const WHISPER_LANG_CODE: Record<string, string> = {
  English: 'en',
  Hindi: 'hi',
  Bengali: 'bn',
  Tamil: 'ta',
  Telugu: 'te',
  Marathi: 'mr',
  Gujarati: 'gu',
  Kannada: 'kn',
  Malayalam: 'ml',
  Punjabi: 'pa',
  Urdu: 'ur',
  Assamese: 'as',
  Nepali: 'ne',
  Sanskrit: 'sa',
  Sindhi: 'sd',
};

function resolveOrpheusVoice(voiceName: string): string {
  const normalized = voiceName.trim().toLowerCase();
  if (ORPHEUS_VOICES.has(normalized)) return normalized;
  const mapped = LEGACY_VOICE_MAP[voiceName];
  if (mapped && ORPHEUS_VOICES.has(mapped)) return mapped;
  return 'autumn';
}

const SILENCE_HALLUCINATIONS = new Set([
  'thank you',
  'thank you.',
  'thanks for watching',
  'thanks for watching.',
  'thank you for watching',
  'thank you for watching.',
  'thank you for listening',
  'thank you for listening.',
  'you',
  'you.',
  'bye',
  'bye.',
  '...',
  '.',
  'धन्यवाद',
  'धन्यवाद।',
]);

function isLikelySilenceHallucination(text: string): boolean {
  const cleaned = text.trim().toLowerCase();
  if (!cleaned || cleaned.length < 2) return true;
  if (SILENCE_HALLUCINATIONS.has(cleaned)) return true;
  if (/^[\s.,!?…\-–—]+$/.test(cleaned)) return true;
  if (/^(subtitles by|amara\.org|transcribed by|thanks for watching|mbc|www\.)/i.test(cleaned)) {
    return true;
  }
  return false;
}

const HINGLISH_HINT_RE =
  /\b(kya|kyu|kyun|kaise|kaisa|kaisi|hai|hain|tha|thi|the|nahi|nhi|mera|meri|mere|mujhe|tum|aap|hum|yeh|ye|woh|wo|ka|ki|ke|ko|se|mein|me|par|pe|aur|ya|bhi|bahut|thoda|accha|achha|batao|bata|samjhao|sikhao|namaste|shukriya|barish|paani|dhoop|suraj|ped|karo|bhai|yaar|sunao)\b/i;

function detectExplicitLanguageHint(userText: string, requestedLanguage: string): string {
  if (requestedLanguage && !requestedLanguage.startsWith('Auto')) {
    return requestedLanguage;
  }
  if (/[\u0980-\u09FF]/.test(userText)) return 'the exact language (Bengali or Assamese) used in the latest message';
  if (/[\u0B80-\u0BFF]/.test(userText)) return 'Tamil';
  if (/[\u0C00-\u0C7F]/.test(userText)) return 'Telugu';
  if (/[\u0A80-\u0AFF]/.test(userText)) return 'Gujarati';
  if (/[\u0C80-\u0CFF]/.test(userText)) return 'Kannada';
  if (/[\u0D00-\u0D7F]/.test(userText)) return 'Malayalam';
  if (/[\u0A00-\u0A7F]/.test(userText)) return 'Punjabi';
  if (/[\u0B00-\u0B7F]/.test(userText)) return 'Odia';
  if (/[\u0600-\u06FF]/.test(userText)) return 'the exact language (Urdu, Arabic, Kashmiri, etc.) used in the latest message';
  if (/[\u0900-\u097F]/.test(userText)) return 'the exact language (Hindi, Marathi, Nepali, Maithili, Bhojpuri, etc.) used in the latest message';
  if (/[\u3040-\u30FF\u4E00-\u9FFF]/.test(userText)) return 'the exact East Asian language used in the latest message';
  if (HINGLISH_HINT_RE.test(userText)) return 'Hindi or Hinglish matching the user';
  // For Latin script, let the model mirror English, Spanish, French, Tanglish, etc. accurately!
  return 'the EXACT same language the user just spoke in their latest message (even if earlier turns were in a different language)';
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
  ignoredSilence?: boolean;
}

const TRIBAL_LANGUAGES = new Set(['Ho', 'Mundari', 'Santhali', 'Bodo']);

function buildSpokenTutorInstruction(params: {
  targetLanguageHint: string;
  rawRequestedLanguage: string;
  grade: string;
  role: string;
}): string {
  const { targetLanguageHint, rawRequestedLanguage, grade, role } = params;
  const isTribal = TRIBAL_LANGUAGES.has(rawRequestedLanguage);

  const langRule = isTribal
    ? `Reply warmly in simple everyday Hindi woven with ONLY well-attested ${rawRequestedLanguage} words (such as Johar, Singi, Da', Daru, Hasa). Never invent fake ${rawRequestedLanguage} words.`
    : `LANGUAGE RULE (TOP PRIORITY): Reply ONLY in ${targetLanguageHint}. You are completely multilingual — if the user speaks Hindi, answer in Hindi; English -> English; Tamil -> Tamil; Bengali -> Bengali; Telugu -> Telugu; Marathi -> Marathi; Spanish -> Spanish; Hinglish -> Hinglish/Hindi. Switch immediately whenever the user switches languages!`;

  return `You are Bhasha Setu, a world-class, real-time continuous voice assistant (like ChatGPT Voice / Gemini Live).
Profile: Role = ${role}, Level = ${grade}.
${langRule}

Rules for natural live speech:
1. Be accurate, smart, and genuinely helpful — answer directly with zero fluff.
2. Keep replies crisp and conversational: 1 to 2 natural spoken sentences (15 to 40 words) so back-and-forth conversation feels effortless.
3. NO markdown, NO asterisks, NO bullet points, NO emojis, NO URLs. Pure natural spoken prose only.`;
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
    mimeType && mimeType.startsWith('audio/') ? mimeType.split(';')[0] : 'audio/wav';

  const bytes = Buffer.from(audioBase64, 'base64');
  const extension = cleanMime === 'audio/wav' ? 'wav' : cleanMime.split('/')[1] || 'webm';
  const form = new FormData();
  form.append(
    'file',
    new Blob([Uint8Array.from(bytes)], { type: cleanMime }),
    `recording.${extension}`
  );
  form.append('model', TRANSCRIBE_MODEL);
  form.append('response_format', 'json');
  form.append('temperature', '0');

  // ONLY lock Whisper's language when user explicitly picked one — in Auto mode, leave unset
  // so Whisper v3 freely detects ANY language spoken at any time with maximum accuracy!
  const isoCode = language && !language.startsWith('Auto') ? WHISPER_LANG_CODE[language] : '';
  if (isoCode) {
    form.append('language', isoCode);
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
  const result = (await response.json().catch(() => ({}))) as {
    text?: string;
    error?: { message?: string };
  };
  if (!response.ok) {
    throw new Error(
      result.error?.message || `Groq transcription returned status ${response.status}.`
    );
  }
  return (result.text ?? '').trim();
}

async function generateSpokenReply(params: {
  userText: string;
  language: string;
  grade: string;
  role: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}): Promise<{ text: string; model: string }> {
  const targetLanguageHint = detectExplicitLanguageHint(params.userText, params.language);
  const systemInstruction = buildSpokenTutorInstruction({
    targetLanguageHint,
    rawRequestedLanguage: params.language,
    grade: params.grade,
    role: params.role,
  });

  const historyLines = (params.history ?? [])
    .slice(-8)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
    .join('\n');

  const contents = historyLines
    ? `Recent conversation (user may switch languages at any time):\n${historyLines}\n\nLatest user utterance (match THIS language): ${params.userText}`
    : params.userText;

  const { text, model } = await callGroqText({
    lane: 'indic', // openai/gpt-oss-120b with reasoning_effort="low" — ~300-500ms live!
    system: systemInstruction,
    prompt: contents,
    temperature: 0.35,
    maxTokens: 650,
    timeoutMs: 13000,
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
    9000,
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
  const isFromAudio = !userTranscript && Boolean(req.audioBase64);

  if (isFromAudio && req.audioBase64) {
    userTranscript = await transcribeUserAudio(
      req.audioBase64,
      req.mimeType || 'audio/wav',
      req.language
    );
  }

  if (!userTranscript || (isFromAudio && isLikelySilenceHallucination(userTranscript))) {
    return {
      userTranscript: '',
      replyText: '',
      audioBase64: null,
      audioMimeType: 'audio/wav',
      language: req.language,
      speechLocale: 'en-IN',
      latencyMs: Date.now() - startedAt,
      model: TRANSCRIBE_MODEL,
      ttsUnavailable: true,
      ignoredSilence: true,
    };
  }

  const reply = await generateSpokenReply({
    userText: userTranscript,
    language: req.language,
    grade: req.grade,
    role: req.role,
    history: req.history,
  });

  const speechLocale = detectIndicSpeechLocale(reply.text);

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
    ignoredSilence: false,
  };
}
