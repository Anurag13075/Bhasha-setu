import React, { useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  Clock,
  Loader2,
  Mic,
  MicOff,
  Send,
  Share2,
  Trash2,
  Volume2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { ALL_APP_LANGUAGES } from '../data/i18n';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { isLanguageSpeechSupported, useBrowserSpeech } from '../hooks/useSpeech';
import { requestTranslation } from '../services/api';
import type {
  ClassroomTurn,
  LanguageName,
  PrimaryLanguage,
  SavedLesson,
  ShareCardData,
  UserProfile,
} from '../types';

interface LiveClassroomProps {
  profile: UserProfile;
  turns: ClassroomTurn[];
  onAddTurn: (turn: ClassroomTurn) => void;
  onClearTurns: () => void;
  onSaveLesson: (lesson: SavedLesson) => void;
  onShareCard: (card: ShareCardData) => void;
}

const TEACHER_SAMPLE_PHRASES = [
  'जोहार बच्चों! आज हम सीखेंगे कि पौधे सूरज की रोशनी से भोजन कैसे बनाते हैं।',
  'अपनी किताब खोलो और पेड़ के पत्तों का चित्र ध्यान से देखो।',
  'जब एक पूरी रोटी को दो बराबर भागों में बाँटते हैं, तो हर भाग आधा होता है।',
];

const STUDENT_SAMPLE_QUESTIONS: Partial<Record<PrimaryLanguage, string[]>> = {
  Hindi: ['मैडम, बारिश कैसे होती है?', 'पौधों को पानी की ज़रूरत क्यों होती है?'],
  English: ['Teacher, how does monsoon rain happen?', 'Why do green leaves need sunlight?'],
  Bengali: ['ম্যাডাম, বৃষ্টি কীভাবে হয়?', 'গাছের পাতা কীভাবে খাবার তৈরি করে?'],
  Tamil: ['ஆசிரியரே, மழை எப்படிப் பெய்கிறது?', 'தாவரங்கள் எவ்வாறு உணவு தயாரிக்கின்றன?'],
  Telugu: ['టీచర్, వర్షం ఎలా పడుతుంది?', 'మొక్కలు ఆహారాన్ని ఎలా తయారు చేస్తాయి?'],
  Marathi: ['बाई, पाऊस कसा पडतो?', 'झाडांची पाने अन्न कसे तयार करतात?'],
  Ho: ['Singi ar da\' te daru chikan leka hara-o-a? (सूरज और पानी से पेड़ कैसे बढ़ता है?)', 'Gama chikan mente hoyo-a? (बारिश क्यों होती है?)'],
  Mundari: ['Daru-ko chikan leka jom-ko bai-ya? (पेड़ अपना खाना कैसे बनाते हैं?)', 'Hasa re da\' chikan lagid darkar? (मिट्टी में पानी क्यों ज़रूरी है?)'],
  Santhali: ['Dag jari ched lagid huyug-a? (बारिश क्यों होती है?)', 'Sin chando ar dare reak katha bujhau me (सूरज और पेड़ के बारे में समझाएँ)'],
};

export const LiveClassroom: React.FC<LiveClassroomProps> = ({
  profile,
  turns,
  onAddTurn,
  onClearTurns,
  onSaveLesson,
  onShareCard,
}) => {
  const isOnline = useOnlineStatus();
  const {
    hasSTT,
    hasTTS,
    isListening,
    speechError,
    setSpeechError,
    startListening,
    stopListening,
    speakText,
  } = useBrowserSpeech(profile.speechRate);

  const [speakerMode, setSpeakerMode] = useState<'teacher' | 'student'>(
    profile.role === 'student' ? 'student' : 'teacher'
  );
  const [studentLang, setStudentLang] = useState<PrimaryLanguage>(
    profile.preferredLanguage === 'Hindi' ? 'Ho' : profile.preferredLanguage
  );
  const [inputText, setInputText] = useState('');
  const [interimText, setInterimText] = useState('');
  const [isTranslating, setIsTranslating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedTurnId, setSavedTurnId] = useState<string | null>(null);

  const sourceLang: LanguageName = speakerMode === 'teacher' ? 'Hindi' : studentLang;
  const targetLang: LanguageName = speakerMode === 'teacher' ? studentLang : 'Hindi';

  const sourceSupportsVoice = isLanguageSpeechSupported(sourceLang) && hasSTT;
  const targetSupportsTTS = isLanguageSpeechSupported(targetLang) && hasTTS;

  const latestTurn = turns[0] ?? null;

  const handleToggleMic = () => {
    setErrorMsg(null);
    if (isListening) {
      stopListening();
      return;
    }
    startListening(sourceLang, (finalText, interim) => {
      if (finalText) {
        setInputText((prev) => (prev ? `${prev} ${finalText}` : finalText));
      }
      setInterimText(interim);
    });
  };

  const handleTranslateTurn = async (textOverride?: string) => {
    const cleanText = (textOverride ?? inputText).trim();
    if (!cleanText) {
      setErrorMsg('Speak using the microphone or enter a sentence first.');
      return;
    }
    if (!isOnline) {
      setErrorMsg(
        'Internet connection is required for Gemini classroom translation. You can still review your saved lessons and offline vocabulary.'
      );
      return;
    }

    stopListening();
    setInterimText('');
    setErrorMsg(null);
    setSpeechError(null);
    setIsTranslating(true);

    try {
      const result = await requestTranslation({
        text: cleanText,
        sourceLang,
        targetLang,
        context:
          speakerMode === 'teacher'
            ? `Primary school teacher speaking in ${sourceLang} to a ${targetLang}-speaking student (${profile.grade}).`
            : `Primary school student asking a classroom question in ${sourceLang} to a Hindi-speaking teacher (${profile.grade}).`,
      });

      const newTurn: ClassroomTurn = {
        id: `turn-${Date.now()}`,
        speaker: speakerMode,
        sourceLang,
        targetLang,
        originalText: cleanText,
        result,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      onAddTurn(newTurn);
      setInputText('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Translation failed. Please retry.');
    } finally {
      setIsTranslating(false);
    }
  };

  const handleSaveTurnAsLesson = (turn: ClassroomTurn) => {
    onSaveLesson({
      id: `lesson-${turn.id}`,
      title: `Classroom Bridge: ${turn.originalText.slice(0, 48)}${turn.originalText.length > 48 ? '...' : ''}`,
      type: 'classroom-note',
      subject: 'Classroom Dialogue',
      grade: profile.grade,
      languagePair: `${turn.sourceLang} → ${turn.targetLang}`,
      summaryHindi: turn.result.simpleHindiBridge || turn.originalText,
      summaryBridge: `${turn.result.translatedText} (${turn.result.phoneticGuide})`,
      bodyText: `Original (${turn.sourceLang}): ${turn.originalText}\n\nTranslated (${turn.targetLang}): ${turn.result.translatedText}\nPhonetic Guide: ${turn.result.phoneticGuide}\nSimple Hindi Anchor: ${turn.result.simpleHindiBridge}${
        turn.result.linguisticWarning ? `\n\nVerification Note: ${turn.result.linguisticWarning}` : ''
      }`,
      createdAt: new Date().toLocaleDateString(),
    });
    setSavedTurnId(turn.id);
    setTimeout(() => setSavedTurnId(null), 2500);
  };

  return (
    <div className="space-y-6">
      {/* Header with Honest Prototype Label & Live Connectivity / Latency Readout */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#DCE3DD] pb-5">
        <div>
          <p className="text-xs font-medium text-[#B85D3B]">
            Turn-by-Turn Classroom Prototype · Powered by Gemini
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold text-[#202923]">
            Live Classroom Translation
          </h1>
          <p className="mt-1 text-sm text-[#526057]">
            Speak or type one classroom turn at a time for structured translation, phonetic cues, and
            honest tribal-language verification notes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums text-[#526057]">
          <span className="inline-flex items-center gap-1.5">
            {isOnline ? (
              <>
                <Wifi className="w-3.5 h-3.5 text-[#174D38]" aria-hidden="true" />
                <span className="text-[#174D38] font-medium">Connected</span>
              </>
            ) : (
              <>
                <WifiOff className="w-3.5 h-3.5 text-[#B85D3B]" aria-hidden="true" />
                <span className="text-[#B85D3B] font-medium">Offline (Cloud AI paused)</span>
              </>
            )}
          </span>
          {latestTurn && (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Last turn: {latestTurn.result.latencyMs} ms</span>
            </span>
          )}
        </div>
      </div>

      {/* Mode Switcher & Language Controls */}
      <div className="rounded-2xl border border-[#DCE3DD] bg-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div
          className="inline-flex rounded-xl bg-[#FAF9F6] p-1 border border-[#DCE3DD] self-start"
          role="tablist"
          aria-label="Classroom speaker workflow"
        >
          <button
            type="button"
            role="tab"
            aria-selected={speakerMode === 'teacher'}
            onClick={() => {
              stopListening();
              setSpeakerMode('teacher');
              setSpeechError(null);
            }}
            className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors min-h-[40px] whitespace-nowrap ${
              speakerMode === 'teacher'
                ? 'bg-[#174D38] text-[#FAF9F6]'
                : 'text-[#526057] hover:text-[#202923]'
            }`}
          >
            Teacher Speaking (Hindi → {studentLang})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={speakerMode === 'student'}
            onClick={() => {
              stopListening();
              setSpeakerMode('student');
              setSpeechError(null);
            }}
            className={`px-4 py-2 text-xs sm:text-sm font-medium rounded-lg transition-colors min-h-[40px] whitespace-nowrap ${
              speakerMode === 'student'
                ? 'bg-[#174D38] text-[#FAF9F6]'
                : 'text-[#526057] hover:text-[#202923]'
            }`}
          >
            Student Asking ({studentLang} → Hindi)
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="classroom-student-lang" className="text-xs font-medium text-[#526057]">
            Student Mother Tongue:
          </label>
          <select
            id="classroom-student-lang"
            value={studentLang}
            onChange={(e) => {
              stopListening();
              setStudentLang(e.target.value as PrimaryLanguage);
              setSpeechError(null);
            }}
            className="rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2 text-sm font-medium text-[#202923] min-h-[42px]"
          >
            {ALL_APP_LANGUAGES.map((lang) => (
              <option key={lang.id} value={lang.id}>
                {lang.native} ({lang.label})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Two-Column Classroom Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Voice / Text Capture Panel */}
        <div className="lg:col-span-6 rounded-2xl border border-[#DCE3DD] bg-white p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#202923]">
                {speakerMode === 'teacher' ? 'Teacher Input' : 'Student Question'} ({sourceLang})
              </h2>
              <p className="text-xs text-[#526057]">
                {sourceSupportsVoice
                  ? 'Tap the microphone to dictate in Hindi (hi-IN) or type below.'
                  : `Browser speech recognition does not support ${sourceLang} audio. Type phonetically (Roman or Devanagari) or select a classroom prompt below.`}
              </p>
            </div>
          </div>

          {/* Microphone Control */}
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleToggleMic}
              disabled={!sourceSupportsVoice}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-medium transition-colors min-h-[48px] ${
                !sourceSupportsVoice
                  ? 'border border-[#DCE3DD] bg-[#FAF9F6] text-[#526057] cursor-not-allowed'
                  : isListening
                    ? 'bg-[#B85D3B] text-white hover:bg-[#9E4E30]'
                    : 'bg-[#174D38] text-[#FAF9F6] hover:bg-[#113B2A]'
              }`}
            >
              {isListening ? (
                <>
                  <MicOff className="w-4 h-4" aria-hidden="true" />
                  <span>Stop Listening</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {sourceSupportsVoice
                      ? `Speak in ${sourceLang}`
                      : `Mic Unavailable for ${sourceLang}`}
                  </span>
                </>
              )}
            </button>

            {isListening && (
              <span className="inline-flex items-center gap-2 text-xs font-medium text-[#B85D3B]">
                <span className="h-2 w-2 rounded-full bg-[#B85D3B] animate-pulse" />
                Listening via Web Speech API...
              </span>
            )}
          </div>

          {/* Live Transcript Box */}
          <div>
            <label htmlFor="classroom-transcript-input" className="sr-only">
              Classroom speech transcription or text input
            </label>
            <textarea
              id="classroom-transcript-input"
              rows={4}
              value={interimText ? `${inputText}${inputText ? ' ' : ''}${interimText}` : inputText}
              onChange={(e) => {
                setInterimText('');
                setInputText(e.target.value);
              }}
              placeholder={
                speakerMode === 'teacher'
                  ? 'Speak or type your Hindi lesson sentence here...'
                  : `Type a student question in ${sourceLang} (Roman or Devanagari)...`
              }
              className="w-full rounded-xl border border-[#DCE3DD] bg-[#FAF9F6] p-4 text-base text-[#202923] placeholder:text-[#526057]/70 leading-relaxed resize-y"
            />
          </div>

          {(speechError || errorMsg) && (
            <div
              role="alert"
              className="rounded-xl border border-[#B85D3B]/30 bg-[#FBF1EC] px-4 py-3 text-xs text-[#B85D3B] flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{errorMsg || speechError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setInputText('');
                setInterimText('');
                setErrorMsg(null);
              }}
              className="text-xs font-medium text-[#526057] hover:text-[#202923] min-h-[40px] px-2"
            >
              Clear input
            </button>

            <button
              type="button"
              disabled={isTranslating || !inputText.trim() || !isOnline}
              onClick={() => handleTranslateTurn()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#174D38] px-5 py-2.5 text-sm font-medium text-[#FAF9F6] hover:bg-[#113B2A] disabled:opacity-50 transition-colors min-h-[44px]"
            >
              {isTranslating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Translating with Gemini...</span>
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>Translate to {targetLang}</span>
                </>
              )}
            </button>
          </div>

          {/* Quick Classroom Prompts */}
          <div className="pt-3 border-t border-[#DCE3DD]">
            <p className="text-xs font-medium text-[#526057] mb-2">
              Try a sample {speakerMode === 'teacher' ? 'Hindi teacher' : `${studentLang} student`} phrase:
            </p>
            <div className="space-y-1.5">
              {(speakerMode === 'teacher'
                ? TEACHER_SAMPLE_PHRASES
                : STUDENT_SAMPLE_QUESTIONS[studentLang] ?? STUDENT_SAMPLE_QUESTIONS.Hindi!
              ).map((phrase) => (
                <button
                  key={phrase}
                  type="button"
                  onClick={() => setInputText(phrase)}
                  className="block w-full text-left rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2 text-xs text-[#202923] hover:bg-[#E8F0E9] transition-colors"
                >
                  {phrase}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Active Translation Output Panel */}
        <div className="lg:col-span-6 rounded-2xl border border-[#DCE3DD] bg-white p-5 sm:p-6 space-y-5">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#DCE3DD]">
            <div>
              <h2 className="font-display text-xl font-semibold text-[#202923]">
                Translation Panel ({targetLang})
              </h2>
              <p className="text-xs text-[#526057]">
                {targetSupportsTTS
                  ? 'Hindi speech playback ready'
                  : `Browser TTS unavailable for ${targetLang} — use phonetic guide below`}
              </p>
            </div>
            {latestTurn && (
              <span className="font-mono text-xs text-[#526057] tabular-nums">
                {latestTurn.result.latencyMs} ms
              </span>
            )}
          </div>

          {!latestTurn ? (
            <div className="py-12 text-center space-y-2">
              <p className="font-display text-lg text-[#202923]">
                Ready for your first classroom turn
              </p>
              <p className="text-sm text-[#526057] max-w-sm mx-auto">
                Speak in Hindi or pick a sample phrase on the left to see the bilingual classroom
                translation, phonetic guide, and key word bridge here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#526057]">
                <span className="font-medium text-[#202923]">
                  {latestTurn.sourceLang} → {latestTurn.targetLang}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={
                    latestTurn.result.confidence === 'high'
                      ? 'text-[#174D38] font-medium'
                      : 'text-[#B85D3B] font-medium'
                  }
                >
                  Confidence: {latestTurn.result.confidence}
                </span>
                <span aria-hidden="true">·</span>
                <span>{latestTurn.timestamp}</span>
              </div>

              <div className="rounded-xl bg-[#E8F0E9]/60 border border-[#174D38]/15 p-4 space-y-2">
                <p className="text-lg sm:text-xl font-semibold text-[#174D38] leading-snug">
                  {latestTurn.result.translatedText}
                </p>
                {latestTurn.result.phoneticGuide && (
                  <p className="text-xs font-mono text-[#526057]">
                    Pronunciation: {latestTurn.result.phoneticGuide}
                  </p>
                )}
              </div>

              {latestTurn.result.simpleHindiBridge && (
                <div className="rounded-xl border border-[#DCE3DD] bg-[#FAF9F6] p-3.5">
                  <p className="text-xs font-medium text-[#526057]">Simple Hindi Anchor</p>
                  <p className="mt-1 text-sm text-[#202923]">
                    {latestTurn.result.simpleHindiBridge}
                  </p>
                </div>
              )}

              {latestTurn.result.linguisticWarning && (
                <div className="rounded-xl border border-[#B85D3B]/25 bg-[#FBF1EC] p-3.5 text-xs text-[#B85D3B] flex items-start gap-2 leading-relaxed">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{latestTurn.result.linguisticWarning}</span>
                </div>
              )}

              {latestTurn.result.keyTerms && latestTurn.result.keyTerms.length > 0 && (
                <div>
                  <p className="text-xs font-medium text-[#526057] mb-2">Key Word Bridges</p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {latestTurn.result.keyTerms.map((term, idx) => (
                      <div
                        key={`${term.source}-${idx}`}
                        className="rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-2 text-xs"
                      >
                        <p className="font-semibold text-[#202923]">
                          {term.source} → <span className="text-[#174D38]">{term.target}</span>
                        </p>
                        <p className="text-[#526057] mt-0.5">{term.meaning}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Playback, Save, Share Actions */}
              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#DCE3DD]">
                {isLanguageSpeechSupported(latestTurn.targetLang) && hasTTS ? (
                  <button
                    type="button"
                    onClick={() => speakText(latestTurn.result.translatedText, latestTurn.targetLang)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#174D38] px-3.5 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#113B2A] min-h-[40px]"
                  >
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Play {latestTurn.targetLang} Audio</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() =>
                      speakText(
                        latestTurn.result.simpleHindiBridge || latestTurn.originalText,
                        'Hindi'
                      )
                    }
                    disabled={!hasTTS}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3.5 py-2 text-xs font-medium text-[#202923] hover:bg-[#E8F0E9] disabled:opacity-50 min-h-[40px]"
                  >
                    <Volume2 className="w-3.5 h-3.5 text-[#174D38]" aria-hidden="true" />
                    <span>Play Hindi Anchor Audio</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleSaveTurnAsLesson(latestTurn)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3DD] bg-white px-3.5 py-2 text-xs font-medium text-[#202923] hover:bg-[#E8F0E9] min-h-[40px]"
                >
                  {savedTurnId === latestTurn.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#174D38]" aria-hidden="true" />
                      <span>Saved Offline</span>
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="w-3.5 h-3.5 text-[#174D38]" aria-hidden="true" />
                      <span>Save Note</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onShareCard({
                      topic: `Classroom Note (${latestTurn.sourceLang} → ${latestTurn.targetLang})`,
                      hindiText: latestTurn.result.simpleHindiBridge || latestTurn.originalText,
                      shortExplanation: `${latestTurn.result.translatedText} — ${latestTurn.result.phoneticGuide}`,
                      languageLabel: `${latestTurn.sourceLang} · ${latestTurn.targetLang}`,
                      gradeOrSubject: profile.grade,
                      keyWords: latestTurn.result.keyTerms?.map((k) => `${k.source}: ${k.target}`),
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3DD] bg-white px-3.5 py-2 text-xs font-medium text-[#174D38] hover:bg-[#E8F0E9] min-h-[40px]"
                >
                  <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>WhatsApp Card</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Classroom Conversation History */}
      <section className="rounded-2xl border border-[#DCE3DD] bg-white p-5 sm:p-6">
        <div className="flex items-center justify-between gap-4 pb-3 border-b border-[#DCE3DD]">
          <div>
            <h2 className="font-display text-lg font-semibold text-[#202923]">
              Session Conversation History ({turns.length})
            </h2>
            <p className="text-xs text-[#526057]">
              Saved locally during your classroom session
            </p>
          </div>
          {turns.length > 0 && (
            <button
              type="button"
              onClick={onClearTurns}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#B85D3B] hover:underline min-h-[36px]"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Clear session</span>
            </button>
          )}
        </div>

        {turns.length === 0 ? (
          <p className="py-6 text-sm text-[#526057]">
            No classroom turns translated yet. Every turn you translate will appear here for review
            and family sharing.
          </p>
        ) : (
          <div className="divide-y divide-[#DCE3DD]">
            {turns.map((turn) => (
              <div key={turn.id} className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#526057]">
                    <span className="font-semibold text-[#202923] capitalize">{turn.speaker}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {turn.sourceLang} → {turn.targetLang}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{turn.timestamp}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{turn.result.latencyMs} ms</span>
                  </div>
                  <p className="text-sm text-[#526057]">{turn.originalText}</p>
                  <p className="text-sm font-semibold text-[#174D38]">{turn.result.translatedText}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleSaveTurnAsLesson(turn)}
                    className="rounded-lg border border-[#DCE3DD] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#202923] hover:bg-[#E8F0E9] min-h-[36px]"
                  >
                    {savedTurnId === turn.id ? 'Saved' : 'Save'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
