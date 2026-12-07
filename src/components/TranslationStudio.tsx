import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  BookmarkPlus,
  Check,
  Copy,
  Loader2,
  Mic,
  MicOff,
  Share2,
  Volume2,
} from 'lucide-react';
import { ALL_APP_LANGUAGES } from '../data/i18n';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { isLanguageSpeechSupported, useBrowserSpeech } from '../hooks/useSpeech';
import { requestTranslation } from '../services/api';
import type {
  LanguageName,
  SavedLesson,
  ShareCardData,
  TranslationResult,
  UserProfile,
} from '../types';

interface TranslationStudioProps {
  profile: UserProfile;
  onSaveLesson: (lesson: SavedLesson) => void;
  onShareCard: (card: ShareCardData) => void;
}

const ALL_LANGS: LanguageName[] = ALL_APP_LANGUAGES.map((l) => l.id);

export const TranslationStudio: React.FC<TranslationStudioProps> = ({
  profile,
  onSaveLesson,
  onShareCard,
}) => {
  const isOnline = useOnlineStatus();
  const {
    hasSTT,
    hasTTS,
    isListening,
    speechError,
    startListening,
    stopListening,
    speakText,
  } = useBrowserSpeech(profile.speechRate);

  const [sourceLang, setSourceLang] = useState<LanguageName>('Hindi');
  const [targetLang, setTargetLang] = useState<LanguageName>(
    profile.preferredLanguage === 'Hindi' ? 'Ho' : profile.preferredLanguage
  );
  const [sourceText, setSourceText] = useState('');
  const [result, setResult] = useState<TranslationResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  const canDictate = isLanguageSpeechSupported(sourceLang) && hasSTT;

  const handleSwap = () => {
    stopListening();
    setSourceLang(targetLang);
    setTargetLang(sourceLang);
    if (result) {
      setSourceText(result.translatedText);
      setResult(null);
    }
  };

  const handleTranslate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sourceText.trim()) return;
    if (!isOnline) {
      setError('Internet is required to run Gemini translation.');
      return;
    }
    setLoading(true);
    setError(null);
    setSaved(false);
    try {
      const data = await requestTranslation({
        text: sourceText.trim(),
        sourceLang,
        targetLang,
        context: `Primary education textbook & classroom translation (${profile.grade}).`,
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete translation.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyResult = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(
      `${result.translatedText}\n(${result.phoneticGuide})`
    );
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleSave = () => {
    if (!result) return;
    onSaveLesson({
      id: `studio-${Date.now()}`,
      title: `Translation: ${sourceText.slice(0, 46)}${sourceText.length > 46 ? '...' : ''}`,
      type: 'classroom-note',
      subject: 'Language Bridge',
      grade: profile.grade,
      languagePair: `${sourceLang} → ${targetLang}`,
      summaryHindi: result.simpleHindiBridge || sourceText,
      summaryBridge: `${result.translatedText} (${result.phoneticGuide})`,
      bodyText: `Source (${sourceLang}): ${sourceText}\n\nTarget (${targetLang}): ${result.translatedText}\nPhonetic: ${result.phoneticGuide}\nSimple Hindi: ${result.simpleHindiBridge}`,
      createdAt: new Date().toLocaleDateString(),
    });
    setSaved(true);
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-[#DCE3DD] pb-5">
        <p className="text-xs font-medium text-[#B85D3B]">Pedagogical Bridge · Gemini AI</p>
        <h1 className="mt-1 font-display text-3xl font-semibold text-[#202923]">
          Translation Studio
        </h1>
        <p className="mt-1 text-sm text-[#526057]">
          Translate blackboard sentences, story lines, or notices across Hindi, Ho, Mundari,
          Santhali, and English with phonetic pronunciation guides.
        </p>
      </div>

      {/* Language Selector Bar */}
      <form onSubmit={handleTranslate} className="space-y-5">
        <div className="rounded-2xl border border-[#DCE3DD] bg-white p-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="flex-1">
            <label htmlFor="ts-source" className="block text-[11px] font-medium text-[#526057]">
              From
            </label>
            <select
              id="ts-source"
              value={sourceLang}
              onChange={(e) => setSourceLang(e.target.value as LanguageName)}
              className="mt-1 w-full rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2 text-sm font-medium text-[#202923] min-h-[44px]"
            >
              {ALL_LANGS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleSwap}
            className="self-center sm:mt-5 inline-flex items-center justify-center rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] hover:bg-[#E8F0E9] min-h-[44px] min-w-[44px] text-[#174D38]"
            aria-label="Swap source and target languages"
          >
            <ArrowLeftRight className="w-4 h-4" />
          </button>

          <div className="flex-1">
            <label htmlFor="ts-target" className="block text-[11px] font-medium text-[#526057]">
              To
            </label>
            <select
              id="ts-target"
              value={targetLang}
              onChange={(e) => setTargetLang(e.target.value as LanguageName)}
              className="mt-1 w-full rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2 text-sm font-medium text-[#202923] min-h-[44px]"
            >
              {ALL_LANGS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Dual Pane */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="rounded-2xl border border-[#DCE3DD] bg-white p-5 flex flex-col justify-between space-y-4">
            <div>
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-xs font-medium text-[#526057]">Source Text ({sourceLang})</span>
                {canDictate && (
                  <button
                    type="button"
                    onClick={() =>
                      isListening
                        ? stopListening()
                        : startListening(sourceLang, (finalText) => {
                            if (finalText) {
                              setSourceText((prev) => (prev ? `${prev} ${finalText}` : finalText));
                            }
                          })
                    }
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium min-h-[36px] ${
                      isListening
                        ? 'bg-[#B85D3B] text-white'
                        : 'border border-[#DCE3DD] bg-[#FAF9F6] text-[#174D38] hover:bg-[#E8F0E9]'
                    }`}
                  >
                    {isListening ? (
                      <>
                        <MicOff className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Stop</span>
                      </>
                    ) : (
                      <>
                        <Mic className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Dictate</span>
                      </>
                    )}
                  </button>
                )}
              </div>

              <textarea
                rows={6}
                value={sourceText}
                onChange={(e) => setSourceText(e.target.value)}
                placeholder={`Enter text in ${sourceLang}...`}
                className="w-full rounded-xl border border-[#DCE3DD] bg-[#FAF9F6] p-4 text-base text-[#202923] leading-relaxed resize-y"
              />
            </div>

            {(error || speechError) && (
              <div className="rounded-lg border border-[#B85D3B]/30 bg-[#FBF1EC] px-3.5 py-2.5 text-xs text-[#B85D3B]">
                {error || speechError}
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-[#526057] font-mono tabular-nums">
                {sourceText.length} / 1500
              </span>
              <button
                type="submit"
                disabled={loading || !sourceText.trim() || !isOnline}
                className="inline-flex items-center gap-2 rounded-lg bg-[#174D38] px-5 py-2.5 text-sm font-medium text-[#FAF9F6] hover:bg-[#113B2A] disabled:opacity-50 min-h-[44px]"
              >
                {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{loading ? 'Translating...' : 'Translate'}</span>
              </button>
            </div>
          </div>

          {/* Output Pane */}
          <div className="rounded-2xl border border-[#DCE3DD] bg-white p-5 flex flex-col justify-between space-y-4">
            {!result ? (
              <div className="flex-1 flex flex-col items-center justify-center py-10 text-center">
                <p className="font-display text-lg text-[#202923]">Translation appears here</p>
                <p className="mt-1 text-xs text-[#526057] max-w-xs">
                  Includes phonetic pronunciation, a simple Hindi anchor, and transparent
                  verification notices for Ho, Mundari, and Santhali.
                </p>
              </div>
            ) : (
              <>
                <div className="space-y-3.5">
                  <div className="flex items-center justify-between text-xs text-[#526057]">
                    <span>
                      Output ({targetLang}) ·{' '}
                      <strong
                        className={
                          result.confidence === 'high' ? 'text-[#174D38]' : 'text-[#B85D3B]'
                        }
                      >
                        {result.confidence} confidence
                      </strong>
                    </span>
                    <span className="font-mono tabular-nums">{result.latencyMs} ms</span>
                  </div>

                  <div className="rounded-xl bg-[#E8F0E9]/60 border border-[#174D38]/15 p-4 space-y-1.5">
                    <p className="text-lg font-semibold text-[#174D38] leading-snug">
                      {result.translatedText}
                    </p>
                    {result.phoneticGuide && (
                      <p className="text-xs font-mono text-[#526057]">{result.phoneticGuide}</p>
                    )}
                  </div>

                  {result.simpleHindiBridge && (
                    <p className="text-xs text-[#526057]">
                      <strong className="text-[#202923]">Simple Hindi: </strong>
                      {result.simpleHindiBridge}
                    </p>
                  )}

                  {result.linguisticWarning && (
                    <div className="rounded-lg border border-[#B85D3B]/25 bg-[#FBF1EC] p-3 text-xs text-[#B85D3B] flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>{result.linguisticWarning}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[#DCE3DD]">
                  {isLanguageSpeechSupported(targetLang) && hasTTS && (
                    <button
                      type="button"
                      onClick={() => speakText(result.translatedText, targetLang)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-[#174D38] hover:bg-[#E8F0E9] min-h-[40px]"
                    >
                      <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Listen</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleCopyResult}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-[#202923] hover:bg-[#E8F0E9] min-h-[40px]"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-[#174D38]" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSave}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-[#202923] hover:bg-[#E8F0E9] min-h-[40px]"
                  >
                    {saved ? <Check className="w-3.5 h-3.5 text-[#174D38]" /> : <BookmarkPlus className="w-3.5 h-3.5" />}
                    <span>{saved ? 'Saved' : 'Save Offline'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onShareCard({
                        topic: `${sourceLang} to ${targetLang} Bridge`,
                        hindiText: result.simpleHindiBridge || sourceText,
                        shortExplanation: `${result.translatedText} (${result.phoneticGuide})`,
                        languageLabel: `${sourceLang} · ${targetLang}`,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3DD] bg-white px-3 py-2 text-xs font-medium text-[#174D38] hover:bg-[#E8F0E9] min-h-[40px]"
                  >
                    <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>WhatsApp</span>
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </form>
    </div>
  );
};
