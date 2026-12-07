export type UserRole = 'teacher' | 'student';

export type AppLanguage =
  | 'English'
  | 'Hindi'
  | 'Bengali'
  | 'Tamil'
  | 'Telugu'
  | 'Marathi'
  | 'Gujarati'
  | 'Kannada'
  | 'Malayalam'
  | 'Punjabi'
  | 'Odia'
  | 'Urdu'
  | 'Ho'
  | 'Mundari'
  | 'Santhali';

export type LanguageName = AppLanguage;
export type PrimaryLanguage = AppLanguage;

export type AppRoute =
  | 'landing'
  | 'onboarding'
  | 'home'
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
