import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { APP_IMAGES } from '../data/assets';
import { ALL_APP_LANGUAGES } from '../data/i18n';
import type { AppLanguage, UserProfile, UserRole } from '../types';
import { ResilientImage } from './ResilientImage';

interface OnboardingFlowProps {
  initialProfile: UserProfile;
  onComplete: (profile: UserProfile) => void;
  onBackToLanding: () => void;
}

export const OnboardingFlow: React.FC<OnboardingFlowProps> = ({
  initialProfile,
  onComplete,
  onBackToLanding,
}) => {
  const [step, setStep] = useState<1 | 2>(1);
  const [role, setRole] = useState<UserRole>(initialProfile.role);
  const [preferredLanguage, setPreferredLanguage] = useState<AppLanguage>(
    initialProfile.preferredLanguage
  );
  const [name, setName] = useState(initialProfile.name);
  const [grade, setGrade] = useState(initialProfile.grade || 'Class 3');
  const [schoolOrVillage, setSchoolOrVillage] = useState(initialProfile.schoolOrVillage || '');

  const handleFinish = (e: React.FormEvent) => {
    e.preventDefault();
    onComplete({
      ...initialProfile,
      role,
      preferredLanguage,
      uiLanguage: preferredLanguage,
      name: name.trim() || (role === 'teacher' ? 'Teacher' : 'Student'),
      grade,
      schoolOrVillage: schoolOrVillage.trim(),
      onboardingComplete: true,
    });
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#202923] flex flex-col">
      <header className="border-b border-[#DCE3DD] bg-[#FAF9F6]">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 sm:px-6 h-16">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#526057] hover:text-[#174D38] min-h-[44px]"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Back</span>
          </button>
          <span className="font-display text-lg font-bold text-[#174D38]">Bhasha Setu · भाषा सेतु</span>
          <span className="text-xs font-mono text-[#526057] tabular-nums">Step {step} of 2</span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 px-4 sm:px-6 py-8 sm:py-12">
        {step === 1 ? (
          <div>
            <p className="text-sm font-medium text-[#B85D3B]">Welcome to Bhasha Setu</p>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-[#202923]">
              Who is learning or teaching today?
            </h1>
            <p className="mt-2 text-sm sm:text-base text-[#526057]">
              We tailor your workspace, voice controls, and lesson tools for your role.
            </p>

            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-6">
              <button
                type="button"
                onClick={() => setRole('teacher')}
                className={`text-left rounded-3xl border transition-all overflow-hidden bg-white ${
                  role === 'teacher'
                    ? 'border-[#174D38] ring-2 ring-[#174D38]/20'
                    : 'border-[#DCE3DD] hover:border-[#174D38]/50'
                }`}
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#E8F0E9]">
                  <ResilientImage
                    src={APP_IMAGES.teacherWorkspace}
                    alt="Illustration of a primary school teacher beside a chalkboard"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-2xl font-semibold text-[#202923]">
                      1. Teacher (शिक्षक)
                    </h2>
                    {role === 'teacher' && (
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#174D38] text-white">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-[#526057] leading-relaxed">
                    Start live classroom translation, generate bilingual worksheets and quizzes, and
                    share WhatsApp study cards with parents.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setRole('student')}
                className={`text-left rounded-3xl border transition-all overflow-hidden bg-white ${
                  role === 'student'
                    ? 'border-[#174D38] ring-2 ring-[#174D38]/20'
                    : 'border-[#DCE3DD] hover:border-[#174D38]/50'
                }`}
              >
                <div className="aspect-[4/3] w-full overflow-hidden bg-[#E8F0E9]">
                  <ResilientImage
                    src={APP_IMAGES.studentLearning}
                    alt="Illustration of two children exploring an illustrated science book together"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-2xl font-semibold text-[#202923]">
                      2. Student (विद्यार्थी)
                    </h2>
                    {role === 'student' && (
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#174D38] text-white">
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      </span>
                    )}
                  </div>
                  <p className="mt-2 text-sm text-[#526057] leading-relaxed">
                    Talk to the live Voice Tutor in any Indian language, ask AI Tutor questions,
                    take offline quizzes, and save lessons.
                  </p>
                </div>
              </button>
            </div>

            <div className="mt-8 flex justify-end">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-2 rounded-full bg-[#174D38] px-6 py-3 text-sm font-medium text-[#FAF9F6] hover:bg-[#113B2A] transition-colors min-h-[48px]"
              >
                <span>Choose Language</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleFinish}>
            <p className="text-sm font-medium text-[#B85D3B]">
              {role === 'teacher' ? 'Teacher Setup' : 'Student Setup'}
            </p>
            <h1 className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-[#202923]">
              Choose your preferred language
            </h1>
            <p className="mt-2 text-sm sm:text-base text-[#526057]">
              This sets both the app language and your default AI tutoring language. Switch anytime.
            </p>

            <div className="mt-6 grid grid-cols-2 sm:grid-cols-3 gap-3">
              {ALL_APP_LANGUAGES.map((lang) => {
                const active = preferredLanguage === lang.id;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => setPreferredLanguage(lang.id)}
                    className={`text-left rounded-2xl border p-4 transition-all bg-white ${
                      active
                        ? 'border-[#174D38] ring-2 ring-[#174D38]/20 bg-[#E8F0E9]/35'
                        : 'border-[#DCE3DD] hover:border-[#174D38]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-lg font-semibold text-[#202923]">
                        {lang.native}
                      </span>
                      {active && (
                        <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#174D38] text-white shrink-0">
                          <Check className="w-3 h-3" aria-hidden="true" />
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-[#526057]">
                      {lang.label} · {lang.greeting}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl border border-[#DCE3DD] bg-white p-5">
              <div>
                <label htmlFor="onboard-name" className="block text-xs font-medium text-[#526057]">
                  Your name (optional)
                </label>
                <input
                  id="onboard-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={role === 'teacher' ? 'e.g., Sunita Devi' : 'e.g., Birsa'}
                  className="mt-1.5 w-full rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[44px]"
                />
              </div>

              <div>
                <label htmlFor="onboard-grade" className="block text-xs font-medium text-[#526057]">
                  Primary class
                </label>
                <select
                  id="onboard-grade"
                  value={grade}
                  onChange={(e) => setGrade(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[44px]"
                >
                  <option value="Class 1">Class 1</option>
                  <option value="Class 2">Class 2</option>
                  <option value="Class 3">Class 3</option>
                  <option value="Class 4">Class 4</option>
                  <option value="Class 5">Class 5</option>
                </select>
              </div>

              <div>
                <label htmlFor="onboard-school" className="block text-xs font-medium text-[#526057]">
                  School or district (optional)
                </label>
                <input
                  id="onboard-school"
                  type="text"
                  value={schoolOrVillage}
                  onChange={(e) => setSchoolOrVillage(e.target.value)}
                  placeholder="e.g., Chaibasa, Jharkhand"
                  className="mt-1.5 w-full rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[44px]"
                />
              </div>
            </div>

            <div className="mt-8 flex items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-2 rounded-lg border border-[#DCE3DD] bg-white px-5 py-3 text-sm font-medium text-[#202923] hover:bg-[#E8F0E9] transition-colors min-h-[48px]"
              >
                <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                <span>Change Role</span>
              </button>

              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-[#174D38] px-6 py-3 text-sm font-medium text-[#FAF9F6] hover:bg-[#113B2A] transition-colors min-h-[48px]"
              >
                <span>Open {role === 'teacher' ? 'Teacher' : 'Student'} Workspace</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
};
