import React, { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Check,
  Mic,
  MicOff,
  Plus,
  Send,
  Share2,
  SlidersHorizontal,
  Square,
  Subtitles,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useGroqVoice } from '../hooks/useGroqVoice';
import { useOnlineStatus } from '../hooks/useOnlineStatus';
import type { SavedLesson, ShareCardData, UserProfile } from '../types';
import { VoiceOrbCanvas } from './VoiceOrbCanvas';

interface LiveVoiceTutorProps {
  profile: UserProfile;
  initialLanguage?: string;
  onClose: () => void;
  onSaveLesson: (lesson: SavedLesson) => void;
  onShareCard: (card: ShareCardData) => void;
}

const INDIAN_VOICE_LANGUAGES = [
  { id: 'Auto (Any Language)', label: 'Auto-Detect (Recommended)', native: 'Any Language · Switch Anytime' },
  { id: 'Hindi', label: 'Hindi', native: 'हिन्दी' },
  { id: 'Hinglish', label: 'Hinglish', native: 'Roman Hindi' },
  { id: 'English', label: 'English', native: 'Indian English' },
  { id: 'Bengali', label: 'Bengali', native: 'বাংলা' },
  { id: 'Tamil', label: 'Tamil', native: 'தமிழ்' },
  { id: 'Telugu', label: 'Telugu', native: 'తెలుగు' },
  { id: 'Marathi', label: 'Marathi', native: 'मराठी' },
  { id: 'Gujarati', label: 'Gujarati', native: 'ગુજરાતી' },
  { id: 'Kannada', label: 'Kannada', native: 'ಕನ್ನಡ' },
  { id: 'Malayalam', label: 'Malayalam', native: 'മലയാളം' },
  { id: 'Punjabi', label: 'Punjabi', native: 'ਪੰਜਾਬੀ' },
  { id: 'Odia', label: 'Odia', native: 'ଓଡ଼ିଆ' },
  { id: 'Assamese', label: 'Assamese', native: 'অসমীয়া' },
  { id: 'Urdu', label: 'Urdu', native: 'اردو' },
  { id: 'Sanskrit', label: 'Sanskrit', native: 'संस्कृतम्' },
  { id: 'Maithili', label: 'Maithili', native: 'मैथिली' },
  { id: 'Bhojpuri', label: 'Bhojpuri', native: 'भोजपुरी' },
  { id: 'Dogri', label: 'Dogri', native: 'डोगरी' },
  { id: 'Konkani', label: 'Konkani', native: 'कोंकणी' },
  { id: 'Nepali', label: 'Nepali', native: 'नेपाली' },
  { id: 'Kashmiri', label: 'Kashmiri', native: 'कॉशुर / کٲشُر' },
  { id: 'Sindhi', label: 'Sindhi', native: 'सिंधी / سنڌي' },
  { id: 'Bodo', label: 'Bodo (Bridge)', native: 'बड़ो · Hindi Bridge' },
  { id: 'Manipuri', label: 'Manipuri', native: 'মৈতৈলোন্' },
  { id: 'Nagpuri', label: 'Nagpuri / Sadri', native: 'नागपुरी' },
  { id: 'Chhattisgarhi', label: 'Chhattisgarhi', native: 'छत्तीसगढ़ी' },
  { id: 'Rajasthani', label: 'Rajasthani', native: 'राजस्थानी' },
  { id: 'Haryanavi', label: 'Haryanavi', native: 'हरियाणवी' },
  { id: 'Tulu', label: 'Tulu', native: 'ತುಳು' },
  { id: 'Ho', label: 'Ho (Bridge)', native: 'हो · Hindi Bridge' },
  { id: 'Mundari', label: 'Mundari (Bridge)', native: 'मुंडारी · Hindi Bridge' },
  { id: 'Santhali', label: 'Santhali (Bridge)', native: 'संताली · Hindi Bridge' },
];

const VOICE_PERSONAS = [
  { id: 'autumn', label: 'Autumn', tone: 'Warm & clear (EN)' },
  { id: 'troy', label: 'Troy', tone: 'Steady teacher (EN)' },
  { id: 'diana', label: 'Diana', tone: 'Expressive (EN)' },
  { id: 'daniel', label: 'Daniel', tone: 'Friendly & lively (EN)' },
  { id: 'austin', label: 'Austin', tone: 'Deep & calm (EN)' },
  { id: 'hannah', label: 'Hannah', tone: 'Gentle storyteller (EN)' },
];

const QUICK_PROMPTS = [
  'Teach me photosynthesis in simple Hindi',
  'Talk to me in Haryanvi',
  'Explain fractions with a roti example',
  'Teach me how gravity works in Tamil',
  'Tell me a short science story in Bengali',
];

const QUICK_LANG_CHIPS = [
  { id: 'Auto (Any Language)', label: 'Auto' },
  { id: 'Hindi', label: 'हिन्दी' },
  { id: 'English', label: 'English' },
  { id: 'Haryanvi', label: 'हरियाणवी' },
  { id: 'Bhojpuri', label: 'भोजपुरी' },
  { id: 'Bengali', label: 'বাংলা' },
  { id: 'Tamil', label: 'தமிழ்' },
  { id: 'Telugu', label: 'తెలుగు' },
  { id: 'Marathi', label: 'मराठी' },
  { id: 'Punjabi', label: 'ਪੰਜਾਬੀ' },
];

export const LiveVoiceTutor: React.FC<LiveVoiceTutorProps> = ({
  profile,
  onClose,
  onSaveLesson,
  onShareCard,
}) => {
  const isOnline = useOnlineStatus();
  const {
    status,
    sttEngine,
    hasNativeStt,
    isCallActive,
    isUserSpeaking,
    micMeter,
    error,
    isMuted,
    liveUserCaption,
    liveAiCaption,
    lastLatencyMs,
    detectedActiveLang,
    transcripts,
    inputLevelRef,
    outputLevelRef,
    startLiveCall,
    endCall,
    unlockAudio,
    toggleMute,
    setVoiceMode,
    setSttEngine,
    beginHoldRecording,
    endHoldAndSend,
    sendTextPrompt,
    updateSessionContext,
    clearTranscripts,
  } = useGroqVoice();

  // Always default to Auto (Any Language) so users can speak ANY language & switch freely mid-call!
  const [selectedLang, setSelectedLang] = useState<string>('Auto (Any Language)');
  const [selectedVoice, setSelectedVoice] = useState<string>('autumn');
  const [talkMode, setTalkMode] = useState<'hands-free' | 'hold-to-talk'>('hands-free');
  const [showCaptions, setShowCaptions] = useState(true);
  const [showTranscriptDrawer, setShowTranscriptDrawer] = useState(false);
  const [showSettingsSheet, setShowSettingsSheet] = useState(false);
  const [showPromptsPopover, setShowPromptsPopover] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [savedToast, setSavedToast] = useState(false);
  const [isHoldingMic, setIsHoldingMic] = useState(false);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const autoStartedRef = useRef(false);

  const sessionOpts = {
    language: selectedLang,
    voiceName: selectedVoice,
    grade: profile.grade || 'All levels',
    role: profile.role,
  };

  // Start the live hands-free conversation automatically the moment Voice Mode opens!
  useEffect(() => {
    if (!autoStartedRef.current && isOnline) {
      autoStartedRef.current = true;
      startLiveCall({ ...sessionOpts, mode: 'hands-free' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const triggerOrbOrMic = async () => {
    if (!isOnline) return;
    await startLiveCall({
      ...sessionOpts,
      mode: talkMode,
    });
  };

  // Escape key closes overlays or voice mode cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (showSettingsSheet) setShowSettingsSheet(false);
        else if (showTranscriptDrawer) setShowTranscriptDrawer(false);
        else if (showPromptsPopover) setShowPromptsPopover(false);
        else {
          endCall();
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [endCall, onClose, showPromptsPopover, showSettingsSheet, showTranscriptDrawer]);

  const handleLanguageChange = (nextLang: string) => {
    setSelectedLang(nextLang);
    updateSessionContext({
      ...sessionOpts,
      language: nextLang,
    });
  };

  const handleVoiceChange = (nextVoice: string) => {
    setSelectedVoice(nextVoice);
    updateSessionContext({
      ...sessionOpts,
      voiceName: nextVoice,
    });
  };

  const handleTalkModeChange = (mode: 'hands-free' | 'hold-to-talk') => {
    setTalkMode(mode);
    setVoiceMode(mode);
  };

  const handleSendText = async (e?: React.FormEvent, override?: string) => {
    if (e) e.preventDefault();
    const clean = (override ?? textInput).trim();
    if (!clean || !isOnline) return;
    setShowPromptsPopover(false);
    setTextInput('');
    await sendTextPrompt(clean, sessionOpts);
  };

  const handleHoldPointerDown = async () => {
    if (talkMode !== 'hold-to-talk' || !isOnline) return;
    setIsHoldingMic(true);
    await beginHoldRecording(sessionOpts);
  };

  const handleHoldPointerUp = () => {
    if (talkMode !== 'hold-to-talk' || !isHoldingMic) return;
    setIsHoldingMic(false);
    endHoldAndSend();
  };

  const handleSaveTranscript = () => {
    if (transcripts.length === 0) return;
    const firstUser = transcripts.find((t) => t.role === 'user')?.text ?? 'Voice Tutor Session';
    const lastAi =
      [...transcripts].reverse().find((t) => t.role === 'assistant')?.text ??
      'Live voice tutoring conversation.';
    onSaveLesson({
      id: `voice-${Date.now()}`,
      title: `Voice Lesson: ${firstUser.slice(0, 48)}${firstUser.length > 48 ? '...' : ''}`,
      type: 'tutor-lesson',
      subject: 'Live Voice Tutor',
      grade: profile.grade,
      languagePair: selectedLang,
      summaryHindi: lastAi.slice(0, 220),
      summaryBridge: `Voice conversation in ${selectedLang} (${transcripts.length} turns).`,
      bodyText: transcripts
        .map((t) => `${t.role === 'user' ? 'You' : 'Bhasha Setu'} (${t.timestamp}):\n${t.text}`)
        .join('\n\n'),
      createdAt: new Date().toLocaleDateString(),
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2400);
  };

  const handleShareTranscript = () => {
    const lastAi =
      [...transcripts].reverse().find((t) => t.role === 'assistant')?.text ??
      liveAiCaption ??
      'Interactive voice learning session on Bhasha Setu.';
    const firstUser =
      transcripts.find((t) => t.role === 'user')?.text ??
      liveUserCaption ??
      'Voice Learning Session';
    onShareCard({
      topic: firstUser.slice(0, 64),
      shortExplanation: lastAi.slice(0, 260),
      languageLabel: selectedLang,
      gradeOrSubject: `Voice Tutor · ${profile.grade}`,
    });
  };

  const handleExit = () => {
    endCall();
    onClose();
  };

  const statusLabel = (() => {
    if (!isOnline) return 'Offline · Connect to talk';
    if (status === 'connecting') return 'Starting live microphone...';
    if (status === 'thinking') return 'Thinking...';
    if (status === 'speaking')
      return lastLatencyMs
        ? `Speaking · Speak to interrupt · ${(lastLatencyMs / 1000).toFixed(2)}s`
        : 'Speaking · Just speak to interrupt';
    if (status === 'listening') {
      if (talkMode === 'hold-to-talk') return 'Listening while you hold...';
      if (isUserSpeaking) return 'Hearing you... pause naturally when done';
      return 'Listening live · Just start speaking';
    }
    if (status === 'muted') {
      return talkMode === 'hold-to-talk'
        ? 'Hold orb or mic to speak'
        : 'Mic muted · Tap mic to resume live call';
    }
    if (status === 'error') return 'Tap the orb to resume live conversation';
    return talkMode === 'hold-to-talk'
      ? 'Hold the orb or mic to speak'
      : 'Tap once to start live conversation';
  })();

  const activeCaption =
    status === 'speaking' && liveAiCaption
      ? liveAiCaption
      : status === 'thinking' && liveUserCaption
        ? liveUserCaption
        : liveAiCaption || liveUserCaption || '';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22 }}
      onPointerDown={unlockAudio}
      className="fixed inset-0 z-50 bg-black text-white flex flex-col justify-between overflow-hidden select-none"
      role="dialog"
      aria-modal="true"
      aria-label="Bhasha Setu Live Voice Tutor"
    >
      {/* Top Bar — Voice tutor controls */}
      <header className="relative z-20 flex items-center justify-between px-4 sm:px-6 pt-4 sm:pt-5">
        <button
          type="button"
          onClick={() => {
            setShowSettingsSheet(false);
            setShowPromptsPopover(false);
            setShowTranscriptDrawer(true);
          }}
          className="w-11 h-11 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] border border-white/10 flex flex-col items-center justify-center gap-1.5 transition-colors"
          aria-label="Open conversation transcript"
          title="Transcript & Save"
        >
          <span className="block w-4 h-[1.75px] bg-white/90 rounded-full" />
          <span className="block w-2.5 h-[1.75px] bg-white/90 rounded-full -translate-x-0.5" />
        </button>

        {/* Quiet center language & voice persona button */}
        <button
          type="button"
          onClick={() => {
            setShowTranscriptDrawer(false);
            setShowSettingsSheet(true);
          }}
          className="text-center px-4 py-1.5 rounded-full hover:bg-white/5 transition-colors max-w-[240px]"
        >
          <p className="text-xs font-medium text-white/92 truncate inline-flex items-center gap-1.5">
            {isCallActive && !isMuted && (
              <span className="w-2 h-2 rounded-full bg-[#4ADE80] animate-pulse shrink-0" aria-hidden="true" />
            )}
            <span>
              {selectedLang.startsWith('Auto')
                ? detectedActiveLang && detectedActiveLang !== 'Auto'
                  ? `Auto · ${detectedActiveLang}`
                  : 'Any Language · Auto'
                : selectedLang}
            </span>
          </p>
          <p className="text-[11px] text-white/50 truncate mt-0.5">
            {sttEngine === 'turbo-live' ? 'Turbo Live' : 'Whisper v3'} ·{' '}
            {talkMode === 'hands-free' ? 'Hands-free' : 'Hold to talk'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setShowTranscriptDrawer(false);
            setShowPromptsPopover(false);
            setShowSettingsSheet(true);
          }}
          className="w-11 h-11 rounded-full bg-[#1C1C1E] hover:bg-[#2C2C2E] border border-white/10 flex items-center justify-center transition-colors"
          aria-label="Language and voice settings"
          title="Languages & Voices"
        >
          <SlidersHorizontal className="w-4 h-4 text-white/90" />
        </button>
      </header>

      {/* Center Luminous Orb Focal Stage */}
      <main className="relative flex-1 flex flex-col items-center justify-center px-6">
        <button
          type="button"
          onClick={() => {
            if (talkMode === 'hold-to-talk') return;
            triggerOrbOrMic();
          }}
          onPointerDown={handleHoldPointerDown}
          onPointerUp={handleHoldPointerUp}
          onPointerLeave={handleHoldPointerUp}
          disabled={!isOnline || status === 'thinking'}
          className="relative flex items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-white/70 active:scale-[0.985] transition-transform disabled:opacity-75"
          aria-label={
            isUserSpeaking
              ? 'Tap to send immediately'
              : status === 'speaking'
                ? 'Tap to interrupt and speak'
                : 'Start or resume live voice conversation'
          }
        >
          <VoiceOrbCanvas
            status={status}
            inputLevelRef={inputLevelRef}
            outputLevelRef={outputLevelRef}
            size={256}
          />
        </button>

        {/* Quiet Status & Live Subtitle Readout */}
        <div className="mt-2 min-h-[84px] max-w-md w-full text-center space-y-2.5 px-2">
          <p
            className={`text-xs font-medium tracking-wide transition-colors ${
              status === 'error'
                ? 'text-[#E58D6E]'
                : isHoldingMic || status === 'listening' || status === 'thinking'
                  ? 'text-[#A6C8FF]'
                  : 'text-white/60'
            }`}
          >
            {statusLabel}
          </p>

          {/* Subtle real-time mic activity bar so you immediately see it hearing you */}
          {isCallActive && !isMuted && status === 'listening' && (
            <div className="mx-auto flex h-3 items-center justify-center gap-1" aria-hidden="true">
              {[0.45, 0.85, 1.0, 0.85, 0.45].map((weight, i) => {
                const h = Math.max(3, Math.min(12, Math.round(3 + micMeter * weight * 14)));
                return (
                  <span
                    key={i}
                    style={{ height: `${h}px` }}
                    className={`w-1 rounded-full transition-all duration-75 ${
                      isUserSpeaking ? 'bg-[#6B9BFF]' : 'bg-white/35'
                    }`}
                  />
                );
              })}
            </div>
          )}

          {error && (
            <p className="text-xs text-[#E58D6E] bg-white/5 border border-[#E58D6E]/30 rounded-xl px-3.5 py-2 leading-relaxed">
              {error}
            </p>
          )}

          {!isOnline && (
            <p className="inline-flex items-center gap-1.5 text-xs text-[#E58D6E]">
              <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Voice-to-voice requires an internet connection</span>
            </p>
          )}

          {showCaptions && activeCaption && !error && (
            <p className="text-sm sm:text-base text-white/90 leading-relaxed line-clamp-3 font-normal">
              {activeCaption}
            </p>
          )}
        </div>
      </main>

      {/* Bottom Dock — Quick Language Switch + Voice Controls */}
      <footer className="relative z-20 px-4 sm:px-6 pb-5 sm:pb-7 pt-2 pb-safe">
        {/* 1-Tap Quick Language / Dialect Bar */}
        <div className="mx-auto max-w-lg mb-2.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {QUICK_LANG_CHIPS.map((chip) => {
            const active = selectedLang === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => handleLanguageChange(chip.id)}
                className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition-all ${
                  active
                    ? 'bg-white text-black'
                    : 'bg-white/8 text-white/70 hover:bg-white/15 hover:text-white border border-white/10'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
        <AnimatePresence>
          {showPromptsPopover && (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              className="mx-auto max-w-lg mb-3 rounded-2xl bg-[#161618] border border-white/10 p-3 shadow-2xl space-y-1.5"
            >
              <div className="flex items-center justify-between px-2 pb-1">
                <span className="text-[11px] font-medium text-white/55">
                  Tap any question to hear Bhasha Setu answer aloud
                </span>
                <button
                  type="button"
                  onClick={() => setShowPromptsPopover(false)}
                  className="text-white/50 hover:text-white p-1"
                  aria-label="Close prompt suggestions"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSendText(undefined, q)}
                  className="w-full text-left rounded-xl px-3 py-2.5 text-sm text-white/90 hover:bg-white/10 transition-colors"
                >
                  {q}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="mx-auto max-w-lg flex items-center gap-2.5">
          {/* Pill Input Bar ("+ Ask Bhasha Setu") */}
          <form
            onSubmit={handleSendText}
            className="flex-1 h-[54px] rounded-full bg-[#1C1C1E] border border-white/10 px-2 flex items-center gap-1.5 focus-within:border-white/25 transition-colors"
          >
            <button
              type="button"
              onClick={() => setShowPromptsPopover((prev) => !prev)}
              className="w-9 h-9 rounded-full hover:bg-white/10 flex items-center justify-center text-white/85 shrink-0 transition-colors"
              aria-label="Quick voice prompts"
            >
              <Plus className="w-5 h-5" />
            </button>

            <input
              ref={inputRef}
              type="text"
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Ask Bhasha Setu"
              className="flex-1 bg-transparent text-sm sm:text-[15px] text-white placeholder:text-white/45 focus:outline-none min-w-0 px-1"
            />

            {textInput.trim() && (
              <button
                type="submit"
                disabled={!isOnline || status === 'thinking'}
                className="w-9 h-9 rounded-full bg-white text-black hover:bg-neutral-200 flex items-center justify-center shrink-0 transition-colors disabled:opacity-40"
                aria-label="Send message to live voice tutor"
              >
                <Send className="w-4 h-4" />
              </button>
            )}
          </form>

          {/* Circular Microphone / Mute Button */}
          <button
            type="button"
            onClick={() => {
              if (talkMode === 'hold-to-talk') return;
              if (isCallActive) toggleMute();
              else triggerOrbOrMic();
            }}
            onPointerDown={handleHoldPointerDown}
            onPointerUp={handleHoldPointerUp}
            onPointerLeave={handleHoldPointerUp}
            disabled={!isOnline || status === 'thinking'}
            className={`w-[54px] h-[54px] rounded-full flex items-center justify-center shrink-0 transition-all disabled:opacity-40 ${
              isUserSpeaking
                ? 'bg-[#6B9BFF] text-black shadow-[0_0_28px_rgba(107,155,255,0.65)]'
                : isCallActive && isMuted
                  ? 'bg-[#2C2C2E] border border-[#E58D6E]/60 text-[#E58D6E]'
                  : isCallActive
                    ? 'bg-[#1C1C1E] border border-[#4ADE80]/70 text-white shadow-[0_0_22px_rgba(74,222,128,0.28)]'
                    : 'bg-[#1C1C1E] border border-white/15 text-white hover:bg-[#2C2C2E]'
            }`}
            aria-label={
              talkMode === 'hold-to-talk'
                ? 'Hold to speak'
                : !isCallActive
                  ? 'Start live hands-free call'
                  : isMuted
                    ? 'Unmute microphone'
                    : 'Mute microphone'
            }
          >
            {isCallActive && isMuted ? (
              <MicOff className="w-5 h-5" />
            ) : isUserSpeaking ? (
              <Square className="w-4 h-4 fill-current" />
            ) : (
              <Mic className="w-5 h-5" />
            )}
          </button>

          {/* Crisp White Close Button ("X") */}
          <button
            type="button"
            onClick={handleExit}
            className="w-[54px] h-[54px] rounded-full bg-white text-black hover:bg-neutral-200 active:scale-95 flex items-center justify-center shrink-0 transition-all"
            aria-label="Close Live Voice Mode"
          >
            <X className="w-6 h-6 stroke-[2.2]" />
          </button>
        </div>
      </footer>

      {/* Top-Left Drawer: Live Transcript + Save Offline + WhatsApp Share */}
      {showTranscriptDrawer && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-start"
          onClick={() => setShowTranscriptDrawer(false)}
        >
          <div
            className="w-full max-w-sm bg-[#111214] border-r border-white/10 h-full flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">Voice Transcript</h2>
                <p className="text-xs text-white/50">
                  {transcripts.length} turns · {selectedLang}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowTranscriptDrawer(false)}
                className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center text-white/75"
                aria-label="Close transcript drawer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {transcripts.length === 0 ? (
                <p className="text-sm text-white/50 py-10 text-center leading-relaxed">
                  Speak in Hindi, Tamil, Bengali, Telugu, Marathi, English, or any Indian language.
                  Your voice conversation will appear here.
                </p>
              ) : (
                transcripts.map((entry) => (
                  <div
                    key={entry.id}
                    className={`space-y-1 ${entry.role === 'user' ? 'text-right' : 'text-left'}`}
                  >
                    <p className="text-[11px] text-white/40 font-mono">
                      {entry.role === 'user' ? 'You' : 'Bhasha Setu'} · {entry.timestamp}
                    </p>
                    <p
                      className={`inline-block rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed text-left ${
                        entry.role === 'user'
                          ? 'bg-[#26282D] text-white'
                          : 'bg-white/5 border border-white/10 text-white/90'
                      }`}
                    >
                      {entry.text}
                    </p>
                  </div>
                ))
              )}
            </div>

            <div className="p-4 border-t border-white/10 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={transcripts.length === 0}
                  onClick={handleSaveTranscript}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 py-2.5 text-xs font-medium text-white disabled:opacity-40 min-h-[42px]"
                >
                  {savedToast ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#8BE0B0]" />
                      <span>Saved</span>
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="w-3.5 h-3.5" />
                      <span>Save Offline</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  disabled={transcripts.length === 0}
                  onClick={() => {
                    setShowTranscriptDrawer(false);
                    handleShareTranscript();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white text-black hover:bg-neutral-200 py-2.5 text-xs font-medium disabled:opacity-40 min-h-[42px]"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>WhatsApp Card</span>
                </button>
              </div>

              {transcripts.length > 0 && (
                <button
                  type="button"
                  onClick={clearTranscripts}
                  className="w-full inline-flex items-center justify-center gap-1.5 text-xs text-white/50 hover:text-white py-2"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Clear transcript</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Top-Right Sheet: Any Indian Language, Voice Persona, Talk Mode & Captions */}
      {showSettingsSheet && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4"
          onClick={() => setShowSettingsSheet(false)}
        >
          <div
            className="w-full max-w-md max-h-[86vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-[#141518] border border-white/10 p-5 sm:p-6 space-y-6"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Voice &amp; Language Settings
                </h2>
                <p className="text-xs text-white/50">
                  Switch languages smoothly anytime during your session
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowSettingsSheet(false)}
                className="w-10 h-10 rounded-full hover:bg-white/10 flex items-center justify-center text-white/75"
                aria-label="Close voice settings"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Voice Recognition Engine */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-white/60">Speech Engine</p>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-black border border-white/10">
                <button
                  type="button"
                  disabled={!hasNativeStt}
                  onClick={() => setSttEngine('turbo-live')}
                  className={`py-2.5 text-xs font-medium rounded-lg transition-colors min-h-[40px] disabled:opacity-40 ${
                    sttEngine === 'turbo-live'
                      ? 'bg-white text-black'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  Turbo Live (Fastest)
                </button>
                <button
                  type="button"
                  onClick={() => setSttEngine('whisper')}
                  className={`py-2.5 text-xs font-medium rounded-lg transition-colors min-h-[40px] ${
                    sttEngine === 'whisper'
                      ? 'bg-white text-black'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  Whisper v3 (Audio)
                </button>
              </div>
              <p className="text-[11px] text-white/45 leading-relaxed">
                Turbo Live streams your words instantaneously (~0.5s replies, zero hallucinations).
                Use Whisper v3 on Firefox/Safari or for raw multi-script audio detection.
              </p>
            </div>

            {/* Interaction Mode */}
            <div className="space-y-2">
              <p className="text-xs font-medium text-white/60">Speaking Mode</p>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-black border border-white/10">
                <button
                  type="button"
                  onClick={() => handleTalkModeChange('hands-free')}
                  className={`py-2.5 text-xs font-medium rounded-lg transition-colors min-h-[40px] ${
                    talkMode === 'hands-free'
                      ? 'bg-white text-black'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  Live Hands-Free
                </button>
                <button
                  type="button"
                  onClick={() => handleTalkModeChange('hold-to-talk')}
                  className={`py-2.5 text-xs font-medium rounded-lg transition-colors min-h-[40px] ${
                    talkMode === 'hold-to-talk'
                      ? 'bg-white text-black'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  Hold to Talk
                </button>
              </div>
            </div>

            {/* Captions Toggle */}
            <div className="flex items-center justify-between rounded-xl bg-white/5 border border-white/10 px-4 py-3">
              <span className="flex items-center gap-2.5 text-sm text-white/90">
                <Subtitles className="w-4 h-4 text-[#99BEFF]" />
                <span>Live Subtitles</span>
              </span>
              <button
                type="button"
                onClick={() => setShowCaptions((prev) => !prev)}
                className={`w-11 h-6 rounded-full transition-colors p-0.5 ${
                  showCaptions ? 'bg-[#7FA8FF]' : 'bg-white/20'
                }`}
                aria-pressed={showCaptions}
              >
                <span
                  className={`block w-5 h-5 rounded-full bg-white transition-transform ${
                    showCaptions ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Indian Language Picker */}
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-white/60">Indian Language</p>
              <div className="grid grid-cols-2 gap-2">
                {INDIAN_VOICE_LANGUAGES.map((lang) => {
                  const active = selectedLang === lang.id;
                  return (
                    <button
                      key={lang.id}
                      type="button"
                      onClick={() => handleLanguageChange(lang.id)}
                      className={`text-left rounded-xl border px-3 py-2.5 transition-colors min-h-[48px] ${
                        active
                          ? 'border-[#99BEFF] bg-[#99BEFF]/15 text-white'
                          : 'border-white/10 bg-white/5 text-white/75 hover:bg-white/10'
                      }`}
                    >
                      <span className="block text-xs font-semibold truncate">{lang.label}</span>
                      <span className="block text-[11px] text-white/50 truncate mt-0.5">
                        {lang.native}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Voice persona picker */}
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-white/60">Tutor Voice</p>
              <div className="grid grid-cols-2 gap-2">
                {VOICE_PERSONAS.map((v) => {
                  const active = selectedVoice === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => handleVoiceChange(v.id)}
                      className={`text-left rounded-xl border px-3 py-2.5 transition-colors min-h-[48px] ${
                        active
                          ? 'border-white bg-white text-black'
                          : 'border-white/10 bg-white/5 text-white/80 hover:bg-white/10'
                      }`}
                    >
                      <span className="block text-xs font-semibold">{v.label}</span>
                      <span
                        className={`block text-[11px] mt-0.5 ${
                          active ? 'text-black/65' : 'text-white/50'
                        }`}
                      >
                        {v.tone}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
};
