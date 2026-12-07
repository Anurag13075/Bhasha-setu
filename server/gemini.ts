import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { getGeminiApiKey } from './env.ts';

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.1-flash-lite';

function getGeminiClient(): GoogleGenAI {
  const apiKey = getGeminiApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function generateWithRetry(
  ai: GoogleGenAI,
  params: {
    contents: string;
    systemInstruction: string;
    responseSchema: Record<string, unknown>;
  }
) {
  const attempts: Array<{ model: string; delayMs: number; timeoutMs: number }> = [
    { model: PRIMARY_MODEL, delayMs: 0, timeoutMs: 14000 },
    { model: FALLBACK_MODEL, delayMs: 200, timeoutMs: 18000 },
  ];

  let lastError: unknown;
  for (const attempt of attempts) {
    if (attempt.delayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, attempt.delayMs));
    }
    try {
      const response = await Promise.race([
        ai.models.generateContent({
          model: attempt.model,
          contents: params.contents,
          config: {
            systemInstruction: params.systemInstruction,
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: params.responseSchema,
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('TIMEOUT')), attempt.timeoutMs)
        ),
      ]);
      return { response, model: attempt.model };
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryable =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('overloaded') ||
        msg.includes('TIMEOUT') ||
        msg.includes('404') ||
        msg.includes('NOT_FOUND') ||
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED');
      if (!isRetryable) {
        throw err;
      }
    }
  }
  throw lastError;
}

export interface TranslationPayload {
  text: string;
  sourceLang: string;
  targetLang: string;
  context?: string;
}

export interface TutorPayload {
  question: string;
  history?: Array<{ role: 'user' | 'assistant'; text: string }>;
  studentLanguage: string;
  grade: string;
}

export interface ContentGeneratorPayload {
  contentType: string;
  subject: string;
  grade: string;
  topic: string;
  teachingLanguage: string;
  studentLanguage: string;
}

const TRIBAL_LANGUAGES = new Set(['Ho', 'Mundari', 'Santhali']);

export async function translateClassroomTurn(payload: TranslationPayload) {
  const startedAt = Date.now();
  const ai = getGeminiClient();

  const involvesTribal =
    TRIBAL_LANGUAGES.has(payload.sourceLang) || TRIBAL_LANGUAGES.has(payload.targetLang);

  const systemInstruction = `You are Bhasha Setu's multilingual education bridge assistant across India (Hindi, English, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, Urdu, plus Jharkhand tribal languages Ho, Mundari, and Santhali).
CRITICAL LINGUISTIC HONESTY RULES:
1. For major Indian languages (Hindi, English, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Odia, Urdu), provide accurate, natural, learner-friendly translations in the native script with confidence "high".
2. Ho, Mundari, and Santhali are low-resource Munda/Austroasiatic languages with regional dialect variations across Jharkhand (Singhbhum, Khunti, Ranchi, Dumka, Santhal Pargana).
3. NEVER invent fake words or pretend 100% fluency when translating into or out of Ho, Mundari, or Santhali.
4. When translating involving Ho, Mundari, or Santhali:
   - Use well-attested vocabulary and simple classroom phrasing in Devanagari/Latin phonetic script (and Ol Chiki where genuinely known for Santhali).
   - If any part of the sentence cannot be reliably translated into ${payload.targetLang}, state that clearly, provide a simple Hindi/concept bridge, and mark confidence as "low" or "medium" with an explicit, respectful linguisticWarning advising verification by a local teacher or native speaker.
   - Keep tone warm, respectful, and suited to teachers and learners.`;

  const userPrompt = `Translate the following primary-school classroom utterance.
Source language: ${payload.sourceLang}
Target language: ${payload.targetLang}
Classroom context: ${payload.context || 'General primary school classroom dialogue'}
Text: """${payload.text}"""`;

  const { response, model } = await generateWithRetry(ai, {
    contents: userPrompt,
    systemInstruction,
    responseSchema: {
        type: Type.OBJECT,
        properties: {
          translatedText: {
            type: Type.STRING,
            description: 'Translated text in the target language (with Devanagari or standard script).',
          },
          phoneticGuide: {
            type: Type.STRING,
            description: 'Simple Romanized pronunciation guide to help teachers read aloud.',
          },
          simpleHindiBridge: {
            type: Type.STRING,
            description: 'Very simple everyday Hindi equivalent so teacher and student share a clear anchor.',
          },
          confidence: {
            type: Type.STRING,
            description: 'One of: high, medium, low.',
          },
          linguisticWarning: {
            type: Type.STRING,
            description:
              'Required honesty note if Ho, Mundari, or Santhali is involved, noting dialect variation or need for native-speaker verification. Empty string if Hindi/English high-confidence.',
          },
          keyTerms: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                source: { type: Type.STRING },
                target: { type: Type.STRING },
                meaning: { type: Type.STRING },
              },
              required: ['source', 'target', 'meaning'],
            },
            description: 'Up to 3 helpful vocabulary bridge terms from this utterance.',
          },
        },
        required: [
          'translatedText',
          'phoneticGuide',
          'simpleHindiBridge',
          'confidence',
          'linguisticWarning',
          'keyTerms',
        ],
      },
  });

  const rawText = (response.text ?? '{}').trim();
  const parsed = JSON.parse(rawText);
  const latencyMs = Date.now() - startedAt;

  // Enforce mandatory verification warning for low-resource tribal languages even if model left it brief
  if (involvesTribal && (!parsed.linguisticWarning || parsed.linguisticWarning.trim().length < 10)) {
    parsed.linguisticWarning =
      `${payload.targetLang === 'Hindi' ? payload.sourceLang : payload.targetLang} has regional dialect differences across Jharkhand. Please verify AI-assisted phrasing with a native speaker or local community teacher.`;
  }
  if (involvesTribal && parsed.confidence === 'high') {
    parsed.confidence = 'medium';
  }

  return {
    ...parsed,
    latencyMs,
    model,
  };
}

export async function askBhashaTutor(payload: TutorPayload) {
  const startedAt = Date.now();
  const ai = getGeminiClient();

  const involvesTribal = TRIBAL_LANGUAGES.has(payload.studentLanguage);

  const systemInstruction = `You are Bhasha Setu AI Tutor — a warm, world-class, patient teacher for learners across India (Level: ${payload.grade}).
Your pedagogical rules:
1. Explain concepts in crystal-clear, joyful, age-appropriate language broken into 3–4 short steps.
2. Always use relatable everyday Indian examples (monsoon rain over paddy fields, sharing chapatis/rotis for fractions, mangoes falling from trees for gravity, sal trees, village wells, markets, trains, sunlight on green leaves).
3. Provide a clear Hindi explanation (Devanagari) in simpleAnswerHindi AND a clear English explanation in simpleAnswerEnglish.
4. For the learner's preferred language (${payload.studentLanguage}):
   ${
     involvesTribal
       ? `- Provide a warm mother-tongue bridge summary in motherTongueBridge and 3–4 key vocabulary words ONLY using well-attested vocabulary. NEVER fabricate unknown ${payload.studentLanguage} words; if a scientific word has no direct attested equivalent, keep the simple Hindi term and explicitly fill verificationNote explaining that a local teacher should confirm ${payload.studentLanguage} dialect phrasing.`
       : payload.studentLanguage === 'English' || payload.studentLanguage === 'Hindi'
         ? `- Provide a warm, memorable summary in ${payload.studentLanguage} inside motherTongueBridge and key bilingual vocabulary terms in glossary. Keep verificationNote empty string.`
         : `- Provide a fluent, natural, native-script explanation in ${payload.studentLanguage} inside motherTongueBridge, and populate glossary motherTongue terms in authentic ${payload.studentLanguage} script. Keep verificationNote empty string.`
   }
5. Avoid fabricated facts. Be scientifically accurate while staying clear and approachable for ${payload.grade}.
6. Include 3 natural follow-up questions a curious learner would ask next, plus a short WhatsApp-ready takeaway (max 2 sentences).`;

  const historyContext = (payload.history ?? [])
    .slice(-6)
    .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.text}`)
    .join('\n');

  const prompt = `${historyContext ? `Previous conversation:\n${historyContext}\n\n` : ''}Learner's question: ${payload.question}
Learner's preferred language: ${payload.studentLanguage}
Grade level: ${payload.grade}`;

  const { response, model } = await generateWithRetry(ai, {
    contents: prompt,
    systemInstruction,
    responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING, description: 'Short engaging lesson title.' },
          simpleAnswerHindi: {
            type: Type.STRING,
            description: 'Warm, direct 2-sentence answer in simple Hindi (Devanagari).',
          },
          simpleAnswerEnglish: {
            type: Type.STRING,
            description: 'Clear 2-sentence answer in simple English.',
          },
          motherTongueBridge: {
            type: Type.STRING,
            description:
              'Short mother-tongue bridge note or greeting/key explanation tailored to the student language.',
          },
          steps: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                stepTitle: { type: Type.STRING },
                explanationEn: { type: Type.STRING },
                explanationHi: { type: Type.STRING },
              },
              required: ['stepTitle', 'explanationEn', 'explanationHi'],
            },
            description: '3 to 4 bite-sized learning steps.',
          },
          indianExample: {
            type: Type.STRING,
            description: 'A vivid everyday Indian/Jharkhand example children immediately recognize.',
          },
          glossary: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                concept: { type: Type.STRING },
                hindi: { type: Type.STRING },
                motherTongue: { type: Type.STRING },
                needsVerification: { type: Type.BOOLEAN },
              },
              required: ['concept', 'hindi', 'motherTongue', 'needsVerification'],
            },
          },
          followUpQuestions: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          whatsappTakeaway: {
            type: Type.STRING,
            description: 'Concise bilingual family-friendly takeaway suitable for a WhatsApp learning card.',
          },
          verificationNote: {
            type: Type.STRING,
            description: 'Honest note when Ho/Mundari/Santhali terms need local verification.',
          },
        },
        required: [
          'title',
          'simpleAnswerHindi',
          'simpleAnswerEnglish',
          'motherTongueBridge',
          'steps',
          'indianExample',
          'glossary',
          'followUpQuestions',
          'whatsappTakeaway',
          'verificationNote',
        ],
      },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim());
  return {
    ...parsed,
    latencyMs: Date.now() - startedAt,
    model,
  };
}

export async function generateEducationalContent(payload: ContentGeneratorPayload) {
  const startedAt = Date.now();
  const ai = getGeminiClient();

  const involvesTribal = TRIBAL_LANGUAGES.has(payload.studentLanguage);

  const systemInstruction = `You are an expert Indian primary education curriculum designer creating bilingual classroom materials for Jharkhand government and rural primary schools (NEP 2020 mother-tongue multilingual pedagogy).
Rules:
1. Produce structured, classroom-ready, printable material tailored to ${payload.grade} in ${payload.subject}.
2. Teaching language: ${payload.teachingLanguage}. Student mother tongue: ${payload.studentLanguage}.
3. Use grounded Indian examples (local flora, village life, markets, rivers, monsoon, festivals).
4. LINGUISTIC INTEGRITY: For Ho, Mundari, or Santhali, NEVER fabricate fluent prose or pretend certainty on technical vocabulary. Use verified everyday words where known, include clear simple Hindi scaffolds, and mark a clear verificationDisclaimer inviting local community teachers to check dialect phrasing before mass printing.
5. Return rich structured content matching the requested format (${payload.contentType}):
   - Always include sections, vocabularyBridge, teacherTips, and whatsappSummary.
   - If flashcards requested (or always as bonus study aid), populate flashcards (4–6 cards).
   - If quiz or worksheet or practice exercises requested, populate quizQuestions (4–5 clear MCQs with answerIndex and explanation).`;

  const prompt = `Create a ${payload.contentType} for:
Subject: ${payload.subject}
Grade: ${payload.grade}
Topic: ${payload.topic}
Teaching Language: ${payload.teachingLanguage}
Student Language: ${payload.studentLanguage}`;

  const { response, model } = await generateWithRetry(ai, {
    contents: prompt,
    systemInstruction,
    responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          subtitle: { type: Type.STRING },
          learningObjective: { type: Type.STRING },
          sections: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                heading: { type: Type.STRING },
                teachingText: { type: Type.STRING },
                studentBridgeText: { type: Type.STRING },
                activityPrompt: { type: Type.STRING },
              },
              required: ['heading', 'teachingText', 'studentBridgeText', 'activityPrompt'],
            },
          },
          flashcards: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                front: { type: Type.STRING },
                back: { type: Type.STRING },
                pronunciation: { type: Type.STRING },
                example: { type: Type.STRING },
              },
              required: ['front', 'back', 'pronunciation', 'example'],
            },
          },
          quizQuestions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                question: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctIndex: { type: Type.INTEGER },
                explanation: { type: Type.STRING },
              },
              required: ['question', 'options', 'correctIndex', 'explanation'],
            },
          },
          teacherTips: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          whatsappSummary: { type: Type.STRING },
          verificationDisclaimer: { type: Type.STRING },
        },
        required: [
          'title',
          'subtitle',
          'learningObjective',
          'sections',
          'flashcards',
          'quizQuestions',
          'teacherTips',
          'whatsappSummary',
          'verificationDisclaimer',
        ],
      },
  });

  const parsed = JSON.parse((response.text ?? '{}').trim());
  if (involvesTribal && (!parsed.verificationDisclaimer || parsed.verificationDisclaimer.length < 15)) {
    parsed.verificationDisclaimer = `Mother-tongue ${payload.studentLanguage} bridges are AI-assisted and should be reviewed by a native speaker or local cluster teacher for regional dialect accuracy.`;
  }

  return {
    ...parsed,
    latencyMs: Date.now() - startedAt,
    model,
  };
}
