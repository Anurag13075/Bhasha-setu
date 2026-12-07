import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Edit3,
  RotateCcw,
  Search,
  Share2,
  Volume2,
} from 'lucide-react';
import { VERIFIED_VOCABULARY } from '../data/languages';
import { useBrowserSpeech } from '../hooks/useSpeech';
import type {
  CommunityCorrection,
  PrimaryLanguage,
  ShareCardData,
  UserProfile,
  VocabEntry,
} from '../types';

interface LanguageStudioProps {
  profile: UserProfile;
  corrections: CommunityCorrection[];
  onAddCorrection: (correction: CommunityCorrection) => void;
  onShareCard: (card: ShareCardData) => void;
}

const CATEGORIES = ['All', 'Greetings', 'Classroom', 'Nature & Science', 'Family & Village', 'Numbers'] as const;

export const LanguageStudio: React.FC<LanguageStudioProps> = ({
  profile,
  corrections,
  onAddCorrection,
  onShareCard,
}) => {
  const { speakText, hasTTS } = useBrowserSpeech(profile.speechRate);

  const [tab, setTab] = useState<'cards' | 'compare' | 'match' | 'contribute'>('cards');
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('All');
  const [search, setSearch] = useState('');
  const [targetLang, setTargetLang] = useState<PrimaryLanguage>(
    profile.preferredLanguage === 'Hindi' ? 'Ho' : profile.preferredLanguage
  );

  // Matching Game State
  const verifiedOnly = useMemo(
    () =>
      VERIFIED_VOCABULARY.filter((entry) => {
        if (targetLang === 'Ho') return entry.ho.verified;
        if (targetLang === 'Mundari') return entry.mundari.verified;
        if (targetLang === 'Santhali') return entry.santhali.verified;
        return true;
      }).slice(0, 6),
    [targetLang]
  );

  const shuffledTargets = useMemo(() => {
    const arr = [...verifiedOnly];
    arr.sort((a, b) => a.english.length - b.english.length || b.id.localeCompare(a.id));
    return arr;
  }, [verifiedOnly]);

  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);
  const [matchedIds, setMatchedIds] = useState<string[]>([]);
  const [wrongPair, setWrongPair] = useState(false);

  // Community Correction Form State
  const [corrVocabId, setCorrVocabId] = useState(VERIFIED_VOCABULARY[0].id);
  const [corrLang, setCorrLang] = useState<PrimaryLanguage>('Ho');
  const [corrText, setCorrText] = useState('');
  const [corrPhonetic, setCorrPhonetic] = useState('');
  const [corrRegion, setCorrRegion] = useState('');
  const [corrSaved, setCorrSaved] = useState(false);

  const getCell = (entry: VocabEntry, lang: PrimaryLanguage) => {
    if (lang === 'Ho') return entry.ho;
    if (lang === 'Mundari') return entry.mundari;
    if (lang === 'Santhali') return entry.santhali;
    return entry.hindi;
  };

  const filteredVocab = VERIFIED_VOCABULARY.filter((v) => {
    const matchesCat = category === 'All' || v.category === category;
    const q = search.trim().toLowerCase();
    const matchesSearch =
      !q ||
      v.english.toLowerCase().includes(q) ||
      v.hindi.script.toLowerCase().includes(q) ||
      v.ho.phonetic.toLowerCase().includes(q) ||
      v.mundari.phonetic.toLowerCase().includes(q) ||
      v.santhali.phonetic.toLowerCase().includes(q);
    return matchesCat && matchesSearch;
  });

  const handleMatchRight = (rightId: string) => {
    if (!selectedLeft || matchedIds.includes(rightId)) return;
    if (selectedLeft === rightId) {
      setMatchedIds((prev) => [...prev, rightId]);
      setSelectedLeft(null);
      setWrongPair(false);
    } else {
      setWrongPair(true);
      setTimeout(() => setWrongPair(false), 700);
    }
  };

  const handleOpenCorrectionFor = (entry: VocabEntry, lang: PrimaryLanguage) => {
    setCorrVocabId(entry.id);
    setCorrLang(lang === 'Hindi' ? 'Ho' : lang);
    setCorrText('');
    setCorrPhonetic('');
    setCorrSaved(false);
    setTab('contribute');
  };

  const handleSubmitCorrection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!corrText.trim()) return;
    const entry = VERIFIED_VOCABULARY.find((v) => v.id === corrVocabId);
    onAddCorrection({
      id: `corr-${Date.now()}`,
      vocabId: corrVocabId,
      englishTerm: entry?.english ?? 'Custom Phrase',
      language: corrLang,
      suggestedText: corrText.trim(),
      phonetic: corrPhonetic.trim() || corrText.trim(),
      dialectRegion: corrRegion.trim() || 'Jharkhand (Local)',
      contributorName: profile.name,
      submittedAt: new Date().toLocaleDateString(),
    });
    setCorrText('');
    setCorrPhonetic('');
    setCorrSaved(true);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#DCE3DD] pb-5">
        <div>
          <p className="text-xs font-medium text-[#B85D3B]">
            Offline Verified Lexicon · Community-Guided Accuracy
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#202923]">
            Language Learning Studio
          </h1>
          <p className="mt-1 text-sm text-[#526057]">
            Practice verified core vocabulary across Hindi, Ho, Mundari, and Santhali. Phrases with
            regional dialect variations are openly flagged for native-speaker review.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="studio-lang" className="text-xs font-medium text-[#526057]">
            Focus Language:
          </label>
          <select
            id="studio-lang"
            value={targetLang}
            onChange={(e) => {
              setTargetLang(e.target.value as PrimaryLanguage);
              setMatchedIds([]);
              setSelectedLeft(null);
            }}
            className="rounded-lg border border-[#DCE3DD] bg-white px-3 py-2 text-xs font-medium text-[#202923] min-h-[40px]"
          >
            <option value="Ho">Ho (हो)</option>
            <option value="Mundari">Mundari (मुंडारी)</option>
            <option value="Santhali">Santhali (संताली)</option>
            <option value="Hindi">Hindi (हिन्दी)</option>
          </select>
        </div>
      </div>

      {/* Studio Tabs */}
      <div className="flex flex-wrap items-center gap-1 rounded-xl bg-white p-1 border border-[#DCE3DD] w-fit">
        {[
          { id: 'cards', label: 'Vocabulary Cards' },
          { id: 'compare', label: 'Word Comparisons' },
          { id: 'match', label: 'Matching Exercise' },
          { id: 'contribute', label: `Verify & Contribute (${corrections.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`px-3.5 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors min-h-[40px] whitespace-nowrap ${
              tab === item.id
                ? 'bg-[#174D38] text-[#FAF9F6]'
                : 'text-[#526057] hover:text-[#202923]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: VOCABULARY CARDS */}
      {tab === 'cards' && (
        <div className="space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium min-h-[36px] transition-colors ${
                    category === cat
                      ? 'bg-[#E8F0E9] text-[#174D38] border border-[#174D38]/30'
                      : 'border border-[#DCE3DD] bg-white text-[#526057] hover:text-[#202923]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                className="w-4 h-4 text-[#526057] absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search words..."
                className="w-full rounded-lg border border-[#DCE3DD] bg-white pl-9 pr-3 py-2 text-sm text-[#202923] min-h-[40px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredVocab.map((entry) => {
              const cell = getCell(entry, targetLang);
              return (
                <div
                  key={entry.id}
                  className="rounded-2xl border border-[#DCE3DD] bg-white p-5 flex flex-col justify-between space-y-4"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#526057]">
                      <span>{entry.category}</span>
                      <span
                        className={
                          cell.verified
                            ? 'text-[#174D38] font-medium'
                            : 'text-[#B85D3B] font-medium'
                        }
                      >
                        {cell.verified ? 'Attested Core Term' : 'Needs Local Verification'}
                      </span>
                    </div>

                    <h3 className="mt-2 font-display text-xl font-semibold text-[#202923]">
                      {entry.english}
                    </h3>

                    <div className="mt-3 rounded-xl bg-[#FAF9F6] border border-[#DCE3DD] p-3.5 space-y-1.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xs text-[#526057]">Hindi:</span>
                        <span className="text-sm font-semibold text-[#202923]">
                          {entry.hindi.script}
                        </span>
                      </div>
                      {targetLang !== 'Hindi' && (
                        <div className="flex items-baseline justify-between gap-2 pt-1 border-t border-[#DCE3DD]">
                          <span className="text-xs text-[#526057]">{targetLang}:</span>
                          <span className="text-base font-semibold text-[#174D38]">
                            {cell.script}
                          </span>
                        </div>
                      )}
                      <p className="text-xs font-mono text-[#526057] text-right">
                        {cell.phonetic}
                      </p>
                    </div>

                    {!cell.verified && (
                      <p className="mt-2.5 text-xs text-[#B85D3B] flex items-start gap-1.5 leading-relaxed">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{cell.sourceNote}</span>
                      </p>
                    )}

                    <p className="mt-2.5 text-xs text-[#526057] leading-relaxed">
                      {entry.classroomExample}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#DCE3DD]">
                    <button
                      type="button"
                      disabled={!hasTTS}
                      onClick={() => speakText(entry.hindi.script, 'Hindi')}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#174D38] hover:bg-[#E8F0E9] disabled:opacity-50 min-h-[36px]"
                    >
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Hindi Audio</span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenCorrectionFor(entry, targetLang)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3DD] bg-white px-2.5 py-1.5 text-xs font-medium text-[#526057] hover:text-[#202923] min-h-[36px]"
                        title="Suggest a dialect correction"
                      >
                        <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Verify</span>
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          onShareCard({
                            topic: `Word Bridge: ${entry.english}`,
                            hindiText: `हिन्दी: ${entry.hindi.script} (${entry.hindi.phonetic})`,
                            shortExplanation: `${targetLang}: ${cell.script} (${cell.phonetic}). ${entry.classroomExample}`,
                            languageLabel: `Hindi · ${targetLang}`,
                            gradeOrSubject: entry.category,
                          })
                        }
                        className="inline-flex items-center justify-center rounded-lg border border-[#DCE3DD] bg-white px-2.5 py-1.5 text-xs font-medium text-[#174D38] hover:bg-[#E8F0E9] min-h-[36px]"
                        aria-label={`Share ${entry.english} card on WhatsApp`}
                      >
                        <Share2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: WORD COMPARISONS TABLE */}
      {tab === 'compare' && (
        <div className="rounded-2xl border border-[#DCE3DD] bg-white overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-[#DCE3DD] bg-[#FAF9F6] text-xs font-semibold text-[#526057]">
                <th className="px-4 py-3.5">Meaning</th>
                <th className="px-4 py-3.5">Hindi (हिन्दी)</th>
                <th className="px-4 py-3.5">Ho (हो)</th>
                <th className="px-4 py-3.5">Mundari (मुंडारी)</th>
                <th className="px-4 py-3.5">Santhali (संताली)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCE3DD] text-sm">
              {VERIFIED_VOCABULARY.map((v) => (
                <tr key={v.id} className="hover:bg-[#FAF9F6]/70">
                  <td className="px-4 py-3.5 font-medium text-[#202923]">
                    {v.english}
                    <span className="block text-[11px] font-normal text-[#526057]">
                      {v.category}
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="font-medium text-[#202923]">{v.hindi.script}</span>
                    <span className="block text-xs font-mono text-[#526057]">
                      {v.hindi.phonetic}
                    </span>
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="font-medium text-[#174D38]">{v.ho.script}</span>
                    <span className="block text-xs font-mono text-[#526057]">{v.ho.phonetic}</span>
                    {!v.ho.verified && (
                      <span className="text-[11px] text-[#B85D3B]">Needs local review</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="font-medium text-[#174D38]">{v.mundari.script}</span>
                    <span className="block text-xs font-mono text-[#526057]">
                      {v.mundari.phonetic}
                    </span>
                    {!v.mundari.verified && (
                      <span className="text-[11px] text-[#B85D3B]">Needs local review</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    <span className="font-medium text-[#174D38]">{v.santhali.script}</span>
                    <span className="block text-xs font-mono text-[#526057]">
                      {v.santhali.phonetic}
                    </span>
                    {!v.santhali.verified && (
                      <span className="text-[11px] text-[#B85D3B]">Needs local review</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 3: INTERACTIVE MATCHING EXERCISE */}
      {tab === 'match' && (
        <div className="rounded-2xl border border-[#DCE3DD] bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCE3DD] pb-4">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#202923]">
                Match Hindi Words to Verified {targetLang} Words
              </h2>
              <p className="text-xs text-[#526057] mt-0.5">
                Tap a word on the left, then tap its matching meaning on the right.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-xs font-mono font-medium text-[#174D38] tabular-nums">
                Matched {matchedIds.length} / {verifiedOnly.length}
              </span>
              <button
                type="button"
                onClick={() => {
                  setMatchedIds([]);
                  setSelectedLeft(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#202923] hover:bg-[#E8F0E9] min-h-[36px]"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {wrongPair && (
            <p className="text-xs font-medium text-[#B85D3B]">
              Not quite a match — try another pair!
            </p>
          )}

          {matchedIds.length === verifiedOnly.length ? (
            <div className="py-8 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-[#174D38] mx-auto" aria-hidden="true" />
              <p className="font-display text-2xl font-semibold text-[#174D38]">
                All {verifiedOnly.length} {targetLang} words matched!
              </p>
              <button
                type="button"
                onClick={() => {
                  setMatchedIds([]);
                  setSelectedLeft(null);
                }}
                className="rounded-lg bg-[#174D38] px-5 py-2.5 text-sm font-medium text-[#FAF9F6] hover:bg-[#113B2A] min-h-[44px]"
              >
                Play Again
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-2.5">
                <p className="text-xs font-medium text-[#526057]">Hindi &amp; English</p>
                {verifiedOnly.map((item) => {
                  const done = matchedIds.includes(item.id);
                  const active = selectedLeft === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={done}
                      onClick={() => setSelectedLeft(item.id)}
                      className={`w-full text-left rounded-xl border px-4 py-3 text-sm transition-colors min-h-[52px] ${
                        done
                          ? 'border-[#174D38]/30 bg-[#E8F0E9]/60 text-[#174D38] opacity-70'
                          : active
                            ? 'border-[#174D38] bg-[#174D38] text-[#FAF9F6] font-medium'
                            : 'border-[#DCE3DD] bg-[#FAF9F6] text-[#202923] hover:border-[#174D38]'
                      }`}
                    >
                      <span>{item.hindi.script}</span>
                      <span
                        className={`ml-2 text-xs ${
                          active ? 'text-[#E8F0E9]' : 'text-[#526057]'
                        }`}
                      >
                        ({item.english})
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2.5">
                <p className="text-xs font-medium text-[#526057]">{targetLang} Equivalent</p>
                {shuffledTargets.map((item) => {
                  const cell = getCell(item, targetLang);
                  const done = matchedIds.includes(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={done || !selectedLeft}
                      onClick={() => handleMatchRight(item.id)}
                      className={`w-full text-left rounded-xl border px-4 py-3 text-sm transition-colors min-h-[52px] ${
                        done
                          ? 'border-[#174D38]/30 bg-[#E8F0E9]/60 text-[#174D38] opacity-70'
                          : selectedLeft
                            ? 'border-[#DCE3DD] bg-white text-[#202923] hover:border-[#174D38] hover:bg-[#E8F0E9]/40'
                            : 'border-[#DCE3DD] bg-white text-[#526057]'
                      }`}
                    >
                      <span className="font-semibold">{cell.script}</span>
                      <span className="ml-2 text-xs font-mono text-[#526057]">
                        {cell.phonetic}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: COMMUNITY NATIVE-SPEAKER VERIFICATION & CORRECTIONS */}
      {tab === 'contribute' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleSubmitCorrection}
            className="lg:col-span-6 rounded-2xl border border-[#DCE3DD] bg-white p-6 space-y-4"
          >
            <div>
              <h2 className="font-display text-xl font-semibold text-[#202923]">
                Contribute a Native Speaker Correction
              </h2>
              <p className="mt-1 text-xs text-[#526057] leading-relaxed">
                Tribal languages vary across blocks and districts of Jharkhand. Local teachers and
                native speakers can submit verified spellings and regional phrases here.
              </p>
            </div>

            <div>
              <label htmlFor="corr-term" className="block text-xs font-medium text-[#526057]">
                Concept / Phrase
              </label>
              <select
                id="corr-term"
                value={corrVocabId}
                onChange={(e) => setCorrVocabId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[44px]"
              >
                {VERIFIED_VOCABULARY.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.english} — {v.hindi.script}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="corr-lang" className="block text-xs font-medium text-[#526057]">
                  Language
                </label>
                <select
                  id="corr-lang"
                  value={corrLang}
                  onChange={(e) => setCorrLang(e.target.value as PrimaryLanguage)}
                  className="mt-1 w-full rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[44px]"
                >
                  <option value="Ho">Ho</option>
                  <option value="Mundari">Mundari</option>
                  <option value="Santhali">Santhali</option>
                </select>
              </div>

              <div>
                <label htmlFor="corr-region" className="block text-xs font-medium text-[#526057]">
                  District / Block Dialect
                </label>
                <input
                  id="corr-region"
                  type="text"
                  value={corrRegion}
                  onChange={(e) => setCorrRegion(e.target.value)}
                  placeholder="e.g., Chaibasa, Khunti, Dumka"
                  className="mt-1 w-full rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[44px]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="corr-text" className="block text-xs font-medium text-[#526057]">
                Verified Local Translation (Devanagari / Ol Chiki / Warang Citi)
              </label>
              <input
                id="corr-text"
                type="text"
                required
                value={corrText}
                onChange={(e) => setCorrText(e.target.value)}
                placeholder="Enter accurate local classroom phrasing..."
                className="mt-1 w-full rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[44px]"
              />
            </div>

            <div>
              <label htmlFor="corr-phonetic" className="block text-xs font-medium text-[#526057]">
                Pronunciation Guide (Roman script)
              </label>
              <input
                id="corr-phonetic"
                type="text"
                value={corrPhonetic}
                onChange={(e) => setCorrPhonetic(e.target.value)}
                placeholder="e.g., Ayum me"
                className="mt-1 w-full rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2.5 text-sm text-[#202923] min-h-[44px]"
              />
            </div>

            <button
              type="submit"
              className="w-full rounded-lg bg-[#174D38] py-3 text-sm font-medium text-[#FAF9F6] hover:bg-[#113B2A] min-h-[46px]"
            >
              Save Community Verification Locally
            </button>

            {corrSaved && (
              <p className="text-xs font-medium text-[#174D38] flex items-center gap-1.5">
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>Saved to your device&apos;s community verification log.</span>
              </p>
            )}
          </form>

          <div className="lg:col-span-6 rounded-2xl border border-[#DCE3DD] bg-white p-6 space-y-4">
            <h2 className="font-display text-xl font-semibold text-[#202923]">
              Local Verification Queue ({corrections.length})
            </h2>

            {corrections.length === 0 ? (
              <p className="text-sm text-[#526057] py-6">
                No dialect corrections submitted on this device yet. Contributions from teachers and
                native speakers appear here immediately and work offline.
              </p>
            ) : (
              <div className="divide-y divide-[#DCE3DD]">
                {corrections.map((c) => (
                  <div key={c.id} className="py-3.5 space-y-1">
                    <div className="flex items-center justify-between text-xs text-[#526057]">
                      <span className="font-medium text-[#202923]">
                        {c.englishTerm} · {c.language}
                      </span>
                      <span>{c.dialectRegion}</span>
                    </div>
                    <p className="text-sm font-semibold text-[#174D38]">
                      {c.suggestedText}{' '}
                      <span className="font-mono font-normal text-xs text-[#526057]">
                        ({c.phonetic})
                      </span>
                    </p>
                    <p className="text-[11px] text-[#526057]">
                      Contributed by {c.contributorName} · {c.submittedAt}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
