export type UserRole = 'teacher' | 'student';

export type AppLanguage =
  | 'English'
  | 'Hindi'
  | 'Hinglish'
  | 'Bengali'
  | 'Tamil'
  | 'Telugu'
  | 'Marathi'
  | 'Gujarati'
  | 'Kannada'
  | 'Malayalam'
  | 'Punjabi'
  | 'Odia'
  | 'Assamese'
  | 'Urdu'
  | 'Sanskrit'
  | 'Maithili'
  | 'Bhojpuri'
  | 'Dogri'
  | 'Konkani'
  | 'Nepali'
  | 'Kashmiri'
  | 'Sindhi'
  | 'Bodo'
  | 'Manipuri'
  | 'Nagpuri'
  | 'Chhattisgarhi'
  | 'Rajasthani'
  | 'Haryanavi'
  | 'Tulu'
  | 'Ho'
  | 'Mundari'
  | 'Santhali';

export type LanguageName = AppLanguage;
export type PrimaryLanguage = AppLanguage;

export type AppRoute =
  | 'landing'
  | 'onboarding'
  | 'home'
  | 'visual-lesson'
  | 'prism'
  | 'tutor'
  | 'classroom'
  | 'translator'
  | 'generator'
  | 'language-studio'
  | 'saved'
  | 'settings';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  preferredLanguage: AppLanguage;
  grade: string;
  schoolOrVillage: string;
  createdAt: string;
}

export interface UserProfile {
  name: string;
  role: UserRole;
  preferredLanguage: AppLanguage;
  uiLanguage: AppLanguage;
  grade: string;
  schoolOrVillage: string;
  speechRate: number;
  onboardingComplete: boolean;
}

export interface KeyTermBridge {
  source: string;
  target: string;
  meaning: string;
}

export interface TranslationResult {
  translatedText: string;
  phoneticGuide: string;
  simpleHindiBridge: string;
  confidence: 'high' | 'medium' | 'low' | string;
  linguisticWarning: string;
  keyTerms: KeyTermBridge[];
  latencyMs: number;
  model?: string;
}

export interface ClassroomTurn {
  id: string;
  speaker: 'teacher' | 'student';
  sourceLang: LanguageName;
  targetLang: LanguageName;
  originalText: string;
  result: TranslationResult;
  timestamp: string;
}

export interface TutorStep {
  stepTitle: string;
  explanationEn: string;
  explanationHi: string;
}

export interface TutorGlossaryItem {
  concept: string;
  hindi: string;
  motherTongue: string;
  needsVerification: boolean;
}

export interface TutorStructuredReply {
  detectedLanguage?: string;
  title: string;
  simpleAnswerHindi: string;
  simpleAnswerEnglish: string;
  motherTongueBridge: string;
  steps: TutorStep[];
  indianExample: string;
  glossary: TutorGlossaryItem[];
  followUpQuestions: string[];
  whatsappTakeaway: string;
  verificationNote: string;
  latencyMs?: number;
  model?: string;
}

export interface ConceptPrismBridgeStep {
  motherTongueTerm: string;
  phonetic: string;
  linkTermHi: string;
  academicTermEn: string;
  note: string;
  needsVerification: boolean;
}

export interface ConceptPrismResult {
  detectedLanguage: string;
  conceptTitle: string;
  literalMachineTranslation: string;
  whyLiteralFails: string;
  classroomBridge: string;
  phoneticGuide: string;
  culturalAnalogy: {
    region: string;
    title: string;
    story: string;
    connection: string;
  };
  registers: {
    homeVoice: string;
    classroomVoice: string;
    examVoice: string;
  };
  bridgeSteps: ConceptPrismBridgeStep[];
  misconceptionTrap: {
    wrongIdea: string;
    correction: string;
  };
  oralCheckQuestion: {
    question: string;
    expectedAnswer: string;
  };
  confidence: 'high' | 'medium' | 'low' | string;
  linguisticWarning: string;
  latencyMs?: number;
  model?: string;
}

export interface VisualLessonSlide {
  tag: string;
  headline: string;
  bigToken: string;
  body: string;
  indianExample: string;
  iconKey: string;
  narration: string;
}

export interface VisualLessonMapNode {
  id: string;
  label: string;
  sublabel: string;
  detail: string;
}

export interface VisualLessonQuizItem {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface VisualLessonResult {
  detectedLanguage: string;
  title: string;
  subtitle: string;
  slides: VisualLessonSlide[];
  mindMap: {
    center: string;
    nodes: VisualLessonMapNode[];
  };
  quiz: VisualLessonQuizItem[];
  latencyMs?: number;
  model?: string;
}

export interface TutorMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  structured?: TutorStructuredReply;
  language?: AppLanguage;
  timestamp: string;
}

export interface ContentSection {
  heading: string;
  teachingText: string;
  studentBridgeText: string;
  activityPrompt: string;
}

export interface FlashcardItem {
  front: string;
  back: string;
  pronunciation: string;
  example: string;
}

export interface QuizQuestionItem {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface GeneratedContentResult {
  title: string;
  subtitle: string;
  learningObjective: string;
  sections: ContentSection[];
  flashcards: FlashcardItem[];
  quizQuestions: QuizQuestionItem[];
  teacherTips: string[];
  whatsappSummary: string;
  verificationDisclaimer: string;
  latencyMs?: number;
}

export interface SavedLesson {
  id: string;
  title: string;
  type: 'tutor-lesson' | 'generated-content' | 'classroom-note' | 'starter-offline';
  subject: string;
  grade: string;
  languagePair: string;
  summaryHindi: string;
  summaryBridge: string;
  bodyText: string;
  createdAt: string;
  isDemoStarter?: boolean;
  structuredContent?: GeneratedContentResult;
  structuredTutor?: TutorStructuredReply;
}

export interface VocabTranslationCell {
  script: string;
  phonetic: string;
  verified: boolean;
  sourceNote: string;
}

export interface VocabEntry {
  id: string;
  category: 'Greetings' | 'Classroom' | 'Nature & Science' | 'Family & Village' | 'Numbers';
  english: string;
  hindi: VocabTranslationCell;
  ho: VocabTranslationCell;
  mundari: VocabTranslationCell;
  santhali: VocabTranslationCell;
  classroomExample: string;
}

export interface CommunityCorrection {
  id: string;
  vocabId: string;
  englishTerm: string;
  language: AppLanguage;
  suggestedText: string;
  phonetic: string;
  dialectRegion: string;
  contributorName: string;
  submittedAt: string;
}

export interface ShareCardData {
  topic: string;
  shortExplanation: string;
  hindiText?: string;
  languageLabel: string;
  gradeOrSubject?: string;
  keyWords?: string[];
  imageUrl?: string;
}
