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

const TARGET_SAMPLE_RATE = 16000;
const PRE_ROLL_SAMPLES = Math.round(TARGET_SAMPLE_RATE * 0.45); // 450ms pre-roll
const MAX_UTTERANCE_SAMPLES = TARGET_SAMPLE_RATE * 20; // 20s safety cap
const MIN_SPEECH_MS = 280; // Ignore clicks, breaths, chair creaks
const SILENCE_CUTOFF_MS = 680; // Crisp, snappy conversational handoff
const BARGE_IN_HOLD_MS = 320;
const POST_REPLY_GUARD_MS = 450; // Guard against speaker reverb tail triggering Whisper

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

/** Encodes 16kHz mono Float32 PCM directly to clean WAV base64 — Whisper's exact native format! */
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
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, TARGET_SAMPLE_RATE, true);
  view.setUint32(28, TARGET_SAMPLE_RATE * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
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

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Pure PCM 16kHz continuous hands-free voice agent hook.
 * Zero MediaRecorder restarts, zero race conditions, zero re-tapping:
 *   Always-open mic -> pre-roll ring buffer -> adaptive VAD -> instant WAV -> Groq Whisper v3 + 120B
 *   -> speak with auto-detected locale -> auto-resumes listening (plus live barge-in interrupt!).
 */
export function useGroqVoice() {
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
  const activeLanguageRef = useRef<string>('');

  const configRef = useRef<VoiceSessionConfig>({
    language: 'Auto (Any Language)',
    voiceName: 'autumn',
    grade: 'All levels',
    role: 'student',
  });
  const transcriptsRef = useRef<VoiceTranscriptEntry[]>([]);

  // Audio graph refs (single open stream for entire live call!)
  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const zeroGainRef = useRef<GainNode | null>(null);

  // Playback refs
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speechWatchdogRef = useRef<number | null>(null);
  const speechPollRef = useRef<number | null>(null);
  const speechKeepAliveRef = useRef<number | null>(null);
  const outputMeterRafRef = useRef<number>(0);

  // Active turn & network refs
  const activeAbortRef = useRef<AbortController | null>(null);
  const resumeTimerRef = useRef<number | null>(null);
  const lastMeterUiUpdateRef = useRef<number>(0);

  // Pure state machine refs (zero stale closures)
  const liveActiveRef = useRef<boolean>(false);
  const modeRef = useRef<VoiceEngineMode>('hands-free');
  const statusRef = useRef<VoiceSessionStatus>('idle');
  const isMutedRef = useRef<boolean>(false);
  const speakingDoneFiredRef = useRef<boolean>(false);

  // Pure PCM VAD & capture buffers
  const preRollRef = useRef<Float32Array[]>([]);
  const preRollSamplesRef = useRef<number>(0);
  const captureChunksRef = useRef<Float32Array[]>([]);
  const captureSamplesRef = useRef<number>(0);
  const isCapturingRef = useRef<boolean>(false);
  const speechStartMsRef = useRef<number>(0);
  const lastVoiceMsRef = useRef<number>(0);
  const noiseFloorRef = useRef<number>(0.012);
  const bargeInStartMsRef = useRef<number>(0);
  const listenReadyAtMsRef = useRef<number>(0);

  const inputLevelRef = useRef<number>(0);
  const outputLevelRef = useRef<number>(0);

  const runVoiceTurnRef = useRef<
    (payload: { audioBase64?: string; mimeType?: string; text?: string }) => Promise<void>
  >(async () => {});

  const setStatusSynced = useCallback((next: VoiceSessionStatus) => {
    statusRef.current = next;
    setStatus(next);
  }, []);

  useEffect(() => {
    transcriptsRef.current = transcripts;
  }, [transcripts]);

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

  const resetCapture = useCallback(() => {
    isCapturingRef.current = false;
    captureChunksRef.current = [];
    captureSamplesRef.current = 0;
    speechStartMsRef.current = 0;
    lastVoiceMsRef.current = 0;
    setIsUserSpeaking(false);
  }, []);

  const ensureOutputContext = useCallback(() => {
    if (!outputCtxRef.current || outputCtxRef.current.state === 'closed') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      outputCtxRef.current = new AudioCtx();
    }
    if (outputCtxRef.current.state === 'suspended') {
      outputCtxRef.current.resume().catch(() => {});
    }
    return outputCtxRef.current;
  }, []);

  const unlockAudio = useCallback(() => {
    if (inputCtxRef.current && inputCtxRef.current.state === 'suspended') {
      inputCtxRef.current.resume().catch(() => {});
    }
    if (outputCtxRef.current && outputCtxRef.current.state === 'suspended') {
      outputCtxRef.current.resume().catch(() => {});
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.resume();
      } catch {
        // Ignore
      }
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

  const clearResumeTimer = useCallback(() => {
    if (resumeTimerRef.current) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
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

    if (activeSourceRef.current) {
      try {
        activeSourceRef.current.onended = null;
        activeSourceRef.current.stop();
        activeSourceRef.current.disconnect();
      } catch {
        // Ignore
      }
      activeSourceRef.current = null;
    }
    if (htmlAudioRef.current) {
      try {
        htmlAudioRef.current.pause();
        htmlAudioRef.current.src = '';
      } catch {
        // Ignore
      }
      htmlAudioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore
      }
    }
  }, [clearSpeechTimers, stopOutputMeter]);

  const enterListening = useCallback(
    (guardMs = 0) => {
      clearResumeTimer();
      resetCapture();
      preRollRef.current = [];
      preRollSamplesRef.current = 0;
      bargeInStartMsRef.current = 0;

      if (!liveActiveRef.current) {
        setStatusSynced('idle');
        return;
      }
      if (isMutedRef.current) {
        setStatusSynced('muted');
        return;
      }
      if (modeRef.current === 'hold-to-talk') {
        setStatusSynced('muted');
        return;
      }
      listenReadyAtMsRef.current = Date.now() + guardMs;
      setStatusSynced('listening');
    },
    [clearResumeTimer, resetCapture, setStatusSynced]
  );

  const flushCapturedUtterance = useCallback(() => {
    if (!isCapturingRef.current || captureChunksRef.current.length === 0) {
      resetCapture();
      return;
    }
    const chunks = captureChunksRef.current;
    const total = captureSamplesRef.current;
    resetCapture();

    if (total < Math.round(TARGET_SAMPLE_RATE * 0.25)) {
      return; // Too short to be real speech
    }

    const wavBase64 = encodePcm16WavBase64(chunks);
    runVoiceTurnRef.current({ audioBase64: wavBase64, mimeType: 'audio/wav' });
  }, [resetCapture]);

  const handleAudioFrame = useCallback(
    (pcm16k: Float32Array) => {
      if (!liveActiveRef.current) return;

      let sum = 0;
      for (let i = 0; i < pcm16k.length; i++) {
        sum += pcm16k[i] * pcm16k[i];
      }
      const rms = Math.min(1, Math.sqrt(sum / pcm16k.length) * 5.2);
      inputLevelRef.current = inputLevelRef.current * 0.4 + rms * 0.6;

      const now = Date.now();
      if (now - lastMeterUiUpdateRef.current > 75) {
        lastMeterUiUpdateRef.current = now;
        setMicMeter(isMutedRef.current ? 0 : inputLevelRef.current);
      }

      if (isMutedRef.current) return;

      const curStatus = statusRef.current;

      // Hold-to-talk capture mode
      if (modeRef.current === 'hold-to-talk') {
        if (isCapturingRef.current) {
          captureChunksRef.current.push(pcm16k);
          captureSamplesRef.current += pcm16k.length;
          if (captureSamplesRef.current >= MAX_UTTERANCE_SAMPLES) {
            flushCapturedUtterance();
          }
        }
        return;
      }

      // Live hands-free barge-in: talk while AI is speaking to interrupt naturally!
      if (curStatus === 'speaking') {
        const bargeThreshold = Math.max(0.24, noiseFloorRef.current * 6.0);
        if (rms > bargeThreshold) {
          if (bargeInStartMsRef.current === 0) {
            bargeInStartMsRef.current = now;
          } else if (now - bargeInStartMsRef.current >= BARGE_IN_HOLD_MS) {
            bargeInStartMsRef.current = 0;
            stopAllPlayback();
            setStatusSynced('listening');
            listenReadyAtMsRef.current = 0;
            isCapturingRef.current = true;
            speechStartMsRef.current = now;
            lastVoiceMsRef.current = now;
            captureChunksRef.current = [...preRollRef.current, pcm16k];
            captureSamplesRef.current = preRollSamplesRef.current + pcm16k.length;
            setIsUserSpeaking(true);
          }
        } else {
          bargeInStartMsRef.current = 0;
        }
        return;
      }

      if (curStatus !== 'listening') return;
      if (now < listenReadyAtMsRef.current) return;

      // Keep rolling 550ms pre-roll ring buffer so first syllable is NEVER clipped
      preRollRef.current.push(pcm16k);
      preRollSamplesRef.current += pcm16k.length;
      while (preRollSamplesRef.current > PRE_ROLL_SAMPLES && preRollRef.current.length > 1) {
        const dropped = preRollRef.current.shift()!;
        preRollSamplesRef.current -= dropped.length;
      }

      // Adaptive noise floor (keeps room/fan hum out of Whisper!)
      if (!isCapturingRef.current) {
        noiseFloorRef.current = Math.max(
          0.01,
          Math.min(0.045, noiseFloorRef.current * 0.95 + rms * 0.05)
        );
      }

      const speechThreshold = Math.max(0.052, noiseFloorRef.current * 2.9);

      if (!isCapturingRef.current) {
        if (rms > speechThreshold) {
          if (speechStartMsRef.current === 0) {
            speechStartMsRef.current = now;
          }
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

        if (rms > speechThreshold * 0.78) {
          lastVoiceMsRef.current = now;
        }

        const spokeMs = lastVoiceMsRef.current - speechStartMsRef.current;
        const silenceMs = now - lastVoiceMsRef.current;

        if (captureSamplesRef.current >= MAX_UTTERANCE_SAMPLES) {
          flushCapturedUtterance();
        } else if (spokeMs >= MIN_SPEECH_MS && silenceMs >= SILENCE_CUTOFF_MS) {
          flushCapturedUtterance();
        } else if (spokeMs < MIN_SPEECH_MS && silenceMs >= 650) {
          resetCapture();
        }
      }
    },
    [flushCapturedUtterance, resetCapture, setStatusSynced, stopAllPlayback]
  );

  const ensurePcmPipeline = useCallback(async () => {
    if (!streamRef.current || !streamRef.current.active) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Microphone access is unavailable in this browser.');
      }
      streamRef.current = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!inputCtxRef.current || inputCtxRef.current.state === 'closed') {
      inputCtxRef.current = new AudioCtx();
    }
    const ctx = inputCtxRef.current;
    if (ctx.state === 'suspended') {
      await ctx.resume().catch(() => {});
    }

    if (!processorRef.current) {
      const source = ctx.createMediaStreamSource(streamRef.current);
      // 4096 samples (~85ms @ 48kHz) — ultra-smooth CPU & responsive VAD
      const processor = ctx.createScriptProcessor(4096, 1, 1);
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;

      processor.onaudioprocess = (ev) => {
        if (!liveActiveRef.current) return;
        const raw = ev.inputBuffer.getChannelData(0);
        const down = downsampleTo16k(raw, ctx.sampleRate);
        handleAudioFrame(down);
      };

      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);

      sourceNodeRef.current = source;
      processorRef.current = processor;
      zeroGainRef.current = silentGain;
    }
  }, [handleAudioFrame]);

  const playReplyAndResume = useCallback(
    async (
      base64Audio: string | null,
      mimeType: string,
      fallbackText: string,
      speechLocale?: string
    ) => {
      stopAllPlayback();
      speakingDoneFiredRef.current = false;

      const finishSpeaking = () => {
        if (speakingDoneFiredRef.current) return;
        speakingDoneFiredRef.current = true;
        clearSpeechTimers();
        stopOutputMeter();
        utteranceRef.current = null;
        enterListening(POST_REPLY_GUARD_MS);
      };

      if (!fallbackText && !base64Audio) {
        finishSpeaking();
        return;
      }

      if (!base64Audio) {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window && fallbackText) {
          const locale = speechLocale || detectScriptLocale(fallbackText);
          setStatusSynced('speaking');
          bargeInStartMsRef.current = 0;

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

          const utter = new SpeechSynthesisUtterance(fallbackText);
          utter.lang = locale;
          const voice = pickBestIndianVoice(locale);
          if (voice) utter.voice = voice;
          utter.onend = finishSpeaking;
          utter.onerror = finishSpeaking;
          utteranceRef.current = utter;

          // Keep Chrome speechSynthesis alive for longer sentences
          speechKeepAliveRef.current = window.setInterval(() => {
            if (typeof window !== 'undefined' && 'speechSynthesis' in window && window.speechSynthesis.speaking) {
              try {
                window.speechSynthesis.resume();
              } catch {
                // Ignore
              }
            }
          }, 7000);

          // Bulletproof watchdog — NEVER lets the agent stall in 'speaking'
          const estimatedMs = Math.min(20000, Math.max(4000, fallbackText.length * 105));
          speechWatchdogRef.current = window.setTimeout(finishSpeaking, estimatedMs);

          const startedAt = Date.now();
          let sawSpeaking = false;
          speechPollRef.current = window.setInterval(() => {
            if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
              finishSpeaking();
              return;
            }
            const active = window.speechSynthesis.speaking;
            if (active) {
              sawSpeaking = true;
            } else if (sawSpeaking || Date.now() - startedAt > 2400) {
              finishSpeaking();
            }
          }, 300);

          window.speechSynthesis.speak(utter);
          return;
        }
        finishSpeaking();
        return;
      }

      try {
        const bytes = base64ToUint8Array(base64Audio);
        const ctx = ensureOutputContext();
        if (ctx.state === 'suspended') {
          await ctx.resume().catch(() => {});
        }
        const arrayBuffer = new ArrayBuffer(bytes.byteLength);
        new Uint8Array(arrayBuffer).set(bytes);
        const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
        const source = ctx.createBufferSource();
        source.buffer = audioBuffer;

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        analyser.connect(ctx.destination);

        const dataArr = new Uint8Array(analyser.frequencyBinCount);
        const tickOutput = () => {
          if (activeSourceRef.current !== source) return;
          analyser.getByteTimeDomainData(dataArr);
          let sum = 0;
          for (let i = 0; i < dataArr.length; i++) {
            const v = (dataArr[i] - 128) / 128;
            sum += v * v;
          }
          outputLevelRef.current = Math.min(1, Math.sqrt(sum / dataArr.length) * 3.8);
          outputMeterRafRef.current = window.requestAnimationFrame(tickOutput);
        };

        activeSourceRef.current = source;
        bargeInStartMsRef.current = 0;
        setStatusSynced('speaking');
        outputMeterRafRef.current = window.requestAnimationFrame(tickOutput);

        speechWatchdogRef.current = window.setTimeout(
          () => {
            if (activeSourceRef.current === source) {
              activeSourceRef.current = null;
              finishSpeaking();
            }
          },
          Math.ceil(audioBuffer.duration * 1000) + 1200
        );

        source.onended = () => {
          if (activeSourceRef.current !== source) return;
          activeSourceRef.current = null;
          finishSpeaking();
        };

        source.start(0);
      } catch {
        try {
          const audio = new Audio(`data:${mimeType || 'audio/wav'};base64,${base64Audio}`);
          htmlAudioRef.current = audio;
          bargeInStartMsRef.current = 0;
          setStatusSynced('speaking');
          const pulse = () => {
            if (htmlAudioRef.current !== audio) return;
            outputLevelRef.current = 0.35 + Math.random() * 0.25;
            outputMeterRafRef.current = window.requestAnimationFrame(pulse);
          };
          outputMeterRafRef.current = window.requestAnimationFrame(pulse);
          audio.onended = () => {
            htmlAudioRef.current = null;
            finishSpeaking();
          };
          audio.onerror = () => {
            htmlAudioRef.current = null;
            finishSpeaking();
          };
          await audio.play();
        } catch {
          finishSpeaking();
        }
      }
    },
    [clearSpeechTimers, enterListening, ensureOutputContext, setStatusSynced, stopAllPlayback, stopOutputMeter]
  );

  const runVoiceTurn = useCallback(
    async (payload: { audioBase64?: string; mimeType?: string; text?: string }) => {
      activeAbortRef.current?.abort();
      const controller = new AbortController();
      activeAbortRef.current = controller;

      setError(null);
      setStatusSynced('thinking');
      if (payload.text) {
        setLiveUserCaption(payload.text);
      }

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
            history: transcriptsRef.current.slice(-6).map((t) => ({
              role: t.role,
              text: t.text,
            })),
          }),
        });

        const data = (await res.json().catch(() => ({}))) as {
          userTranscript?: string;
          replyText?: string;
          audioBase64?: string | null;
          audioMimeType?: string;
          activeLanguage?: string;
          speechLocale?: string;
          latencyMs?: number;
          model?: string;
          ignoredSilence?: boolean;
          error?: string;
        };

        if (controller.signal.aborted) return;

        if (!res.ok) {
          throw new Error(data.error || `Voice tutor returned status ${res.status}`);
        }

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

        await playReplyAndResume(
          data.audioBase64 ?? null,
          data.audioMimeType || 'audio/wav',
          reply,
          data.speechLocale
        );
      } catch (err) {
        if (controller.signal.aborted) return;
        const msg = err instanceof Error ? err.message : 'Network hiccup — still listening...';
        setError(msg);
        clearResumeTimer();
        resumeTimerRef.current = window.setTimeout(() => {
          resumeTimerRef.current = null;
          enterListening(100);
        }, 1400);
      } finally {
        if (activeAbortRef.current === controller) {
          activeAbortRef.current = null;
        }
      }
    },
    [appendTranscript, clearResumeTimer, enterListening, playReplyAndResume, setStatusSynced]
  );

  useEffect(() => {
    runVoiceTurnRef.current = runVoiceTurn;
  }, [runVoiceTurn]);

  const endCall = useCallback(() => {
    liveActiveRef.current = false;
    setIsCallActive(false);
    isMutedRef.current = false;
    setIsMuted(false);
    clearResumeTimer();
    activeAbortRef.current?.abort();
    activeAbortRef.current = null;
    resetCapture();
    stopAllPlayback();

    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore
      }
      sourceNodeRef.current = null;
    }
    if (zeroGainRef.current) {
      try {
        zeroGainRef.current.disconnect();
      } catch {
        // Ignore
      }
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
    setMicMeter(0);
    setStatusSynced('idle');
  }, [clearResumeTimer, resetCapture, setStatusSynced, stopAllPlayback]);

  const startLiveCall = useCallback(
    async (opts: VoiceSessionConfig & { mode?: VoiceEngineMode }) => {
      configRef.current = {
        language: opts.language,
        voiceName: opts.voiceName,
        grade: opts.grade,
        role: opts.role,
      };
      if (opts.mode) {
        modeRef.current = opts.mode;
      }

      setError(null);
      ensureOutputContext();
      unlockAudio();

      if (statusRef.current === 'speaking') {
        stopAllPlayback();
        enterListening(60);
        return;
      }

      if (liveActiveRef.current && isCapturingRef.current) {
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
        await ensurePcmPipeline();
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
              : 'Could not access microphone.';
        setError(msg);
        setStatusSynced('error');
      }
    },
    [
      ensureOutputContext,
      ensurePcmPipeline,
      enterListening,
      flushCapturedUtterance,
      setStatusSynced,
      stopAllPlayback,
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
      clearResumeTimer();
      resetCapture();
      stopAllPlayback();
      setStatusSynced('muted');
    }
  }, [clearResumeTimer, enterListening, resetCapture, setStatusSynced, stopAllPlayback, unlockAudio]);

  const setVoiceMode = useCallback(
    (nextMode: VoiceEngineMode) => {
      modeRef.current = nextMode;
      if (!liveActiveRef.current) return;
      if (nextMode === 'hold-to-talk') {
        clearResumeTimer();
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
    [clearResumeTimer, enterListening, resetCapture, setStatusSynced]
  );

  const beginHoldRecording = useCallback(
    async (opts: VoiceSessionConfig) => {
      configRef.current = opts;
      modeRef.current = 'hold-to-talk';
      ensureOutputContext();
      unlockAudio();
      if (!liveActiveRef.current) {
        try {
          liveActiveRef.current = true;
          await ensurePcmPipeline();
          setIsCallActive(true);
        } catch (err) {
          liveActiveRef.current = false;
          setError(err instanceof Error ? err.message : 'Could not access microphone.');
          setStatusSynced('error');
          return;
        }
      }
      isMutedRef.current = false;
      setIsMuted(false);
      stopAllPlayback();
      captureChunksRef.current = [];
      captureSamplesRef.current = 0;
      isCapturingRef.current = true;
      setIsUserSpeaking(true);
      setStatusSynced('listening');
    },
    [ensureOutputContext, ensurePcmPipeline, setStatusSynced, stopAllPlayback, unlockAudio]
  );

  const endHoldAndSend = useCallback(() => {
    if (isCapturingRef.current) {
      flushCapturedUtterance();
    }
  }, [flushCapturedUtterance]);

  const sendTextPrompt = useCallback(
    async (text: string, opts: VoiceSessionConfig) => {
      const clean = text.trim();
      if (!clean) return;
      configRef.current = opts;
      ensureOutputContext();
      unlockAudio();
      clearResumeTimer();
      resetCapture();
      stopAllPlayback();
      await runVoiceTurn({ text: clean });
    },
    [clearResumeTimer, ensureOutputContext, resetCapture, runVoiceTurn, stopAllPlayback, unlockAudio]
  );

  const updateSessionContext = useCallback((opts: VoiceSessionConfig) => {
    configRef.current = opts;
    // Reset sticky dialect when user changes selector explicitly in Settings
    activeLanguageRef.current = opts.language.startsWith('Auto') ? '' : opts.language;
    setDetectedActiveLang(opts.language.startsWith('Auto') ? 'Auto' : opts.language);
  }, []);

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
    beginHoldRecording,
    endHoldAndSend,
    sendTextPrompt,
    updateSessionContext,
    clearTranscripts,
  };
}
