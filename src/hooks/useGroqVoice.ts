import { useCallback, useEffect, useRef, useState } from 'react';
import { detectScriptLocale, pickBestIndianVoice } from './useSpeech';

export type VoiceSessionStatus =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'muted'
  | 'error';

export type VoiceEngineMode = 'hands-free' | 'hold-to-talk';
export type VoiceSttEngine = 'turbo-live' | 'whisper';

export interface VoiceTranscriptEntry {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
}

export interface VoiceSessionConfig {
  language: string;
  voiceName: string;
  grade: string;
  role: string;
}

interface SpeechRecognitionAlt {
  transcript: string;
  confidence: number;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlt;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const LANG_TO_STT_LOCALE: Record<string, string> = {
  English: 'en-IN',
  Hindi: 'hi-IN',
  Hinglish: 'hi-IN',
  Haryanvi: 'hi-IN',
  Bhojpuri: 'hi-IN',
  Rajasthani: 'hi-IN',
  Chhattisgarhi: 'hi-IN',
  Nagpuri: 'hi-IN',
  Maithili: 'hi-IN',
  Dogri: 'hi-IN',
  Sanskrit: 'hi-IN',
  Nepali: 'ne-NP',
  Bengali: 'bn-IN',
  Assamese: 'as-IN',
  Tamil: 'ta-IN',
  Telugu: 'te-IN',
  Marathi: 'mr-IN',
  Gujarati: 'gu-IN',
  Kannada: 'kn-IN',
  Malayalam: 'ml-IN',
  Punjabi: 'pa-IN',
  Odia: 'or-IN',
  Urdu: 'ur-IN',
  Spanish: 'es-ES',
  French: 'fr-FR',
  Japanese: 'ja-JP',
};

function resolveSttLocale(selectedLang: string, detectedLang: string): string {
  if (selectedLang && !selectedLang.startsWith('Auto') && LANG_TO_STT_LOCALE[selectedLang]) {
    return LANG_TO_STT_LOCALE[selectedLang];
  }
  if (detectedLang && !detectedLang.startsWith('Auto') && LANG_TO_STT_LOCALE[detectedLang]) {
    return LANG_TO_STT_LOCALE[detectedLang];
  }
  // hi-IN on Chrome/Edge reliably recognizes Hindi, English, Hinglish, Haryanvi & Bhojpuri!
  return 'hi-IN';
}

const TARGET_SAMPLE_RATE = 16000;
const PRE_ROLL_SAMPLES = Math.round(TARGET_SAMPLE_RATE * 0.45);
const MAX_UTTERANCE_SAMPLES = TARGET_SAMPLE_RATE * 20;
const MIN_SPEECH_MS = 280;
const SILENCE_CUTOFF_MS = 650;
const POST_REPLY_GUARD_MS = 320;

function downsampleTo16k(input: Float32Array, inputSampleRate: number): Float32Array {
  if (inputSampleRate === TARGET_SAMPLE_RATE) return input;
  const ratio = inputSampleRate / TARGET_SAMPLE_RATE;
  const outLen = Math.max(1, Math.round(input.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += input[j];
      count++;
    }
    out[i] = count > 0 ? sum / count : input[start] ?? 0;
  }
  return out;
}

function encodePcm16WavBase64(chunks: Float32Array[]): string {
  let totalSamples = 0;
  for (const c of chunks) totalSamples += c.length;
  const buffer = new ArrayBuffer(44 + totalSamples * 2);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + totalSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, TARGET_SAMPLE_RATE, true);
  view.setUint32(28, TARGET_SAMPLE_RATE * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, totalSamples * 2, true);

  let offset = 44;
  for (const chunk of chunks) {
    for (let i = 0; i < chunk.length; i++) {
      const s = Math.max(-1, Math.min(1, chunk[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }

  const bytes = new Uint8Array(buffer);
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

/**
 * Dual-Engine Continuous Voice Agent:
 * 1) "turbo-live" (default on Chrome/Edge): Streaming Web Speech Recognition (live words as you speak,
 *    zero upload latency, zero Whisper hallucinations!) -> ~280ms Groq 120B -> Neural browser voice.
 * 2) "whisper" (automatic fallback on Firefox/Safari or user toggle): 16kHz PCM WAV ring buffer
 *    -> Groq Whisper v3 (verbose_json noise filter) -> ~280ms Groq 120B -> Neural browser voice.
 */
export function useGroqVoice() {
  const hasNativeStt = Boolean(getSpeechRecognitionCtor());
  const [sttEngine, setSttEngineState] = useState<VoiceSttEngine>(() =>
    hasNativeStt ? 'turbo-live' : 'whisper'
  );
  const [status, setStatus] = useState<VoiceSessionStatus>('idle');
  const [isCallActive, setIsCallActive] = useState(false);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [micMeter, setMicMeter] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [liveUserCaption, setLiveUserCaption] = useState('');
  const [liveAiCaption, setLiveAiCaption] = useState('');
  const [lastLatencyMs, setLastLatencyMs] = useState<number | null>(null);
  const [lastModel, setLastModel] = useState<string | null>(null);
  const [detectedActiveLang, setDetectedActiveLang] = useState<string>('Auto');
  const [transcripts, setTranscripts] = useState<VoiceTranscriptEntry[]>([]);

  const configRef = useRef<VoiceSessionConfig>({
    language: 'Auto (Any Language)',
    voiceName: 'autumn',
    grade: 'All levels',
    role: 'student',
  });
  const activeLanguageRef = useRef<string>('');
  const transcriptsRef = useRef<VoiceTranscriptEntry[]>([]);
  const sttEngineRef = useRef<VoiceSttEngine>(hasNativeStt ? 'turbo-live' : 'whisper');

  // Native SpeechRecognition refs (Turbo Live)
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const srFinalBufferRef = useRef<string>('');
  const srSendTimerRef = useRef<number | null>(null);
  const srRestartTimerRef = useRef<number | null>(null);

  // PCM WAV refs (Whisper Universal)
  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const zeroGainRef = useRef<GainNode | null>(null);
  const preRollRef = useRef<Float32Array[]>([]);
  const preRollSamplesRef = useRef<number>(0);
  const captureChunksRef = useRef<Float32Array[]>([]);
  const captureSamplesRef = useRef<number>(0);
  const isCapturingRef = useRef<boolean>(false);
  const speechStartMsRef = useRef<number>(0);
  const lastVoiceMsRef = useRef<number>(0);
  const noiseFloorRef = useRef<number>(0.012);
  const listenReadyAtMsRef = useRef<number>(0);
  const lastMeterUiUpdateRef = useRef<number>(0);

  // Playback refs
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speechWatchdogRef = useRef<number | null>(null);
  const speechPollRef = useRef<number | null>(null);
  const speechKeepAliveRef = useRef<number | null>(null);
  const outputMeterRafRef = useRef<number>(0);
  const speakingDoneFiredRef = useRef<boolean>(false);

  // Control refs
  const activeAbortRef = useRef<AbortController | null>(null);
  const resumeTimerRef = useRef<number | null>(null);
  const liveActiveRef = useRef<boolean>(false);
  const modeRef = useRef<VoiceEngineMode>('hands-free');
  const statusRef = useRef<VoiceSessionStatus>('idle');
  const isMutedRef = useRef<boolean>(false);

  const inputLevelRef = useRef<number>(0);
  const outputLevelRef = useRef<number>(0);

  const runVoiceTurnRef = useRef<
    (payload: { audioBase64?: string; mimeType?: string; text?: string }) => Promise<void>
  >(async () => {});
  const startTurboRecognitionRef = useRef<() => void>(() => {});

  const setStatusSynced = useCallback((next: VoiceSessionStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  useEffect(() => {
    transcriptsRef.current = transcripts;
  }, [transcripts]);

  // Preload browser voices immediately so Natural/Google voices are ready on Turn 1!
  useEffect(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.getVoices();
      const onVoices = () => window.speechSynthesis.getVoices();
      window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
      return () => {
        window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
      };
    }
  }, []);

  const appendTranscript = useCallback((role: 'user' | 'assistant', text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setTranscripts((prev) => [
      ...prev,
      {
        id: `${role}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role,
        text: clean,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      },
    ]);
  }, []);

  const clearTimers = useCallback(() => {
    if (srSendTimerRef.current) {
      window.clearTimeout(srSendTimerRef.current);
      srSendTimerRef.current = null;
    }
    if (srRestartTimerRef.current) {
      window.clearTimeout(srRestartTimerRef.current);
      srRestartTimerRef.current = null;
    }
    if (resumeTimerRef.current) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }, []);

  const clearSpeechTimers = useCallback(() => {
    if (speechWatchdogRef.current) {
      window.clearTimeout(speechWatchdogRef.current);
      speechWatchdogRef.current = null;
    }
    if (speechPollRef.current) {
      window.clearInterval(speechPollRef.current);
      speechPollRef.current = null;
    }
    if (speechKeepAliveRef.current) {
      window.clearInterval(speechKeepAliveRef.current);
      speechKeepAliveRef.current = null;
    }
  }, []);

  const stopOutputMeter = useCallback(() => {
    if (outputMeterRafRef.current) {
      window.cancelAnimationFrame(outputMeterRafRef.current);
      outputMeterRafRef.current = 0;
    }
    outputLevelRef.current = 0;
  }, []);

  const stopAllPlayback = useCallback(() => {
    clearSpeechTimers();
    stopOutputMeter();
    speakingDoneFiredRef.current = true;
    utteranceRef.current = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }, [clearSpeechTimers, stopOutputMeter]);

  const stopTurboRecognition = useCallback(() => {
    if (srSendTimerRef.current) {
      window.clearTimeout(srSendTimerRef.current);
      srSendTimerRef.current = null;
    }
    if (srRestartTimerRef.current) {
      window.clearTimeout(srRestartTimerRef.current);
      srRestartTimerRef.current = null;
    }
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // Ignore
      }
    }
    srFinalBufferRef.current = '';
    setIsUserSpeaking(false);
    inputLevelRef.current = 0;
    setMicMeter(0);
  }, []);

  const resetCapture = useCallback(() => {
    isCapturingRef.current = false;
    captureChunksRef.current = [];
    captureSamplesRef.current = 0;
    speechStartMsRef.current = 0;
    lastVoiceMsRef.current = 0;
    setIsUserSpeaking(false);
  }, []);

  const unlockAudio = useCallback(() => {
    if (inputCtxRef.current && inputCtxRef.current.state === 'suspended') {
      inputCtxRef.current.resume().catch(() => {});
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.resume();
      } catch {
        // Ignore
      }
    }
  }, []);

  const enterListening = useCallback(
    (guardMs = 0) => {
      clearTimers();
      resetCapture();
      preRollRef.current = [];
      preRollSamplesRef.current = 0;

      if (!liveActiveRef.current) {
        setStatusSynced('idle');
        return;
      }
      if (isMutedRef.current || modeRef.current === 'hold-to-talk') {
        setStatusSynced('muted');
        return;
      }

      if (sttEngineRef.current === 'turbo-live') {
        setStatusSynced('listening');
        if (guardMs > 0) {
          resumeTimerRef.current = window.setTimeout(() => {
            resumeTimerRef.current = null;
            if (
              liveActiveRef.current &&
              !isMutedRef.current &&
              statusRef.current === 'listening' &&
              sttEngineRef.current === 'turbo-live'
            ) {
              startTurboRecognitionRef.current();
            }
          }, guardMs);
        } else {
          startTurboRecognitionRef.current();
        }
      } else {
        listenReadyAtMsRef.current = Date.now() + guardMs;
        setStatusSynced('listening');
      }
    },
    [clearTimers, resetCapture, setStatusSynced]
  );

  // Instant streaming Web Speech Recognition (real-time words as you speak!)
  const startTurboRecognition = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      sttEngineRef.current = 'whisper';
      setSttEngineState('whisper');
      return;
    }

    stopTurboRecognition();
    if (!liveActiveRef.current || isMutedRef.current || statusRef.current === 'speaking' || statusRef.current === 'thinking') {
      return;
    }

    const rec = new Ctor();
    rec.lang = resolveSttLocale(configRef.current.language, activeLanguageRef.current);
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    recognitionRef.current = rec;
    srFinalBufferRef.current = '';

    const scheduleSend = (delayMs: number) => {
      if (srSendTimerRef.current) window.clearTimeout(srSendTimerRef.current);
      srSendTimerRef.current = window.setTimeout(() => {
        srSendTimerRef.current = null;
        const text = srFinalBufferRef.current.trim();
        srFinalBufferRef.current = '';
        if (!text || text.length < 2) return;
        stopTurboRecognition();
        runVoiceTurnRef.current({ text });
      }, delayMs);
    };

    rec.onstart = () => {
      if (recognitionRef.current !== rec) return;
      setError(null);
      if (statusRef.current === 'listening' || statusRef.current === 'connecting') {
        setStatusSynced('listening');
      }
    };

    rec.onresult = (event: SpeechRecognitionEventLike) => {
      if (recognitionRef.current !== rec) return;
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const seg = res[0]?.transcript ?? '';
        if (res.isFinal) {
          srFinalBufferRef.current = `${srFinalBufferRef.current} ${seg}`.trim();
        } else {
          interim = `${interim} ${seg}`.trim();
        }
      }

      const combined = `${srFinalBufferRef.current} ${interim}`.trim();
      if (combined) {
        setLiveUserCaption(combined);
        setIsUserSpeaking(true);
        inputLevelRef.current = 0.65;
        setMicMeter(0.65);

        // If Chrome finalized a complete utterance, dispatch almost immediately (220ms)!
        if (srFinalBufferRef.current && !interim) {
          scheduleSend(220);
        } else {
          // Otherwise wait gently in case the user is still mid-sentence
          if (srSendTimerRef.current) window.clearTimeout(srSendTimerRef.current);
          if (combined.length > 6 && modeRef.current === 'hands-free') {
            srSendTimerRef.current = window.setTimeout(() => {
              srSendTimerRef.current = null;
              const finalToSend = combined.trim();
              if (!finalToSend) return;
              stopTurboRecognition();
              runVoiceTurnRef.current({ text: finalToSend });
            }, 1350);
          }
        }
      }
    };

    rec.onerror = (ev: { error: string }) => {
      if (recognitionRef.current !== rec) return;
      if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
        setError('Microphone permission denied. Allow mic access in browser settings.');
        liveActiveRef.current = false;
        setIsCallActive(false);
        setStatusSynced('error');
        return;
      }
      // Benign errors ('no-speech', 'aborted', 'network') — seamlessly auto-restart in onend!
    };

    rec.onend = () => {
      if (recognitionRef.current !== rec) return;
      recognitionRef.current = null;
      setIsUserSpeaking(false);
      inputLevelRef.current = 0;
      setMicMeter(0);

      // If we have pending spoken text when Chrome auto-ended, send it now!
      const leftover = srFinalBufferRef.current.trim();
      srFinalBufferRef.current = '';
      if (leftover && leftover.length >= 2 && liveActiveRef.current && !isMutedRef.current) {
        runVoiceTurnRef.current({ text: leftover });
        return;
      }

      // Otherwise silently keep the live mic alive!
      if (
        liveActiveRef.current &&
        !isMutedRef.current &&
        modeRef.current === 'hands-free' &&
        statusRef.current === 'listening' &&
        sttEngineRef.current === 'turbo-live'
      ) {
        srRestartTimerRef.current = window.setTimeout(() => {
          srRestartTimerRef.current = null;
          if (
            liveActiveRef.current &&
            !isMutedRef.current &&
            statusRef.current === 'listening' &&
            sttEngineRef.current === 'turbo-live'
          ) {
            startTurboRecognitionRef.current();
          }
        }, 120);
      }
    };

    try {
      rec.start();
    } catch {
      // Retry shortly if Chrome was still releasing previous session
      srRestartTimerRef.current = window.setTimeout(() => {
        srRestartTimerRef.current = null;
        if (liveActiveRef.current && !isMutedRef.current && statusRef.current === 'listening') {
          startTurboRecognitionRef.current();
        }
      }, 250);
    }
  }, [setStatusSynced, stopTurboRecognition]);

  useEffect(() => {
    startTurboRecognitionRef.current = startTurboRecognition;
  }, [startTurboRecognition]);

  // --- Fallback PCM WAV Engine (Firefox/Safari or user-selected Whisper v3) ---
  const flushCapturedUtterance = useCallback(() => {
    if (!isCapturingRef.current || captureChunksRef.current.length === 0) {
      resetCapture();
      return;
    }
    const chunks = captureChunksRef.current;
    const total = captureSamplesRef.current;
    resetCapture();
    if (total < Math.round(TARGET_SAMPLE_RATE * 0.25)) return;
    const wavBase64 = encodePcm16WavBase64(chunks);
    runVoiceTurnRef.current({ audioBase64: wavBase64, mimeType: 'audio/wav' });
  }, [resetCapture]);

  const handleAudioFrame = useCallback(
    (pcm16k: Float32Array) => {
      if (!liveActiveRef.current || sttEngineRef.current !== 'whisper') return;

      let sum = 0;
      for (let i = 0; i < pcm16k.length; i++) sum += pcm16k[i] * pcm16k[i];
      const rms = Math.min(1, Math.sqrt(sum / pcm16k.length) * 5.2);
      inputLevelRef.current = inputLevelRef.current * 0.4 + rms * 0.6;

      const now = Date.now();
      if (now - lastMeterUiUpdateRef.current > 80) {
        lastMeterUiUpdateRef.current = now;
        setMicMeter(isMutedRef.current ? 0 : inputLevelRef.current);
      }
      if (isMutedRef.current) return;

      if (modeRef.current === 'hold-to-talk') {
        if (isCapturingRef.current) {
          captureChunksRef.current.push(pcm16k);
          captureSamplesRef.current += pcm16k.length;
          if (captureSamplesRef.current >= MAX_UTTERANCE_SAMPLES) flushCapturedUtterance();
        }
        return;
      }

      if (statusRef.current !== 'listening' || now < listenReadyAtMsRef.current) return;

      preRollRef.current.push(pcm16k);
      preRollSamplesRef.current += pcm16k.length;
      while (preRollSamplesRef.current > PRE_ROLL_SAMPLES && preRollRef.current.length > 1) {
        preRollSamplesRef.current -= preRollRef.current.shift()!.length;
      }

      if (!isCapturingRef.current) {
        noiseFloorRef.current = Math.max(
          0.01,
          Math.min(0.045, noiseFloorRef.current * 0.95 + rms * 0.05)
        );
      }
      const speechThreshold = Math.max(0.052, noiseFloorRef.current * 2.9);

      if (!isCapturingRef.current) {
        if (rms > speechThreshold) {
          if (speechStartMsRef.current === 0) speechStartMsRef.current = now;
          if (now - speechStartMsRef.current >= 120) {
            isCapturingRef.current = true;
            lastVoiceMsRef.current = now;
            captureChunksRef.current = [...preRollRef.current];
            captureSamplesRef.current = preRollSamplesRef.current;
            setIsUserSpeaking(true);
          }
        } else {
          speechStartMsRef.current = 0;
        }
      } else {
        captureChunksRef.current.push(pcm16k);
        captureSamplesRef.current += pcm16k.length;
        if (rms > speechThreshold * 0.78) lastVoiceMsRef.current = now;
        const spokeMs = lastVoiceMsRef.current - speechStartMsRef.current;
        const silenceMs = now - lastVoiceMsRef.current;
        if (captureSamplesRef.current >= MAX_UTTERANCE_SAMPLES) flushCapturedUtterance();
        else if (spokeMs >= MIN_SPEECH_MS && silenceMs >= SILENCE_CUTOFF_MS) flushCapturedUtterance();
        else if (spokeMs < MIN_SPEECH_MS && silenceMs >= 650) resetCapture();
      }
    },
    [flushCapturedUtterance, resetCapture]
  );

  const ensureWhisperPipeline = useCallback(async () => {
    if (!streamRef.current || !streamRef.current.active) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Microphone access is unavailable in this browser.');
      }
      streamRef.current = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
      });
    }
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!inputCtxRef.current || inputCtxRef.current.state === 'closed') {
      inputCtxRef.current = new AudioCtx();
    }
    const ctx = inputCtxRef.current;
    if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
    if (!processorRef.current) {
      const source = ctx.createMediaStreamSource(streamRef.current);
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;
      processor.onaudioprocess = (ev) => {
        if (!liveActiveRef.current) return;
        handleAudioFrame(downsampleTo16k(ev.inputBuffer.getChannelData(0), ctx.sampleRate));
      };
      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);
      sourceNodeRef.current = source;
      processorRef.current = processor;
      zeroGainRef.current = silentGain;
    }
  }, [handleAudioFrame]);

  const stopWhisperPipeline = useCallback(() => {
    resetCapture();
    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try { processorRef.current.disconnect(); } catch {}
      processorRef.current = null;
    }
    if (sourceNodeRef.current) {
      try { sourceNodeRef.current.disconnect(); } catch {}
      sourceNodeRef.current = null;
    }
    if (zeroGainRef.current) {
      try { zeroGainRef.current.disconnect(); } catch {}
      zeroGainRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current && inputCtxRef.current.state !== 'closed') {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
  }, [resetCapture]);

  const speakAndResume = useCallback(
    (replyText: string, speechLocale?: string) => {
      stopAllPlayback();
      stopTurboRecognition();
      speakingDoneFiredRef.current = false;

      const finishSpeaking = () => {
        if (speakingDoneFiredRef.current) return;
        speakingDoneFiredRef.current = true;
        clearSpeechTimers();
        stopOutputMeter();
        utteranceRef.current = null;
        enterListening(POST_REPLY_GUARD_MS);
      };

      if (!replyText || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        finishSpeaking();
        return;
      }

      const locale = speechLocale || detectScriptLocale(replyText);
      setStatusSynced('speaking');

      const pulse = () => {
        if (speakingDoneFiredRef.current) return;
        outputLevelRef.current = 0.34 + Math.random() * 0.28;
        outputMeterRafRef.current = window.requestAnimationFrame(pulse);
      };
      outputMeterRafRef.current = window.requestAnimationFrame(pulse);

      try {
        window.speechSynthesis.cancel();
        window.speechSynthesis.resume();
      } catch {
        // Ignore
      }

      const utter = new SpeechSynthesisUtterance(replyText);
      utter.lang = locale;
      const bestVoice = pickBestIndianVoice(locale);
      if (bestVoice) utter.voice = bestVoice;
      utter.rate = 1.03; // Crisp, lively conversational pace
      utter.onend = finishSpeaking;
      utter.onerror = finishSpeaking;
      utteranceRef.current = utter;

      speechKeepAliveRef.current = window.setInterval(() => {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.speaking) {
          try { window.speechSynthesis.resume(); } catch {}
        }
      }, 7000);

      const estimatedMs = Math.min(20000, Math.max(3800, replyText.length * 100));
      speechWatchdogRef.current = window.setTimeout(finishSpeaking, estimatedMs);

      const startedAt = Date.now();
      let sawSpeaking = false;
      speechPollRef.current = window.setInterval(() => {
        if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
          finishSpeaking();
          return;
        }
        const active = window.speechSynthesis.speaking;
        if (active) sawSpeaking = true;
        else if (sawSpeaking || Date.now() - startedAt > 2200) finishSpeaking();
      }, 250);

      window.speechSynthesis.speak(utter);
    },
    [clearSpeechTimers, enterListening, setStatusSynced, stopAllPlayback, stopOutputMeter, stopTurboRecognition]
  );

  const runVoiceTurn = useCallback(
    async (payload: { audioBase64?: string; mimeType?: string; text?: string }) => {
      activeAbortRef.current?.abort();
      const controller = new AbortController();
      activeAbortRef.current = controller;

      stopTurboRecognition();
      setError(null);
      setStatusSynced('thinking');
      if (payload.text) setLiveUserCaption(payload.text);

      try {
        const res = await fetch('/api/voice-turn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            ...payload,
            language: configRef.current.language,
            activeLanguage: activeLanguageRef.current || undefined,
            voiceName: configRef.current.voiceName,
            grade: configRef.current.grade,
            role: configRef.current.role,
            history: transcriptsRef.current.slice(-6).map((t) => ({ role: t.role, text: t.text })),
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          userTranscript?: string;
          replyText?: string;
          activeLanguage?: string;
          speechLocale?: string;
          latencyMs?: number;
          model?: string;
          ignoredSilence?: boolean;
          error?: string;
        };

        if (controller.signal.aborted) return;
        if (!res.ok) throw new Error(data.error || `Voice tutor returned status ${res.status}`);

        if (data.ignoredSilence) {
          enterListening(80);
          return;
        }

        if (typeof data.activeLanguage === 'string' && data.activeLanguage.trim()) {
          activeLanguageRef.current = data.activeLanguage;
          setDetectedActiveLang(data.activeLanguage);
        }
        if (typeof data.latencyMs === 'number') setLastLatencyMs(data.latencyMs);
        if (typeof data.model === 'string') setLastModel(data.model);

        const heard = (data.userTranscript || payload.text || '').trim();
        const reply = (data.replyText || '').trim();
        if (heard) {
          setLiveUserCaption(heard);
          appendTranscript('user', heard);
        }
        if (reply) {
          setLiveAiCaption(reply);
          appendTranscript('assistant', reply);
        }
        speakAndResume(reply, data.speechLocale);
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Network hiccup — listening again...');
        clearTimers();
        resumeTimerRef.current = window.setTimeout(() => {
          resumeTimerRef.current = null;
          enterListening(100);
        }, 1200);
      } finally {
        if (activeAbortRef.current === controller) activeAbortRef.current = null;
      }
    },
    [appendTranscript, clearTimers, enterListening, setStatusSynced, speakAndResume, stopTurboRecognition]
  );

  useEffect(() => {
    runVoiceTurnRef.current = runVoiceTurn;
  }, [runVoiceTurn]);

  const endCall = useCallback(() => {
    liveActiveRef.current = false;
    setIsCallActive(false);
    isMutedRef.current = false;
    setIsMuted(false);
    clearTimers();
    activeAbortRef.current?.abort();
    activeAbortRef.current = null;
    stopTurboRecognition();
    stopWhisperPipeline();
    stopAllPlayback();
    setStatusSynced('idle');
  }, [clearTimers, setStatusSynced, stopAllPlayback, stopTurboRecognition, stopWhisperPipeline]);

  const startLiveCall = useCallback(
    async (opts: VoiceSessionConfig & { mode?: VoiceEngineMode }) => {
      configRef.current = {
        language: opts.language,
        voiceName: opts.voiceName,
        grade: opts.grade,
        role: opts.role,
      };
      if (opts.mode) modeRef.current = opts.mode;

      setError(null);
      unlockAudio();

      // Tap while AI is speaking -> instant interrupt & listen!
      if (statusRef.current === 'speaking') {
        stopAllPlayback();
        enterListening(40);
        return;
      }

      // Tap while talking -> immediately send what you said!
      if (liveActiveRef.current && sttEngineRef.current === 'turbo-live' && srFinalBufferRef.current.trim()) {
        const text = srFinalBufferRef.current.trim();
        stopTurboRecognition();
        runVoiceTurn({ text });
        return;
      }
      if (liveActiveRef.current && sttEngineRef.current === 'whisper' && isCapturingRef.current) {
        flushCapturedUtterance();
        return;
      }

      if (liveActiveRef.current && isMutedRef.current) {
        isMutedRef.current = false;
        setIsMuted(false);
        enterListening(0);
        return;
      }

      try {
        setStatusSynced('connecting');
        liveActiveRef.current = true;
        if (sttEngineRef.current === 'whisper') {
          await ensureWhisperPipeline();
        }
        setIsCallActive(true);
        isMutedRef.current = false;
        setIsMuted(false);
        enterListening(0);
      } catch (err) {
        liveActiveRef.current = false;
        setIsCallActive(false);
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Microphone permission denied. Allow mic access or type below.'
            : err instanceof Error
              ? err.message
              : 'Could not start live microphone.';
        setError(msg);
        setStatusSynced('error');
      }
    },
    [
      ensureWhisperPipeline,
      enterListening,
      flushCapturedUtterance,
      runVoiceTurn,
      setStatusSynced,
      stopAllPlayback,
      stopTurboRecognition,
      unlockAudio,
    ]
  );

  const toggleMute = useCallback(() => {
    if (!liveActiveRef.current) return;
    if (isMutedRef.current) {
      isMutedRef.current = false;
      setIsMuted(false);
      unlockAudio();
      enterListening(0);
    } else {
      isMutedRef.current = true;
      setIsMuted(true);
      clearTimers();
      stopTurboRecognition();
      resetCapture();
      stopAllPlayback();
      setStatusSynced('muted');
    }
  }, [clearTimers, enterListening, resetCapture, setStatusSynced, stopAllPlayback, stopTurboRecognition, unlockAudio]);

  const setVoiceMode = useCallback(
    (nextMode: VoiceEngineMode) => {
      modeRef.current = nextMode;
      if (!liveActiveRef.current) return;
      if (nextMode === 'hold-to-talk') {
        clearTimers();
        stopTurboRecognition();
        resetCapture();
        isMutedRef.current = true;
        setIsMuted(true);
        setStatusSynced('muted');
      } else {
        isMutedRef.current = false;
        setIsMuted(false);
        enterListening(0);
      }
    },
    [clearTimers, enterListening, resetCapture, setStatusSynced, stopTurboRecognition]
  );

  const setSttEngine = useCallback(
    async (nextEngine: VoiceSttEngine) => {
      const target: VoiceSttEngine =
        nextEngine === 'turbo-live' && !getSpeechRecognitionCtor() ? 'whisper' : nextEngine;
      sttEngineRef.current = target;
      setSttEngineState(target);
      stopTurboRecognition();
      stopWhisperPipeline();
      if (liveActiveRef.current && !isMutedRef.current) {
        if (target === 'whisper') {
          await ensureWhisperPipeline().catch(() => {});
        }
        enterListening(0);
      }
    },
    [ensureWhisperPipeline, enterListening, stopTurboRecognition, stopWhisperPipeline]
  );

  const beginHoldRecording = useCallback(
    async (opts: VoiceSessionConfig) => {
      configRef.current = opts;
      modeRef.current = 'hold-to-talk';
      unlockAudio();
      stopAllPlayback();
      stopTurboRecognition();
      if (!streamRef.current) {
        try {
          liveActiveRef.current = true;
          await ensureWhisperPipeline();
          setIsCallActive(true);
        } catch (err) {
          liveActiveRef.current = false;
          setError(err instanceof Error ? err.message : 'Could not access microphone.');
          setStatusSynced('error');
          return;
        }
      }
      sttEngineRef.current = 'whisper';
      isMutedRef.current = false;
      setIsMuted(false);
      captureChunksRef.current = [];
      captureSamplesRef.current = 0;
      isCapturingRef.current = true;
      setIsUserSpeaking(true);
      setStatusSynced('listening');
    },
    [ensureWhisperPipeline, setStatusSynced, stopAllPlayback, stopTurboRecognition, unlockAudio]
  );

  const endHoldAndSend = useCallback(() => {
    if (isCapturingRef.current) flushCapturedUtterance();
  }, [flushCapturedUtterance]);

  const sendTextPrompt = useCallback(
    async (text: string, opts: VoiceSessionConfig) => {
      const clean = text.trim();
      if (!clean) return;
      configRef.current = opts;
      unlockAudio();
      clearTimers();
      stopTurboRecognition();
      resetCapture();
      stopAllPlayback();
      await runVoiceTurn({ text: clean });
    },
    [clearTimers, resetCapture, runVoiceTurn, stopAllPlayback, stopTurboRecognition, unlockAudio]
  );

  const updateSessionContext = useCallback(
    (opts: VoiceSessionConfig) => {
      configRef.current = opts;
      activeLanguageRef.current = opts.language.startsWith('Auto') ? '' : opts.language;
      setDetectedActiveLang(opts.language.startsWith('Auto') ? 'Auto' : opts.language);
      // Restart Turbo Live recognition immediately so the new mic language takes effect right away!
      if (
        liveActiveRef.current &&
        !isMutedRef.current &&
        statusRef.current === 'listening' &&
        sttEngineRef.current === 'turbo-live'
      ) {
        stopTurboRecognition();
        startTurboRecognitionRef.current();
      }
    },
    [stopTurboRecognition]
  );

  const clearTranscripts = useCallback(() => {
    setTranscripts([]);
    setLiveUserCaption('');
    setLiveAiCaption('');
    activeLanguageRef.current = '';
    setDetectedActiveLang('Auto');
  }, []);

  useEffect(() => {
    return () => {
      endCall();
    };
  }, [endCall]);

  return {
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
    lastModel,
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
  };
}
