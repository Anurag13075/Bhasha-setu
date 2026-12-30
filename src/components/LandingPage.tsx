import React, { useState } from 'react';
import {
  ArrowRight,
  AudioLines,
  BookMarked,
  FileText,
  Globe,
  GraduationCap,
  MessageCircle,
  Mic,
  Play,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { motion } from 'motion/react';
import { APP_IMAGES } from '../data/assets';
import { ALL_APP_LANGUAGES, getTranslations } from '../data/i18n';
import { SUPPORTED_LANGUAGES } from '../data/languages';
import type { AppLanguage, AppRoute, AuthUser } from '../types';
import { PWAInstallButton } from './PWAInstallButton';
import { ResilientImage } from './ResilientImage';

interface LandingPageProps {
  uiLanguage: AppLanguage;
  authUser: AuthUser | null;
  onChangeUiLanguage: (lang: AppLanguage) => void;
  onGetStarted: (preferredLanguage?: AppLanguage) => void;
  onJumpToRoute: (route: AppRoute) => void;
  onOpenVoiceMode: () => void;
  onOpenAuth: (mode: 'login' | 'signup') => void;
}

const PREVIEW_MAP: Partial<
  Record<AppLanguage, { teacher: string; bridge: string; phonetic: string; note: string }>
> = {
  Hindi: {
    teacher: 'आज हम जानेंगे कि हरे पत्ते सूरज की रोशनी से भोजन कैसे बनाते हैं।',
    bridge: 'पौधे की पत्तियाँ धूप, पानी और हवा से अपना भोजन बनाती हैं।',
    phonetic: 'Paudhe ki pattiyan dhoop, paani aur hawa se apna bhojan banati hain.',
    note: 'Full voice-to-voice tutoring & classroom speech supported in Hindi.',
  },
  Bengali: {
    teacher: 'সবুজ পাতা সূর্যের আলো দিয়ে কীভাবে খাবার তৈরি করে?',
    bridge: 'উদ্ভিদের পাতা রোদ, জল আর বাতাস দিয়ে নিজের খাবার তৈরি করে।',
    phonetic: 'Udbhider pata rod, jol ar batas diye nijer khabar toiri kore.',
    note: 'Instant voice tutoring, explanations, and translations in Bengali.',
  },
  Tamil: {
    teacher: 'பச்சை இலைகள் சூரிய ஒளியில் எவ்வாறு உணவு தயாரிக்கின்றன?',
    bridge: 'தாவரங்களின் இலைகள் சூரிய ஒளி, நீர் மற்றும் காற்றால் உணவு தயாரிக்கின்றன.',
    phonetic: 'Thavarangalin ilaigal suriya oli, neer matrum katral unavu thayarikkindrana.',
    note: 'Natural spoken & written learning support in Tamil.',
  },
  Telugu: {
    teacher: 'ఆకుపచ్చ ఆకులు సూర్యరశ్మితో ఆహారాన్ని ఎలా తయారు చేస్తాయి?',
    bridge: 'మొక్కల ఆకులు ఎండ, నీరు మరియు గాలితో తమ ఆహారాన్ని తయారు చేసుకుంటాయి.',
    phonetic: 'Mokkala aakulu enda, neeru mariyu gaalitho aahaaraanni tayaaru chestaayi.',
    note: 'Natural spoken & written learning support in Telugu.',
  },
  Marathi: {
    teacher: 'हिरवी पाने सूर्यप्रकाशातून अन्न कसे तयार करतात?',
    bridge: 'वनस्पतींची पाने ऊन, पाणी आणि हवेच्या मदतीने अन्न तयार करतात.',
    phonetic: 'Vanaspatinchi pane oon, paani aani havechya madatine anna tayar kartat.',
    note: 'Full voice-to-voice tutoring & translations in Marathi.',
  },
  Ho: {
    teacher: 'आज हम पेड़, सूरज और पानी के बारे में सीखेंगे।',
    bridge: 'हो शब्द सेतु: दारु (पेड़) · सिंगी (सूरज) · दाः (पानी)',
    phonetic: "Daru (tree) · Singi (sun) · Da' (water)",
    note: 'Verified core Munda words with simple Hindi scaffolding & local teacher review.',
  },
  Mundari: {
    teacher: 'बारिश का पानी मिट्टी में जाकर पौधों को बढ़ाता है।',
    bridge: 'मुंडारी शब्द सेतु: गामा (बारिश) · दाः (पानी) · हासा (मिट्टी)',
    phonetic: "Gama (rain) · Da' (water) · Hasa (soil)",
    note: 'Verified root vocabulary with phonetic reading guide for classrooms.',
  },
  Santhali: {
    teacher: 'जोहार बच्चों! आज अपनी किताब खोलो और ध्यान से सुनो।',
    bridge: 'संताली सेतु: जोहार (ᱡᱚᱦᱟᱨ) · पुथी (ᱯᱩᱛᱷᱤ - किताब)',
    phonetic: 'Johar · Puthi (book)',
    note: 'Ol Chiki & Devanagari support with transparent dialect verification.',
  },
};

const QUICK_PREVIEW_LANGS: AppLanguage[] = [
  'Hindi',
  'Tamil',
  'Bengali',
  'Marathi',
  'Ho',
  'Santhali',
];

export const LandingPage: React.FC<LandingPageProps> = ({
  uiLanguage,
  authUser,
  onChangeUiLanguage,
  onGetStarted,
  onJumpToRoute,
  onOpenVoiceMode,
  onOpenAuth,
}) => {
  const t = getTranslations(uiLanguage);
  const [previewLang, setPreviewLang] = useState<AppLanguage>(
    PREVIEW_MAP[uiLanguage] ? uiLanguage : 'Hindi'
  );
  const preview = PREVIEW_MAP[previewLang] ?? PREVIEW_MAP.Hindi!;

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#202923]">
      {/* Strict 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#E4E7E1] bg-[#FAF9F6]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8 h-16">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-baseline gap-2 shrink-0 whitespace-nowrap"
          >
            <span className="font-display text-xl font-bold tracking-tight text-[#174D38]">
              Bhasha Setu
            </span>
            <span className="hidden sm:inline text-xs font-medium text-[#526057]">भाषा सेतु</span>
          </button>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#526057]">
            <a href="#features" className="hover:text-[#174D38] transition-colors whitespace-nowrap">
              Features
            </a>
            <button
              type="button"
              onClick={() => onJumpToRoute('visual-lesson')}
              className="hover:text-[#B85D3B] text-[#B85D3B] font-semibold transition-colors whitespace-nowrap"
            >
              Visual Lesson
            </button>
            <a href="#languages" className="hover:text-[#174D38] transition-colors whitespace-nowrap">
              Languages
            </a>
            <a href="#offline" className="hover:text-[#174D38] transition-colors whitespace-nowrap">
              Offline
            </a>
            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE3DD] bg-white px-3 py-1">
              <Globe className="w-3.5 h-3.5 text-[#174D38]" aria-hidden="true" />
              <select
                aria-label={t.switchLanguage}
                value={uiLanguage}
                onChange={(e) => {
                  const next = e.target.value as AppLanguage;
                  onChangeUiLanguage(next);
                  if (PREVIEW_MAP[next]) setPreviewLang(next);
                }}
                className="bg-transparent text-xs font-medium text-[#202923] focus:outline-none cursor-pointer"
              >
                {ALL_APP_LANGUAGES.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.native}
                  </option>
                ))}
              </select>
            </div>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            {authUser ? (
              <button
                type="button"
                onClick={() => onJumpToRoute('tutor')}
                className="rounded-full bg-[#174D38] px-4 py-2 text-sm font-medium text-[#FAF9F6] hover:bg-[#113A2A] transition-colors whitespace-nowrap min-h-[40px]"
              >
                {authUser.name} · Open App
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="rounded-full border border-[#DCE3DD] bg-white px-4 py-2 text-sm font-medium text-[#202923] hover:bg-[#E8F0E9]/60 transition-colors whitespace-nowrap min-h-[40px]"
                >
                  {t.logIn}
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('signup')}
                  className="rounded-full bg-[#174D38] px-4 py-2 text-sm font-medium text-[#FAF9F6] hover:bg-[#113A2A] transition-colors whitespace-nowrap min-h-[40px]"
                >
                  {t.signUp}
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-10 pb-16 lg:pt-16 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: 'easeOut' }}
              className="lg:col-span-6 flex flex-col justify-center"
            >
              <p className="text-sm font-medium text-[#174D38]">
                भाषा सेतु <span className="text-[#B85D3B] mx-1.5">·</span>
                <span className="text-[#526057]">{t.tagline}</span>
              </p>

              <h1
                className="mt-4 font-display font-semibold tracking-tight text-[#202923] leading-[1.06]"
                style={{ fontSize: 'clamp(2.25rem, 4.3vw, 3.65rem)' }}
              >
                {t.heroTitle}
              </h1>

              <p className="mt-5 text-base sm:text-lg text-[#526057] leading-relaxed max-w-xl">
                {t.heroSubtitle}
              </p>

              {/* Primary action row */}
              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onJumpToRoute('tutor')}
                  className="inline-flex items-center gap-2 rounded-full bg-[#174D38] px-6 py-3.5 text-sm font-medium text-[#FAF9F6] hover:bg-[#113A2A] transition-all shadow-sm min-h-[48px] whitespace-nowrap"
                >
                  <span>{t.getStarted}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>

                <button
                  type="button"
                  onClick={onOpenVoiceMode}
                  className="inline-flex items-center gap-2.5 rounded-full bg-[#111315] pl-3 pr-5 py-2.5 text-sm font-medium text-white hover:bg-black transition-all shadow-sm min-h-[48px] whitespace-nowrap"
                >
                  <span className="w-7 h-7 rounded-full bg-gradient-to-tr from-[#6B9BFF] via-[#A9CBFF] to-white flex items-center justify-center">
                    <AudioLines className="w-3.5 h-3.5 text-[#0E1729]" aria-hidden="true" />
                  </span>
                  <span>{t.talkVoiceTutor}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onJumpToRoute('visual-lesson')}
                  className="inline-flex items-center gap-2 rounded-full border border-[#B85D3B]/40 bg-[#FBF1EC] px-5 py-3.5 text-sm font-medium text-[#B85D3B] hover:bg-[#F5E4DC] transition-all min-h-[48px] whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>Try Visual Lesson Player</span>
                </button>
              </div>

              {/* Interactive Multilingual Live Bridge Card */}
              <div className="mt-8 rounded-3xl border border-[#E4E7E1] bg-white p-5 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#EEF0EC]">
                  <span className="text-xs font-medium text-[#526057]">
                    Switch language live across the product
                  </span>
                  <div className="flex flex-wrap items-center gap-1" role="tablist">
                    {QUICK_PREVIEW_LANGS.map((lang) => (
                      <button
                        key={lang}
                        type="button"
                        role="tab"
                        aria-selected={previewLang === lang}
                        onClick={() => {
                          setPreviewLang(lang);
                          onChangeUiLanguage(lang);
                        }}
                        className={`px-2.5 py-1 text-xs font-medium rounded-full transition-colors min-h-[30px] ${
                          previewLang === lang
                            ? 'bg-[#174D38] text-[#FAF9F6]'
                            : 'text-[#526057] hover:bg-[#E8F0E9]'
                        }`}
                      >
                        {lang}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-3.5 space-y-2">
                  <p className="text-xs sm:text-sm text-[#526057]">{preview.teacher}</p>
                  <p className="text-sm sm:text-base font-semibold text-[#174D38] leading-snug">
                    {preview.bridge}
                  </p>
                  <p className="text-xs font-mono text-[#526057]">{preview.phonetic}</p>
                  <p className="text-xs text-[#B85D3B] pt-0.5">{preview.note}</p>
                </div>
              </div>
            </motion.div>

            {/* Editorial Illustration Frame */}
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5, ease: 'easeOut', delay: 0.08 }}
              className="lg:col-span-6"
            >
              <div className="overflow-hidden rounded-[28px] border border-[#E4E7E1] bg-[#E8F0E9] shadow-md">
                <ResilientImage
                  src={APP_IMAGES.heroClassroom}
                  alt="A primary school teacher in India explaining an illustrated lesson under sal trees to smiling young children"
                  fallbackTitle="Multilingual Classroom"
                  className="h-full w-full object-cover aspect-[4/3] min-h-[300px]"
                />
              </div>
            </motion.div>
          </div>

          {/* Grounded Product Highlights Strip */}
          <div className="mt-14 grid grid-cols-2 lg:grid-cols-4 gap-6 border-t border-[#E4E7E1] pt-8">
            <div>
              <p className="font-display text-2xl font-semibold text-[#174D38] tabular-nums">
                15 Languages
              </p>
              <p className="mt-1 text-sm text-[#526057]">
                Pan-India languages + Ho, Mundari &amp; Santhali
              </p>
            </div>
            <div>
              <p className="font-display text-2xl font-semibold text-[#174D38]">Voice-to-Voice</p>
              <p className="mt-1 text-sm text-[#526057]">
                Speak naturally and hear instant Groq voice answers
              </p>
            </div>
            <div>
              <p className="font-display text-2xl font-semibold text-[#174D38]">Offline Ready</p>
              <p className="mt-1 text-sm text-[#526057]">
                Installable PWA with locally saved lessons &amp; quizzes
              </p>
            </div>
            <div>
              <p className="font-display text-2xl font-semibold text-[#174D38]">Family Cards</p>
              <p className="mt-1 text-sm text-[#526057]">
                One-tap WhatsApp bilingual study cards for home
              </p>
            </div>
          </div>
        </section>

        {/* Product Showcase Bento */}
        <section id="features" className="border-t border-[#E4E7E1] bg-white py-16 lg:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-[#B85D3B]">Designed Like a Modern Companion</p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-[#202923]">
                Voice tutoring, live classrooms, and lesson creation in one serene workspace
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 rounded-3xl border border-[#E4E7E1] bg-[#111315] text-white p-7 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-xs font-medium text-[#A6C8FF]">
                      01 · Voice-to-Voice Mode
                    </span>
                    <AudioLines className="w-5 h-5 text-[#A6C8FF]" aria-hidden="true" />
                  </div>
                  <h3 className="mt-3 font-display text-2xl sm:text-3xl font-semibold">
                    Speak in any Indian language. Hear clear explanations back.
                  </h3>
                  <p className="mt-3 text-sm sm:text-base text-white/70 leading-relaxed">
                    Tap the glowing orb to ask about science, math, coding, or homework in Hindi,
                    Tamil, Bengali, Telugu, Marathi, English, or Jharkhand bridge languages.
                  </p>
                </div>
                <div className="mt-7 pt-5 border-t border-white/10 flex items-center justify-between">
                  <span className="text-xs text-white/55">Works via tap, hold, or text-to-voice</span>
                  <button
                    type="button"
                    onClick={onOpenVoiceMode}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white text-black px-4 py-2 text-xs font-semibold hover:bg-neutral-200 transition-colors"
                  >
                    <span>Open Voice Orb</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-3xl border border-[#E4E7E1] bg-[#E8F0E9]/60 p-7 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-xs font-medium text-[#526057]">02 · AI Tutor Chat</span>
                    <GraduationCap className="w-5 h-5 text-[#174D38]" aria-hidden="true" />
                  </div>
                  <h3 className="mt-3 font-display text-2xl font-semibold text-[#202923]">
                    Step-by-step multilingual explanations
                  </h3>
                  <p className="mt-3 text-sm sm:text-base text-[#526057] leading-relaxed">
                    Every answer arrives in your chosen language, simple Hindi, and English with
                    familiar everyday Indian examples and key vocabulary.
                  </p>
                </div>
                <div className="mt-6 pt-5 border-t border-[#DCE3DD]">
                  <button
                    type="button"
                    onClick={() => onJumpToRoute('tutor')}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#174D38] hover:underline"
                  >
                    <span>Start asking questions</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-3xl border border-[#E4E7E1] bg-[#FAF9F6] p-7 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-xs font-medium text-[#526057]">03 · Live Classroom</span>
                    <Mic className="w-5 h-5 text-[#174D38]" aria-hidden="true" />
                  </div>
                  <h3 className="mt-3 font-display text-2xl font-semibold text-[#202923]">
                    Real-time teacher &amp; student bridge
                  </h3>
                  <p className="mt-3 text-sm sm:text-base text-[#526057] leading-relaxed">
                    Translate classroom turns live with pronunciation guides, word bridges, and
                    transparent tribal-dialect verification prompts.
                  </p>
                </div>
                <div className="mt-6 pt-5 border-t border-[#E4E7E1]">
                  <button
                    type="button"
                    onClick={() => onJumpToRoute('classroom')}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#174D38] hover:underline"
                  >
                    <span>Open Live Classroom</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7 rounded-3xl border border-[#E4E7E1] bg-[#FAF9F6] p-7 sm:p-8 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-xs font-medium text-[#526057]">
                      04 · Worksheets, Lexicon &amp; Family Sharing
                    </span>
                    <div className="flex items-center gap-2 text-[#174D38]">
                      <FileText className="w-4 h-4" aria-hidden="true" />
                      <MessageCircle className="w-4 h-4 text-[#B85D3B]" aria-hidden="true" />
                    </div>
                  </div>
                  <h3 className="mt-3 font-display text-2xl font-semibold text-[#202923]">
                    Printable worksheets, flashcards &amp; WhatsApp study cards
                  </h3>
                  <p className="mt-3 text-sm sm:text-base text-[#526057] leading-relaxed">
                    Generate multilingual lessons, interactive flashcards, and quizzes in seconds,
                    explore verified Ho, Mundari, and Santhali words, and send family-friendly
                    cards home over WhatsApp.
                  </p>
                </div>
                <div className="mt-6 pt-5 border-t border-[#E4E7E1] flex flex-wrap items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => onJumpToRoute('generator')}
                    className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#174D38] hover:underline"
                  >
                    <span>Open Lesson Studio</span>
                    <ArrowRight className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onGetStarted(uiLanguage)}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#526057] hover:text-[#174D38]"
                  >
                    <span>Role setup</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Supported Languages Showcase */}
        <section id="languages" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 lg:py-24">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-[#B85D3B]">15 Indian Languages</p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-semibold text-[#202923]">
                Switch the entire app into your language with one tap
              </h2>
            </div>
            <p className="text-sm text-[#526057] max-w-md">
              Includes full multilingual UI and AI tutoring across 12 major Indian languages plus
              honest, community-verified bridges for Jharkhand&apos;s Ho, Mundari, and Santhali.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
            {ALL_APP_LANGUAGES.map((lang) => {
              const active = uiLanguage === lang.id;
              return (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => onChangeUiLanguage(lang.id)}
                  className={`text-left rounded-2xl border p-4 transition-all ${
                    active
                      ? 'border-[#174D38] bg-[#174D38] text-[#FAF9F6] shadow-sm'
                      : 'border-[#E4E7E1] bg-white hover:border-[#174D38]/40 text-[#202923]'
                  }`}
                >
                  <span className="block font-display text-lg font-semibold leading-tight">
                    {lang.native}
                  </span>
                  <span
                    className={`block text-xs mt-1 ${
                      active ? 'text-[#E8F0E9]' : 'text-[#526057]'
                    }`}
                  >
                    {lang.label} · {lang.greeting}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Transparent Tribal Language Honesty Row */}
          <div className="mt-8 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {SUPPORTED_LANGUAGES.map((lang) => (
              <div
                key={lang.id}
                className="rounded-2xl border border-[#E4E7E1] bg-white p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="font-display text-xl font-semibold text-[#202923]">{lang.id}</h3>
                    <span className="text-xs font-medium text-[#174D38]">{lang.nativeName}</span>
                  </div>
                  <p className="mt-1 text-xs text-[#526057]">{lang.regions}</p>
                </div>
                <p className="mt-3 pt-3 border-t border-[#EEF0EC] text-xs text-[#526057] leading-relaxed">
                  {lang.supportSummary}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Offline Section */}
        <section id="offline" className="border-t border-[#E4E7E1] bg-white py-16 lg:py-24">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-6 overflow-hidden rounded-[28px] border border-[#E4E7E1] bg-[#E8F0E9]">
              <ResilientImage
                src={APP_IMAGES.offlineVillage}
                alt="A rural primary schoolhouse surrounded by sal forests with a mother and child studying together outdoors"
                fallbackTitle="Offline Rural Learning"
                className="w-full h-full object-cover aspect-[16/10]"
              />
            </div>

            <div className="lg:col-span-6 space-y-5">
              <div className="flex items-center gap-2 text-sm font-medium text-[#174D38]">
                <WifiOff className="w-4 h-4" aria-hidden="true" />
                <span>Works Offline on Low-Cost Android Phones</span>
              </div>
              <h2 className="font-display text-3xl sm:text-4xl font-semibold text-[#202923]">
                Keep learning even when village mobile signals drop
              </h2>
              <p className="text-base text-[#526057] leading-relaxed">
                Install Bhasha Setu as a lightweight app. Your saved lessons, interactive quizzes,
                and verified tribal vocabulary library remain available anytime without internet.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <PWAInstallButton variant="primary" showFallbackInfo />
                <button
                  type="button"
                  onClick={() => onJumpToRoute('saved')}
                  className="inline-flex items-center gap-2 rounded-full border border-[#DCE3DD] bg-[#FAF9F6] px-5 py-2.5 text-sm font-medium text-[#202923] hover:bg-[#E8F0E9] transition-colors min-h-[44px]"
                >
                  <BookMarked className="w-4 h-4 text-[#174D38]" aria-hidden="true" />
                  <span>{t.navSaved}</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#E4E7E1] bg-[#FAF9F6] py-10">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
          <div>
            <p className="font-display text-lg font-semibold text-[#174D38]">
              Bhasha Setu · भाषा सेतु
            </p>
            <p className="mt-1 text-xs text-[#526057]">
              Vernacular Pedagogy &amp; Voice AI Learning · SIH26042
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-[#526057]">
            <button type="button" onClick={onOpenVoiceMode} className="hover:text-[#174D38]">
              {t.liveVoiceCta}
            </button>
            <button type="button" onClick={() => onJumpToRoute('tutor')} className="hover:text-[#174D38]">
              {t.navTutor}
            </button>
            <button type="button" onClick={() => onJumpToRoute('classroom')} className="hover:text-[#174D38]">
              {t.navClassroom}
            </button>
            <button type="button" onClick={() => onOpenAuth('login')} className="hover:text-[#174D38]">
              {t.logIn}
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
