import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BookmarkPlus,
  Check,
  Compass,
  Eye,
  GraduationCap,
  Heart,
  HelpCircle,
  Loader2,
  Share2,
  Sparkles,
  Volume2,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import { ALL_APP_LANGUAGES } from '../data/i18n';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { useBrowserSpeech } from '../hooks/useSpeech';
import { checkApiHealth, requestConceptPrism } from '../services/api';
import type {
  ConceptPrismResult,
  SavedLesson,
  ShareCardData,
  UserProfile,
} from '../types';

interface ConceptPrismProps {
  profile: UserProfile;
  onSaveLesson: (lesson: SavedLesson) => void;
  onShareCard: (card: ShareCardData) => void;
}

const REGION_LENSES = [
  'Auto (Best Indian Context)',
  'Jharkhand Sal Forest & Haat Bazaar',
  'Cricket Ground & Everyday India',
  'Kerala Backwaters & Spice Farms',
  'Punjab Wheat Fields & Mandis',
  'Rajasthan Desert & Stepwells',
  'Bengal Monsoon & Rivers',
  'Northeast Bamboo & Tea Hills',
  'Mumbai Local Train & Metro',
  'Tamil Coast & Fishing Villages',
];

const GRADE_LEVELS = ['Class 3–5', 'Class 6–8', 'Class 9–12', 'College / Viva'];

const PROFESSOR_DEMOS = [
  {
    label: 'एक और एक ग्यारह (Idiom)',
    input: 'एक और एक ग्यारह होते हैं',
    target: 'Hindi',
    region: 'Auto (Best Indian Context)',
    grade: 'Class 6–8',
    why: 'Proves literal translation fails Indian culture',
  },
  {
    label: 'Photosynthesis → Ho Bridge',
    input: 'Photosynthesis: how plants make food from sunlight',
    target: 'Ho',
    region: 'Jharkhand Sal Forest & Haat Bazaar',
    grade: 'Class 3–5',
    why: 'Tribal language honesty + Hindi anchor',
  },
  {
    label: "Newton's 3rd Law → Tamil",
    input: "Newton's Third Law of Motion",
    target: 'Tamil',
    region: 'Cricket Ground & Everyday India',
    grade: 'Class 9–12',
    why: 'Cricket analogy in authentic Tamil script',
  },
  {
    label: 'Compound Interest → Hinglish',
    input: 'Why is compound interest called the eighth wonder?',
    target: 'Hinglish',
    region: 'Punjab Wheat Fields & Mandis',
    grade: 'College / Viva',
    why: '3-register shift: Home → Class → Viva',
  },
  {
    label: 'Democracy → Bengali',
    input: 'What is the real meaning of democracy in a village?',
    target: 'Bengali',
    region: 'Bengal Monsoon & Rivers',
    grade: 'Class 6–8',
    why: 'Gram Sabha cultural transcreation',
  },
];

type RegisterTab = 'homeVoice' | 'classroomVoice' | 'examVoice';

export const ConceptPrism: React.FC<ConceptPrismProps> = ({
  profile,
  onSaveLesson,
  onShareCard,
}) => {
  const isOnline = useOnlineStatus();
  const { hasTTS, speakText } = useBrowserSpeech(profile.speechRate);

  const [input, setInput] = useState('एक और एक ग्यारह होते हैं');
  const [targetLanguage, setTargetLanguage] = useState<string>('Auto (Any Indian Language)');
  const [regionContext, setRegionContext] = useState<string>('Auto (Best Indian Context)');
  const [grade, setGrade] = useState<string>('Class 6–8');

  const [result, setResult] = useState<ConceptPrismResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeRegister, setActiveRegister] = useState<RegisterTab>('classroomVoice');
  const [showOralAnswer, setShowOralAnswer] = useState(false);
  const [saved, setSaved] = useState(false);
  const [groqConfigured, setGroqConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    if (!isOnline) {
      setGroqConfigured(false);
      return;
    }
    checkApiHealth()
      .then((res) => setGroqConfigured(res.groqConfigured))
      .catch(() => setGroqConfigured(null));
  }, [isOnline]);

  const runPrism = async (overrides?: {
    input?: string;
    targetLanguage?: string;
    regionContext?: string;
    grade?: string;
  }) => {
    const query = (overrides?.input ?? input).trim();
    const target = overrides?.targetLanguage ?? targetLanguage;
    const region = overrides?.regionContext ?? regionContext;
    const level = overrides?.grade ?? grade;

    if (!query || loading) return;
    if (!isOnline) {
      setError('Internet is required to run Concept Prism with Groq.');
      return;
    }

    setLoading(true);
    setError(null);
    setSaved(false);
    setShowOralAnswer(false);

    try {
      const data = await requestConceptPrism({
        input: query,
        targetLanguage: target,
        regionContext: region,
        grade: level,
      });
      setResult(data);
      setActiveRegister('classroomVoice');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Concept Prism could not transform this concept.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSave = () => {
    if (!result) return;
    onSaveLesson({
      id: `prism-${Date.now()}`,
      title: `Concept Prism: ${result.conceptTitle}`,
      type: 'tutor-lesson',
      subject: 'Concept Prism',
      grade,
      languagePair: `${result.detectedLanguage} · ${result.culturalAnalogy.region}`,
      summaryHindi: result.registers.classroomVoice,
      summaryBridge: result.classroomBridge,
      bodyText: [
        `Concept: ${result.conceptTitle}`,
        `Plain Translation: ${result.literalMachineTranslation}`,
        `Why Literal Fails: ${result.whyLiteralFails}`,
        `Bhasha Setu Bridge: ${result.classroomBridge}`,
        `Cultural Analogy (${result.culturalAnalogy.region}): ${result.culturalAnalogy.story}`,
        `Home Voice: ${result.registers.homeVoice}`,
        `Classroom Voice: ${result.registers.classroomVoice}`,
        `Exam/Viva Voice: ${result.registers.examVoice}`,
        `Misconception Fix: ${result.misconceptionTrap.wrongIdea} → ${result.misconceptionTrap.correction}`,
        `Oral Check: ${result.oralCheckQuestion.question} (${result.oralCheckQuestion.expectedAnswer})`,
      ].join('\n\n'),
      createdAt: new Date().toLocaleDateString(),
    });
    setSaved(true);
  };

  const registerMeta: Array<{
    id: RegisterTab;
    label: string;
    hint: string;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'homeVoice', label: 'Home / Grandmother', hint: 'Warm & everyday', icon: Heart },
    { id: 'classroomVoice', label: 'Classroom / Blackboard', hint: 'NEP 2020 clear', icon: GraduationCap },
    { id: 'examVoice', label: 'Exam / Viva', hint: 'Academic & crisp', icon: AwardIcon },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="border-b border-[#DCE3DD] pb-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#B85D3B]">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Why Bhasha Setu ≠ Google Translate</span>
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#202923]">
            Concept Prism <span className="text-[#526057] font-normal text-xl">सेतु प्रिज्म</span>
          </h1>
          <p className="mt-1.5 text-sm text-[#526057] max-w-2xl">
            Enter any concept, idiom, or textbook line in <strong>any Indian language</strong> (32+
            languages &amp; Hinglish). Watch it split into a cultural analogy, 3 speaking registers,
            literal-vs-bridge proof, misconception trap, and oral quiz — live in ~1 second.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {groqConfigured === true && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F0E9] px-3 py-1.5 text-xs font-medium text-[#174D38]">
              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Groq LPU Ready</span>
            </span>
          )}
          {groqConfigured === false && isOnline && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FBF1EC] border border-[#B85D3B]/30 px-3 py-1.5 text-xs font-medium text-[#B85D3B]">
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>API Key Missing on Server</span>
            </span>
          )}
        </div>
      </div>

      {/* Diagnostic Banner if Vercel env var is missing */}
      {groqConfigured === false && isOnline && (
        <div className="rounded-2xl border border-[#B85D3B]/35 bg-[#FBF1EC] p-4 text-xs text-[#7D361C] flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B85D3B]" aria-hidden="true" />
          <div className="space-y-1 leading-relaxed">
            <p className="font-semibold">GROQ_API_KEY is not active on this deployed server yet.</p>
            <p>
              In <strong>Vercel → Project Settings → Environment Variables</strong>, make sure{' '}
              <code className="px-1 py-0.5 rounded bg-white/80 font-mono">GROQ_API_KEY</code> is
              checked for <strong>Production</strong>, then trigger a <strong>Redeploy</strong> (new
              env vars do not apply to old deployments).
            </p>
          </div>
        </div>
      )}

      {/* One-Click Live Demo Pills */}
      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[#526057]">
          One-Click Demo Presets (Try in front of your professor)
        </p>
        <div className="flex flex-wrap gap-2">
          {PROFESSOR_DEMOS.map((demo) => (
            <button
              key={demo.label}
              type="button"
              disabled={loading || !isOnline}
              onClick={() => {
                setInput(demo.input);
                setTargetLanguage(demo.target);
                setRegionContext(demo.region);
                setGrade(demo.grade);
                runPrism({
                  input: demo.input,
                  targetLanguage: demo.target,
                  regionContext: demo.region,
                  grade: demo.grade,
                });
              }}
              title={demo.why}
              className="rounded-full border border-[#DCE3DD] bg-white hover:border-[#174D38] hover:bg-[#E8F0E9]/60 px-3.5 py-2 text-xs font-medium text-[#202923] transition-all disabled:opacity-50"
            >
              {demo.label}
            </button>
          ))}
        </div>
      </div>

      {/* Input Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runPrism();
        }}
        className="rounded-3xl border border-[#DCE3DD] bg-white p-5 sm:p-6 shadow-xs space-y-4"
      >
        <div>
          <label htmlFor="prism-input" className="block text-xs font-semibold text-[#202923]">
            Concept, Idiom, or Question (in any Indian language or Hinglish)
          </label>
          <textarea
            id="prism-input"
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="e.g., Newton's 3rd Law, एक और एक ग्यारह, மின்சாரம் என்றால் என்ன?, কীভাবে বৃষ্টি হয়?"
            className="mt-1.5 w-full rounded-2xl border border-[#DCE3DD] bg-[#FAF9F6] px-4 py-3 text-sm sm:text-[15px] text-[#202923] focus:border-[#174D38] focus:outline-none resize-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label htmlFor="prism-lang" className="block text-[11px] font-medium text-[#526057]">
              Target Language
            </label>
            <select
              id="prism-lang"
              value={targetLanguage}
              onChange={(e) => setTargetLanguage(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[42px]"
            >
              <option value="Auto (Any Indian Language)">Auto-Detect (Any Language)</option>
              {ALL_APP_LANGUAGES.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.native} · {l.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="prism-region" className="block text-[11px] font-medium text-[#526057]">
              Cultural Region Lens
            </label>
            <select
              id="prism-region"
              value={regionContext}
              onChange={(e) => setRegionContext(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[42px]"
            >
              {REGION_LENSES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="prism-grade" className="block text-[11px] font-medium text-[#526057]">
              Learner Level
            </label>
            <select
              id="prism-grade"
              value={grade}
              onChange={(e) => setGrade(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[42px]"
            >
              {GRADE_LEVELS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-[#526057]">
            Detects Devanagari, Tamil, Bengali, Telugu, Urdu, Ol Chiki, Romanized Hinglish &amp; more.
          </p>
          <button
            type="submit"
            disabled={loading || !input.trim() || !isOnline}
            className="inline-flex items-center gap-2 rounded-full bg-[#174D38] hover:bg-[#113A2A] px-6 py-2.5 text-sm font-medium text-[#FAF9F6] shadow-sm transition-all disabled:opacity-50 min-h-[44px]"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Building 5-Lens Bridge...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" aria-hidden="true" />
                <span>Refract Concept</span>
              </>
            )}
          </button>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-[#B85D3B]/35 bg-[#FBF1EC] px-4 py-3 text-xs text-[#B85D3B]"
        >
          {error}
        </div>
      )}

      {/* Results — The 5-Lens Cultural & Pedagogical Bridge */}
      {result && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="space-y-5"
        >
          {/* Meta & Speed Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#202923]">
                {result.conceptTitle}
              </h2>
              <p className="text-xs text-[#526057]">
                Detected: <strong className="text-[#174D38]">{result.detectedLanguage}</strong> ·
                Lens: {result.culturalAnalogy.region}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {typeof result.latencyMs === 'number' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-[#111315] px-3 py-1 text-[11px] font-mono text-[#99BEFF]">
                  <Zap className="w-3 h-3" aria-hidden="true" />
                  <span>{result.latencyMs} ms</span>
                </span>
              )}
              <span
                className={`rounded-full px-3 py-1 text-[11px] font-medium ${
                  result.confidence === 'high'
                    ? 'bg-[#E8F0E9] text-[#174D38]'
                    : 'bg-[#FBF1EC] text-[#B85D3B]'
                }`}
              >
                {result.confidence === 'high' ? 'High confidence' : 'Verify local dialect'}
              </span>
            </div>
          </div>

          {/* LENS 1: SIDE-BY-SIDE PROOF — Plain Translator vs Bhasha Setu */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-3xl border border-[#E4E7E1] bg-[#F4F3EE] p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[#767F78]">
                  Plain Word-for-Word Translator
                </span>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-medium text-[#767F78]">
                  Google-style
                </span>
              </div>
              <p className="text-sm sm:text-base text-[#526057] leading-relaxed italic">
                “{result.literalMachineTranslation}”
              </p>
              <p className="pt-2 border-t border-[#E4E7E1] text-xs text-[#B85D3B] leading-relaxed">
                <strong>What gets lost:</strong> {result.whyLiteralFails}
              </p>
            </div>

            <div className="rounded-3xl border border-[#174D38]/25 bg-[#174D38] text-[#FAF9F6] p-5 space-y-2.5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-[#A6D7BE]">
                  Bhasha Setu Classroom Bridge
                </span>
                {hasTTS && (
                  <button
                    type="button"
                    onClick={() => speakText(result.classroomBridge, result.detectedLanguage)}
                    className="inline-flex items-center gap-1 rounded-full bg-white/15 hover:bg-white/25 px-3 py-1 text-[11px] font-medium text-white transition-colors"
                  >
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Listen</span>
                  </button>
                )}
              </div>
              <p className="text-base sm:text-lg font-medium leading-relaxed">
                {result.classroomBridge}
              </p>
              {result.phoneticGuide && (
                <p className="pt-2 border-t border-white/15 text-xs text-[#CFE7DA]">
                  Read aloud: {result.phoneticGuide}
                </p>
              )}
            </div>
          </div>

          {result.linguisticWarning && (
            <div className="rounded-2xl border border-[#B85D3B]/30 bg-[#FBF1EC] px-4 py-3 text-xs text-[#B85D3B] flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{result.linguisticWarning}</span>
            </div>
          )}

          {/* LENS 2: 3-VOICE REGISTER SHIFT */}
          <div className="rounded-3xl border border-[#DCE3DD] bg-white p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#B85D3B]">
                  Live Register Shift
                </p>
                <h3 className="font-display text-lg font-semibold text-[#202923]">
                  Same Idea, Three Indian Voices
                </h3>
              </div>

              <div className="flex flex-wrap gap-1.5 rounded-2xl bg-[#F4F3EE] p-1">
                {registerMeta.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeRegister === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveRegister(tab.id)}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-all ${
                        active
                          ? 'bg-white text-[#174D38] shadow-xs'
                          : 'text-[#526057] hover:text-[#202923]'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{tab.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl bg-[#FAF9F6] border border-[#E4E7E1] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <p className="text-sm sm:text-[15px] text-[#202923] leading-relaxed">
                {result.registers[activeRegister]}
              </p>
              {hasTTS && (
                <button
                  type="button"
                  onClick={() =>
                    speakText(result.registers[activeRegister], result.detectedLanguage)
                  }
                  className="shrink-0 inline-flex items-center gap-1.5 rounded-full border border-[#DCE3DD] bg-white px-3 py-1.5 text-xs font-medium text-[#174D38] hover:bg-[#E8F0E9]"
                >
                  <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Speak</span>
                </button>
              )}
            </div>
          </div>

          {/* LENS 3: HYPER-LOCAL CULTURAL ANALOGY */}
          <div className="rounded-3xl border border-[#DCE3DD] bg-[#F4F7F4] p-5 sm:p-6 space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#174D38]">
              <Compass className="w-4 h-4" aria-hidden="true" />
              <span>Cultural Analogy · {result.culturalAnalogy.region}</span>
            </div>
            <h3 className="font-display text-xl font-semibold text-[#202923]">
              {result.culturalAnalogy.title}
            </h3>
            <p className="text-sm sm:text-[15px] text-[#202923] leading-relaxed">
              {result.culturalAnalogy.story}
            </p>
            <p className="pt-2 border-t border-[#DCE3DD] text-xs text-[#526057]">
              <strong className="text-[#174D38]">Concept link:</strong>{' '}
              {result.culturalAnalogy.connection}
            </p>
          </div>

          {/* LENS 4: VISUAL CONCEPT BRIDGE (Mother Tongue -> Hindi Link -> Academic English) */}
          {result.bridgeSteps.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-[#526057]">
                Cognitive Word Bridge (Mother Tongue → Hindi → Academic Term)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {result.bridgeSteps.map((step, idx) => (
                  <div
                    key={`${step.academicTermEn}-${idx}`}
                    className="rounded-2xl border border-[#DCE3DD] bg-white p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#526057]">
                      <span>BRIDGE 0{idx + 1}</span>
                      {step.needsVerification && (
                        <span className="text-[#B85D3B]">Verify dialect</span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-sm font-semibold">
                      <span className="text-[#174D38]">{step.motherTongueTerm}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#767F78]" aria-hidden="true" />
                      <span className="text-[#202923]">{step.linkTermHi}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-[#767F78]" aria-hidden="true" />
                      <span className="text-[#B85D3B]">{step.academicTermEn}</span>
                    </div>
                    <p className="text-xs text-[#526057]">
                      <span className="font-mono">{step.phonetic}</span> — {step.note}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* LENS 5: MISCONCEPTION TRAP + LIVE ORAL CHECK */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-3xl border border-[#B85D3B]/25 bg-[#FBF1EC]/70 p-5 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#B85D3B]">
                <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                <span>Common Student Misconception Trap</span>
              </div>
              <p className="text-sm font-medium text-[#202923]">
                ✕ “{result.misconceptionTrap.wrongIdea}”
              </p>
              <p className="text-xs text-[#174D38] font-medium pt-1">
                ✓ Fix: {result.misconceptionTrap.correction}
              </p>
            </div>

            <div className="rounded-3xl border border-[#DCE3DD] bg-white p-5 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#174D38]">
                <HelpCircle className="w-4 h-4" aria-hidden="true" />
                <span>Live Classroom Oral Check</span>
              </div>
              <p className="text-sm font-medium text-[#202923]">
                {result.oralCheckQuestion.question}
              </p>
              {showOralAnswer ? (
                <p className="rounded-xl bg-[#E8F0E9] px-3.5 py-2 text-xs text-[#174D38] font-medium">
                  Expected answer: {result.oralCheckQuestion.expectedAnswer}
                </p>
              ) : (
                <button
                  type="button"
                  onClick={() => setShowOralAnswer(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE3DD] bg-[#FAF9F6] px-3.5 py-1.5 text-xs font-medium text-[#174D38] hover:bg-[#E8F0E9]"
                >
                  <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reveal expected answer</span>
                </button>
              )}
            </div>
          </div>

          {/* Save & Share Actions */}
          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={handleSave}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE3DD] bg-white px-4 py-2 text-xs font-medium text-[#202923] hover:bg-[#E8F0E9] min-h-[40px]"
            >
              {saved ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#174D38]" aria-hidden="true" />
                  <span>Saved Offline</span>
                </>
              ) : (
                <>
                  <BookmarkPlus className="w-3.5 h-3.5 text-[#174D38]" aria-hidden="true" />
                  <span>Save Offline</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() =>
                onShareCard({
                  topic: result.conceptTitle,
                  hindiText: result.registers.classroomVoice,
                  shortExplanation: `${result.classroomBridge} — Analogy: ${result.culturalAnalogy.title}`,
                  languageLabel: `${result.detectedLanguage} · Concept Prism`,
                  gradeOrSubject: grade,
                  keyWords: result.bridgeSteps.map(
                    (b) => `${b.motherTongueTerm} → ${b.academicTermEn}`
                  ),
                })
              }
              className="inline-flex items-center gap-1.5 rounded-full bg-[#174D38] px-4 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#113A2A] min-h-[40px]"
            >
              <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Share WhatsApp Card</span>
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );
};

function AwardIcon({ className }: { className?: string }) {
  return <Sparkles className={className} aria-hidden="true" />;
}
