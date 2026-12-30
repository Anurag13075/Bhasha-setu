import { callGroqJson } from './groqClient.ts';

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

export interface ConceptPrismPayload {
  input: string;
  targetLanguage: string;
  regionContext: string;
  grade: string;
}

export interface VisualLessonPayload {
  topic: string;
  language: string;
  grade: string;
}

const LOW_RESOURCE_LANGUAGES = new Set([
  'Ho',
  'Mundari',
  'Santhali',
  'Bodo',
  'Dogri',
  'Manipuri',
  'Konkani',
  'Maithili',
  'Kashmiri',
  'Sindhi',
  'Tulu',
  'Nagpuri',
  'Chhattisgarhi',
]);

const TRIBAL_LANGUAGES = new Set(['Ho', 'Mundari', 'Santhali', 'Bodo']);

const FAST_MAJOR_LANGS = new Set(['English', 'Hindi', 'Hinglish']);

export async function translateClassroomTurn(payload: TranslationPayload) {
  const involvesTribal =
    TRIBAL_LANGUAGES.has(payload.sourceLang) || TRIBAL_LANGUAGES.has(payload.targetLang);
  const involvesLowResource =
    LOW_RESOURCE_LANGUAGES.has(payload.sourceLang) ||
    LOW_RESOURCE_LANGUAGES.has(payload.targetLang);
  const useFastLane =
    payload.sourceLang === 'English' &&
    payload.targetLang === 'Hindi' &&
    payload.text.length < 180;

  const system = `You are Bhasha Setu's pan-Indian classroom translation bridge supporting all 22 Eighth Schedule Indian languages, regional languages (Bhojpuri, Nagpuri, Chhattisgarhi, Rajasthani, Haryanavi, Tulu), Hinglish/Tanglish/Romanized Indian input, and Jharkhand tribal languages (Ho, Mundari, Santhali).
RULES:
- Auto-detect the true input language/script if the user types Hinglish, Romanized Indian language, or another Indian language.
- For major languages, translate naturally in native script with confidence "high".
- For low-resource/tribal languages (${payload.sourceLang}/${payload.targetLang}), NEVER fabricate unknown words. Use well-attested everyday terms (plus Ol Chiki for Santhali where known), provide a simple Hindi bridge, set confidence to "medium" or "low", and write a respectful linguisticWarning advising local native-speaker verification.
Return ONLY valid JSON with exact keys:
{"translatedText":"","phoneticGuide":"","simpleHindiBridge":"","confidence":"high|medium|low","linguisticWarning":"","keyTerms":[{"source":"","target":"","meaning":""}]}`;

  const prompt = `Translate for classroom use (${payload.context || 'General education'}):
Source: ${payload.sourceLang}
Target: ${payload.targetLang}
Text: """${payload.text}"""
(Max 3 keyTerms.)`;

  const { data, model, latencyMs } = await callGroqJson<Record<string, unknown>>({
    lane: useFastLane ? 'fast' : 'indic',
    system,
    prompt,
    temperature: 0.15,
    maxTokens: 1600,
    timeoutMs: 14000,
  });

  if (involvesTribal) {
    const warn = typeof data.linguisticWarning === 'string' ? data.linguisticWarning.trim() : '';
    if (warn.length < 10) {
      data.linguisticWarning = `${
        TRIBAL_LANGUAGES.has(payload.targetLang) ? payload.targetLang : payload.sourceLang
      } has regional dialect differences across India. Please verify AI-assisted phrasing with a native speaker or local community teacher.`;
    }
    if (data.confidence === 'high') {
      data.confidence = 'medium';
    }
  } else if (involvesLowResource && data.confidence === 'high') {
    data.confidence = 'medium';
  }

  return {
    translatedText: String(data.translatedText || ''),
    phoneticGuide: String(data.phoneticGuide || ''),
    simpleHindiBridge: String(data.simpleHindiBridge || ''),
    confidence: String(data.confidence || (involvesTribal ? 'medium' : 'high')),
    linguisticWarning: String(data.linguisticWarning || ''),
    keyTerms: Array.isArray(data.keyTerms) ? data.keyTerms.slice(0, 3) : [],
    latencyMs,
    model,
  };
}

export async function askBhashaTutor(payload: TutorPayload) {
  const isAuto = payload.studentLanguage.startsWith('Auto');
  const involvesTribal = TRIBAL_LANGUAGES.has(payload.studentLanguage);
  const useFastLane = FAST_MAJOR_LANGS.has(payload.studentLanguage) && !isAuto;

  const langRule = isAuto
    ? 'Detect whichever Indian language, script, or Romanized Hinglish/Tanglish the learner wrote in, and put the main warm explanation in motherTongueBridge in THAT EXACT language and script.'
    : involvesTribal
      ? `Provide a warm ${payload.studentLanguage} bridge in motherTongueBridge using ONLY well-attested vocabulary (Johar, Singi, Da'/Dag, Daru/Dare, Hasa, Gama, etc.) woven gently into simple Hindi. Never invent fake words. Set verificationNote explaining local dialect verification is recommended.`
      : `Write motherTongueBridge naturally in authentic ${payload.studentLanguage} script (and Hinglish/Romanized only if the learner asked in Hinglish). Leave verificationNote empty string.`;

  const system = `You are Bhasha Setu AI Tutor — an unforgettable, warm teacher for learners across India (Level: ${payload.grade}).
You can answer questions asked in ANY Indian language (all 22 scheduled languages, Bhojpuri, Nagpuri, Chhattisgarhi, Rajasthani, Haryanavi, Tulu, Ho, Mundari, Santhali, Hinglish, Tanglish, or English).
RULES:
1. ${langRule}
2. Keep every field crisp, accurate, and fast to read (3 short steps, vivid everyday Indian examples like monsoon clouds, chapatis/rotis, cricket, sal trees, village markets, Mumbai trains).
3. Populate simpleAnswerHindi (Devanagari, 1-2 sentences) AND simpleAnswerEnglish (1-2 sentences).
4. Include 3 glossary items, 3 natural followUpQuestions, and a 2-sentence whatsappTakeaway.
Return ONLY valid JSON with exact keys:
{"detectedLanguage":"","title":"","simpleAnswerHindi":"","simpleAnswerEnglish":"","motherTongueBridge":"","steps":[{"stepTitle":"","explanationEn":"","explanationHi":""}],"indianExample":"","glossary":[{"concept":"","hindi":"","motherTongue":"","needsVerification":false}],"followUpQuestions":[""],"whatsappTakeaway":"","verificationNote":""}`;

  const historyContext = (payload.history ?? [])
    .slice(-4)
    .map((m) => `${m.role === 'user' ? 'Student' : 'Tutor'}: ${m.text}`)
    .join('\n');

  const prompt = `${historyContext ? `Recent chat:\n${historyContext}\n\n` : ''}Question: ${payload.question}
Preferred language: ${payload.studentLanguage}
Level: ${payload.grade}`;

  const { data, model, latencyMs } = await callGroqJson<Record<string, unknown>>({
    lane: useFastLane ? 'fast' : 'indic',
    system,
    prompt,
    temperature: 0.3,
    maxTokens: 2600,
    timeoutMs: 18000,
  });

  if (involvesTribal && (!data.verificationNote || String(data.verificationNote).trim().length < 8)) {
    data.verificationNote = `${payload.studentLanguage} dialect terms should be verified with a local native-speaking teacher.`;
  }

  return {
    detectedLanguage: String(data.detectedLanguage || payload.studentLanguage),
    title: String(data.title || 'Bhasha Setu Lesson'),
    simpleAnswerHindi: String(data.simpleAnswerHindi || ''),
    simpleAnswerEnglish: String(data.simpleAnswerEnglish || ''),
    motherTongueBridge: String(data.motherTongueBridge || ''),
    steps: Array.isArray(data.steps) ? data.steps.slice(0, 4) : [],
    indianExample: String(data.indianExample || ''),
    glossary: Array.isArray(data.glossary) ? data.glossary.slice(0, 4) : [],
    followUpQuestions: Array.isArray(data.followUpQuestions) ? data.followUpQuestions.slice(0, 3) : [],
    whatsappTakeaway: String(data.whatsappTakeaway || ''),
    verificationNote: String(data.verificationNote || ''),
    latencyMs,
    model,
  };
}

export async function generateConceptPrism(payload: ConceptPrismPayload) {
  const isAuto = payload.targetLanguage.startsWith('Auto');
  const involvesTribal = TRIBAL_LANGUAGES.has(payload.targetLanguage);
  const useFastLane =
    !isAuto &&
    !involvesTribal &&
    payload.targetLanguage === 'English' &&
    payload.input.length < 120;

  const targetRule = isAuto
    ? 'Auto-detect the input Indian language/script/Hinglish and build the bridge in THAT language (with simple Hindi & English anchors).'
    : involvesTribal
      ? `Target is ${payload.targetLanguage} (a low-resource Indian/tribal language). NEVER fabricate unknown technical words. Weave attested ${payload.targetLanguage} words gently with crystal-clear simple Hindi scaffolding, mark needsVerification=true on uncertain terms, and write a respectful linguisticWarning.`
      : `Target language is ${payload.targetLanguage}. Write classroomBridge, registers.homeVoice, registers.classroomVoice, and oralCheckQuestion naturally in authentic ${payload.targetLanguage} script (plus phoneticGuide so anyone can read it aloud).`;

  const system = `You are Bhasha Setu's "Concept Prism" — India's pedagogical & cultural concept transcreation engine.
Your mission is to PROVE Bhasha Setu is fundamentally different from Google Translate:
Google Translate swaps words literally and loses culture, pedagogy, register, and misconceptions.
You transform ANY Indian-language question, idiom, textbook line, or academic concept into a 5-lens learning bridge.

${targetRule}
Cultural region lens: ${payload.regionContext}.
Learner level: ${payload.grade}.

Rules:
- Keep every field sharp, vivid, accurate, and memorable for a live classroom or college professor demo!
- literalMachineTranslation: show the stiff, word-for-word Google-Translate-style output in the target language (or Hindi if English input).
- whyLiteralFails: 1 crisp sentence explaining what literal translation loses (culture, nuance, intuition, or dialect).
- classroomBridge: the warm, unforgettable transcreated explanation in the target language.
- culturalAnalogy: ground the idea in a REAL everyday Indian image from ${payload.regionContext}.
- registers: show the exact SAME concept in 3 distinct Indian voices:
  * homeVoice (grandmother/everyday colloquial warmth)
  * classroomVoice (NCERT/NEP 2020 blackboard clarity)
  * examVoice (crisp viva/academic definition with key English/formal terms)
- bridgeSteps: 3 anchor words connecting Mother Tongue → Hindi Link → Formal Academic English.
- misconceptionTrap: #1 mistake Indian students actually make on this concept + the clear fix.
- oralCheckQuestion: 1 fast question a teacher can ask out loud right now + expected answer.

Return ONLY valid JSON — EVERY single field below MUST be populated and non-empty (no markdown ** in strings):
{"detectedLanguage":"","conceptTitle":"","literalMachineTranslation":"","whyLiteralFails":"","classroomBridge":"","phoneticGuide":"","culturalAnalogy":{"region":"","title":"","story":"","connection":""},"registers":{"homeVoice":"","classroomVoice":"","examVoice":""},"bridgeSteps":[{"motherTongueTerm":"","phonetic":"","linkTermHi":"","academicTermEn":"","note":"","needsVerification":false}],"misconceptionTrap":{"wrongIdea":"","correction":""},"oralCheckQuestion":{"question":"","expectedAnswer":""},"confidence":"high|medium|low","linguisticWarning":""}`;

  const prompt = `Transform this into a Concept Prism 5-lens bridge:
Input: """${payload.input}"""
Target Language: ${payload.targetLanguage}
Indian Cultural Region: ${payload.regionContext}
Learner Level: ${payload.grade}`;

  const { data, model, latencyMs } = await callGroqJson<Record<string, unknown>>({
    lane: useFastLane ? 'fast' : 'indic',
    system,
    prompt,
    temperature: 0.3,
    maxTokens: 3500,
    timeoutMs: 22000,
  });

  if (involvesTribal) {
    const warn = typeof data.linguisticWarning === 'string' ? data.linguisticWarning.trim() : '';
    if (warn.length < 10) {
      data.linguisticWarning = `${payload.targetLanguage} has rich regional dialect variations. AI-assisted anchors are paired with simple Hindi scaffolding — verify with a native community teacher.`;
    }
    if (data.confidence === 'high') {
      data.confidence = 'medium';
    }
  }

  const analogy = (data.culturalAnalogy as Record<string, unknown>) || {};
  const registers = (data.registers as Record<string, unknown>) || {};
  const trap = (data.misconceptionTrap as Record<string, unknown>) || {};
  const oral = (data.oralCheckQuestion as Record<string, unknown>) || {};

  const cleanText = (v: unknown) =>
    String(v || '')
      .replace(/\*\*/g, '')
      .trim();

  return {
    detectedLanguage: cleanText(data.detectedLanguage || payload.targetLanguage),
    conceptTitle: cleanText(data.conceptTitle || payload.input.slice(0, 60)),
    literalMachineTranslation: cleanText(data.literalMachineTranslation),
    whyLiteralFails: cleanText(data.whyLiteralFails),
    classroomBridge: cleanText(data.classroomBridge),
    phoneticGuide: cleanText(data.phoneticGuide),
    culturalAnalogy: {
      region: cleanText(analogy.region || payload.regionContext),
      title: cleanText(analogy.title),
      story: cleanText(analogy.story),
      connection: cleanText(analogy.connection),
    },
    registers: {
      homeVoice: cleanText(registers.homeVoice),
      classroomVoice: cleanText(registers.classroomVoice),
      examVoice: cleanText(registers.examVoice),
    },
    bridgeSteps: Array.isArray(data.bridgeSteps) ? data.bridgeSteps.slice(0, 4) : [],
    misconceptionTrap: {
      wrongIdea: cleanText(trap.wrongIdea),
      correction: cleanText(trap.correction),
    },
    oralCheckQuestion: {
      question: cleanText(oral.question),
      expectedAnswer: cleanText(oral.expectedAnswer),
    },
    confidence: String(data.confidence || (involvesTribal ? 'medium' : 'high')),
    linguisticWarning: cleanText(data.linguisticWarning),
    latencyMs,
    model,
  };
}

export async function generateEducationalContent(payload: ContentGeneratorPayload) {
  const involvesTribal = TRIBAL_LANGUAGES.has(payload.studentLanguage);

  const system = `You are an expert Indian curriculum designer creating bilingual classroom materials aligned with NEP 2020 mother-tongue pedagogy.
Rules:
1. Tailor for ${payload.grade} in ${payload.subject}. Teaching language: ${payload.teachingLanguage}. Student mother tongue: ${payload.studentLanguage}.
2. Use vivid Indian examples (local flora, village life, markets, rivers, monsoon, festivals).
3. LINGUISTIC INTEGRITY: For Ho, Mundari, Santhali, or Bodo, NEVER invent fake prose — use attested everyday terms + simple Hindi scaffolds + a respectful verificationDisclaimer.
4. Populate 2-3 sections, 4 flashcards, 4 quizQuestions (with 0-based correctIndex), 2-3 teacherTips, and whatsappSummary.
Return ONLY valid JSON with exact keys:
{"title":"","subtitle":"","learningObjective":"","sections":[{"heading":"","teachingText":"","studentBridgeText":"","activityPrompt":""}],"flashcards":[{"front":"","back":"","pronunciation":"","example":""}],"quizQuestions":[{"question":"","options":[""],"correctIndex":0,"explanation":""}],"teacherTips":[""],"whatsappSummary":"","verificationDisclaimer":""}`;

  const prompt = `Create a ${payload.contentType}:
Subject: ${payload.subject}
Grade: ${payload.grade}
Topic: ${payload.topic}
Teaching Language: ${payload.teachingLanguage}
Student Language: ${payload.studentLanguage}`;

  const { data, model, latencyMs } = await callGroqJson<Record<string, unknown>>({
    lane: 'indic',
    system,
    prompt,
    temperature: 0.3,
    maxTokens: 3500,
    timeoutMs: 22000,
  });

  if (
    involvesTribal &&
    (!data.verificationDisclaimer || String(data.verificationDisclaimer).length < 15)
  ) {
    data.verificationDisclaimer = `Mother-tongue ${payload.studentLanguage} bridges are AI-assisted and should be reviewed by a native speaker or local cluster teacher for regional dialect accuracy.`;
  }

  return {
    title: String(data.title || payload.topic),
    subtitle: String(data.subtitle || ''),
    learningObjective: String(data.learningObjective || ''),
    sections: Array.isArray(data.sections) ? data.sections : [],
    flashcards: Array.isArray(data.flashcards) ? data.flashcards : [],
    quizQuestions: Array.isArray(data.quizQuestions) ? data.quizQuestions : [],
    teacherTips: Array.isArray(data.teacherTips) ? data.teacherTips : [],
    whatsappSummary: String(data.whatsappSummary || ''),
    verificationDisclaimer: String(data.verificationDisclaimer || ''),
    latencyMs,
    model,
  };
}

export async function generateVisualLesson(payload: VisualLessonPayload) {
  const isAuto = !payload.language || payload.language.startsWith('Auto');
  const langRule = isAuto
    ? 'Detect the language/script of the topic (English, Hindi, Hinglish, Tamil, Bengali, Telugu, Marathi, Haryanvi, Bhojpuri, etc.) and write EVERY slide, mindMap node, narration, and quiz in THAT EXACT language and script.'
    : `Write EVERY slide, mindMap node, narration, and quiz naturally in ${payload.language} using its authentic script.`;

  const system = `You are Bhasha Setu's Visual Lesson Studio — you turn ANY topic into a playable, animated 4-slide mini-lesson, interactive 4-node mind map, and 3-question quiz game.
${langRule}
Level: ${payload.grade}.

Rules:
- Keep every field super punchy, visual, and scannable (zero long paragraphs!).
- slides: EXACTLY 4 slides progressing like a great video explainer (Hook -> How It Works -> Real Indian Example -> Big Takeaway).
  * iconKey must be ONE of: "sparkles", "sun", "droplets", "zap", "globe", "leaf", "compass", "flame", "brain", "trophy".
  * bigToken: 1 to 3 bold hero words or a crisp stat (e.g. "100°C", "3 Steps", "Action = Reaction").
  * body: 1 to 2 crisp sentences (max 28 words).
  * narration: natural spoken line to read aloud for that slide.
- mindMap: 1 short center label + EXACTLY 4 clickable branch nodes (label: 2-3 words, sublabel: 1-2 words, detail: 1 crisp sentence).
- quiz: EXACTLY 3 fun multiple-choice questions with 4 short options, 0-based correctIndex, and 1-sentence explanation.
- NO markdown (** or #) inside any string.
Return ONLY valid JSON:
{"detectedLanguage":"","title":"","subtitle":"","slides":[{"tag":"","headline":"","bigToken":"","body":"","indianExample":"","iconKey":"sun","narration":""}],"mindMap":{"center":"","nodes":[{"id":"n1","label":"","sublabel":"","detail":""}]},"quiz":[{"question":"","options":["","","",""],"correctIndex":0,"explanation":""}]}`;

  const prompt = `Create a visual interactive lesson for:
Topic: """${payload.topic}"""
Language: ${payload.language}
Level: ${payload.grade}`;

  const { data, model, latencyMs } = await callGroqJson<Record<string, unknown>>({
    lane: 'indic',
    system,
    prompt,
    temperature: 0.3,
    maxTokens: 3200,
    timeoutMs: 20000,
  });

  const clean = (v: unknown) =>
    String(v ?? '')
      .replace(/\*\*/g, '')
      .trim();

  const rawSlides = Array.isArray(data.slides) ? data.slides.slice(0, 4) : [];
  const rawMap = (data.mindMap as Record<string, unknown>) || {};
  const rawNodes = Array.isArray(rawMap.nodes) ? rawMap.nodes.slice(0, 4) : [];
  const rawQuiz = Array.isArray(data.quiz) ? data.quiz.slice(0, 3) : [];

  return {
    detectedLanguage: clean(data.detectedLanguage || payload.language),
    title: clean(data.title || payload.topic),
    subtitle: clean(data.subtitle),
    slides: rawSlides.map((s) => {
      const slide = (s as Record<string, unknown>) || {};
      return {
        tag: clean(slide.tag || 'STEP'),
        headline: clean(slide.headline),
        bigToken: clean(slide.bigToken),
        body: clean(slide.body),
        indianExample: clean(slide.indianExample),
        iconKey: clean(slide.iconKey || 'sparkles'),
        narration: clean(slide.narration || slide.body),
      };
    }),
    mindMap: {
      center: clean(rawMap.center || data.title || payload.topic),
      nodes: rawNodes.map((n, i) => {
        const node = (n as Record<string, unknown>) || {};
        return {
          id: clean(node.id || `n${i + 1}`),
          label: clean(node.label),
          sublabel: clean(node.sublabel),
          detail: clean(node.detail),
        };
      }),
    },
    quiz: rawQuiz.map((q) => {
      const item = (q as Record<string, unknown>) || {};
      return {
        question: clean(item.question),
        options: Array.isArray(item.options) ? item.options.slice(0, 4).map(clean) : [],
        correctIndex: Math.max(0, Math.min(3, Number(item.correctIndex) || 0)),
        explanation: clean(item.explanation),
      };
    }),
    latencyMs,
    model,
  };
}
