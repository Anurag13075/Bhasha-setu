import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Brain,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Droplets,
  Flame,
  Globe,
  Leaf,
  Loader2,
  Network,
  Pause,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
  Sun,
  Trophy,
  Volume2,
  XCircle,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { ALL_APP_LANGUAGES } from '../data/i18n';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useBrowserSpeech } from '../hooks/useSpeech';
import { requestVisualLesson } from '../services/api';
import type {
  SavedLesson,
  ShareCardData,
  UserProfile,
  VisualLessonResult,
} from '../types';

interface VisualLessonStudioProps {
  profile: UserProfile;
  onSaveLesson: (lesson: SavedLesson) => void;
  onShareCard: (card: ShareCardData) => void;
}

// Instant pre-loaded playable lesson so the screen is ALIVE the moment it opens!
const STARTER_LESSON: VisualLessonResult = {
  detectedLanguage: 'Hindi',
  title: 'बारिश कैसे होती है?',
  subtitle: 'Monsoon Water Cycle · 4-Step Animated Lesson',
  slides: [
    {
      tag: 'HOOK',
      headline: 'सूरज पानी को आसमान में भेजता है',
      bigToken: 'भाप ↑',
      body: 'गर्मी में तालाब, नदी और समुद्र का पानी अदृश्य भाप बनकर ऊपर उठता है।',
      indianExample: 'धूप में सूखते हुए गीले कपड़े — पानी हवा में भाप बनकर उड़ जाता है।',
      iconKey: 'sun',
      narration: 'गर्मी में सूरज की रोशनी से नदी और तालाब का पानी भाप बनकर आसमान में ऊपर उठता है।',
    },
    {
      tag: 'HOW IT WORKS',
      headline: 'ऊपर ठंडी हवा से बादल बनते हैं',
      bigToken: 'ठंड → बादल',
      body: 'आसमान में ऊँचाई पर भाप ठंडी होकर लाखों नन्ही पानी की बूँदों में बदल जाती है।',
      indianExample: 'ठंडे पानी के गिलास के बाहर जैसी बूँदें जमती हैं, वैसे ही बादल बनते हैं।',
      iconKey: 'droplets',
      narration: 'ऊँचे आसमान में ठंडी हवा मिलते ही भाप छोटी-छोटी बूँदों में जमकर काले बादल बना लेती है।',
    },
    {
      tag: 'THE MOMENT',
      headline: 'भारी बूँदें धरती पर बरसती हैं',
      bigToken: 'गुरुत्वाकर्षण ↓',
      body: 'जब बूँदें जुड़कर भारी हो जाती हैं, हवा उन्हें रोक नहीं पाती और बारिश शुरू होती है।',
      indianExample: 'जून-जुलाई में झारखंड के खेतों पर मॉनसून की पहली तेज़ बौछार।',
      iconKey: 'zap',
      narration: 'जब बादल की बूँदें भारी हो जाती हैं, तो वे बारिश बनकर खेतों और नदियों में गिर पड़ती हैं।',
    },
    {
      tag: 'BIG TAKEAWAY',
      headline: 'यह चक्र कभी नहीं रुकता',
      bigToken: '3 चरण',
      body: 'वाष्पीकरण → संघनन → वर्षा। यही चक्र हमारी फसलों, नदियों और जीवन को चलाता है।',
      indianExample: 'आज की बारिश का पानी कल फिर नदी से भाप बनकर नया बादल बनेगा।',
      iconKey: 'trophy',
      narration: 'वाष्पीकरण, संघनन और वर्षा — यही चक्र हमारी धरती को हरा-भरा रखता है।',
    },
  ],
  mindMap: {
    center: 'बारिश का चक्र',
    nodes: [
      {
        id: 'n1',
        label: 'वाष्पीकरण',
        sublabel: 'Evaporation',
        detail: 'सूरज की गर्मी से नदी और तालाब का पानी भाप बनकर ऊपर हवा में उठता है।',
      },
      {
        id: 'n2',
        label: 'संघनन',
        sublabel: 'Condensation',
        detail: 'ऊपर ठंडी हवा से भाप दोबारा नन्ही पानी की बूँदों और बादलों में बदल जाती है।',
      },
      {
        id: 'n3',
        label: 'वर्षा',
        sublabel: 'Precipitation',
        detail: 'बूँदें आपस में जुड़कर भारी होती हैं और बारिश बनकर धरती पर गिरती हैं।',
      },
      {
        id: 'n4',
        label: 'संग्रह',
        sublabel: 'Collection',
        detail: 'बरसा हुआ पानी खेतों, कुओं, नदियों और समुद्र में फिर से जमा हो जाता है।',
      },
    ],
  },
  quiz: [
    {
      question: 'पानी को भाप बनाने में सबसे बड़ी मदद कौन करता है?',
      options: ['चाँद', 'सूरज की गर्मी', 'पत्थर', 'पेड़ की जड़ें'],
      correctIndex: 1,
      explanation: 'सूरज की गर्मी से पानी गर्म होकर भाप (वाष्प) बनता है और ऊपर उठता है।',
    },
    {
      question: 'ऊपर आसमान में भाप ठंडी होकर क्या बनती है?',
      options: ['धुआँ', 'मिट्टी', 'बादल की बूँदें', 'रेत'],
      correctIndex: 2,
      explanation: 'ठंडी हवा में भाप संघनित होकर छोटी पानी की बूँदों यानी बादलों में बदलती है।',
    },
    {
      question: 'बारिश के बादल आखिर धरती पर क्यों बरसते हैं?',
      options: ['बूँदें भारी हो जाती हैं', 'हवा रुक जाती है', 'तारे खींचते हैं', 'रात हो जाती है'],
      correctIndex: 0,
      explanation: 'बूँदें जुड़कर भारी हो जाती हैं और गुरुत्वाकर्षण उन्हें नीचे बारिश के रूप में खींच लेता है।',
    },
  ],
};

const DEMO_TOPICS = [
  { label: 'Photosynthesis (हिन्दी)', topic: 'पौधे खाना कैसे बनाते हैं', lang: 'Hindi' },
  { label: "Newton's 3rd Law (EN)", topic: "Newton's Third Law of Motion", lang: 'English' },
  { label: 'Solar System (தமிழ்)', topic: 'சூரிய குடும்பம்', lang: 'Tamil' },
  { label: 'Black Holes (বাংলা)', topic: 'ব্ল্যাক হোল কী?', lang: 'Bengali' },
  { label: 'Fractions w/ Roti (Hinglish)', topic: 'Fractions using roti sharing', lang: 'Hinglish' },
];

type StudioTab = 'slides' | 'map' | 'quiz';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  sparkles: Sparkles,
  sun: Sun,
  droplets: Droplets,
  zap: Zap,
  globe: Globe,
  leaf: Leaf,
  compass: Compass,
  flame: Flame,
  brain: Brain,
  trophy: Trophy,
};

const NODE_POSITIONS = [
  { x: 18, y: 26 },
  { x: 82, y: 26 },
  { x: 18, y: 74 },
  { x: 82, y: 74 },
];

export const VisualLessonStudio: React.FC<VisualLessonStudioProps> = ({
  profile,
  onSaveLesson,
  onShareCard,
}) => {
  const isOnline = useOnlineStatus();
  const { hasTTS, speakText, stopSpeaking } = useBrowserSpeech(profile.speechRate);

  const [topicInput, setTopicInput] = useState('');
  const [targetLang, setTargetLang] = useState('Auto (Any Language)');
  const [grade, setGrade] = useState('Class 8');

  const [lesson, setLesson] = useState<VisualLessonResult>(STARTER_LESSON);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const [activeTab, setActiveTab] = useState<StudioTab>('slides');
  const [slideIdx, setSlideIdx] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    STARTER_LESSON.mindMap.nodes[0]?.id ?? null
  );

  // Quiz state
  const [quizIdx, setQuizIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [quizDone, setQuizDone] = useState(false);

  const autoPlayTimerRef = useRef<number | null>(null);

  const clearAutoPlay = useCallback(() => {
    if (autoPlayTimerRef.current) {
      window.clearTimeout(autoPlayTimerRef.current);
      autoPlayTimerRef.current = null;
    }
  }, []);

  const stopCinema = useCallback(() => {
    setIsPlaying(false);
    clearAutoPlay();
    stopSpeaking();
  }, [clearAutoPlay, stopSpeaking]);

  useEffect(() => {
    return () => {
      clearAutoPlay();
      stopSpeaking();
    };
  }, [clearAutoPlay, stopSpeaking]);

  // Auto-advance slideshow with voice narration during Play mode
  useEffect(() => {
    clearAutoPlay();
    if (!isPlaying || activeTab !== 'slides') return;
    const currentSlide = lesson.slides[slideIdx];
    if (!currentSlide) {
      setIsPlaying(false);
      return;
    }

    if (hasTTS && currentSlide.narration) {
      speakText(currentSlide.narration, lesson.detectedLanguage);
    }

    const durationMs = Math.max(4200, Math.min(7500, currentSlide.narration.length * 75));
    autoPlayTimerRef.current = window.setTimeout(() => {
      if (slideIdx < lesson.slides.length - 1) {
        setSlideIdx((prev) => prev + 1);
      } else {
        setIsPlaying(false);
        setActiveTab('quiz');
      }
    }, durationMs);

    return clearAutoPlay;
  }, [isPlaying, activeTab, slideIdx, lesson, hasTTS, speakText, clearAutoPlay]);

  const handleGenerate = async (overrideTopic?: string, overrideLang?: string) => {
    const query = (overrideTopic ?? topicInput).trim();
    const lang = overrideLang ?? targetLang;
    if (!query || loading) return;
    if (!isOnline) {
      setError('Connect to the internet to generate a new visual lesson.');
      return;
    }

    stopCinema();
    setLoading(true);
    setError(null);
    setSaved(false);

    try {
      const data = await requestVisualLesson({ topic: query, language: lang, grade });
      setLesson(data);
      setSlideIdx(0);
      setActiveTab('slides');
      setSelectedNodeId(data.mindMap.nodes[0]?.id ?? null);
      setQuizIdx(0);
      setSelectedOption(null);
      setScore(0);
      setStreak(0);
      setQuizDone(false);
      setTopicInput('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build visual lesson.');
    } finally {
      setLoading(false);
    }
  };

  const handleAnswerQuiz = (optionIdx: number) => {
    if (selectedOption !== null) return;
    const q = lesson.quiz[quizIdx];
    if (!q) return;
    setSelectedOption(optionIdx);
    const correct = optionIdx === q.correctIndex;
    if (correct) {
      setScore((s) => s + 10);
      setStreak((st) => st + 1);
    } else {
      setStreak(0);
    }
    if (hasTTS && q.explanation) {
      speakText(q.explanation, lesson.detectedLanguage);
    }
  };

  const handleNextQuestion = () => {
    stopSpeaking();
    if (quizIdx < lesson.quiz.length - 1) {
      setQuizIdx((i) => i + 1);
      setSelectedOption(null);
    } else {
      setQuizDone(true);
    }
  };

  const handleReplayQuiz = () => {
    stopSpeaking();
    setQuizIdx(0);
    setSelectedOption(null);
    setScore(0);
    setStreak(0);
    setQuizDone(false);
  };

  const handleSave = () => {
    onSaveLesson({
      id: `visual-${Date.now()}`,
      title: `Visual Lesson: ${lesson.title}`,
      type: 'tutor-lesson',
      subject: lesson.subtitle || 'Visual Lesson',
      grade,
      languagePair: lesson.detectedLanguage,
      summaryHindi: lesson.slides[0]?.body || lesson.subtitle,
      summaryBridge: lesson.slides[lesson.slides.length - 1]?.headline || lesson.title,
      bodyText: lesson.slides
        .map((s, i) => `Slide ${i + 1} (${s.tag}): ${s.headline}\n${s.body}\nExample: ${s.indianExample}`)
        .join('\n\n'),
      createdAt: new Date().toLocaleDateString(),
    });
    setSaved(true);
  };

  const currentSlide = lesson.slides[slideIdx] ?? lesson.slides[0];
  const SlideIcon = ICON_MAP[currentSlide?.iconKey || 'sparkles'] || Sparkles;
  const activeNode =
    lesson.mindMap.nodes.find((n) => n.id === selectedNodeId) ?? lesson.mindMap.nodes[0];
  const currentQ = lesson.quiz[quizIdx];

  return (
    <div className="space-y-6">
      {/* Header + Generator Bar */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 border-b border-[#DCE3DD] pb-4">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B85D3B]">
              <Play className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
              <span>Interactive Lesson Player · Any Indian Language</span>
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold text-[#202923]">
              Visual Lesson Studio
            </h1>
            <p className="mt-1 text-sm text-[#526057]">
              Type any topic — watch it turn into an <strong>animated narrated slideshow</strong>,{' '}
              <strong>clickable mind map</strong>, and <strong>scored quiz game</strong> in ~1s.
            </p>
          </div>
          {typeof lesson.latencyMs === 'number' && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#111315] px-3 py-1.5 text-xs font-mono text-[#99BEFF] shrink-0 self-start sm:self-auto">
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Built in {(lesson.latencyMs / 1000).toFixed(2)}s</span>
            </span>
          )}
        </div>

        {/* One-Row Clean Generator */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleGenerate();
          }}
          className="rounded-3xl border border-[#DCE3DD] bg-white p-2.5 shadow-xs flex flex-col md:flex-row items-stretch md:items-center gap-2"
        >
          <input
            type="text"
            value={topicInput}
            onChange={(e) => setTopicInput(e.target.value)}
            placeholder="Type any topic in Hindi, English, Tamil, Bengali, Haryanvi..."
            className="flex-1 bg-transparent px-4 py-2.5 text-sm sm:text-[15px] text-[#202923] placeholder:text-[#526057]/70 focus:outline-none min-w-0"
          />

          <div className="flex items-center gap-2 px-1 md:px-0">
            <select
              aria-label="Lesson language"
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value)}
              className="rounded-2xl border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-[#202923] min-h-[42px]"
            >
              <option value="Auto (Any Language)">Auto (Any Lang)</option>
              {ALL_APP_LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.native}
                </option>
              ))}
            </select>

            <select
              aria-label="Class level"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="rounded-2xl border border-[#DCE3DD] bg-[#FAF9F6] px-2.5 py-2 text-xs font-medium text-[#202923] min-h-[42px] hidden sm:block"
            >
              <option value="Class 3">Class 3</option>
              <option value="Class 5">Class 5</option>
              <option value="Class 8">Class 8</option>
              <option value="Class 10">Class 10</option>
              <option value="College">College</option>
            </select>

            <button
              type="submit"
              disabled={loading || !topicInput.trim() || !isOnline}
              className="inline-flex items-center justify-center gap-1.5 rounded-2xl bg-[#174D38] hover:bg-[#113A2A] px-5 py-2.5 text-sm font-medium text-[#FAF9F6] transition-all disabled:opacity-50 min-h-[42px] shrink-0"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Creating...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" aria-hidden="true" />
                  <span>Build Lesson</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Instant One-Click Topic Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {DEMO_TOPICS.map((demo) => (
            <button
              key={demo.label}
              type="button"
              disabled={loading || !isOnline}
              onClick={() => {
                setTargetLang(demo.lang);
                handleGenerate(demo.topic, demo.lang);
              }}
              className="rounded-full border border-[#DCE3DD] bg-white hover:border-[#174D38] hover:bg-[#E8F0E9]/70 px-3.5 py-1.5 text-xs font-medium text-[#202923] transition-all disabled:opacity-50"
            >
              {demo.label}
            </button>
          ))}
        </div>

        {error && (
          <div className="rounded-2xl border border-[#B85D3B]/35 bg-[#FBF1EC] px-4 py-2.5 text-xs text-[#B85D3B]">
            {error}
          </div>
        )}
      </div>

      {/* Mode Switcher Bar (Slides / Mind Map / Quiz Game) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-2xl border border-[#DCE3DD] bg-[#F4F3EE] p-1 gap-1">
          {(
            [
              { id: 'slides', label: 'Story Slides', icon: Play },
              { id: 'map', label: 'Mind Map', icon: Network },
              { id: 'quiz', label: 'Quick Quiz', icon: Trophy },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  if (tab.id !== 'slides') stopCinema();
                  setActiveTab(tab.id);
                }}
                className={`relative inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs sm:text-sm font-medium transition-colors min-h-[40px] ${
                  active ? 'text-[#174D38]' : 'text-[#526057] hover:text-[#202923]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="visual-lesson-tab-pill"
                    className="absolute inset-0 rounded-xl bg-white shadow-xs"
                    transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                  />
                )}
                <Icon className="w-4 h-4 relative z-10" aria-hidden="true" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-[#526057] hidden sm:inline">
            {lesson.detectedLanguage}
          </span>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE3DD] bg-white px-3.5 py-2 text-xs font-medium text-[#202923] hover:bg-[#E8F0E9]"
          >
            {saved ? <Check className="w-3.5 h-3.5 text-[#174D38]" /> : <BookmarkPlus className="w-3.5 h-3.5 text-[#174D38]" />}
            <span>{saved ? 'Saved' : 'Save'}</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onShareCard({
                topic: lesson.title,
                hindiText: lesson.slides[0]?.headline,
                shortExplanation: lesson.slides.map((s) => s.headline).join(' → '),
                languageLabel: `${lesson.detectedLanguage} · Visual Lesson`,
                gradeOrSubject: grade,
                keyWords: lesson.mindMap.nodes.map((n) => n.label),
              })
            }
            className="inline-flex items-center gap-1.5 rounded-full bg-[#174D38] px-3.5 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#113A2A]"
          >
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Share</span>
          </button>
        </div>
      </div>

      {/* MAIN INTERACTIVE STAGE */}
      {activeTab === 'slides' && currentSlide && (
        <div className="rounded-3xl border border-[#DCE3DD] bg-white shadow-sm overflow-hidden">
          {/* Top Cinema Progress Bars */}
          <div className="grid grid-cols-4 gap-1.5 p-4 pb-0">
            {lesson.slides.map((s, i) => (
              <button
                key={`${s.tag}-${i}`}
                type="button"
                onClick={() => setSlideIdx(i)}
                aria-label={`Jump to slide ${i + 1}`}
                className="h-1.5 rounded-full bg-[#EEF0EC] overflow-hidden"
              >
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    i < slideIdx
                      ? 'w-full bg-[#174D38]'
                      : i === slideIdx
                        ? isPlaying
                          ? 'w-full bg-[#B85D3B] animate-pulse'
                          : 'w-full bg-[#174D38]'
                        : 'w-0'
                  }`}
                />
              </button>
            ))}
          </div>

          {/* Animated Slide Body */}
          <AnimatePresence mode="wait">
            <motion.div
              key={`${lesson.title}-${slideIdx}`}
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -24 }}
              transition={{ duration: 0.28, ease: 'easeOut' }}
              className="p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center min-h-[340px]"
            >
              {/* Left Big Visual Badge */}
              <div className="lg:col-span-5 flex flex-col items-center justify-center rounded-3xl bg-[#174D38] text-[#FAF9F6] p-8 sm:p-10 text-center min-h-[240px] relative overflow-hidden">
                <div className="absolute -top-12 -right-12 w-40 h-40 rounded-full bg-white/8" />
                <div className="absolute -bottom-10 -left-10 w-32 h-32 rounded-full bg-[#B85D3B]/35" />
                <span className="relative z-10 w-16 h-16 rounded-2xl bg-white/15 flex items-center justify-center mb-5">
                  <SlideIcon className="w-8 h-8 text-[#E8F0E9]" aria-hidden="true" />
                </span>
                <span className="relative z-10 text-[11px] font-mono uppercase tracking-[0.18em] text-[#A6D7BE]">
                  {currentSlide.tag} · 0{slideIdx + 1}/0{lesson.slides.length}
                </span>
                <p
                  className="relative z-10 mt-2 font-display font-semibold tracking-tight leading-tight"
                  style={{ fontSize: 'clamp(1.75rem, 3.2vw, 2.5rem)' }}
                >
                  {currentSlide.bigToken}
                </p>
              </div>

              {/* Right Crisp Explanation */}
              <div className="lg:col-span-7 space-y-5">
                <div>
                  <p className="text-xs font-medium text-[#526057]">{lesson.title}</p>
                  <h2
                    className="mt-1.5 font-display font-semibold text-[#202923] leading-[1.15]"
                    style={{ fontSize: 'clamp(1.5rem, 2.8vw, 2.25rem)' }}
                  >
                    {currentSlide.headline}
                  </h2>
                </div>

                <p className="text-base sm:text-lg text-[#202923]/90 leading-relaxed">
                  {currentSlide.body}
                </p>

                <div className="rounded-2xl bg-[#FBF1EC] border border-[#B85D3B]/20 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-[#B85D3B]">
                    Everyday Example
                  </p>
                  <p className="mt-1 text-sm font-medium text-[#202923] leading-relaxed">
                    {currentSlide.indianExample}
                  </p>
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Bottom Cinema Playback Controls */}
          <div className="border-t border-[#EEF0EC] bg-[#FAF9F6] px-5 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (isPlaying) {
                    stopCinema();
                  } else {
                    setIsPlaying(true);
                  }
                }}
                className="inline-flex items-center gap-2 rounded-full bg-[#174D38] hover:bg-[#113A2A] px-5 py-2.5 text-sm font-medium text-[#FAF9F6] shadow-xs min-h-[42px]"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
                    <span>Pause Lesson</span>
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                    <span>Auto-Play Lesson</span>
                  </>
                )}
              </button>

              {hasTTS && (
                <button
                  type="button"
                  onClick={() => speakText(currentSlide.narration, lesson.detectedLanguage)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE3DD] bg-white px-4 py-2.5 text-xs font-medium text-[#174D38] hover:bg-[#E8F0E9] min-h-[42px]"
                >
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                  <span>Read Slide</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={slideIdx === 0}
                onClick={() => {
                  stopCinema();
                  setSlideIdx((i) => Math.max(0, i - 1));
                }}
                className="w-10 h-10 rounded-full border border-[#DCE3DD] bg-white hover:bg-[#E8F0E9] flex items-center justify-center disabled:opacity-40"
                aria-label="Previous slide"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <span className="text-xs font-mono text-[#526057] w-12 text-center">
                {slideIdx + 1} / {lesson.slides.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  stopCinema();
                  if (slideIdx < lesson.slides.length - 1) {
                    setSlideIdx((i) => i + 1);
                  } else {
                    setActiveTab('quiz');
                  }
                }}
                className="w-10 h-10 rounded-full border border-[#DCE3DD] bg-white hover:bg-[#E8F0E9] flex items-center justify-center"
                aria-label={slideIdx < lesson.slides.length - 1 ? 'Next slide' : 'Start quiz'}
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: INTERACTIVE CLICKABLE MIND MAP */}
      {activeTab === 'map' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          <div className="lg:col-span-7 rounded-3xl border border-[#DCE3DD] bg-white p-5 sm:p-6 shadow-sm">
            <p className="text-xs font-medium text-[#526057] mb-3">
              Tap any branch node to explore &amp; hear it explained aloud
            </p>
            <div className="relative w-full aspect-[4/3] sm:aspect-[16/10] bg-[#FAF9F6] rounded-2xl border border-[#EEF0EC] overflow-hidden">
              {/* Connecting curved SVG lines */}
              <svg
                className="absolute inset-0 w-full h-full pointer-events-none"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                {lesson.mindMap.nodes.map((n, i) => {
                  const pos = NODE_POSITIONS[i] || NODE_POSITIONS[0];
                  const isActive = n.id === activeNode?.id;
                  return (
                    <line
                      key={n.id}
                      x1="50"
                      y1="50"
                      x2={pos.x}
                      y2={pos.y}
                      stroke={isActive ? '#B85D3B' : '#C6D2C8'}
                      strokeWidth={isActive ? '1.3' : '0.8'}
                      strokeDasharray={isActive ? '0' : '2 2'}
                    />
                  );
                })}
              </svg>

              {/* Center Hub */}
              <div
                style={{ left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }}
                className="absolute z-10 max-w-[160px] rounded-2xl bg-[#174D38] text-[#FAF9F6] px-4 py-3 text-center shadow-lg"
              >
                <p className="font-display text-sm sm:text-base font-semibold leading-tight">
                  {lesson.mindMap.center}
                </p>
              </div>

              {/* 4 Clickable Branch Nodes */}
              {lesson.mindMap.nodes.map((n, i) => {
                const pos = NODE_POSITIONS[i] || NODE_POSITIONS[0];
                const isActive = n.id === activeNode?.id;
                return (
                  <motion.button
                    key={n.id}
                    type="button"
                    whileHover={{ scale: 1.06 }}
                    whileTap={{ scale: 0.96 }}
                    onClick={() => {
                      setSelectedNodeId(n.id);
                      if (hasTTS) speakText(`${n.label}. ${n.detail}`, lesson.detectedLanguage);
                    }}
                    style={{
                      left: `${pos.x}%`,
                      top: `${pos.y}%`,
                      transform: 'translate(-50%, -50%)',
                    }}
                    className={`absolute z-10 w-[132px] sm:w-[156px] rounded-2xl border px-3 py-2.5 text-center transition-all shadow-sm ${
                      isActive
                        ? 'bg-[#B85D3B] border-[#B85D3B] text-white'
                        : 'bg-white border-[#DCE3DD] text-[#202923] hover:border-[#174D38]'
                    }`}
                  >
                    <span className="block text-xs sm:text-sm font-semibold leading-snug">
                      {n.label}
                    </span>
                    <span
                      className={`block text-[10px] mt-0.5 ${
                        isActive ? 'text-white/80' : 'text-[#526057]'
                      }`}
                    >
                      {n.sublabel}
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </div>

          {/* Right Active Node Detail Card */}
          <div className="lg:col-span-5 rounded-3xl border border-[#DCE3DD] bg-[#174D38] text-[#FAF9F6] p-6 sm:p-8 flex flex-col justify-between shadow-sm">
            {activeNode && (
              <motion.div
                key={activeNode.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-4"
              >
                <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-[11px] font-mono text-[#CFE7DA]">
                  {activeNode.sublabel}
                </span>
                <h3 className="font-display text-3xl font-semibold leading-tight">
                  {activeNode.label}
                </h3>
                <p className="text-base text-[#E8F0E9] leading-relaxed">{activeNode.detail}</p>
              </motion.div>
            )}

            <div className="pt-6 mt-6 border-t border-white/15 flex flex-wrap gap-2">
              {hasTTS && activeNode && (
                <button
                  type="button"
                  onClick={() =>
                    speakText(`${activeNode.label}. ${activeNode.detail}`, lesson.detectedLanguage)
                  }
                  className="inline-flex items-center gap-1.5 rounded-full bg-white text-[#174D38] px-4 py-2 text-xs font-semibold hover:bg-[#E8F0E9]"
                >
                  <Volume2 className="w-4 h-4" aria-hidden="true" />
                  <span>Speak Node</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('quiz')}
                className="inline-flex items-center gap-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white px-4 py-2 text-xs font-medium"
              >
                <Trophy className="w-4 h-4" aria-hidden="true" />
                <span>Test Yourself →</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LIVE INTERACTIVE QUIZ GAME */}
      {activeTab === 'quiz' && (
        <div className="rounded-3xl border border-[#DCE3DD] bg-white p-6 sm:p-8 shadow-sm max-w-3xl mx-auto">
          {/* Score & Streak Header */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-5 border-b border-[#EEF0EC]">
            <div className="flex items-center gap-2.5">
              <span className="rounded-full bg-[#E8F0E9] px-3.5 py-1.5 text-xs font-semibold text-[#174D38] font-mono tabular-nums">
                Score: {score} XP
              </span>
              {streak >= 2 && (
                <span className="rounded-full bg-[#FBF1EC] px-3 py-1.5 text-xs font-semibold text-[#B85D3B]">
                  {streak}x Streak!
                </span>
              )}
            </div>
            <span className="text-xs font-mono text-[#526057]">
              {quizDone ? 'Complete!' : `Question ${quizIdx + 1} of ${lesson.quiz.length}`}
            </span>
          </div>

          {quizDone ? (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className="py-10 text-center space-y-5"
            >
              <span className="mx-auto w-16 h-16 rounded-2xl bg-[#E8F0E9] text-[#174D38] flex items-center justify-center">
                <Trophy className="w-8 h-8" aria-hidden="true" />
              </span>
              <div>
                <h2 className="font-display text-3xl font-semibold text-[#202923]">
                  {score} / {lesson.quiz.length * 10} XP!
                </h2>
                <p className="mt-2 text-sm text-[#526057]">
                  {score === lesson.quiz.length * 10
                    ? 'Perfect score — you mastered this lesson!'
                    : 'Great run! Replay or generate any new topic in seconds.'}
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2.5">
                <button
                  type="button"
                  onClick={handleReplayQuiz}
                  className="inline-flex items-center gap-2 rounded-full border border-[#DCE3DD] bg-[#FAF9F6] px-5 py-2.5 text-sm font-medium text-[#202923] hover:bg-[#E8F0E9]"
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>Replay Quiz</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('slides')}
                  className="inline-flex items-center gap-2 rounded-full bg-[#174D38] px-5 py-2.5 text-sm font-medium text-[#FAF9F6] hover:bg-[#113A2A]"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>Watch Slides Again</span>
                </button>
              </div>
            </motion.div>
          ) : (
            currentQ && (
              <motion.div
                key={quizIdx}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="pt-6 space-y-5"
              >
                <h3 className="font-display text-xl sm:text-2xl font-semibold text-[#202923] leading-snug">
                  {currentQ.question}
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {currentQ.options.map((opt, idx) => {
                    const answered = selectedOption !== null;
                    const isCorrect = idx === currentQ.correctIndex;
                    const isPicked = idx === selectedOption;
                    let cls =
                      'border-[#DCE3DD] bg-[#FAF9F6] hover:border-[#174D38] hover:bg-[#E8F0E9]/60 text-[#202923]';
                    if (answered) {
                      if (isCorrect) cls = 'border-[#174D38] bg-[#E8F0E9] text-[#174D38]';
                      else if (isPicked) cls = 'border-[#B85D3B] bg-[#FBF1EC] text-[#B85D3B]';
                      else cls = 'border-[#EEF0EC] bg-[#FAF9F6]/60 text-[#767F78]';
                    }

                    return (
                      <button
                        key={`${opt}-${idx}`}
                        type="button"
                        disabled={answered}
                        onClick={() => handleAnswerQuiz(idx)}
                        className={`rounded-2xl border-2 px-4 py-4 text-left text-sm sm:text-base font-medium transition-all flex items-center justify-between gap-3 min-h-[60px] ${cls}`}
                      >
                        <span>{opt}</span>
                        {answered && isCorrect && (
                          <CheckCircle2 className="w-5 h-5 shrink-0 text-[#174D38]" />
                        )}
                        {answered && isPicked && !isCorrect && (
                          <XCircle className="w-5 h-5 shrink-0 text-[#B85D3B]" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {selectedOption !== null && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="rounded-2xl bg-[#F4F7F4] border border-[#DCE3DD] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <p className="text-sm text-[#202923] leading-relaxed">{currentQ.explanation}</p>
                    <button
                      type="button"
                      onClick={handleNextQuestion}
                      className="shrink-0 rounded-full bg-[#174D38] px-5 py-2.5 text-xs font-semibold text-[#FAF9F6] hover:bg-[#113A2A] min-h-[40px]"
                    >
                      {quizIdx < lesson.quiz.length - 1 ? 'Next Question →' : 'See Score'}
                    </button>
                  </motion.div>
                )}
              </motion.div>
            )
          )}
        </div>
      )}
    </div>
  );
};
