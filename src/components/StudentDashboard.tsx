import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  Mic,
  RotateCcw,
  Share2,
  Volume2,
  XCircle,
} from 'lucide-react';
import { APP_IMAGES } from '../data/assets';
import { getLanguageMeta } from '../data/i18n';
import {
  STUDENT_QUIZ_BANK,
  SUGGESTED_TUTOR_QUESTIONS,
  VERIFIED_VOCABULARY,
} from '../data/languages';
import { useBrowserSpeech } from '../hooks/useSpeech';
import type { AppRoute, SavedLesson, ShareCardData, UserProfile } from '../types';
import { ResilientImage } from './ResilientImage';

interface StudentDashboardProps {
  profile: UserProfile;
  savedLessons: SavedLesson[];
  quizBestScore: number;
  onSaveQuizScore: (score: number) => void;
  onNavigate: (route: AppRoute) => void;
  onAskTutorQuestion: (question: string) => void;
  onOpenLesson: (lesson: SavedLesson) => void;
  onShareCard: (card: ShareCardData) => void;
}

export const StudentDashboard: React.FC<StudentDashboardProps> = ({
  profile,
  savedLessons,
  quizBestScore,
  onSaveQuizScore,
  onNavigate,
  onAskTutorQuestion,
  onOpenLesson,
  onShareCard,
}) => {
  const { speakText, hasTTS } = useBrowserSpeech(profile.speechRate);

  // Interactive Quiz State
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [quizDone, setQuizDone] = useState(false);

  const currentQuestion = STUDENT_QUIZ_BANK[quizIndex];
  const continueLesson = savedLessons[0];
  const audioSampleWords = VERIFIED_VOCABULARY.slice(0, 4);

  const handleSelectOption = (optionIdx: number) => {
    if (selectedOption !== null) return;
    setSelectedOption(optionIdx);
    if (optionIdx === currentQuestion.correctIndex) {
      const nextScore = score + 1;
      setScore(nextScore);
      if (nextScore > quizBestScore) {
        onSaveQuizScore(nextScore);
      }
    }
  };

  const handleNextQuestion = () => {
    if (quizIndex + 1 < STUDENT_QUIZ_BANK.length) {
      setQuizIndex((prev) => prev + 1);
      setSelectedOption(null);
    } else {
      setQuizDone(true);
    }
  };

  const handleResetQuiz = () => {
    setQuizIndex(0);
    setSelectedOption(null);
    setScore(0);
    setQuizDone(false);
  };

  const getWordForProfile = (entry: (typeof VERIFIED_VOCABULARY)[number]) => {
    if (profile.preferredLanguage === 'Ho') return entry.ho;
    if (profile.preferredLanguage === 'Mundari') return entry.mundari;
    if (profile.preferredLanguage === 'Santhali') return entry.santhali;
    return entry.hindi;
  };

  return (
    <div className="space-y-8">
      {/* Illustrated Student Welcome Banner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 rounded-2xl border border-[#DCE3DD] bg-white p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <p className="text-sm font-medium text-[#B85D3B]">
              Student Learning Desk · {profile.grade} · {profile.preferredLanguage}
            </p>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-[#202923]">
              {getLanguageMeta(profile.uiLanguage).greeting}, {profile.name}!
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-[#526057] leading-relaxed">
              Explore science, math, and stories with clear explanations in Hindi and{' '}
              <strong className="text-[#202923]">{profile.preferredLanguage}</strong> bridge words.
              Everything you save stays ready on your device for home revision.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('tutor')}
              className="inline-flex items-center gap-2 rounded-lg bg-[#174D38] px-5 py-3 text-sm font-medium text-[#FAF9F6] hover:bg-[#113B2A] transition-colors min-h-[48px]"
            >
              <GraduationCap className="w-4 h-4" aria-hidden="true" />
              <span>Ask AI Tutor a Question</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('classroom')}
              className="inline-flex items-center gap-2 rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-4 py-3 text-sm font-medium text-[#202923] hover:bg-[#E8F0E9] transition-colors min-h-[48px]"
            >
              <Mic className="w-4 h-4 text-[#174D38]" aria-hidden="true" />
              <span>Ask Teacher in Classroom</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 overflow-hidden rounded-2xl border border-[#DCE3DD] bg-[#E8F0E9]">
          <ResilientImage
            src={APP_IMAGES.studentLearning}
            alt="Two Jharkhand students reading an illustrated science book about plants and rain"
            fallbackTitle="Student Learning"
            className="h-full w-full object-cover min-h-[220px]"
          />
        </div>
      </section>

      {/* Progress & Continue Learning Strip */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {continueLesson && (
          <div className="lg:col-span-7 rounded-2xl border border-[#DCE3DD] bg-[#E8F0E9]/55 p-6 flex flex-col justify-between">
            <div>
              <p className="text-xs font-medium text-[#174D38]">
                Continue Learning · {continueLesson.subject} · {continueLesson.grade}
              </p>
              <h2 className="mt-2 font-display text-2xl font-semibold text-[#202923]">
                {continueLesson.title}
              </h2>
              <p className="mt-2 text-sm text-[#202923] leading-relaxed">
                {continueLesson.summaryHindi}
              </p>
              <p className="mt-1.5 text-xs text-[#526057]">{continueLesson.summaryBridge}</p>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenLesson(continueLesson)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#174D38] px-4 py-2.5 text-sm font-medium text-[#FAF9F6] hover:bg-[#113B2A] min-h-[44px]"
              >
                <span>Open Lesson</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onShareCard({
                    topic: continueLesson.title,
                    hindiText: continueLesson.summaryHindi,
                    shortExplanation: continueLesson.summaryBridge,
                    languageLabel: continueLesson.languagePair,
                    gradeOrSubject: `${continueLesson.subject} · ${continueLesson.grade}`,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3DD] bg-white px-4 py-2.5 text-sm font-medium text-[#202923] hover:bg-[#FAF9F6] min-h-[44px]"
              >
                <Share2 className="w-4 h-4 text-[#174D38]" aria-hidden="true" />
                <span>Share with Family</span>
              </button>
            </div>
          </div>
        )}

        {/* Real Progress Summary */}
        <div className="lg:col-span-5 rounded-2xl border border-[#DCE3DD] bg-white p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#202923]">
              Your Learning Progress
            </h2>
            <p className="mt-1 text-xs text-[#526057]">
              Tracked directly from your saved lessons and completed practice quizzes
            </p>

            <div className="mt-5 grid grid-cols-2 gap-4">
              <div className="rounded-xl bg-[#FAF9F6] border border-[#DCE3DD] p-4">
                <p className="text-xs text-[#526057]">Offline Lessons</p>
                <p className="mt-1 font-display text-2xl font-semibold text-[#174D38] tabular-nums">
                  {savedLessons.length}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF9F6] border border-[#DCE3DD] p-4">
                <p className="text-xs text-[#526057]">Best Quiz Score</p>
                <p className="mt-1 font-display text-2xl font-semibold text-[#174D38] tabular-nums">
                  {quizBestScore}/{STUDENT_QUIZ_BANK.length}
                </p>
              </div>
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-[#DCE3DD]">
            <p className="text-xs font-medium text-[#526057] mb-2">Quick curiosity prompts:</p>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_TUTOR_QUESTIONS.slice(0, 3).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onAskTutorQuestion(q)}
                  className="rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#174D38] hover:bg-[#E8F0E9] transition-colors min-h-[36px]"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Quiz + Audio Learning */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Interactive Practice Quiz */}
        <div className="lg:col-span-7 rounded-2xl border border-[#DCE3DD] bg-white p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#DCE3DD]">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#202923]">
                Interactive Practice Quiz
              </h2>
              <p className="text-xs text-[#526057] mt-0.5">
                Works completely offline · Bilingual Science, Math &amp; Language questions
              </p>
            </div>
            {!quizDone && (
              <span className="font-mono text-xs text-[#526057] tabular-nums">
                Q {quizIndex + 1} / {STUDENT_QUIZ_BANK.length}
              </span>
            )}
          </div>

          {quizDone ? (
            <div className="py-8 text-center space-y-4">
              <p className="font-display text-3xl font-semibold text-[#174D38] tabular-nums">
                You scored {score} out of {STUDENT_QUIZ_BANK.length}
              </p>
              <p className="text-sm text-[#526057] max-w-md mx-auto">
                Great effort! Keep practicing or ask the AI Tutor to explain any topic in simple steps.
              </p>
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={handleResetQuiz}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#174D38] px-4 py-2.5 text-sm font-medium text-[#FAF9F6] hover:bg-[#113B2A] min-h-[44px]"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>Practice Again</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('tutor')}
                  className="inline-flex items-center gap-2 rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-4 py-2.5 text-sm font-medium text-[#202923] hover:bg-[#E8F0E9] min-h-[44px]"
                >
                  <span>Ask AI Tutor</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-5 space-y-4">
              <p className="text-xs font-medium text-[#B85D3B]">{currentQuestion.subject}</p>
              <div>
                <h3 className="text-base font-semibold text-[#202923]">
                  {currentQuestion.question}
                </h3>
                <p className="mt-1 text-sm text-[#174D38]">{currentQuestion.questionHi}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {currentQuestion.options.map((opt, idx) => {
                  const isPicked = selectedOption === idx;
                  const isCorrect = idx === currentQuestion.correctIndex;
                  let style =
                    'border-[#DCE3DD] bg-[#FAF9F6] text-[#202923] hover:border-[#174D38]';
                  if (selectedOption !== null) {
                    if (isCorrect) {
                      style = 'border-[#174D38] bg-[#E8F0E9] text-[#174D38] font-medium';
                    } else if (isPicked) {
                      style = 'border-[#B85D3B] bg-[#FBF1EC] text-[#B85D3B]';
                    } else {
                      style = 'border-[#DCE3DD] bg-white text-[#526057] opacity-70';
                    }
                  }

                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => handleSelectOption(idx)}
                      disabled={selectedOption !== null}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-left text-sm transition-colors min-h-[48px] ${style}`}
                    >
                      <span>{opt}</span>
                      {selectedOption !== null && isCorrect && (
                        <CheckCircle2 className="w-4 h-4 shrink-0 text-[#174D38]" aria-hidden="true" />
                      )}
                      {selectedOption !== null && isPicked && !isCorrect && (
                        <XCircle className="w-4 h-4 shrink-0 text-[#B85D3B]" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>

              {selectedOption !== null && (
                <div className="rounded-xl border border-[#DCE3DD] bg-[#FAF9F6] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-xs sm:text-sm text-[#202923] leading-relaxed">
                    {currentQuestion.explanation}
                  </p>
                  <button
                    type="button"
                    onClick={handleNextQuestion}
                    className="rounded-lg bg-[#174D38] px-4 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#113B2A] whitespace-nowrap shrink-0 min-h-[40px]"
                  >
                    {quizIndex + 1 < STUDENT_QUIZ_BANK.length ? 'Next Question' : 'See Result'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Audio Learning & Word Bridge */}
        <div className="lg:col-span-5 rounded-2xl border border-[#DCE3DD] bg-white p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-4 border-b border-[#DCE3DD]">
              <div>
                <h2 className="font-display text-xl font-semibold text-[#202923]">
                  Audio &amp; Word Bridge
                </h2>
                <p className="text-xs text-[#526057] mt-0.5">
                  Listen in Hindi · Read phonetic {profile.preferredLanguage} bridge
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('language-studio')}
                className="text-xs font-semibold text-[#174D38] hover:underline whitespace-nowrap"
              >
                All words
              </button>
            </div>

            <div className="mt-4 space-y-3">
              {audioSampleWords.map((word) => {
                const target = getWordForProfile(word);
                return (
                  <div
                    key={word.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#DCE3DD] bg-[#FAF9F6] p-3.5"
                  >
                    <div className="min-w-0">
                      <p className="text-xs text-[#526057]">{word.english}</p>
                      <p className="text-sm font-semibold text-[#202923]">
                        {word.hindi.script}{' '}
                        {profile.preferredLanguage !== 'Hindi' && (
                          <span className="text-[#174D38]">· {target.script}</span>
                        )}
                      </p>
                      <p className="text-xs font-mono text-[#526057]">{target.phonetic}</p>
                    </div>
                    <button
                      type="button"
                      disabled={!hasTTS}
                      onClick={() => speakText(word.hindi.script, 'Hindi')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3DD] bg-white px-3 py-2 text-xs font-medium text-[#174D38] hover:bg-[#E8F0E9] disabled:opacity-50 min-h-[40px] shrink-0"
                      title="Listen to Hindi pronunciation"
                    >
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Hindi</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('language-studio')}
            className="mt-5 w-full inline-flex items-center justify-center gap-2 rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] py-2.5 text-sm font-medium text-[#202923] hover:bg-[#E8F0E9] min-h-[44px]"
          >
            <BookOpen className="w-4 h-4 text-[#174D38]" aria-hidden="true" />
            <span>Open Language Learning Studio</span>
          </button>
        </div>
      </section>
    </div>
  );
};
