import React, { useEffect, useState } from 'react';
import { Check, Download, LogIn, LogOut, RotateCcw, Wifi, WifiOff } from 'lucide-react';
import { ALL_APP_LANGUAGES } from '../data/i18n';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { checkApiHealth } from '../services/api';
import type {
  AppLanguage,
  AuthUser,
  CommunityCorrection,
  SavedLesson,
  UserProfile,
  UserRole,
} from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  profile: UserProfile;
  authUser: AuthUser | null;
  savedLessons: SavedLesson[];
  corrections: CommunityCorrection[];
  onUpdateProfile: (next: UserProfile) => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onSignOut: () => void;
  onResetWorkspace: () => void;
  onRestartOnboarding: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  authUser,
  savedLessons,
  corrections,
  onUpdateProfile,
  onOpenAuth,
  onSignOut,
  onResetWorkspace,
  onRestartOnboarding,
}) => {
  const isOnline = useOnlineStatus();
  const [name, setName] = useState(profile.name);
  const [role, setRole] = useState<UserRole>(profile.role);
  const [uiLanguage, setUiLanguage] = useState<AppLanguage>(profile.uiLanguage);
  const [preferredLanguage, setPreferredLanguage] = useState<AppLanguage>(
    profile.preferredLanguage
  );
  const [grade, setGrade] = useState(profile.grade);
  const [schoolOrVillage, setSchoolOrVillage] = useState(profile.schoolOrVillage);
  const [speechRate, setSpeechRate] = useState(profile.speechRate);
  const [savedNotice, setSavedNotice] = useState(false);
  const [serverGroqReady, setServerGroqReady] = useState<boolean | null>(null);

  useEffect(() => {
    setName(profile.name);
    setRole(profile.role);
    setUiLanguage(profile.uiLanguage);
    setPreferredLanguage(profile.preferredLanguage);
    setGrade(profile.grade);
    setSchoolOrVillage(profile.schoolOrVillage);
  }, [profile]);

  useEffect(() => {
    if (!isOnline) {
      setServerGroqReady(false);
      return;
    }
    checkApiHealth()
      .then((res) => setServerGroqReady(res.groqConfigured))
      .catch(() => setServerGroqReady(false));
  }, [isOnline]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateProfile({
      ...profile,
      name: name.trim() || (role === 'teacher' ? 'Teacher' : 'Student'),
      role,
      uiLanguage,
      preferredLanguage,
      grade,
      schoolOrVillage: schoolOrVillage.trim(),
      speechRate,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  const handleExportLocalData = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      profile,
      savedLessons,
      communityCorrections: corrections,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bhasha-setu-offline-backup.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="border-b border-[#E4E7E1] pb-5">
        <p className="text-xs font-medium text-[#B85D3B]">Account, Languages &amp; Offline Setup</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-[#202923]">Settings</h1>
        <p className="mt-1 text-sm text-[#526057]">
          Manage your account, app interface language, AI tutoring language, and offline backups.
        </p>
      </div>

      {/* Account Card */}
      <div className="rounded-3xl border border-[#E4E7E1] bg-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#202923]">
            {authUser ? `Signed in as ${authUser.name}` : 'Email Account'}
          </h2>
          <p className="text-xs text-[#526057] mt-1">
            {authUser
              ? `${authUser.email} · Preferences sync to your account`
              : 'Sign up or log in with your email and password to personalize your workspace.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {authUser ? (
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#B85D3B]/30 bg-[#FBF1EC] px-4 py-2 text-xs font-medium text-[#B85D3B] hover:bg-[#F5E0D5] min-h-[40px]"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Sign out</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE3DD] bg-[#FAF9F6] px-4 py-2 text-xs font-medium text-[#202923] hover:bg-[#E8F0E9] min-h-[40px]"
              >
                <LogIn className="w-3.5 h-3.5 text-[#174D38]" aria-hidden="true" />
                <span>Log in</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="rounded-full bg-[#174D38] px-4 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#113A2A] min-h-[40px]"
              >
                Sign up
              </button>
            </>
          )}
        </div>
      </div>

      {/* Profile & Multilingual Preferences */}
      <form
        onSubmit={handleSave}
        className="rounded-3xl border border-[#E4E7E1] bg-white p-6 space-y-5"
      >
        <h2 className="font-display text-xl font-semibold text-[#202923]">
          Workspace &amp; Language Preferences
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-ui-lang" className="block text-xs font-medium text-[#526057]">
              App Interface Language
            </label>
            <select
              id="set-ui-lang"
              value={uiLanguage}
              onChange={(e) => setUiLanguage(e.target.value as AppLanguage)}
              className="mt-1.5 w-full rounded-xl border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[44px]"
            >
              {ALL_APP_LANGUAGES.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.native} ({lang.label})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="set-lang" className="block text-xs font-medium text-[#526057]">
              Default Learning / Bridge Language
            </label>
            <select
              id="set-lang"
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as AppLanguage)}
              className="mt-1.5 w-full rounded-xl border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[44px]"
            >
              {ALL_APP_LANGUAGES.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.native} ({lang.label})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="set-role" className="block text-xs font-medium text-[#526057]">
              Active Role
            </label>
            <select
              id="set-role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="mt-1.5 w-full rounded-xl border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[44px]"
            >
              <option value="teacher">Teacher (शिक्षक)</option>
              <option value="student">Student (विद्यार्थी)</option>
            </select>
          </div>

          <div>
            <label htmlFor="set-grade" className="block text-xs font-medium text-[#526057]">
              Class / Level
            </label>
            <select
              id="set-grade"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[44px]"
            >
              <option value="Class 1">Class 1</option>
              <option value="Class 2">Class 2</option>
              <option value="Class 3">Class 3</option>
              <option value="Class 4">Class 4</option>
              <option value="Class 5">Class 5</option>
              <option value="Middle School (6–8)">Middle School (6–8)</option>
              <option value="High School (9–12)">High School (9–12)</option>
              <option value="Lifelong Learner">All Levels</option>
            </select>
          </div>

          <div>
            <label htmlFor="set-name" className="block text-xs font-medium text-[#526057]">
              Display Name
            </label>
            <input
              id="set-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[44px]"
            />
          </div>

          <div>
            <label htmlFor="set-school" className="block text-xs font-medium text-[#526057]">
              School / City / District
            </label>
            <input
              id="set-school"
              type="text"
              value={schoolOrVillage}
              onChange={(e) => setSchoolOrVillage(e.target.value)}
              placeholder="e.g., Ranchi, Jharkhand"
              className="mt-1.5 w-full rounded-xl border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[44px]"
            />
          </div>

          <div className="sm:col-span-2">
            <div className="flex items-center justify-between">
              <label htmlFor="set-speed" className="text-xs font-medium text-[#526057]">
                Speech Playback Speed
              </label>
              <span className="font-mono text-xs text-[#174D38] tabular-nums">
                {speechRate.toFixed(2)}x
              </span>
            </div>
            <input
              id="set-speed"
              type="range"
              min="0.7"
              max="1.2"
              step="0.05"
              value={speechRate}
              onChange={(e) => setSpeechRate(parseFloat(e.target.value))}
              className="mt-2 w-full accent-[#174D38]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#EEF0EC]">
          <button
            type="button"
            onClick={onRestartOnboarding}
            className="text-xs font-medium text-[#526057] hover:text-[#174D38] min-h-[40px]"
          >
            Re-open guided setup
          </button>

          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-full bg-[#174D38] px-5 py-2.5 text-sm font-medium text-[#FAF9F6] hover:bg-[#113B2A] min-h-[44px]"
          >
            {savedNotice && <Check className="w-4 h-4" aria-hidden="true" />}
            <span>{savedNotice ? 'Preferences Saved' : 'Save Preferences'}</span>
          </button>
        </div>
      </form>

      {/* PWA, Connectivity & Local Storage */}
      <div className="rounded-3xl border border-[#E4E7E1] bg-white p-6 space-y-5">
        <div>
          <h2 className="font-display text-xl font-semibold text-[#202923]">
            Offline App &amp; Local Storage
          </h2>
          <p className="mt-1 text-xs text-[#526057]">
            Install Bhasha Setu for offline access on smartphones or back up your saved lessons.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="rounded-2xl border border-[#E4E7E1] bg-[#FAF9F6] p-4 space-y-1">
            <p className="font-medium text-[#202923] flex items-center gap-1.5">
              {isOnline ? (
                <Wifi className="w-3.5 h-3.5 text-[#174D38]" aria-hidden="true" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-[#B85D3B]" aria-hidden="true" />
              )}
              <span>Network &amp; Groq Service</span>
            </p>
            <p className="text-[#526057]">
              {isOnline
                ? serverGroqReady === true
                  ? 'Connected · Groq LPU & voice ready'
                  : serverGroqReady === false
                    ? 'GROQ_API_KEY missing on server — add in Vercel Production env vars & redeploy'
                    : 'Connected · Checking service'
                : 'Offline · Saved lessons available locally'}
            </p>
          </div>

          <div className="rounded-2xl border border-[#E4E7E1] bg-[#FAF9F6] p-4 space-y-1">
            <p className="font-medium text-[#202923]">Local Device Records</p>
            <p className="text-[#526057] tabular-nums">
              {savedLessons.length} saved lessons · {corrections.length} dialect notes
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <PWAInstallButton variant="primary" showFallbackInfo />

          <button
            type="button"
            onClick={handleExportLocalData}
            className="inline-flex items-center gap-2 rounded-full border border-[#DCE3DD] bg-[#FAF9F6] px-4 py-2.5 text-xs font-medium text-[#202923] hover:bg-[#E8F0E9] min-h-[42px]"
          >
            <Download className="w-4 h-4 text-[#174D38]" aria-hidden="true" />
            <span>Export Backup (JSON)</span>
          </button>

          <button
            type="button"
            onClick={onResetWorkspace}
            className="inline-flex items-center gap-2 rounded-full border border-[#B85D3B]/30 bg-[#FBF1EC] px-4 py-2.5 text-xs font-medium text-[#B85D3B] hover:bg-[#F5E0D5] min-h-[42px]"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Reset Local Data</span>
          </button>
        </div>
      </div>
    </div>
  );
};
