import type {
  AppLanguage,
  AuthUser,
  ConceptPrismResult,
  GeneratedContentResult,
  LanguageName,
  TranslationResult,
  TutorStructuredReply,
  VisualLessonResult,
} from '../types';

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    if (!res.ok) {
      throw new Error(
        `API endpoint returned status ${res.status}. Make sure the server API routes and GROQ_API_KEY (or GROK_API_KEY) are deployed.`
      );
    }
    throw new Error('Server returned an unexpected non-JSON response.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const message =
      typeof (data as { error?: string }).error === 'string'
        ? (data as { error: string }).error
        : `Request failed with status ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

export async function checkApiHealth(): Promise<{
  status: string;
  groqConfigured: boolean;
  runtime?: string;
  models?: { fast: string; indic: string; transcribe: string; tts: string };
  supportedLanguages?: number;
}> {
  const res = await fetch('/api/health');
  return parseJsonResponse(res);
}

export async function requestVisualLesson(params: {
  topic: string;
  language: string;
  grade: string;
}): Promise<VisualLessonResult> {
  const res = await fetch('/api/visual-lesson', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonResponse<VisualLessonResult>(res);
}

export async function requestConceptPrism(params: {
  input: string;
  targetLanguage: string;
  regionContext: string;
  grade: string;
}): Promise<ConceptPrismResult> {
  const res = await fetch('/api/concept-prism', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonResponse<ConceptPrismResult>(res);
}

export async function requestSpeechAudio(params: {
  text: string;
  voiceName?: string;
  speed?: number;
}): Promise<{
  audioBase64: string | null;
  mimeType: string;
  speechLocale?: string;
  ttsUnavailable?: boolean;
}> {
  const res = await fetch('/api/speech', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonResponse(res);
}

export async function signupAccount(params: {
  email: string;
  password: string;
  name?: string;
  role?: 'teacher' | 'student';
  preferredLanguage?: AppLanguage;
  grade?: string;
}): Promise<{ user: AuthUser; token: string }> {
  const res = await fetch('/api/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonResponse<{ user: AuthUser; token: string }>(res);
}

export async function loginAccount(params: {
  email: string;
  password: string;
}): Promise<{ user: AuthUser; token: string }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonResponse<{ user: AuthUser; token: string }>(res);
}

export async function fetchCurrentUser(token: string): Promise<{ user: AuthUser }> {
  const res = await fetch('/api/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJsonResponse<{ user: AuthUser }>(res);
}

export async function updateAccountProfile(
  token: string,
  updates: Partial<{
    name: string;
    role: 'teacher' | 'student';
    preferredLanguage: AppLanguage;
    grade: string;
    schoolOrVillage: string;
  }>
): Promise<{ user: AuthUser }> {
  const res = await fetch('/api/auth/profile', {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(updates),
  });
  return parseJsonResponse<{ user: AuthUser }>(res);
}

export async function requestTranslation(params: {
  text: string;
  sourceLang: LanguageName;
  targetLang: LanguageName;
  context?: string;
}): Promise<TranslationResult> {
  const res = await fetch('/api/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonResponse<TranslationResult>(res);
}

export async function requestTutorReply(params: {
  question: string;
  history: Array<{ role: 'user' | 'assistant'; text: string }>;
  studentLanguage: AppLanguage;
  grade: string;
}): Promise<TutorStructuredReply> {
  const res = await fetch('/api/tutor', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonResponse<TutorStructuredReply>(res);
}

export async function requestGeneratedContent(params: {
  contentType: string;
  subject: string;
  grade: string;
  topic: string;
  teachingLanguage: LanguageName;
  studentLanguage: AppLanguage;
}): Promise<GeneratedContentResult> {
  const res = await fetch('/api/generate-content', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  });
  return parseJsonResponse<GeneratedContentResult>(res);
}
