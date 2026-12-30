import { useEffect, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import { AITutor } from './components/AITutor';
import { AppShell } from './components/AppShell';
import { AuthModal } from './components/AuthModal';
import { ConceptPrism } from './components/ConceptPrism';
import { ContentGenerator } from './components/ContentGenerator';
import { LandingPage } from './components/LandingPage';
import { LanguageStudio } from './components/LanguageStudio';
import { LiveClassroom } from './components/LiveClassroom';
import { LiveVoiceTutor } from './components/LiveVoiceTutor';
import { OnboardingFlow } from './components/OnboardingFlow';
import { SavedLessons } from './components/SavedLessons';
import { SettingsView } from './components/SettingsView';
import { StudentDashboard } from './components/StudentDashboard';
import { TeacherDashboard } from './components/TeacherDashboard';
import { TranslationStudio } from './components/TranslationStudio';
import { VisualLessonStudio } from './components/VisualLessonStudio';
import { WhatsAppShareModal } from './components/WhatsAppShareModal';
import { STARTER_OFFLINE_LESSONS } from './data/languages';
import { updateAccountProfile } from './services/api';
import type {
  AppLanguage,
  AppRoute,
  AuthUser,
  ClassroomTurn,
  CommunityCorrection,
  SavedLesson,
  ShareCardData,
  TutorMessage,
  UserProfile,
} from './types';

const STORAGE_KEYS = {
  profile: 'bhasha_setu_profile_v2',
  lessons: 'bhasha_setu_lessons_v1',
  turns: 'bhasha_setu_classroom_turns_v1',
  tutor: 'bhasha_setu_tutor_messages_v1',
  corrections: 'bhasha_setu_corrections_v1',
  quizBest: 'bhasha_setu_quiz_best_v1',
};

const DEFAULT_PROFILE: UserProfile = {
  name: 'Learner',
  role: 'student',
  preferredLanguage: 'Hindi',
  uiLanguage: 'English',
  grade: 'Class 3',
  schoolOrVillage: 'Jharkhand Primary School',
  speechRate: 0.94,
  onboardingComplete: false,
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [profile, setProfile] = useState<UserProfile>(() => {
    const stored = readStorage<Partial<UserProfile>>(STORAGE_KEYS.profile, DEFAULT_PROFILE);
    return {
      ...DEFAULT_PROFILE,
      ...stored,
      uiLanguage: stored.uiLanguage || 'English',
      preferredLanguage: stored.preferredLanguage || 'Hindi',
    };
  });

  // In-memory auth session only (Bearer token never persisted to localStorage/sessionStorage)
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');

  const [savedLessons, setSavedLessons] = useState<SavedLesson[]>(() =>
    readStorage<SavedLesson[]>(STORAGE_KEYS.lessons, STARTER_OFFLINE_LESSONS)
  );
  const [classroomTurns, setClassroomTurns] = useState<ClassroomTurn[]>(() =>
    readStorage<ClassroomTurn[]>(STORAGE_KEYS.turns, [])
  );
  const [tutorMessages, setTutorMessages] = useState<TutorMessage[]>(() =>
    readStorage<TutorMessage[]>(STORAGE_KEYS.tutor, [])
  );
  const [corrections, setCorrections] = useState<CommunityCorrection[]>(() =>
    readStorage<CommunityCorrection[]>(STORAGE_KEYS.corrections, [])
  );
  const [quizBestScore, setQuizBestScore] = useState<number>(() =>
    readStorage<number>(STORAGE_KEYS.quizBest, 0)
  );

  const [activeRoute, setActiveRoute] = useState<AppRoute>('landing');
  const [voiceModeOpen, setVoiceModeOpen] = useState(false);
  const [shareCard, setShareCard] = useState<ShareCardData | null>(null);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [pendingTutorQuestion, setPendingTutorQuestion] = useState<string | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
    } catch {
      // Ignore quota errors
    }
  }, [profile]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.lessons, JSON.stringify(savedLessons));
    } catch {
      // Ignore quota errors
    }
  }, [savedLessons]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.turns, JSON.stringify(classroomTurns));
    } catch {
      // Ignore quota errors
    }
  }, [classroomTurns]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.tutor, JSON.stringify(tutorMessages));
    } catch {
      // Ignore quota errors
    }
  }, [tutorMessages]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.corrections, JSON.stringify(corrections));
    } catch {
      // Ignore quota errors
    }
  }, [corrections]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.quizBest, JSON.stringify(quizBestScore));
    } catch {
      // Ignore quota errors
    }
  }, [quizBestScore]);

  const handleNavigate = (route: AppRoute) => {
    setActiveRoute(route);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleChangeUiLanguage = (lang: AppLanguage) => {
    setProfile((prev) => ({
      ...prev,
      uiLanguage: lang,
      preferredLanguage: lang,
    }));
    if (authToken) {
      updateAccountProfile(authToken, { preferredLanguage: lang }).catch(() => {});
    }
  };

  const handleOpenAuth = (mode: 'login' | 'signup') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const handleAuthSuccess = (user: AuthUser, token: string) => {
    setAuthUser(user);
    setAuthToken(token);
    setProfile((prev) => ({
      ...prev,
      name: user.name,
      role: user.role,
      preferredLanguage: user.preferredLanguage,
      uiLanguage: user.preferredLanguage,
      grade: user.grade || prev.grade,
      schoolOrVillage: user.schoolOrVillage || prev.schoolOrVillage,
      onboardingComplete: true,
    }));
    if (activeRoute === 'landing' || activeRoute === 'onboarding') {
      handleNavigate('tutor');
    }
  };

  const handleSignOut = () => {
    setAuthUser(null);
    setAuthToken(null);
  };

  const handleUpdateProfile = (nextProfile: UserProfile) => {
    setProfile(nextProfile);
    if (authToken) {
      updateAccountProfile(authToken, {
        name: nextProfile.name,
        role: nextProfile.role,
        preferredLanguage: nextProfile.preferredLanguage,
        grade: nextProfile.grade,
        schoolOrVillage: nextProfile.schoolOrVillage,
      })
        .then((res) => setAuthUser(res.user))
        .catch(() => {});
    }
  };

  const handleStartOnboarding = (lang?: AppLanguage) => {
    if (lang) {
      setProfile((prev) => ({ ...prev, preferredLanguage: lang, uiLanguage: lang }));
    }
    handleNavigate('onboarding');
  };

  const handleCompleteOnboarding = (nextProfile: UserProfile) => {
    handleUpdateProfile(nextProfile);
    handleNavigate('tutor');
  };

  const handleSaveLesson = (lesson: SavedLesson) => {
    setSavedLessons((prev) => [lesson, ...prev.filter((item) => item.id !== lesson.id)]);
  };

  const handleDeleteLesson = (id: string) => {
    setSavedLessons((prev) => prev.filter((item) => item.id !== id));
    if (selectedLessonId === id) {
      setSelectedLessonId(null);
    }
  };

  const handleOpenLesson = (lesson: SavedLesson) => {
    setSelectedLessonId(lesson.id);
    handleNavigate('saved');
  };

  const handleAskTutorQuestion = (question: string) => {
    setPendingTutorQuestion(question);
    handleNavigate('tutor');
  };

  const handleResetWorkspace = () => {
    setProfile(DEFAULT_PROFILE);
    setAuthUser(null);
    setAuthToken(null);
    setSavedLessons(STARTER_OFFLINE_LESSONS);
    setClassroomTurns([]);
    setTutorMessages([]);
    setCorrections([]);
    setQuizBestScore(0);
    setSelectedLessonId(null);
    handleNavigate('landing');
  };

  const overlays = (
    <>
      <AnimatePresence>
        {voiceModeOpen && (
          <LiveVoiceTutor
            profile={profile}
            initialLanguage={profile.preferredLanguage}
            onClose={() => setVoiceModeOpen(false)}
            onSaveLesson={handleSaveLesson}
            onShareCard={setShareCard}
          />
        )}
      </AnimatePresence>

      <AuthModal
        open={authModalOpen}
        initialMode={authModalMode}
        uiLanguage={profile.uiLanguage}
        onClose={() => setAuthModalOpen(false)}
        onAuthSuccess={handleAuthSuccess}
      />

      <WhatsAppShareModal card={shareCard} onClose={() => setShareCard(null)} />
    </>
  );

  if (activeRoute === 'landing') {
    return (
      <>
        <LandingPage
          uiLanguage={profile.uiLanguage}
          authUser={authUser}
          onChangeUiLanguage={handleChangeUiLanguage}
          onGetStarted={handleStartOnboarding}
          onJumpToRoute={handleNavigate}
          onOpenVoiceMode={() => setVoiceModeOpen(true)}
          onOpenAuth={handleOpenAuth}
        />
        {overlays}
      </>
    );
  }

  if (activeRoute === 'onboarding') {
    return (
      <>
        <OnboardingFlow
          initialProfile={profile}
          onComplete={handleCompleteOnboarding}
          onBackToLanding={() => handleNavigate('landing')}
        />
        {overlays}
      </>
    );
  }

  return (
    <>
      <AppShell
        activeRoute={activeRoute}
        onNavigate={handleNavigate}
        onOpenVoiceMode={() => setVoiceModeOpen(true)}
        onOpenAuth={handleOpenAuth}
        onSignOut={handleSignOut}
        onChangeUiLanguage={handleChangeUiLanguage}
        authUser={authUser}
        profile={profile}
        savedCount={savedLessons.length}
      >
        {activeRoute === 'home' &&
          (profile.role === 'teacher' ? (
            <TeacherDashboard
              profile={profile}
              savedLessons={savedLessons}
              classroomTurnsCount={classroomTurns.length}
              correctionsCount={corrections.length}
              onNavigate={handleNavigate}
              onUpdateLanguage={(lang) => handleChangeUiLanguage(lang)}
              onShareCard={setShareCard}
              onOpenLesson={handleOpenLesson}
            />
          ) : (
            <StudentDashboard
              profile={profile}
              savedLessons={savedLessons}
              quizBestScore={quizBestScore}
              onSaveQuizScore={setQuizBestScore}
              onNavigate={handleNavigate}
              onAskTutorQuestion={handleAskTutorQuestion}
              onOpenLesson={handleOpenLesson}
              onShareCard={setShareCard}
            />
          ))}

        {activeRoute === 'visual-lesson' && (
          <VisualLessonStudio
            profile={profile}
            onSaveLesson={handleSaveLesson}
            onShareCard={setShareCard}
          />
        )}

        {activeRoute === 'prism' && (
          <ConceptPrism
            profile={profile}
            onSaveLesson={handleSaveLesson}
            onShareCard={setShareCard}
          />
        )}

        {activeRoute === 'classroom' && (
          <LiveClassroom
            profile={profile}
            turns={classroomTurns}
            onAddTurn={(turn) => setClassroomTurns((prev) => [turn, ...prev])}
            onClearTurns={() => setClassroomTurns([])}
            onSaveLesson={handleSaveLesson}
            onShareCard={setShareCard}
          />
        )}

        {activeRoute === 'translator' && (
          <TranslationStudio
            profile={profile}
            onSaveLesson={handleSaveLesson}
            onShareCard={setShareCard}
          />
        )}

        {activeRoute === 'tutor' && (
          <AITutor
            profile={profile}
            messages={tutorMessages}
            pendingQuestion={pendingTutorQuestion}
            onConsumePendingQuestion={() => setPendingTutorQuestion(null)}
            onAddMessages={(u, a) => setTutorMessages((prev) => [...prev, u, a])}
            onClearChat={() => setTutorMessages([])}
            onSaveLesson={handleSaveLesson}
            onShareCard={setShareCard}
            onOpenVoiceMode={() => setVoiceModeOpen(true)}
            onOpenPrism={() => handleNavigate('prism')}
          />
        )}

        {activeRoute === 'generator' && (
          <ContentGenerator
            profile={profile}
            onSaveLesson={handleSaveLesson}
            onShareCard={setShareCard}
          />
        )}

        {activeRoute === 'language-studio' && (
          <LanguageStudio
            profile={profile}
            corrections={corrections}
            onAddCorrection={(c) => setCorrections((prev) => [c, ...prev])}
            onShareCard={setShareCard}
          />
        )}

        {activeRoute === 'saved' && (
          <SavedLessons
            profile={profile}
            lessons={savedLessons}
            activeLessonId={selectedLessonId}
            onSelectLesson={(l) => setSelectedLessonId(l?.id ?? null)}
            onDeleteLesson={handleDeleteLesson}
            onShareCard={setShareCard}
          />
        )}

        {activeRoute === 'settings' && (
          <SettingsView
            profile={profile}
            authUser={authUser}
            savedLessons={savedLessons}
            corrections={corrections}
            onUpdateProfile={handleUpdateProfile}
            onOpenAuth={handleOpenAuth}
            onSignOut={handleSignOut}
            onResetWorkspace={handleResetWorkspace}
            onRestartOnboarding={() => handleNavigate('onboarding')}
          />
        )}
      </AppShell>

      {overlays}
    </>
  );
}
