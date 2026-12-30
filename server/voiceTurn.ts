import {
  detectIndicSpeechLocale,
  getGroqApiKey,
  isMostlyEnglishLatin,
} from './env.ts';
import { callGroqText, PRIMARY_MODELS } from './groqClient.ts';

// whisper-large-v3 gives best multilingual accuracy across Indian languages & dialects.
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

const KNOWN_HALLUCINATION_PHRASES = [
  'thank you for watching',
  'thanks for watching',
  'thank you for listening',
  'subscribe to my channel',
  'like and subscribe',
  'subtitles by',
  'amara.org',
  'transcribed by',
  'copyright',
  'all rights reserved',
  'please subscribe',
  'see you in the next video',
  'www.',
  'http://',
  'https://',
];

const EXACT_HALLUCINATIONS = new Set([
  'thank you',
  'thank you.',
  'thanks',
  'thanks.',
  'you',
  'you.',
  'bye',
  'bye.',
  'bye-bye',
  '...',
  '.',
  'धन्यवाद',
  'धन्यवाद।',
  'शुक्रिया',
  'नमस्ते।',
  'music',
  '[music]',
  '(music)',
  'applause',
  'hmm',
  'uh',
  'um',
]);

function isLikelySilenceHallucination(text: string): boolean {
  const cleaned = text.trim().toLowerCase();
  if (!cleaned || cleaned.length < 2) return true;
  if (EXACT_HALLUCINATIONS.has(cleaned)) return true;
  if (/^[\s.,!?…\-–—\[\]()]+$/.test(cleaned)) return true;
  if (KNOWN_HALLUCINATION_PHRASES.some((p) => cleaned.includes(p))) return true;
  // Detect repetitive loop hallucinations like "हा हा हा हा हा" or "the the the the"
  const words = cleaned.split(/\s+/);
  if (words.length >= 4) {
    const unique = new Set(words);
    if (unique.size / words.length < 0.35) return true;
  }
  return false;
}

const SWITCH_PATTERNS: Array<{ pattern: RegExp; canonical: string }> = [
  { pattern: /\b(haryanvi|haryanavi|harayanvi)\b|हरियाणवी|हरयाणवी/i, canonical: 'Haryanvi' },
  { pattern: /\b(bhojpuri|bojpuri)\b|भोजपुरी/i, canonical: 'Bhojpuri' },
  { pattern: /\b(rajasthani|marwari|mewari)\b|राजस्थानी|मारवाड़ी/i, canonical: 'Rajasthani' },
  { pattern: /\b(chhattisgarhi|cg)\b|छत्तीसगढ़ी/i, canonical: 'Chhattisgarhi' },
  { pattern: /\b(nagpuri|sadri)\b|नागपुरी|सादरी/i, canonical: 'Nagpuri' },
  { pattern: /\b(maithili)\b|मैथिली/i, canonical: 'Maithili' },
  { pattern: /\b(punjabi|panjabi)\b|ਪੰਜਾਬੀ|पंजाबी/i, canonical: 'Punjabi' },
  { pattern: /\b(gujarati|gujrati)\b|ગુજરાતી|गुजराती/i, canonical: 'Gujarati' },
  { pattern: /\b(marathi)\b|मराठी/i, canonical: 'Marathi' },
  { pattern: /\b(bengali|bangla)\b|বাংলা|बंगाली/i, canonical: 'Bengali' },
  { pattern: /\b(assamese|axomiya)\b|অসমীয়া|असमिया/i, canonical: 'Assamese' },
  { pattern: /\b(tamil)\b|தமிழ்|तमिल/i, canonical: 'Tamil' },
  { pattern: /\b(telugu)\b|తెలుగు|तेलुगु/i, canonical: 'Telugu' },
  { pattern: /\b(kannada)\b|ಕನ್ನಡ|कन्नड़/i, canonical: 'Kannada' },
  { pattern: /\b(malayalam)\b|മലയാളം|मलयालम/i, canonical: 'Malayalam' },
  { pattern: /\b(odia|oriya)\b|ଓଡ଼ିଆ|ओड़िया/i, canonical: 'Odia' },
  { pattern: /\b(urdu)\b|اردو|उर्दू/i, canonical: 'Urdu' },
  { pattern: /\b(kashmiri)\b|कश्मीरी/i, canonical: 'Kashmiri' },
  { pattern: /\b(konkani)\b|कोंकणी/i, canonical: 'Konkani' },
  { pattern: /\b(dogri)\b|डोगरी/i, canonical: 'Dogri' },
  { pattern: /\b(nepali)\b|नेपाली/i, canonical: 'Nepali' },
  { pattern: /\b(sanskrit)\b|संस्कृत/i, canonical: 'Sanskrit' },
  { pattern: /\b(sindhi)\b|सिंधी/i, canonical: 'Sindhi' },
  { pattern: /\b(garhwali)\b|गढ़वाली/i, canonical: 'Garhwali' },
  { pattern: /\b(kumaoni)\b|कुमाऊँनी/i, canonical: 'Kumaoni' },
  { pattern: /\b(bundeli)\b|बुंदेली/i, canonical: 'Bundeli' },
  { pattern: /\b(awadhi)\b|अवधी/i, canonical: 'Awadhi' },
  { pattern: /\b(santhali|santali)\b|संताली|ᱥᱟᱱᱛᱟᱲᱤ/i, canonical: 'Santhali' },
  { pattern: /\b(mundari)\b|मुंडारी/i, canonical: 'Mundari' },
  { pattern: /\b(hinglish)\b|हिंग्लिश/i, canonical: 'Hinglish' },
  { pattern: /\b(hindi)\b|हिन्दी|हिंदी/i, canonical: 'Hindi' },
  { pattern: /\b(english|angrezi)\b|अंग्रेज़ी|इंग्लिश/i, canonical: 'English' },
  { pattern: /\b(spanish|espanol)\b/i, canonical: 'Spanish' },
  { pattern: /\b(french|francais)\b/i, canonical: 'French' },
  { pattern: /\b(japanese)\b/i, canonical: 'Japanese' },
];

const SWITCH_INTENT_RE =
  /\b(talk|speak|reply|answer|explain|switch|change|bolo|baat|batao|bata|samjhao|mein|me|in|to|karo|koro)\b|बात|बोलो|बताओ|समझाओ|में|ते|बदल/i;

/** Detects if the user explicitly asked to switch languages/dialects (e.g. "talk in Haryanvi"). */
function detectRequestedSwitch(userText: string): string | null {
  if (!SWITCH_INTENT_RE.test(userText)) return null;
  for (const entry of SWITCH_PATTERNS) {
    if (entry.pattern.test(userText)) {
      return entry.canonical;
    }
  }
  return null;
}

const HINGLISH_HINT_RE =
  /\b(kya|kyu|kyun|kaise|kaisa|kaisi|hai|hain|tha|thi|the|nahi|nhi|mera|meri|mere|mujhe|tum|aap|hum|yeh|ye|woh|wo|ka|ki|ke|ko|se|mein|me|par|pe|aur|ya|bhi|bahut|thoda|accha|achha|batao|bata|samjhao|sikhao|namaste|shukriya|barish|paani|dhoop|suraj|ped|karo|bhai|yaar|sunao|haal|ram)\b/i;

function resolveTargetLanguage(params: {
  userText: string;
  requestedLanguage: string;
  activeLanguage?: string;
}): { targetLanguage: string; switchedNow: boolean } {
  const explicitSwitch = detectRequestedSwitch(params.userText);
  if (explicitSwitch) {
    return { targetLanguage: explicitSwitch, switchedNow: true };
  }

  // If user explicitly locked a language in Settings (not Auto), respect it.
  if (params.requestedLanguage && !params.requestedLanguage.startsWith('Auto')) {
    return { targetLanguage: params.requestedLanguage, switchedNow: false };
  }

  // If user previously asked to speak a dialect/language (e.g., Haryanvi!), STAY in it!
  if (params.activeLanguage && !params.activeLanguage.startsWith('Auto')) {
    // Only auto-override sticky dialect if user speaks a completely different non-Devanagari script
    const hasDistinctScript = /[\u0980-\u0DFF\u0600-\u06FF\u3040-\u9FFF]/.test(params.userText);
    if (!hasDistinctScript) {
      return { targetLanguage: params.activeLanguage, switchedNow: false };
    }
  }

  // Auto-detect from latest utterance
  if (/[\u0980-\u09FF]/.test(params.userText)) return { targetLanguage: 'Bengali', switchedNow: false };
  if (/[\u0B80-\u0BFF]/.test(params.userText)) return { targetLanguage: 'Tamil', switchedNow: false };
  if (/[\u0C00-\u0C7F]/.test(params.userText)) return { targetLanguage: 'Telugu', switchedNow: false };
  if (/[\u0A80-\u0AFF]/.test(params.userText)) return { targetLanguage: 'Gujarati', switchedNow: false };
  if (/[\u0C80-\u0CFF]/.test(params.userText)) return { targetLanguage: 'Kannada', switchedNow: false };
  if (/[\u0D00-\u0D7F]/.test(params.userText)) return { targetLanguage: 'Malayalam', switchedNow: false };
  if (/[\u0A00-\u0A7F]/.test(params.userText)) return { targetLanguage: 'Punjabi', switchedNow: false };
  if (/[\u0B00-\u0B7F]/.test(params.userText)) return { targetLanguage: 'Odia', switchedNow: false };
  if (/[\u0600-\u06FF]/.test(params.userText)) return { targetLanguage: 'Urdu', switchedNow: false };
  if (/[\u0900-\u097F]/.test(params.userText)) return { targetLanguage: 'Hindi', switchedNow: false };
  if (HINGLISH_HINT_RE.test(params.userText)) return { targetLanguage: 'Hindi', switchedNow: false };
  return { targetLanguage: 'English', switchedNow: false };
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
  activeLanguage?: string;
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
  activeLanguage: string;
  speechLocale: string;
  latencyMs: number;
  model: string;
  ttsUnavailable?: boolean;
  ignoredSilence?: boolean;
}

const TRIBAL_LANGUAGES = new Set(['Ho', 'Mundari', 'Santhali', 'Bodo']);

const DIALECT_STYLE_GUIDES: Record<string, string> = {
  Haryanvi:
    'Speak authentic, warm, everyday Haryanvi in Devanagari (natural phrasing like "राम-राम भाई", "के हाल स?", "बढ़िया स", "इब बता के जानना स?", "यो काम इब ऐसे होवै स"). Do NOT reply in stiff standard Hindi or English — stay genuinely Haryanvi!',
  Bhojpuri:
    'Speak authentic, warm Bhojpuri in Devanagari (like "प्रणाम भइया", "का हाल बा", "रउआ के बताईं", "ई बहुत आसान बा"). Stay genuinely Bhojpuri!',
  Rajasthani:
    'Speak authentic, warm Rajasthani in Devanagari (like "खम्मा घणी", "कांई हाल है", "आ बहुत बढ़िया बात है").',
  Nagpuri:
    'Speak warm Nagpuri/Sadri in Devanagari (like "जोहार", "का हाल आहे", "ई बड़ अच्छा बात आहे") blended naturally with simple Hindi where needed.',
  Chhattisgarhi:
    'Speak warm Chhattisgarhi in Devanagari (like "जय जोहार", "कइसे हव", "ए बहुत सरल हे").',
};

function buildSpokenTutorInstruction(params: {
  targetLanguage: string;
  switchedNow: boolean;
  grade: string;
  role: string;
}): string {
  const { targetLanguage, switchedNow, grade, role } = params;
  const isTribal = TRIBAL_LANGUAGES.has(targetLanguage);
  const dialectGuide = DIALECT_STYLE_GUIDES[targetLanguage];

  let langRule: string;
  if (isTribal) {
    langRule = `Reply warmly in simple everyday Hindi woven with ONLY well-attested ${targetLanguage} words (Johar, Singi, Da', Daru, Hasa). Never invent fake ${targetLanguage} words.`;
  } else if (dialectGuide) {
    langRule = `LANGUAGE (MANDATORY): ${dialectGuide}`;
  } else {
    langRule = `LANGUAGE (MANDATORY): Reply ONLY in ${targetLanguage} using its natural script. Never randomly switch languages.`;
  }

  return `You are Bhasha Setu, a fast, accurate, real-time conversational voice assistant.
Profile: Role = ${role}, Level = ${grade}.
${langRule}
${switchedNow ? `The user just asked to switch to ${targetLanguage}. Acknowledge warmly in ${targetLanguage} and answer naturally!` : ''}

Strict anti-hallucination & live-call rules:
1. Ground every reply strictly in what the user actually said. NEVER make up facts, names, or pretend you heard a different question.
2. If the user's message sounds garbled, cut off, or nonsensical, politely ask them in 1 short sentence (in ${targetLanguage}) to repeat.
3. Keep replies crisp and natural: 1 to 2 short spoken sentences (12 to 32 words max) so responses feel instantaneous.
4. NO markdown, NO asterisks, NO bullets, NO emojis, NO URLs. Pure natural spoken prose only.`;
}

interface WhisperVerboseResponse {
  text?: string;
  language?: string;
  segments?: Array<{
    no_speech_prob?: number;
    avg_logprob?: number;
    compression_ratio?: number;
  }>;
  error?: { message?: string };
}

async function transcribeUserAudio(
  audioBase64: string,
  mimeType: string,
  language: string
): Promise<{ text: string; rejectedAsNoise: boolean }> {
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
  // verbose_json returns no_speech_prob, avg_logprob & compression_ratio at zero extra latency!
  form.append('response_format', 'verbose_json');
  form.append('temperature', '0');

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
    12000,
    'Groq transcription'
  );
  const result = (await response.json().catch(() => ({}))) as WhisperVerboseResponse;
  if (!response.ok) {
    throw new Error(
      result.error?.message || `Groq transcription returned status ${response.status}.`
    );
  }

  const text = (result.text ?? '').trim();
  if (!text || isLikelySilenceHallucination(text)) {
    return { text: '', rejectedAsNoise: true };
  }

  // Filter classic Whisper noise/silence hallucinations using confidence metrics!
  const segments = Array.isArray(result.segments) ? result.segments : [];
  if (segments.length > 0) {
    const avgNoSpeech =
      segments.reduce((s, seg) => s + (seg.no_speech_prob ?? 0), 0) / segments.length;
    const minLogProb = Math.min(...segments.map((seg) => seg.avg_logprob ?? 0));
    const maxCompression = Math.max(...segments.map((seg) => seg.compression_ratio ?? 1));

    if (avgNoSpeech > 0.62 || minLogProb < -1.15 || maxCompression > 2.4) {
      return { text: '', rejectedAsNoise: true };
    }
  }

  return { text, rejectedAsNoise: false };
}

async function generateSpokenReply(params: {
  userText: string;
  targetLanguage: string;
  switchedNow: boolean;
  grade: string;
  role: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
}): Promise<{ text: string; model: string }> {
  const systemInstruction = buildSpokenTutorInstruction({
    targetLanguage: params.targetLanguage,
    switchedNow: params.switchedNow,
    grade: params.grade,
    role: params.role,
  });

  const historyLines = (params.history ?? [])
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text}`)
    .join('\n');

  const contents = historyLines
    ? `Recent conversation:\n${historyLines}\n\nUser now says: ${params.userText}`
    : params.userText;

  // openai/gpt-oss-120b with reasoning_effort="low" answers accurately in ~280-420 ms live!
  const { text, model } = await callGroqText({
    lane: 'indic',
    system: systemInstruction,
    prompt: contents,
    temperature: 0.2,
    maxTokens: 420,
    timeoutMs: 11000,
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
    const stt = await transcribeUserAudio(
      req.audioBase64,
      req.mimeType || 'audio/wav',
      req.language
    );
    if (stt.rejectedAsNoise || !stt.text) {
      return {
        userTranscript: '',
        replyText: '',
        audioBase64: null,
        audioMimeType: 'audio/wav',
        language: req.language,
        activeLanguage: req.activeLanguage || req.language,
        speechLocale: 'en-IN',
        latencyMs: Date.now() - startedAt,
        model: TRANSCRIBE_MODEL,
        ttsUnavailable: true,
        ignoredSilence: true,
      };
    }
    userTranscript = stt.text;
  }

  const { targetLanguage, switchedNow } = resolveTargetLanguage({
    userText: userTranscript,
    requestedLanguage: req.language,
    activeLanguage: req.activeLanguage,
  });

  const reply = await generateSpokenReply({
    userText: userTranscript,
    targetLanguage,
    switchedNow,
    grade: req.grade,
    role: req.role,
    history: req.history,
  });

  const speechLocale = detectIndicSpeechLocale(reply.text, targetLanguage);

  // Skip the extra Orpheus TTS HTTP round-trip during live voice calls so replies start
  // speaking in 0ms the instant text arrives! (Lesson/Tutor Listen buttons still use /api/speech.)
  return {
    userTranscript,
    replyText: reply.text,
    audioBase64: null,
    audioMimeType: 'audio/wav',
    language: req.language,
    activeLanguage: targetLanguage,
    speechLocale,
    latencyMs: Date.now() - startedAt,
    model: reply.model,
    ttsUnavailable: true,
    ignoredSilence: false,
  };
}
