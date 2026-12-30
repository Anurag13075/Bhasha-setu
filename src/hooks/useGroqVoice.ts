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

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

function pickSupportedRecorderMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
    'audio/ogg',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime;
  }
  return '';
}

const SILENCE_CUTOFF_MS = 950;
const MIN_SPEECH_MS = 180;
const BARGE_IN_HOLD_MS = 260;
const POST_REPLY_GUARD_MS = 200;
const SILENT_RECORDER_RECYCLE_MS = 6000;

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
  const [transcripts, setTranscripts] = useState<VoiceTranscriptEntry[]>([]);

  const configRef = useRef<VoiceSessionConfig>({
    language: 'Auto (Any Indian Language)',
    voiceName: 'autumn',
    grade: 'Class 3',
    role: 'student',
  });
  const transcriptsRef = useRef<VoiceTranscriptEntry[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const recorderStartedAtRef = useRef<number>(0);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);

  // Retain SpeechSynthesisUtterance in a ref so Chrome GC never drops onend mid-speech!
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speechWatchdogRef = useRef<number | null>(null);
  const speechPollRef = useRef<number | null>(null);

  const vadRafRef = useRef<number>(0);
  const outputMeterRafRef = useRef<number>(0);
  const resumeTimerRef = useRef<number | null>(null);
  const lastMeterUiUpdateRef = useRef<number>(0);

  // Live call state machine refs (zero stale closures!)
  const liveActiveRef = useRef<boolean>(false);
  const modeRef = useRef<VoiceEngineMode>('hands-free');
  const statusRef = useRef<VoiceSessionStatus>('idle');
  const isMutedRef = useRef<boolean>(false);
  const discardOnStopRef = useRef<boolean>(false);
  const noiseFloorRef = useRef<number>(0.015);
  const speechStartedAtRef = useRef<number>(0);
  const lastVoiceAtRef = useRef<number>(0);
  const bargeInStartRef = useRef<number>(0);
  const speakingDoneFiredRef = useRef<boolean>(false);

  const inputLevelRef = useRef<number>(0);
  const outputLevelRef = useRef<number>(0);

  const beginListeningTurnRef = useRef<() => void>(() => {});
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

  const clearResumeTimer = useCallback(() => {
    if (resumeTimerRef.current) {
      window.clearTimeout(resumeTimerRef.current);
      resumeTimerRef.current = null;
    }
  }, []);

  const stopRecorder = useCallback((discard: boolean) => {
    discardOnStopRef.current = discard;
    const rec = mediaRecorderRef.current;
    if (rec && rec.state === 'recording') {
      try {
        rec.stop();
      } catch {
        // Ignore
      }
    }
    setIsUserSpeaking(false);
    speechStartedAtRef.current = 0;
  }, []);

  const stopVadLoop = useCallback(() => {
    if (vadRafRef.current) {
      window.cancelAnimationFrame(vadRafRef.current);
      vadRafRef.current = 0;
    }
    inputLevelRef.current = 0;
    bargeInStartRef.current = 0;
    setMicMeter(0);
  }, []);

  const ensureMicAndAnalyser = useCallback(async () => {
    if (!streamRef.current || !streamRef.current.active) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error(
          'Microphone capture is unavailable in this browser. Type below to chat.'
        );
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
    if (inputCtxRef.current.state === 'suspended') {
      await inputCtxRef.current.resume().catch(() => {});
    }

    if (!analyserRef.current) {
      const source = inputCtxRef.current.createMediaStreamSource(streamRef.current);
      const analyser = inputCtxRef.current.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      sourceNodeRef.current = source;
      analyserRef.current = analyser;
    }

    return { stream: streamRef.current, analyser: analyserRef.current };
  }, []);

  const scheduleAutoResumeListening = useCallback(
    (delayMs = POST_REPLY_GUARD_MS) => {
      clearResumeTimer();
      if (!liveActiveRef.current || isMutedRef.current || modeRef.current !== 'hands-free') {
        if (liveActiveRef.current && isMutedRef.current) {
          setStatusSynced('muted');
        } else if (!liveActiveRef.current) {
          setStatusSynced('idle');
        }
        return;
      }
      resumeTimerRef.current = window.setTimeout(() => {
        resumeTimerRef.current = null;
        if (liveActiveRef.current && !isMutedRef.current && modeRef.current === 'hands-free') {
          beginListeningTurnRef.current();
        }
      }, delayMs);
    },
    [clearResumeTimer, setStatusSynced]
  );

  // Continuous mic monitor: live meter + adaptive VAD + recorder recycle + barge-in interrupt!
  const startVadLoop = useCallback(() => {
    stopVadLoop();
    const analyser = analyserRef.current;
    if (!analyser) return;
    const buf = new Uint8Array(analyser.fftSize);

    const tick = () => {
      if (!liveActiveRef.current || !analyserRef.current) return;
      if (inputCtxRef.current?.state === 'suspended') {
        inputCtxRef.current.resume().catch(() => {});
      }

      analyserRef.current.getByteTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        sum += v * v;
      }
      const rms = Math.min(1, Math.sqrt(sum / buf.length) * 4.5);
      inputLevelRef.current = inputLevelRef.current * 0.42 + rms * 0.58;

      const now = Date.now();
      if (now - lastMeterUiUpdateRef.current > 80) {
        lastMeterUiUpdateRef.current = now;
        setMicMeter(isMutedRef.current ? 0 : inputLevelRef.current);
      }

      const currentStatus = statusRef.current;

      // Adapt ambient noise floor gently while quiet
      if (currentStatus === 'listening' && speechStartedAtRef.current === 0) {
        noiseFloorRef.current = Math.max(
          0.01,
          Math.min(0.055, noiseFloorRef.current * 0.94 + rms * 0.06)
        );
      }

      if (!isMutedRef.current && modeRef.current === 'hands-free') {
        if (currentStatus === 'listening' && mediaRecorderRef.current?.state === 'recording') {
          const speechThreshold = Math.max(0.042, noiseFloorRef.current * 2.5);
          if (rms > speechThreshold) {
            if (speechStartedAtRef.current === 0) {
              speechStartedAtRef.current = now;
            }
            lastVoiceAtRef.current = now;
            if (now - speechStartedAtRef.current >= 100) {
              setIsUserSpeaking(true);
            }
          } else if (speechStartedAtRef.current > 0) {
            const spokeDuration = lastVoiceAtRef.current - speechStartedAtRef.current;
            const silenceDuration = now - lastVoiceAtRef.current;
            if (spokeDuration >= MIN_SPEECH_MS && silenceDuration >= SILENCE_CUTOFF_MS) {
              stopRecorder(false);
            } else if (spokeDuration < MIN_SPEECH_MS && silenceDuration >= 500) {
              speechStartedAtRef.current = 0;
              setIsUserSpeaking(false);
            }
          } else if (now - recorderStartedAtRef.current > SILENT_RECORDER_RECYCLE_MS) {
            // Recycle empty silent clips cleanly so uploads stay tiny & snappy!
            discardOnStopRef.current = true;
            try {
              mediaRecorderRef.current.stop();
            } catch {
              // Ignore
            }
            beginListeningTurnRef.current();
          }
        }

        // Real hands-free barge-in: talk over the AI to interrupt immediately!
        if (currentStatus === 'speaking') {
          const bargeThreshold = Math.max(0.22, noiseFloorRef.current * 5.2);
          if (rms > bargeThreshold) {
            if (bargeInStartRef.current === 0) {
              bargeInStartRef.current = now;
            } else if (now - bargeInStartRef.current >= BARGE_IN_HOLD_MS) {
              bargeInStartRef.current = 0;
              stopAllPlayback();
              beginListeningTurnRef.current();
            }
          } else {
            bargeInStartRef.current = 0;
          }
        }
      }

      vadRafRef.current = window.requestAnimationFrame(tick);
    };

    vadRafRef.current = window.requestAnimationFrame(tick);
  }, [stopAllPlayback, stopRecorder, stopVadLoop]);

  const beginListeningTurn = useCallback(() => {
    clearResumeTimer();
    stopAllPlayback();
    setError(null);

    const stream = streamRef.current;
    if (!stream || !stream.active || isMutedRef.current) {
      setStatusSynced(isMutedRef.current ? 'muted' : 'idle');
      return;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      discardOnStopRef.current = true;
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }

    try {
      const mimeType = pickSupportedRecorderMime();
      const recOptions: MediaRecorderOptions = mimeType
        ? { mimeType, audioBitsPerSecond: 32000 }
        : { audioBitsPerSecond: 32000 };
      const recorder = new MediaRecorder(stream, recOptions);

      recordedChunksRef.current = [];
      discardOnStopRef.current = false;
      speechStartedAtRef.current = 0;
      lastVoiceAtRef.current = 0;
      recorderStartedAtRef.current = Date.now();
      setIsUserSpeaking(false);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        const shouldDiscard = discardOnStopRef.current;
        discardOnStopRef.current = false;
        const chunks = recordedChunksRef.current;
        recordedChunksRef.current = [];
        if (mediaRecorderRef.current === recorder) {
          mediaRecorderRef.current = null;
        }
        setIsUserSpeaking(false);
        speechStartedAtRef.current = 0;

        if (shouldDiscard || !liveActiveRef.current) {
          return;
        }

        if (chunks.length === 0) {
          scheduleAutoResumeListening(120);
          return;
        }

        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const blob = new Blob(chunks, { type: finalMime });
        if (blob.size < 1100) {
          scheduleAutoResumeListening(120);
          return;
        }

        try {
          const audioBase64 = await blobToBase64(blob);
          await runVoiceTurnRef.current({ audioBase64, mimeType: finalMime });
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not process audio.');
          scheduleAutoResumeListening(1200);
        }
      };

      recorder.start(160);
      setStatusSynced('listening');
      if (!vadRafRef.current) {
        startVadLoop();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not start microphone.');
      scheduleAutoResumeListening(1200);
    }
  }, [clearResumeTimer, scheduleAutoResumeListening, setStatusSynced, startVadLoop, stopAllPlayback]);

  useEffect(() => {
    beginListeningTurnRef.current = beginListeningTurn;
  }, [beginListeningTurn]);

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
        scheduleAutoResumeListening(POST_REPLY_GUARD_MS);
      };

      if (!fallbackText && !base64Audio) {
        finishSpeaking();
        return;
      }

      if (!base64Audio) {
        if (typeof window !== 'undefined' && 'speechSynthesis' in window && fallbackText) {
          const locale =
            speechLocale || detectScriptLocale(fallbackText, configRef.current.language);
          setStatusSynced('speaking');
          bargeInStartRef.current = 0;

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

          // Store utterance in ref so Chrome V8 GC NEVER destroys onend mid-speech!
          const utter = new SpeechSynthesisUtterance(fallbackText);
          utter.lang = locale;
          const voice = pickBestIndianVoice(locale);
          if (voice) utter.voice = voice;
          utter.onend = finishSpeaking;
          utter.onerror = finishSpeaking;
          utteranceRef.current = utter;

          // Safety watchdog: if Chrome drops onend, guarantee transition back to listening!
          const estimatedMs = Math.min(22000, Math.max(4500, fallbackText.length * 115));
          speechWatchdogRef.current = window.setTimeout(finishSpeaking, estimatedMs);

          // Also poll speechSynthesis.speaking after startup in case end event was missed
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
            } else if (sawSpeaking || Date.now() - startedAt > 2500) {
              finishSpeaking();
            }
          }, 350);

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
        bargeInStartRef.current = 0;
        setStatusSynced('speaking');
        outputMeterRafRef.current = window.requestAnimationFrame(tickOutput);

        // Watchdog in case WebAudio onended is delayed on backgrounded tab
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
          bargeInStartRef.current = 0;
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
    [
      clearSpeechTimers,
      ensureOutputContext,
      scheduleAutoResumeListening,
      setStatusSynced,
      stopAllPlayback,
      stopOutputMeter,
    ]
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
            voiceName: configRef.current.voiceName,
            grade: configRef.current.grade,
            role: configRef.current.role,
            history: transcriptsRef.current.slice(-8).map((t) => ({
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
          scheduleAutoResumeListening(80);
          return;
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
        const msg = err instanceof Error ? err.message : 'Network hiccup — listening again...';
        setError(msg);
        // Auto-recover into live listening instead of stalling the call!
        scheduleAutoResumeListening(1600);
      } finally {
        if (activeAbortRef.current === controller) {
          activeAbortRef.current = null;
        }
      }
    },
    [appendTranscript, playReplyAndResume, scheduleAutoResumeListening, setStatusSynced]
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
    stopRecorder(true);
    stopVadLoop();
    stopAllPlayback();

    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore
      }
      sourceNodeRef.current = null;
    }
    analyserRef.current = null;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (inputCtxRef.current && inputCtxRef.current.state !== 'closed') {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    setStatusSynced('idle');
  }, [clearResumeTimer, setStatusSynced, stopAllPlayback, stopRecorder, stopVadLoop]);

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
        if (liveActiveRef.current && !isMutedRef.current) {
          beginListeningTurn();
          return;
        }
      }

      if (
        liveActiveRef.current &&
        statusRef.current === 'listening' &&
        mediaRecorderRef.current?.state === 'recording' &&
        speechStartedAtRef.current > 0
      ) {
        stopRecorder(false);
        return;
      }

      if (liveActiveRef.current && isMutedRef.current) {
        isMutedRef.current = false;
        setIsMuted(false);
        beginListeningTurn();
        return;
      }

      try {
        setStatusSynced('connecting');
        await ensureMicAndAnalyser();
        liveActiveRef.current = true;
        setIsCallActive(true);
        isMutedRef.current = false;
        setIsMuted(false);
        startVadLoop();
        if (modeRef.current === 'hands-free') {
          beginListeningTurn();
        } else {
          setStatusSynced('muted');
        }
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
      beginListeningTurn,
      ensureMicAndAnalyser,
      ensureOutputContext,
      setStatusSynced,
      startVadLoop,
      stopAllPlayback,
      stopRecorder,
      unlockAudio,
    ]
  );

  const toggleMute = useCallback(() => {
    if (!liveActiveRef.current) return;
    if (isMutedRef.current) {
      isMutedRef.current = false;
      setIsMuted(false);
      unlockAudio();
      beginListeningTurn();
    } else {
      isMutedRef.current = true;
      setIsMuted(true);
      clearResumeTimer();
      stopRecorder(true);
      stopAllPlayback();
      setStatusSynced('muted');
    }
  }, [beginListeningTurn, clearResumeTimer, setStatusSynced, stopAllPlayback, stopRecorder, unlockAudio]);

  const setVoiceMode = useCallback(
    (nextMode: VoiceEngineMode) => {
      modeRef.current = nextMode;
      if (!liveActiveRef.current) return;
      if (nextMode === 'hold-to-talk') {
        clearResumeTimer();
        stopRecorder(true);
        isMutedRef.current = true;
        setIsMuted(true);
        setStatusSynced('muted');
      } else {
        isMutedRef.current = false;
        setIsMuted(false);
        beginListeningTurn();
      }
    },
    [beginListeningTurn, clearResumeTimer, setStatusSynced, stopRecorder]
  );

  const beginHoldRecording = useCallback(
    async (opts: VoiceSessionConfig) => {
      configRef.current = opts;
      modeRef.current = 'hold-to-talk';
      ensureOutputContext();
      unlockAudio();
      if (!liveActiveRef.current) {
        try {
          await ensureMicAndAnalyser();
          liveActiveRef.current = true;
          setIsCallActive(true);
          startVadLoop();
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Could not access microphone.');
          setStatusSynced('error');
          return;
        }
      }
      isMutedRef.current = false;
      setIsMuted(false);
      beginListeningTurn();
    },
    [beginListeningTurn, ensureMicAndAnalyser, ensureOutputContext, setStatusSynced, startVadLoop, unlockAudio]
  );

  const endHoldAndSend = useCallback(() => {
    if (mediaRecorderRef.current?.state === 'recording') {
      stopRecorder(false);
    }
  }, [stopRecorder]);

  const sendTextPrompt = useCallback(
    async (text: string, opts: VoiceSessionConfig) => {
      const clean = text.trim();
      if (!clean) return;
      configRef.current = opts;
      ensureOutputContext();
      unlockAudio();
      clearResumeTimer();
      stopRecorder(true);
      stopAllPlayback();
      await runVoiceTurn({ text: clean });
    },
    [clearResumeTimer, ensureOutputContext, runVoiceTurn, stopAllPlayback, stopRecorder, unlockAudio]
  );

  const updateSessionContext = useCallback((opts: VoiceSessionConfig) => {
    configRef.current = opts;
  }, []);

  const clearTranscripts = useCallback(() => {
    setTranscripts([]);
    setLiveUserCaption('');
    setLiveAiCaption('');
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
