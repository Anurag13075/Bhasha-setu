import React from 'react';
import {
  ArrowRight,
  BookMarked,
  BookOpen,
  FileText,
  GraduationCap,
  Info,
  Mic,
  Share2,
} from 'lucide-react';
import { APP_IMAGES } from '../data/assets';
import { ALL_APP_LANGUAGES, getLanguageMeta } from '../data/i18n';
import type {
  AppRoute,
  PrimaryLanguage,
  SavedLesson,
  ShareCardData,
  UserProfile,
} from '../types';
import { ResilientImage } from './ResilientImage';

interface TeacherDashboardProps {
  profile: UserProfile;
  savedLessons: SavedLesson[];
  classroomTurnsCount: number;
  correctionsCount: number;
  onNavigate: (route: AppRoute) => void;
  onUpdateLanguage: (lang: PrimaryLanguage) => void;
  onShareCard: (card: ShareCardData) => void;
  onOpenLesson: (lesson: SavedLesson) => void;
}

const DEMO_COHORT_EXAMPLE = [
  { language: 'Ho', students: 14, regionNote: 'West Singhbhum sample' },
  { language: 'Mundari', students: 9, regionNote: 'Khunti / Ranchi sample' },
  { language: 'Santhali', students: 7, regionNote: 'Dumka sample' },
  { language: 'Hindi', students: 6, regionNote: 'Home-language Hindi' },
];

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  profile,
  savedLessons,
  classroomTurnsCount,
  correctionsCount,
  onNavigate,
  onUpdateLanguage,
  onShareCard,
  onOpenLesson,
}) => {
  const userCreatedLessons = savedLessons.filter((l) => !l.isDemoStarter);
  const recentLessons = savedLessons.slice(0, 4);

  return (
    <div className="space-y-8">
      {/* Welcome & Primary Classroom Launch */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-8 rounded-2xl border border-[#DCE3DD] bg-white p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className="text-sm font-medium text-[#B85D3B]">
              Teacher Workspace · {profile.grade}
              {profile.schoolOrVillage ? ` · ${profile.schoolOrVillage}` : ''}
            </p>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-[#202923]">
              {getLanguageMeta(profile.uiLanguage).greeting}, {profile.name}
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-[#526057] max-w-2xl leading-relaxed">
              Teach comfortably in Hindi while bridging lessons for your{' '}
              <strong className="text-[#202923]">{profile.preferredLanguage}</strong>-speaking
              students. Start a turn-by-turn classroom session or prepare printable bilingual
              materials below.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('classroom')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#174D38] px-5 py-3 text-sm font-medium text-[#FAF9F6] hover:bg-[#113B2A] transition-colors min-h-[48px] whitespace-nowrap"
            >
              <Mic className="w-4 h-4" aria-hidden="true" />
              <span>Start Live Classroom</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('generator')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-4 py-3 text-sm font-medium text-[#202923] hover:bg-[#E8F0E9] transition-colors min-h-[48px] whitespace-nowrap"
            >
              <FileText className="w-4 h-4 text-[#174D38]" aria-hidden="true" />
              <span>Create Bilingual Worksheet</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('tutor')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-4 py-3 text-sm font-medium text-[#202923] hover:bg-[#E8F0E9] transition-colors min-h-[48px] whitespace-nowrap"
            >
              <GraduationCap className="w-4 h-4 text-[#174D38]" aria-hidden="true" />
              <span>Ask AI Tutor</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-4 overflow-hidden rounded-2xl border border-[#DCE3DD] bg-[#E8F0E9]">
          <ResilientImage
            src={APP_IMAGES.teacherWorkspace}
            alt="Rural teacher workspace illustration with chalkboard"
            fallbackTitle="Teacher Workspace"
            className="h-full w-full object-cover min-h-[200px]"
          />
        </div>
      </section>

      {/* Real Device Activity Metrics */}
      <section aria-label="Your saved workspace records">
        <div className="flex items-center justify-between gap-4 mb-3">
          <h2 className="font-display text-lg font-semibold text-[#202923]">
            Your Device Activity
          </h2>
          <span className="text-xs text-[#526057]">Stored locally on this device</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-xl border border-[#DCE3DD] bg-white p-5">
            <p className="text-xs font-medium text-[#526057]">Saved Lessons &amp; Worksheets</p>
            <p className="mt-2 font-display text-3xl font-semibold text-[#174D38] tabular-nums">
              {savedLessons.length}
            </p>
            <p className="mt-1 text-xs text-[#526057]">
              {userCreatedLessons.length} created by you · {savedLessons.length - userCreatedLessons.length} offline starters
            </p>
          </div>

          <div className="rounded-xl border border-[#DCE3DD] bg-white p-5">
            <p className="text-xs font-medium text-[#526057]">Classroom Translations Logged</p>
            <p className="mt-2 font-display text-3xl font-semibold text-[#174D38] tabular-nums">
              {classroomTurnsCount}
            </p>
            <p className="mt-1 text-xs text-[#526057]">
              Active target bridge: {profile.preferredLanguage}
            </p>
          </div>

          <div className="rounded-xl border border-[#DCE3DD] bg-white p-5">
            <p className="text-xs font-medium text-[#526057]">Dialect Corrections Submitted</p>
            <p className="mt-2 font-display text-3xl font-semibold text-[#174D38] tabular-nums">
              {correctionsCount}
            </p>
            <p className="mt-1 text-xs text-[#526057]">
              Community verification queue in Language Studio
            </p>
          </div>
        </div>
      </section>

      {/* Recent Lessons + Sample Classroom Language Overview */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Recent Lessons */}
        <div className="lg:col-span-7 rounded-2xl border border-[#DCE3DD] bg-white p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#DCE3DD]">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#202923]">
                Recent &amp; Offline Lessons
              </h2>
              <p className="text-xs text-[#526057] mt-0.5">
                Ready for classroom teaching or WhatsApp parent sharing
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('saved')}
              className="text-xs font-semibold text-[#174D38] hover:underline whitespace-nowrap"
            >
              View all ({savedLessons.length})
            </button>
          </div>

          <div className="divide-y divide-[#DCE3DD]">
            {recentLessons.map((lesson) => (
              <div
                key={lesson.id}
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#526057]">
                    <span>{lesson.subject}</span>
                    <span aria-hidden="true">·</span>
                    <span>{lesson.grade}</span>
                    <span aria-hidden="true">·</span>
                    <span className={lesson.isDemoStarter ? 'text-[#B85D3B]' : 'text-[#174D38]'}>
                      {lesson.isDemoStarter ? 'Offline Starter Pack' : 'Your Saved Lesson'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenLesson(lesson)}
                    className="mt-1 text-left font-medium text-[#202923] hover:text-[#174D38] transition-colors block truncate max-w-full"
                  >
                    {lesson.title}
                  </button>
                  <p className="mt-0.5 text-xs text-[#526057] line-clamp-1">
                    {lesson.summaryHindi}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onOpenLesson(lesson)}
                    className="rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#202923] hover:bg-[#E8F0E9] min-h-[38px]"
                  >
                    Open
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onShareCard({
                        topic: lesson.title,
                        hindiText: lesson.summaryHindi,
                        shortExplanation: lesson.summaryBridge,
                        languageLabel: lesson.languagePair,
                        gradeOrSubject: `${lesson.subject} · ${lesson.grade}`,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3DD] bg-white px-3 py-1.5 text-xs font-medium text-[#174D38] hover:bg-[#E8F0E9] min-h-[38px]"
                  >
                    <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right column: Language Settings + Clearly Labeled Sample Demonstration Classroom */}
        <div className="lg:col-span-5 space-y-6">
          {/* Quick Language Target Setting */}
          <div className="rounded-2xl border border-[#DCE3DD] bg-white p-6">
            <h2 className="font-display text-lg font-semibold text-[#202923]">
              Active Classroom Language
            </h2>
            <p className="mt-1 text-xs text-[#526057]">
              Sets your default student bridge language across Live Classroom and Content Generator.
            </p>
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-[240px] overflow-y-auto pr-1">
              {ALL_APP_LANGUAGES.map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => onUpdateLanguage(lang.id)}
                  className={`rounded-xl border px-3 py-2 text-left text-xs transition-colors min-h-[44px] ${
                    profile.preferredLanguage === lang.id
                      ? 'border-[#174D38] bg-[#174D38] text-[#FAF9F6] font-medium'
                      : 'border-[#DCE3DD] bg-[#FAF9F6] text-[#202923] hover:bg-[#E8F0E9]'
                  }`}
                >
                  <span className="block leading-tight font-medium">{lang.native}</span>
                  <span
                    className={`text-[11px] block mt-0.5 ${
                      profile.preferredLanguage === lang.id ? 'text-[#E8F0E9]' : 'text-[#526057]'
                    }`}
                  >
                    {lang.label}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Transparently Labeled Demonstration Classroom Data */}
          <div className="rounded-2xl border border-[#DCE3DD] bg-[#FAF9F6] p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-[#202923]">
                  Example Multilingual Class Profile
                </h2>
                <p className="mt-0.5 text-xs font-medium text-[#B85D3B]">
                  Sample demonstration data · Not real student records
                </p>
              </div>
              <Info className="w-4 h-4 text-[#B85D3B] shrink-0 mt-1" aria-hidden="true" />
            </div>

            <p className="mt-2.5 text-xs text-[#526057] leading-relaxed">
              Illustrates a typical 36-student government primary classroom in Jharkhand where one
              Hindi-medium teacher bridges multiple mother tongues:
            </p>

            <div className="mt-4 space-y-2.5">
              {DEMO_COHORT_EXAMPLE.map((row) => (
                <div key={row.language} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-[#202923]">
                      {row.language}{' '}
                      <span className="font-normal text-[#526057]">· {row.regionNote}</span>
                    </span>
                    <span className="font-mono text-[#174D38] tabular-nums">
                      {row.students} students
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#DCE3DD] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#174D38]"
                      style={{ width: `${Math.round((row.students / 36) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-4 pt-3 border-t border-[#DCE3DD] flex items-center justify-between">
              <button
                type="button"
                onClick={() => onNavigate('language-studio')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#174D38] hover:underline"
              >
                <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Review verified classroom vocabulary</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Action Directory */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('translator')}
          className="text-left rounded-xl border border-[#DCE3DD] bg-white p-5 hover:border-[#174D38] transition-colors"
        >
          <p className="text-xs font-medium text-[#B85D3B]">Quick Utility</p>
          <p className="mt-1 font-display text-lg font-semibold text-[#202923]">
            Translation Studio
          </p>
          <p className="mt-1 text-xs text-[#526057]">
            Translate textbook paragraphs or blackboard notes with phonetic cues.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('language-studio')}
          className="text-left rounded-xl border border-[#DCE3DD] bg-white p-5 hover:border-[#174D38] transition-colors"
        >
          <p className="text-xs font-medium text-[#B85D3B]">Community Lexicon</p>
          <p className="mt-1 font-display text-lg font-semibold text-[#202923]">
            Language Learning Studio
          </p>
          <p className="mt-1 text-xs text-[#526057]">
            Practice everyday greetings and submit local dialect verifications.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('saved')}
          className="text-left rounded-xl border border-[#DCE3DD] bg-white p-5 hover:border-[#174D38] transition-colors"
        >
          <p className="text-xs font-medium text-[#B85D3B]">Offline Access</p>
          <p className="mt-1 font-display text-lg font-semibold text-[#202923] flex items-center gap-2">
            <BookMarked className="w-4 h-4 text-[#174D38]" aria-hidden="true" />
            <span>Offline Lesson Library</span>
          </p>
          <p className="mt-1 text-xs text-[#526057]">
            Access saved worksheets and WhatsApp cards without internet.
          </p>
        </button>
      </section>
    </div>
  );
};
