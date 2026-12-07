import React, { useState } from 'react';
import { Eye, EyeOff, Loader2, Lock, Mail, User, X } from 'lucide-react';
import { motion } from 'motion/react';
import { ALL_APP_LANGUAGES, getTranslations } from '../data/i18n';
import { loginAccount, signupAccount } from '../services/api';
import type { AppLanguage, AuthUser, UserRole } from '../types';

interface AuthModalProps {
  open: boolean;
  initialMode?: 'login' | 'signup';
  uiLanguage: AppLanguage;
  onClose: () => void;
  onAuthSuccess: (user: AuthUser, token: string) => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  initialMode = 'login',
  uiLanguage,
  onClose,
  onAuthSuccess,
}) => {
  const t = getTranslations(uiLanguage);
  const [mode, setMode] = useState<'login' | 'signup'>(initialMode);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserRole>('student');
  const [preferredLanguage, setPreferredLanguage] = useState<AppLanguage>(uiLanguage);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError('Please enter both your email and password.');
      return;
    }
    if (mode === 'signup' && password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setLoading(true);
    try {
      const res =
        mode === 'signup'
          ? await signupAccount({
              email: trimmedEmail,
              password,
              name: name.trim() || undefined,
              role,
              preferredLanguage,
            })
          : await loginAccount({
              email: trimmedEmail,
              password,
            });

      onAuthSuccess(res.user, res.token);
      setEmail('');
      setPassword('');
      setName('');
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#202923]/55 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'login' ? t.logIn : t.signUp}
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.2, ease: 'easeOut' }}
        className="w-full max-w-[420px] rounded-3xl bg-[#FAF9F6] border border-[#DCE3DD] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 pt-6 pb-4 flex items-start justify-between">
          <div>
            <p className="font-display text-2xl font-semibold text-[#174D38] tracking-tight">
              {mode === 'login' ? t.welcomeBack : t.createAccount}
            </p>
            <p className="text-xs text-[#526057] mt-1">
              Bhasha Setu · भाषा सेतु
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full hover:bg-[#E8F0E9] flex items-center justify-center text-[#526057] transition-colors"
            aria-label="Close sign in dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Clean segmented mode switcher */}
        <div className="px-6">
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#E8F0E9]/80 border border-[#DCE3DD]">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`py-2 text-xs font-semibold rounded-xl transition-all min-h-[38px] ${
                mode === 'login'
                  ? 'bg-white text-[#174D38] shadow-xs'
                  : 'text-[#526057] hover:text-[#202923]'
              }`}
            >
              {t.logIn}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              className={`py-2 text-xs font-semibold rounded-xl transition-all min-h-[38px] ${
                mode === 'signup'
                  ? 'bg-white text-[#174D38] shadow-xs'
                  : 'text-[#526057] hover:text-[#202923]'
              }`}
            >
              {t.signUp}
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {mode === 'signup' && (
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-[#526057] mb-1.5">
                  {t.nameLabel}
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#526057] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Ananya or Ravi Sir"
                    className="w-full rounded-xl border border-[#DCE3DD] bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#202923] placeholder:text-[#526057]/55 focus:border-[#174D38] focus:outline-none min-h-[44px]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-medium text-[#526057] mb-1.5">Role</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as UserRole)}
                    className="w-full rounded-xl border border-[#DCE3DD] bg-white px-3 py-2.5 text-sm text-[#202923] focus:border-[#174D38] focus:outline-none min-h-[44px]"
                  >
                    <option value="student">{t.roleStudent}</option>
                    <option value="teacher">{t.roleTeacher}</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#526057] mb-1.5">
                    Language
                  </label>
                  <select
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value as AppLanguage)}
                    className="w-full rounded-xl border border-[#DCE3DD] bg-white px-3 py-2.5 text-sm text-[#202923] focus:border-[#174D38] focus:outline-none min-h-[44px]"
                  >
                    {ALL_APP_LANGUAGES.map((lang) => (
                      <option key={lang.id} value={lang.id}>
                        {lang.native} ({lang.label})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#526057] mb-1.5">
              {t.emailLabel}
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#526057] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#DCE3DD] bg-white pl-10 pr-3.5 py-2.5 text-sm text-[#202923] placeholder:text-[#526057]/55 focus:border-[#174D38] focus:outline-none min-h-[44px]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#526057] mb-1.5">
              {t.passwordLabel}
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#526057] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'signup' ? 'At least 6 characters' : 'Enter your password'}
                className="w-full rounded-xl border border-[#DCE3DD] bg-white pl-10 pr-10 py-2.5 text-sm text-[#202923] placeholder:text-[#526057]/55 focus:border-[#174D38] focus:outline-none min-h-[44px]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-[#526057] hover:text-[#202923]"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p className="text-xs text-[#B85D3B] bg-[#FBF1EC] border border-[#B85D3B]/25 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-[#174D38] hover:bg-[#113A2A] text-[#FAF9F6] font-medium text-sm py-3 min-h-[46px] flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            <span>{mode === 'login' ? t.logIn : t.createAccount}</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="w-full text-center text-xs font-medium text-[#526057] hover:text-[#202923] py-1.5"
          >
            {t.continueAsGuest}
          </button>
        </form>
      </motion.div>
    </div>
  );
};
