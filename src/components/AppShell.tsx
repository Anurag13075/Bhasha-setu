import React, { useState } from 'react';
import {
  AudioLines,
  BookMarked,
  BookOpen,
  FileText,
  Globe,
  GraduationCap,
  Home,
  Languages,
  LogIn,
  LogOut,
  Menu,
  Mic,
  Play,
  Settings,
  Sparkles,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { ALL_APP_LANGUAGES, getTranslations } from '../data/i18n';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { AppLanguage, AppRoute, AuthUser, UserProfile } from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface AppShellProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onOpenVoiceMode: () => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
  onSignOut: () => void;
  onChangeUiLanguage: (lang: AppLanguage) => void;
  authUser: AuthUser | null;
  profile: UserProfile;
  savedCount: number;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeRoute,
  onNavigate,
  onOpenVoiceMode,
  onOpenAuth,
  onSignOut,
  onChangeUiLanguage,
  authUser,
  profile,
  savedCount,
  children,
}) => {
  const isOnline = useOnlineStatus();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const t = getTranslations(profile.uiLanguage);

  const navItems: Array<{
    route: AppRoute;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { route: 'visual-lesson', label: t.navVisualLesson, icon: Play },
    { route: 'prism', label: t.navPrism, icon: Sparkles },
    { route: 'tutor', label: t.navTutor, icon: GraduationCap },
    { route: 'home', label: t.navHome, icon: Home },
    { route: 'classroom', label: t.navClassroom, icon: Mic },
    { route: 'translator', label: t.navTranslator, icon: Languages },
    { route: 'generator', label: t.navGenerator, icon: FileText },
    { route: 'language-studio', label: t.navLanguages, icon: BookOpen },
    { route: 'saved', label: t.navSaved, icon: BookMarked },
    { route: 'settings', label: t.navSettings, icon: Settings },
  ];

  const currentItem = navItems.find((item) => item.route === activeRoute);

  const handleSelect = (route: AppRoute) => {
    onNavigate(route);
    setDrawerOpen(false);
  };

  const displayName = authUser?.name || profile.name;
  const initials = displayName.slice(0, 1).toUpperCase() || 'B';

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#202923] flex flex-col lg:flex-row">
      {/* Desktop left sidebar — AI workspace rail */}
      <aside className="no-print hidden lg:flex lg:w-[268px] lg:flex-col lg:fixed lg:inset-y-0 border-r border-[#E4E7E1] bg-[#F4F3EE]/85 backdrop-blur-md">
        <div className="flex h-16 items-center justify-between px-5">
          <button
            type="button"
            onClick={() => handleSelect('landing')}
            className="text-left group"
            title="Bhasha Setu homepage"
          >
            <span className="font-display text-lg font-semibold tracking-tight text-[#174D38] block leading-none group-hover:opacity-85 transition-opacity">
              Bhasha Setu
            </span>
            <span className="text-[11px] text-[#526057] mt-1 block">भाषा सेतु</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelect('tutor')}
            className="text-xs font-medium text-[#174D38] hover:bg-[#E8F0E9] rounded-full px-2.5 py-1.5 transition-colors"
            title={t.newChat}
          >
            + {t.newChat}
          </button>
        </div>

        {/* Hero Dark Orb Voice Launcher */}
        <div className="px-3.5 pt-1 pb-3">
          <button
            type="button"
            onClick={onOpenVoiceMode}
            className="w-full flex items-center justify-between gap-2.5 rounded-2xl bg-[#111315] px-4 py-3 text-sm font-medium text-white hover:bg-black transition-all shadow-sm active:scale-[0.99] min-h-[46px]"
          >
            <span className="flex items-center gap-2.5 truncate">
              <span className="w-6 h-6 rounded-full bg-gradient-to-tr from-[#6B9BFF] via-[#A9CBFF] to-white flex items-center justify-center shrink-0">
                <AudioLines className="w-3.5 h-3.5 text-[#0E1729]" aria-hidden="true" />
              </span>
              <span className="truncate">{t.liveVoiceCta}</span>
            </span>
            <span className="text-[10px] font-mono text-[#A6C8FF] shrink-0">VOICE</span>
          </button>
        </div>

        {/* Global App Language Picker */}
        <div className="px-3.5 pb-3">
          <div className="flex items-center gap-2 rounded-xl border border-[#DCE3DD] bg-white px-3 py-1.5">
            <Globe className="w-3.5 h-3.5 text-[#174D38] shrink-0" aria-hidden="true" />
            <select
              aria-label={t.switchLanguage}
              value={profile.uiLanguage}
              onChange={(e) => onChangeUiLanguage(e.target.value as AppLanguage)}
              className="flex-1 bg-transparent text-xs font-medium text-[#202923] focus:outline-none py-1 min-w-0 cursor-pointer"
            >
              {ALL_APP_LANGUAGES.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.native} · {lang.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-1 space-y-0.5" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => handleSelect(item.route)}
                className={`w-full flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all min-h-[42px] whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#174D38] shadow-xs border border-[#DCE3DD]/80'
                    : 'text-[#526057] hover:bg-white/60 hover:text-[#202923]'
                }`}
              >
                <span className="flex items-center gap-3 truncate">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${active ? 'text-[#174D38]' : 'text-[#526057]'}`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.route === 'saved' && savedCount > 0 && (
                  <span className="text-xs font-mono tabular-nums text-[#526057]">
                    {savedCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Account & Connectivity Area */}
        <div className="border-t border-[#E4E7E1] p-3.5 space-y-2.5">
          {authUser ? (
            <div className="flex items-center justify-between gap-2 rounded-xl bg-white border border-[#DCE3DD]/80 px-3 py-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-full bg-[#174D38] text-[#FAF9F6] text-xs font-semibold flex items-center justify-center shrink-0">
                  {initials}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#202923] truncate">{authUser.name}</p>
                  <p className="text-[11px] text-[#526057] truncate">{authUser.email}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={onSignOut}
                className="w-8 h-8 rounded-lg hover:bg-[#FBF1EC] text-[#526057] hover:text-[#B85D3B] flex items-center justify-center shrink-0 transition-colors"
                title={t.signOut}
                aria-label={t.signOut}
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onOpenAuth('login')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#DCE3DD] bg-white px-3 py-2 text-xs font-medium text-[#202923] hover:bg-[#E8F0E9]/60 min-h-[38px]"
              >
                <LogIn className="w-3.5 h-3.5 text-[#174D38]" aria-hidden="true" />
                <span>{t.logIn}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('signup')}
                className="inline-flex items-center justify-center rounded-xl bg-[#174D38] px-3 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#113A2A] min-h-[38px]"
              >
                {t.signUp}
              </button>
            </div>
          )}

          <div className="flex items-center justify-between px-1 text-[11px]">
            <span className="flex items-center gap-1.5 font-medium">
              {isOnline ? (
                <>
                  <Wifi className="w-3 h-3 text-[#174D38]" aria-hidden="true" />
                  <span className="text-[#526057]">{t.onlineReady}</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3 h-3 text-[#B85D3B]" aria-hidden="true" />
                  <span className="text-[#B85D3B]">{t.offlineMode}</span>
                </>
              )}
            </span>
          </div>

          <PWAInstallButton variant="compact" />
        </div>
      </aside>

      {/* Mobile Top Bar (Compact 52px) */}
      <header className="no-print lg:hidden sticky top-0 z-30 flex h-[52px] items-center justify-between border-b border-[#E4E7E1] bg-[#FAF9F6]/95 backdrop-blur-md px-3 gap-2">
        <button
          type="button"
          onClick={() => handleSelect('landing')}
          className="font-display text-base font-bold text-[#174D38] whitespace-nowrap shrink-0 px-1"
        >
          Bhasha Setu
        </button>

        <div className="flex items-center gap-1.5 min-w-0">
          <select
            aria-label={t.switchLanguage}
            value={profile.uiLanguage}
            onChange={(e) => onChangeUiLanguage(e.target.value as AppLanguage)}
            className="rounded-full border border-[#DCE3DD] bg-white px-2.5 py-1 text-xs font-medium text-[#202923] max-w-[118px] truncate"
          >
            {ALL_APP_LANGUAGES.map((lang) => (
              <option key={lang.id} value={lang.id}>
                {lang.native}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="min-h-[42px] min-w-[42px] flex items-center justify-center rounded-full text-[#202923] hover:bg-[#E8F0E9]"
            aria-label="Open full navigation menu"
          >
            <Menu className="w-5 h-5" />
          </button>
        </div>
      </header>

      {/* Mobile Full Navigation Drawer */}
      {drawerOpen && (
        <div
          className="no-print fixed inset-0 z-50 lg:hidden flex justify-end bg-[#202923]/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="w-full max-w-xs bg-[#FAF9F6] h-full flex flex-col border-l border-[#DCE3DD]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 h-14 border-b border-[#DCE3DD]">
              <span className="font-display text-base font-bold text-[#174D38]">
                Bhasha Setu · भाषा सेतु
              </span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full text-[#526057]"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 border-b border-[#DCE3DD] bg-white space-y-3">
              {authUser ? (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-full bg-[#174D38] text-[#FAF9F6] text-xs font-semibold flex items-center justify-center shrink-0">
                      {initials}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#202923] truncate">{authUser.name}</p>
                      <p className="text-xs text-[#526057] truncate">{authUser.email}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onSignOut();
                    }}
                    className="text-xs font-medium text-[#B85D3B] px-2 py-1"
                  >
                    {t.signOut}
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onOpenAuth('login');
                    }}
                    className="rounded-full border border-[#DCE3DD] py-2 text-xs font-medium text-[#202923]"
                  >
                    {t.logIn}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      onOpenAuth('signup');
                    }}
                    className="rounded-full bg-[#174D38] py-2 text-xs font-medium text-[#FAF9F6]"
                  >
                    {t.signUp}
                  </button>
                </div>
              )}
            </div>

            <nav className="flex-1 overflow-y-auto p-3 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  onOpenVoiceMode();
                }}
                className="w-full flex items-center justify-between rounded-xl bg-[#111315] px-3.5 py-3 text-sm font-medium text-white mb-2 min-h-[46px]"
              >
                <span className="flex items-center gap-3">
                  <AudioLines className="w-4 h-4 text-[#99BEFF] shrink-0" aria-hidden="true" />
                  <span>{t.liveVoiceCta}</span>
                </span>
              </button>

              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeRoute === item.route;
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => handleSelect(item.route)}
                    className={`w-full flex items-center justify-between rounded-xl px-3.5 py-3 text-sm font-medium min-h-[44px] ${
                      active
                        ? 'bg-[#174D38] text-[#FAF9F6]'
                        : 'text-[#202923] hover:bg-[#E8F0E9]'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </span>
                    {item.route === 'saved' && (
                      <span className="text-xs font-mono tabular-nums">{savedCount}</span>
                    )}
                  </button>
                );
              })}
            </nav>

            <div className="p-4 border-t border-[#DCE3DD]">
              <PWAInstallButton variant="primary" showFallbackInfo />
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[268px] flex flex-col min-w-0">
        {!isOnline && (
          <div
            role="status"
            className="no-print bg-[#FBF1EC] border-b border-[#B85D3B]/25 px-4 py-2 text-xs text-[#B85D3B] flex items-center justify-between gap-2"
          >
            <span className="flex items-center gap-2 font-medium">
              <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                Offline Mode — Saved lessons, quizzes, and verified vocabulary work locally.
              </span>
            </span>
          </div>
        )}

        <main className="flex-1 mx-auto w-full max-w-5xl px-4 sm:px-6 lg:px-10 py-6 pb-24 lg:pb-10">
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Tab Bar (58px compact, center Voice Orb trigger) */}
      <nav
        aria-label="Mobile quick navigation"
        className="no-print lg:hidden fixed bottom-0 left-0 right-0 z-30 border-t border-[#E4E7E1] bg-[#FAF9F6]/95 backdrop-blur-md pb-safe"
      >
        <div className="grid grid-cols-5 h-[58px] items-center">
          <button
            type="button"
            onClick={() => handleSelect('tutor')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium h-full ${
              activeRoute === 'tutor' ? 'text-[#174D38]' : 'text-[#526057]'
            }`}
          >
            <GraduationCap className="w-5 h-5" aria-hidden="true" />
            <span className="truncate max-w-[64px]">{t.navTutor}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelect('visual-lesson')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium h-full ${
              activeRoute === 'visual-lesson' ? 'text-[#174D38]' : 'text-[#526057]'
            }`}
          >
            <Play className="w-5 h-5" aria-hidden="true" />
            <span className="truncate max-w-[64px]">Play</span>
          </button>

          <button
            type="button"
            onClick={onOpenVoiceMode}
            className="flex flex-col items-center justify-center h-full"
            aria-label={t.liveVoiceCta}
          >
            <span className="w-11 h-11 rounded-full bg-[#111315] text-white flex items-center justify-center shadow-md active:scale-95 transition-transform">
              <AudioLines className="w-5 h-5 text-[#99BEFF]" aria-hidden="true" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => handleSelect('classroom')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium h-full ${
              activeRoute === 'classroom' ? 'text-[#174D38]' : 'text-[#526057]'
            }`}
          >
            <Mic className="w-5 h-5" aria-hidden="true" />
            <span className="truncate max-w-[64px]">{currentItem?.route === 'classroom' ? t.navClassroom : 'Live'}</span>
          </button>

          <button
            type="button"
            onClick={() => handleSelect('saved')}
            className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium h-full ${
              activeRoute === 'saved' ? 'text-[#174D38]' : 'text-[#526057]'
            }`}
          >
            <BookMarked className="w-5 h-5" aria-hidden="true" />
            <span className="truncate max-w-[64px]">{t.navSaved}</span>
          </button>
        </div>
      </nav>
    </div>
  );
};
