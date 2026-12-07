import React, { useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Download,
  Loader2,
  Printer,
  Share2,
  XCircle,
} from 'lucide-react';
import { ALL_APP_LANGUAGES } from '../data/i18n';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { requestGeneratedContent } from '../services/api';
import type {
  GeneratedContentResult,
  LanguageName,
  PrimaryLanguage,
  SavedLesson,
  ShareCardData,
  UserProfile,
} from '../types';

interface ContentGeneratorProps {
  profile: UserProfile;
  onSaveLesson: (lesson: SavedLesson) => void;
  onShareCard: (card: ShareCardData) => void;
}

const CONTENT_TYPES = [
  'Bilingual Worksheet',
  'Flashcards',
  'Multiple-Choice Quiz',
  'Educational Story',
  'Lesson Plan',
  'Practice Exercises',
];

const SUBJECTS = ['Science', 'Mathematics', 'Environmental Studies', 'Language', 'Social Studies'];

const TOPIC_PRESETS = [
  'How Plants Make Food (Photosynthesis)',
  'Monsoon Rain and Water Cycle',
  'Sharing Equal Halves and Quarters (Fractions)',
  'Trees and Birds of Jharkhand Forests',
];

export const ContentGenerator: React.FC<ContentGeneratorProps> = ({
  profile,
  onSaveLesson,
  onShareCard,
}) => {
  const isOnline = useOnlineStatus();

  const [contentType, setContentType] = useState('Bilingual Worksheet');
  const [subject, setSubject] = useState('Science');
  const [grade, setGrade] = useState(profile.grade || 'Class 3');
  const [topic, setTopic] = useState('How Plants Make Food (Photosynthesis)');
  const [teachingLanguage, setTeachingLanguage] = useState<LanguageName>('Hindi');
  const [studentLanguage, setStudentLanguage] = useState<PrimaryLanguage>(
    profile.preferredLanguage === 'Hindi' ? 'Ho' : profile.preferredLanguage
  );

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GeneratedContentResult | null>(null);
  const [viewTab, setViewTab] = useState<'sheet' | 'flashcards' | 'quiz'>('sheet');
  const [flippedCards, setFlippedCards] = useState<Record<number, boolean>>({});
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});
  const [saved, setSaved] = useState(false);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    if (!isOnline) {
      setError('Internet connection is required to generate new materials with Gemini.');
      return;
    }

    setLoading(true);
    setError(null);
    setSaved(false);
    setFlippedCards({});
    setQuizAnswers({});

    try {
      const generated = await requestGeneratedContent({
        contentType,
        subject,
        grade,
        topic: topic.trim(),
        teachingLanguage,
        studentLanguage,
      });
      setResult(generated);
      if (contentType === 'Flashcards' && generated.flashcards.length > 0) {
        setViewTab('flashcards');
      } else if (contentType === 'Multiple-Choice Quiz' && generated.quizQuestions.length > 0) {
        setViewTab('quiz');
      } else {
        setViewTab('sheet');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate educational content.');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveOffline = () => {
    if (!result) return;
    onSaveLesson({
      id: `gen-${Date.now()}`,
      title: result.title,
      type: 'generated-content',
      subject,
      grade,
      languagePair: `${teachingLanguage} · ${studentLanguage}`,
      summaryHindi: result.learningObjective,
      summaryBridge: result.whatsappSummary,
      bodyText: result.sections
        .map((s) => `${s.heading}\n${s.teachingText}\n${s.studentBridgeText}\nActivity: ${s.activityPrompt}`)
        .join('\n\n'),
      createdAt: new Date().toLocaleDateString(),
      structuredContent: result,
    });
    setSaved(true);
  };

  const handleDownloadMarkdown = () => {
    if (!result) return;
    const lines: string[] = [
      `# ${result.title}`,
      `${result.subtitle}`,
      `Subject: ${subject} | Grade: ${grade} | Languages: ${teachingLanguage} & ${studentLanguage}`,
      '',
      `## Learning Objective`,
      result.learningObjective,
      '',
      ...result.sections.flatMap((s) => [
        `## ${s.heading}`,
        s.teachingText,
        '',
        `Student Bridge (${studentLanguage}): ${s.studentBridgeText}`,
        `Classroom Activity: ${s.activityPrompt}`,
        '',
      ]),
      '## Flashcards',
      ...result.flashcards.map(
        (c, i) => `${i + 1}. ${c.front} -> ${c.back} (${c.pronunciation}) — ${c.example}`
      ),
      '',
      '## Quiz Questions',
      ...result.quizQuestions.flatMap((q, i) => [
        `${i + 1}. ${q.question}`,
        ...q.options.map((o, oi) => `   ${String.fromCharCode(65 + oi)}) ${o}`),
        `   Answer: ${q.options[q.correctIndex]} — ${q.explanation}`,
        '',
      ]),
      result.verificationDisclaimer ? `Note: ${result.verificationDisclaimer}` : '',
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bhasha-setu-${topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 35)}.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="no-print border-b border-[#DCE3DD] pb-5">
        <p className="text-xs font-medium text-[#B85D3B]">Teacher Curriculum Studio · Gemini AI</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-[#202923]">
          Educational Content Generator
        </h1>
        <p className="mt-1 text-sm text-[#526057]">
          Generate printable bilingual worksheets, flashcards, quizzes, stories, and lesson plans
          tailored for rural primary schools in Jharkhand.
        </p>
      </div>

      {/* Generator Form */}
      <form
        onSubmit={handleGenerate}
        className="no-print rounded-2xl border border-[#DCE3DD] bg-white p-5 sm:p-6 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label htmlFor="cg-type" className="block text-xs font-medium text-[#526057]">
              Material Type
            </label>
            <select
              id="cg-type"
              value={contentType}
              onChange={(e) => setContentType(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[44px]"
            >
              {CONTENT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cg-subject" className="block text-xs font-medium text-[#526057]">
              Subject
            </label>
            <select
              id="cg-subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[44px]"
            >
              {SUBJECTS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cg-grade" className="block text-xs font-medium text-[#526057]">
              Grade
            </label>
            <select
              id="cg-grade"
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
            <label htmlFor="cg-teaching-lang" className="block text-xs font-medium text-[#526057]">
              Teaching Language
            </label>
            <select
              id="cg-teaching-lang"
              value={teachingLanguage}
              onChange={(e) => setTeachingLanguage(e.target.value as LanguageName)}
              className="mt-1.5 w-full rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[44px]"
            >
              {ALL_APP_LANGUAGES.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.native} ({lang.label})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cg-student-lang" className="block text-xs font-medium text-[#526057]">
              Student Language
            </label>
            <select
              id="cg-student-lang"
              value={studentLanguage}
              onChange={(e) => setStudentLanguage(e.target.value as PrimaryLanguage)}
              className="mt-1.5 w-full rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[44px]"
            >
              {ALL_APP_LANGUAGES.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.native} ({lang.label})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="cg-topic" className="block text-xs font-medium text-[#526057]">
              Lesson Topic
            </label>
            <input
              id="cg-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="e.g., Water cycle, Fractions, Healthy habits"
              className="mt-1.5 w-full rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[44px]"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#DCE3DD]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-[#526057]">Quick topics:</span>
            {TOPIC_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => setTopic(preset)}
                className="rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-2.5 py-1.5 text-xs text-[#526057] hover:text-[#174D38] hover:border-[#174D38]"
              >
                {preset.split('(')[0].trim()}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={loading || !topic.trim() || !isOnline}
            className="inline-flex items-center gap-2 rounded-lg bg-[#174D38] px-6 py-2.5 text-sm font-medium text-[#FAF9F6] hover:bg-[#113B2A] disabled:opacity-50 min-h-[46px] whitespace-nowrap"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            <span>{loading ? 'Generating Material...' : `Generate ${contentType}`}</span>
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-[#B85D3B]/30 bg-[#FBF1EC] px-4 py-3 text-xs text-[#B85D3B]">
            {error}
          </div>
        )}
      </form>

      {/* Generated Material Output */}
      {result && (
        <section className="print-only-full rounded-2xl border border-[#DCE3DD] bg-white p-6 sm:p-8 space-y-6">
          {/* Action Toolbar */}
          <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#DCE3DD]">
            <div className="inline-flex rounded-lg bg-[#FAF9F6] p-1 border border-[#DCE3DD] self-start">
              <button
                type="button"
                onClick={() => setViewTab('sheet')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md min-h-[36px] ${
                  viewTab === 'sheet'
                    ? 'bg-[#174D38] text-[#FAF9F6]'
                    : 'text-[#526057] hover:text-[#202923]'
                }`}
              >
                Printable Sheet
              </button>
              <button
                type="button"
                onClick={() => setViewTab('flashcards')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md min-h-[36px] ${
                  viewTab === 'flashcards'
                    ? 'bg-[#174D38] text-[#FAF9F6]'
                    : 'text-[#526057] hover:text-[#202923]'
                }`}
              >
                Flashcards ({result.flashcards.length})
              </button>
              <button
                type="button"
                onClick={() => setViewTab('quiz')}
                className={`px-3 py-1.5 text-xs font-medium rounded-md min-h-[36px] ${
                  viewTab === 'quiz'
                    ? 'bg-[#174D38] text-[#FAF9F6]'
                    : 'text-[#526057] hover:text-[#202923]'
                }`}
              >
                Quiz ({result.quizQuestions.length})
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveOffline}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-[#202923] hover:bg-[#E8F0E9] min-h-[40px]"
              >
                {saved ? <Check className="w-3.5 h-3.5 text-[#174D38]" /> : <BookmarkPlus className="w-3.5 h-3.5 text-[#174D38]" />}
                <span>{saved ? 'Saved Offline' : 'Save Offline'}</span>
              </button>

              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-[#202923] hover:bg-[#E8F0E9] min-h-[40px]"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-[#202923] hover:bg-[#E8F0E9] min-h-[40px]"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Print</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  onShareCard({
                    topic: result.title,
                    hindiText: result.learningObjective,
                    shortExplanation: result.whatsappSummary,
                    languageLabel: `${teachingLanguage} · ${studentLanguage}`,
                    gradeOrSubject: `${subject} · ${grade}`,
                    keyWords: result.flashcards.slice(0, 3).map((f) => `${f.front}: ${f.back}`),
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#174D38] px-3.5 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#113B2A] min-h-[40px]"
              >
                <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>WhatsApp Card</span>
              </button>
            </div>
          </div>

          {/* Printable Header */}
          <div className="space-y-2">
            <p className="text-xs font-medium text-[#B85D3B]">
              {contentType} · {subject} · {grade} · {teachingLanguage} / {studentLanguage}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#202923]">
              {result.title}
            </h2>
            <p className="text-sm text-[#526057]">{result.subtitle}</p>
            <div className="rounded-xl bg-[#E8F0E9]/55 p-4 mt-3">
              <p className="text-xs font-semibold text-[#174D38]">Learning Objective</p>
              <p className="mt-1 text-sm text-[#202923]">{result.learningObjective}</p>
            </div>
          </div>

          {result.verificationDisclaimer && (
            <div className="rounded-xl border border-[#B85D3B]/25 bg-[#FBF1EC] p-3.5 text-xs text-[#B85D3B] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{result.verificationDisclaimer}</span>
            </div>
          )}

          {/* Tab 1: Full Printable Sheet */}
          {viewTab === 'sheet' && (
            <div className="space-y-6">
              {result.sections.map((sec, idx) => (
                <div
                  key={`${sec.heading}-${idx}`}
                  className="rounded-xl border border-[#DCE3DD] bg-[#FAF9F6]/60 p-5 space-y-3"
                >
                  <h3 className="font-display text-xl font-semibold text-[#202923]">
                    {idx + 1}. {sec.heading}
                  </h3>
                  <p className="text-sm sm:text-base text-[#202923] leading-relaxed whitespace-pre-line">
                    {sec.teachingText}
                  </p>
                  <div className="rounded-lg bg-white border border-[#DCE3DD] p-3.5">
                    <p className="text-xs font-semibold text-[#174D38]">
                      Student Bridge ({studentLanguage})
                    </p>
                    <p className="mt-1 text-sm text-[#202923] leading-relaxed">
                      {sec.studentBridgeText}
                    </p>
                  </div>
                  <p className="text-xs text-[#526057]">
                    <strong className="text-[#202923]">Classroom Activity: </strong>
                    {sec.activityPrompt}
                  </p>
                </div>
              ))}

              {result.teacherTips.length > 0 && (
                <div className="border-t border-[#DCE3DD] pt-4">
                  <h3 className="text-xs font-semibold text-[#526057] mb-2">
                    Tips for Multilingual Delivery
                  </h3>
                  <ul className="space-y-1.5 text-sm text-[#202923] list-disc pl-5">
                    {result.teacherTips.map((tip, idx) => (
                      <li key={idx}>{tip}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Interactive Flashcards */}
          {viewTab === 'flashcards' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {result.flashcards.map((card, idx) => {
                const flipped = Boolean(flippedCards[idx]);
                return (
                  <button
                    key={`${card.front}-${idx}`}
                    type="button"
                    onClick={() =>
                      setFlippedCards((prev) => ({ ...prev, [idx]: !prev[idx] }))
                    }
                    className={`text-left rounded-2xl border p-5 min-h-[175px] flex flex-col justify-between transition-colors ${
                      flipped
                        ? 'border-[#174D38] bg-[#E8F0E9]/65'
                        : 'border-[#DCE3DD] bg-[#FAF9F6] hover:border-[#174D38]'
                    }`}
                  >
                    <span className="text-[11px] font-mono text-[#526057]">
                      Card {idx + 1} · {flipped ? studentLanguage : teachingLanguage}
                    </span>

                    <div className="my-3">
                      <p className="font-display text-xl font-semibold text-[#202923]">
                        {flipped ? card.back : card.front}
                      </p>
                      {flipped && (
                        <>
                          <p className="mt-1 text-xs font-mono text-[#174D38]">
                            {card.pronunciation}
                          </p>
                          <p className="mt-2 text-xs text-[#526057]">{card.example}</p>
                        </>
                      )}
                    </div>

                    <span className="text-xs font-medium text-[#174D38]">
                      {flipped ? 'Tap to show front' : 'Tap to flip card'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Tab 3: Interactive Quiz */}
          {viewTab === 'quiz' && (
            <div className="space-y-4">
              {result.quizQuestions.map((q, qIdx) => {
                const picked = quizAnswers[qIdx];
                return (
                  <div
                    key={`${q.question}-${qIdx}`}
                    className="rounded-xl border border-[#DCE3DD] bg-[#FAF9F6] p-5 space-y-3"
                  >
                    <p className="font-medium text-sm sm:text-base text-[#202923]">
                      {qIdx + 1}. {q.question}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, oIdx) => {
                        const isSelected = picked === oIdx;
                        const isRight = oIdx === q.correctIndex;
                        let cls = 'border-[#DCE3DD] bg-white text-[#202923] hover:border-[#174D38]';
                        if (picked !== undefined) {
                          if (isRight) cls = 'border-[#174D38] bg-[#E8F0E9] text-[#174D38] font-medium';
                          else if (isSelected) cls = 'border-[#B85D3B] bg-[#FBF1EC] text-[#B85D3B]';
                        }
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              setQuizAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                            }
                            className={`flex items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left text-sm min-h-[44px] ${cls}`}
                          >
                            <span>{opt}</span>
                            {picked !== undefined && isRight && (
                              <CheckCircle2 className="w-4 h-4 shrink-0 text-[#174D38]" />
                            )}
                            {picked !== undefined && isSelected && !isRight && (
                              <XCircle className="w-4 h-4 shrink-0 text-[#B85D3B]" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {picked !== undefined && (
                      <p className="text-xs text-[#526057] pt-1">{q.explanation}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
