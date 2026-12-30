import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  AudioLines,
  BookmarkPlus,
  Check,
  Globe,
  Loader2,
  Mic,
  MicOff,
  Share2,
  Sparkles,
  Trash2,
  Volume2,
  WifiOff,
  Zap,
} from 'lucide-react';
import { motion } from 'motion/react';
import { APP_IMAGES } from '../data/assets';
import { ALL_APP_LANGUAGES, getLanguageMeta, getTranslations } from '../data/i18n';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import { isLanguageSpeechSupported, useBrowserSpeech } from '../hooks/useSpeech';
import { requestTutorReply } from '../services/api';
import type {
  AppLanguage,
  SavedLesson,
  ShareCardData,
  TutorMessage,
  UserProfile,
} from '../types';

interface AITutorProps {
  profile: UserProfile;
  messages: TutorMessage[];
  pendingQuestion: string | null;
  onConsumePendingQuestion: () => void;
  onAddMessages: (userMsg: TutorMessage, assistantMsg: TutorMessage) => void;
  onClearChat: () => void;
  onSaveLesson: (lesson: SavedLesson) => void;
  onShareCard: (card: ShareCardData) => void;
  onOpenVoiceMode: () => void;
  onOpenPrism?: () => void;
}

const STARTER_CARDS = [
  {
    category: 'Science',
    prompt: 'How do green leaves make food using sunlight?',
    subtitle: 'Photosynthesis explained simply',
  },
  {
    category: 'Mathematics',
    prompt: 'Explain fractions using a roti sharing example',
    subtitle: 'Halves, quarters & visual steps',
  },
  {
    category: 'Nature',
    prompt: 'Why does monsoon rain fall from dark clouds?',
    subtitle: 'Water cycle with everyday examples',
  },
  {
    category: 'Physics',
    prompt: 'Why does a ripe mango fall down to the ground?',
    subtitle: 'Gravity made clear for any age',
  },
];

export const AITutor: React.FC<AITutorProps> = ({
  profile,
  messages,
  pendingQuestion,
  onConsumePendingQuestion,
  onAddMessages,
  onClearChat,
  onSaveLesson,
  onShareCard,
  onOpenVoiceMode,
  onOpenPrism,
}) => {
  const isOnline = useOnlineStatus();
  const t = getTranslations(profile.uiLanguage);
  const { hasSTT, hasTTS, isListening, startListening, stopListening, speakText } =
    useBrowserSpeech(profile.speechRate);

  const [studentLang, setStudentLang] = useState<AppLanguage>(profile.preferredLanguage);
  const [grade, setGrade] = useState(profile.grade || 'Class 3');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setStudentLang(profile.preferredLanguage);
  }, [profile.preferredLanguage]);

  const langMeta = getLanguageMeta(studentLang);
  const dictateLang: AppLanguage = isLanguageSpeechSupported(studentLang) ? studentLang : 'Hindi';

  const sendQuestion = async (questionText: string) => {
    const clean = questionText.trim();
    if (!clean || loading) return;

    if (!isOnline) {
      setError(
        'Groq AI Tutor needs an internet connection. Open Saved Offline to read your saved lessons anytime.'
      );
      return;
    }

    setError(null);
    setLoading(true);
    setInput('');
    stopListening();

    const userMsg: TutorMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: clean,
      language: studentLang,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    try {
      const history = messages.slice(-6).map((m) => ({
        role: m.role,
        text: m.structured ? `${m.structured.title}: ${m.structured.simpleAnswerEnglish}` : m.text,
      }));

      const reply = await requestTutorReply({
        question: clean,
        history,
        studentLanguage: studentLang,
        grade,
      });

      const assistantMsg: TutorMessage = {
        id: `tutor-${Date.now() + 1}`,
        role: 'assistant',
        text: reply.simpleAnswerEnglish,
        structured: reply,
        language: studentLang,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      onAddMessages(userMsg, assistantMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI Tutor could not answer right now.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (pendingQuestion) {
      onConsumePendingQuestion();
      sendQuestion(pendingQuestion);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingQuestion]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, loading]);

  const handleSaveTutorLesson = (msg: TutorMessage) => {
    const s = msg.structured;
    if (!s) return;
    onSaveLesson({
      id: `tutor-lesson-${msg.id}`,
      title: s.title,
      type: 'tutor-lesson',
      subject: 'AI Tutor',
      grade,
      languagePair: `${msg.language || studentLang} · Hindi`,
      summaryHindi: s.simpleAnswerHindi,
      summaryBridge: s.motherTongueBridge || s.whatsappTakeaway,
      bodyText: [
        s.motherTongueBridge,
        '',
        s.simpleAnswerHindi,
        '',
        s.simpleAnswerEnglish,
        '',
        ...s.steps.map(
          (st, idx) => `Step ${idx + 1}: ${st.stepTitle}\n${st.explanationHi}\n${st.explanationEn}`
        ),
        '',
        `Everyday Example: ${s.indianExample}`,
      ]
        .filter(Boolean)
        .join('\n'),
      createdAt: new Date().toLocaleDateString(),
      structuredTutor: s,
    });
    setSavedId(msg.id);
    setTimeout(() => setSavedId(null), 2500);
  };

  const isEmpty = messages.length === 0 && !loading;

  return (
    <div className="min-h-[calc(100vh-8rem)] flex flex-col justify-between">
      {/* Subtle Top Utility Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE3DD] bg-white px-3 py-1.5 text-xs font-medium text-[#202923]">
            <Globe className="w-3.5 h-3.5 text-[#174D38]" aria-hidden="true" />
            <select
              aria-label="Tutor response language"
              value={studentLang}
              onChange={(e) => setStudentLang(e.target.value as AppLanguage)}
              className="bg-transparent focus:outline-none cursor-pointer pr-1"
            >
              {ALL_APP_LANGUAGES.map((lang) => (
                <option key={lang.id} value={lang.id}>
                  {lang.native} ({lang.label})
                </option>
              ))}
            </select>
          </div>

          <select
            aria-label="Learning level"
            value={grade}
            onChange={(e) => setGrade(e.target.value)}
            className="rounded-full border border-[#DCE3DD] bg-white px-3.5 py-1.5 text-xs font-medium text-[#202923] focus:outline-none cursor-pointer min-h-[34px]"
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

        <div className="flex items-center gap-2">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={onClearChat}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE3DD] bg-white px-3.5 py-1.5 text-xs font-medium text-[#526057] hover:text-[#B85D3B] transition-colors min-h-[36px]"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.newChat}</span>
            </button>
          )}
        </div>
      </div>

      {/* Offline Notice */}
      {!isOnline && (
        <div className="mb-4 rounded-2xl border border-[#B85D3B]/30 bg-[#FBF1EC] p-4 text-sm text-[#B85D3B] flex items-start gap-3">
          <WifiOff className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="text-xs leading-relaxed">
            You are offline. Reconnect to ask new questions, or open Saved Offline to read past
            lessons.
          </p>
        </div>
      )}

      {/* Main Conversational Stage */}
      <div className="flex-1 flex flex-col">
        {isEmpty ? (
          /* Serene centered welcome canvas */
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: 'easeOut' }}
            className="flex-1 flex flex-col items-center justify-center py-6 sm:py-10 text-center max-w-3xl mx-auto w-full"
          >
            <p className="text-sm font-medium text-[#174D38]">
              {langMeta.greeting}, {profile.name}
            </p>
            <h1
              className="mt-2 font-display font-semibold tracking-tight text-[#202923] leading-[1.12]"
              style={{ fontSize: 'clamp(1.85rem, 3.6vw, 2.85rem)' }}
            >
              {t.tutorGreeting}
            </h1>
            <p className="mt-3 text-sm sm:text-base text-[#526057] max-w-xl leading-relaxed">
              {t.tutorSubtext}
            </p>

            {/* Quick Voice-to-Voice Launch Banner */}
            <button
              type="button"
              onClick={onOpenVoiceMode}
              className="mt-6 group inline-flex items-center gap-3 rounded-full bg-[#111315] hover:bg-black text-white pl-3 pr-5 py-2.5 shadow-md transition-all active:scale-[0.985]"
            >
              <span className="w-9 h-9 rounded-full bg-gradient-to-tr from-[#5C92FF] via-[#A9CBFF] to-white flex items-center justify-center shadow-inner">
                <AudioLines className="w-4 h-4 text-[#0E1729]" aria-hidden="true" />
              </span>
              <span className="text-left">
                <span className="block text-sm font-medium leading-tight">{t.talkVoiceTutor}</span>
                <span className="block text-[11px] text-white/60">
                  Voice-to-voice in {langMeta.native} or any Indian language
                </span>
              </span>
            </button>

            {/* 4 Clean Editorial Starter Cards */}
            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-3 w-full text-left">
              {STARTER_CARDS.map((card) => (
                <button
                  key={card.prompt}
                  type="button"
                  disabled={!isOnline}
                  onClick={() => sendQuestion(card.prompt)}
                  className="group rounded-2xl border border-[#E4E7E1] bg-white hover:border-[#174D38]/40 hover:shadow-sm p-4 transition-all disabled:opacity-50"
                >
                  <span className="text-[11px] font-medium text-[#B85D3B]">{card.category}</span>
                  <p className="mt-1 text-sm font-medium text-[#202923] group-hover:text-[#174D38] transition-colors leading-snug">
                    {card.prompt}
                  </p>
                  <p className="mt-1 text-xs text-[#526057]">{card.subtitle}</p>
                </button>
              ))}
            </div>
          </motion.div>
        ) : (
          /* Active Chat Thread */
          <div className="space-y-6 pb-8 max-w-3xl mx-auto w-full">
            {messages.map((msg) =>
              msg.role === 'user' ? (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex justify-end"
                >
                  <div className="max-w-xl rounded-3xl rounded-br-lg bg-[#174D38] px-5 py-3.5 text-[#FAF9F6] shadow-xs">
                    <p className="text-sm sm:text-[15px] leading-relaxed">{msg.text}</p>
                  </div>
                </motion.div>
              ) : (
                <motion.article
                  key={msg.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="rounded-3xl border border-[#E4E7E1] bg-white p-5 sm:p-7 shadow-xs space-y-5"
                >
                  {msg.structured ? (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#EEF0EC] pb-4">
                        <div>
                          <p className="text-xs font-medium text-[#B85D3B] flex flex-wrap items-center gap-2">
                            <span>
                              Bhasha Setu · {msg.structured.detectedLanguage || msg.language || studentLang}
                            </span>
                            {typeof msg.structured.latencyMs === 'number' && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#111315] px-2 py-0.5 text-[10px] font-mono text-[#99BEFF]">
                                <Zap className="w-2.5 h-2.5" aria-hidden="true" />
                                {msg.structured.latencyMs} ms
                              </span>
                            )}
                          </p>
                          <h2 className="mt-1 font-display text-2xl font-semibold text-[#202923]">
                            {msg.structured.title}
                          </h2>
                        </div>
                        {hasTTS && (
                          <button
                            type="button"
                            onClick={() =>
                              speakText(
                                msg.language && isLanguageSpeechSupported(msg.language) && msg.language !== 'Hindi' && msg.language !== 'English'
                                  ? msg.structured!.motherTongueBridge || msg.structured!.simpleAnswerHindi
                                  : msg.structured!.simpleAnswerHindi,
                                msg.language && isLanguageSpeechSupported(msg.language) ? msg.language : 'Hindi'
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE3DD] bg-[#FAF9F6] px-3.5 py-2 text-xs font-medium text-[#174D38] hover:bg-[#E8F0E9] min-h-[38px]"
                          >
                            <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Listen</span>
                          </button>
                        )}
                      </div>

                      {/* Primary Selected Language Highlight */}
                      {msg.structured.motherTongueBridge && (
                        <div className="rounded-2xl bg-[#E8F0E9]/65 border border-[#174D38]/12 p-4 sm:p-5">
                          <p className="text-xs font-semibold text-[#174D38]">
                            {msg.language || studentLang} Explanation
                          </p>
                          <p className="mt-1.5 text-[15px] sm:text-base font-medium text-[#202923] leading-relaxed">
                            {msg.structured.motherTongueBridge}
                          </p>
                        </div>
                      )}

                      {/* Bilingual Hindi & English Clarity Pair */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        <div className="rounded-2xl bg-[#FAF9F6] border border-[#E4E7E1] p-4">
                          <p className="text-xs font-medium text-[#174D38]">हिन्दी (Simple Hindi)</p>
                          <p className="mt-1.5 text-sm text-[#202923] leading-relaxed">
                            {msg.structured.simpleAnswerHindi}
                          </p>
                        </div>
                        <div className="rounded-2xl bg-[#FAF9F6] border border-[#E4E7E1] p-4">
                          <p className="text-xs font-medium text-[#526057]">English</p>
                          <p className="mt-1.5 text-sm text-[#202923] leading-relaxed">
                            {msg.structured.simpleAnswerEnglish}
                          </p>
                        </div>
                      </div>

                      {/* Step-by-Step Breakdown */}
                      <div className="space-y-3">
                        <h3 className="text-xs font-semibold text-[#526057]">Step-by-Step</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {msg.structured.steps.map((step, idx) => (
                            <div
                              key={`${step.stepTitle}-${idx}`}
                              className="rounded-2xl border border-[#E4E7E1] bg-[#FAF9F6]/70 p-4"
                            >
                              <p className="text-xs font-mono font-medium text-[#174D38]">
                                0{idx + 1} · {step.stepTitle}
                              </p>
                              <p className="mt-1.5 text-sm font-medium text-[#202923] leading-relaxed">
                                {step.explanationHi}
                              </p>
                              <p className="mt-1 text-xs text-[#526057] leading-relaxed">
                                {step.explanationEn}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Everyday Indian Example */}
                      <div className="rounded-2xl bg-[#F4F7F4] p-4">
                        <p className="text-xs font-semibold text-[#174D38]">Everyday Example</p>
                        <p className="mt-1 text-sm text-[#202923] leading-relaxed">
                          {msg.structured.indianExample}
                        </p>
                      </div>

                      {/* Bilingual Glossary */}
                      {msg.structured.glossary.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          {msg.structured.glossary.map((g, i) => (
                            <div
                              key={`${g.concept}-${i}`}
                              className="rounded-xl border border-[#E4E7E1] bg-[#FAF9F6] p-3 text-xs"
                            >
                              <p className="font-semibold text-[#202923]">{g.concept}</p>
                              <p className="text-[#174D38] mt-0.5">
                                {g.hindi} · {g.motherTongue}
                              </p>
                              {g.needsVerification && (
                                <p className="text-[11px] text-[#B85D3B] mt-1">
                                  Verify local dialect phrasing
                                </p>
                              )}
                            </div>
                          ))}
                        </div>
                      )}

                      {msg.structured.verificationNote && (
                        <div className="rounded-xl border border-[#B85D3B]/25 bg-[#FBF1EC] px-3.5 py-2.5 text-xs text-[#B85D3B] flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{msg.structured.verificationNote}</span>
                        </div>
                      )}

                      {/* Follow-ups & Actions */}
                      <div className="pt-4 border-t border-[#EEF0EC] space-y-3">
                        {msg.structured.followUpQuestions.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2">
                            {msg.structured.followUpQuestions.map((fq) => (
                              <button
                                key={fq}
                                type="button"
                                disabled={loading || !isOnline}
                                onClick={() => sendQuestion(fq)}
                                className="rounded-full border border-[#DCE3DD] bg-[#FAF9F6] px-3.5 py-1.5 text-xs font-medium text-[#174D38] hover:bg-[#E8F0E9] disabled:opacity-50 min-h-[34px]"
                              >
                                {fq}
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="flex flex-wrap items-center gap-2">
                          {onOpenPrism && (
                            <button
                              type="button"
                              onClick={onOpenPrism}
                              className="inline-flex items-center gap-1.5 rounded-full border border-[#B85D3B]/35 bg-[#FBF1EC] px-3.5 py-2 text-xs font-medium text-[#B85D3B] hover:bg-[#F5E4DC] min-h-[38px]"
                            >
                              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Open Concept Prism</span>
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleSaveTutorLesson(msg)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE3DD] bg-white px-3.5 py-2 text-xs font-medium text-[#202923] hover:bg-[#E8F0E9] min-h-[38px]"
                          >
                            {savedId === msg.id ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[#174D38]" aria-hidden="true" />
                                <span>Saved</span>
                              </>
                            ) : (
                              <>
                                <BookmarkPlus
                                  className="w-3.5 h-3.5 text-[#174D38]"
                                  aria-hidden="true"
                                />
                                <span>Save Offline</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              onShareCard({
                                topic: msg.structured!.title,
                                hindiText: msg.structured!.simpleAnswerHindi,
                                shortExplanation: msg.structured!.whatsappTakeaway,
                                languageLabel: `${msg.language || studentLang} · Hindi`,
                                gradeOrSubject: grade,
                                keyWords: msg.structured!.glossary.map(
                                  (g) => `${g.concept}: ${g.motherTongue}`
                                ),
                                imageUrl: APP_IMAGES.scienceNature,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#174D38] px-3.5 py-2 text-xs font-medium text-[#FAF9F6] hover:bg-[#113B2A] min-h-[38px]"
                          >
                            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>WhatsApp Card</span>
                          </button>
                        </div>
                      </div>
                    </>
                  ) : (
                    <p className="text-sm text-[#202923]">{msg.text}</p>
                  )}
                </motion.article>
              )
            )}

            {loading && (
              <div className="rounded-3xl border border-[#E4E7E1] bg-white p-5 flex items-center gap-3 text-sm text-[#526057] shadow-xs">
                <Loader2 className="w-4 h-4 animate-spin text-[#174D38]" aria-hidden="true" />
                <span>Preparing your {studentLang} explanation...</span>
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-2xl border border-[#B85D3B]/30 bg-[#FBF1EC] px-4 py-3 text-xs text-[#B85D3B]"
              >
                {error}
              </div>
            )}

            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* Floating assistant-style pill composer */}
      <div className="sticky bottom-[68px] lg:bottom-4 z-20 max-w-3xl mx-auto w-full pt-2">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(input);
          }}
          className="rounded-[28px] border border-[#DCE3DD] bg-white/95 backdrop-blur-md p-2 pl-4 shadow-lg flex items-center gap-2 focus-within:border-[#174D38]/60 transition-colors"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t.askAnythingPlaceholder}
            className="flex-1 bg-transparent py-2.5 text-sm sm:text-[15px] text-[#202923] placeholder:text-[#526057]/70 focus:outline-none min-w-0 min-h-[44px]"
          />

          {hasSTT && (
            <button
              type="button"
              onClick={() =>
                isListening
                  ? stopListening()
                  : startListening(dictateLang, (finalText) => {
                      if (finalText) {
                        setInput((prev) => (prev ? `${prev} ${finalText}` : finalText));
                      }
                    })
              }
              className={`w-10 h-10 flex items-center justify-center rounded-full transition-colors shrink-0 ${
                isListening
                  ? 'bg-[#B85D3B] text-white'
                  : 'text-[#526057] hover:bg-[#E8F0E9] hover:text-[#174D38]'
              }`}
              aria-label={isListening ? 'Stop voice dictation' : `Dictate in ${dictateLang}`}
              title={`Dictate in ${dictateLang}`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          )}

          {input.trim() ? (
            <button
              type="submit"
              disabled={loading || !isOnline}
              className="w-10 h-10 rounded-full bg-[#174D38] hover:bg-[#113A2A] text-[#FAF9F6] flex items-center justify-center shrink-0 transition-colors disabled:opacity-50"
              aria-label="Send question"
            >
              <ArrowUp className="w-4 h-4 stroke-[2.4]" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenVoiceMode}
              className="w-10 h-10 rounded-full bg-[#111315] hover:bg-black text-white flex items-center justify-center shrink-0 transition-all active:scale-95"
              aria-label={t.talkVoiceTutor}
              title={t.talkVoiceTutor}
            >
              <AudioLines className="w-4 h-4 text-[#99BEFF]" aria-hidden="true" />
            </button>
          )}
        </form>
      </div>
    </div>
  );
};
