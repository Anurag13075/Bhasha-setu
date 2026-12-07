import { useCallback, useEffect, useRef, useState } from 'react';

export type VoiceSessionStatus =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'muted'
  | 'error';

export type VoiceEngineMode = 'live-ws' | 'voice-turn';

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

function downsampleTo16k(input: Float32Array, inputSampleRate: number): Float32Array {
  if (inputSampleRate === 16000) return input;
  const ratio = inputSampleRate / 16000;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const output = new Float32Array(newLength);
  for (let i = 0; i < newLength; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let sum = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      sum += input[j];
      count++;
    }
    output[i] = count > 0 ? sum / count : input[start] ?? 0;
  }
  return output;
}

function float32ToPcm16Base64(float32: Float32Array): string {
  const bytes = new Uint8Array(float32.length * 2);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    view.setInt16(i * 2, int16, true);
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64Pcm24kToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const sampleCount = Math.floor(bytes.length / 2);
  const float32 = new Float32Array(sampleCount);
  const view = new DataView(bytes.buffer);
  for (let i = 0; i < sampleCount; i++) {
    float32[i] = view.getInt16(i * 2, true) / 32768;
  }
  return float32;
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

function computeRms(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sum = 0;
  for (let i = 0; i < samples.length; i++) {
    sum += samples[i] * samples[i];
  }
  return Math.min(1, Math.sqrt(sum / samples.length) * 3.6);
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

export function useGeminiLiveVoice() {
  const [status, setStatus] = useState<VoiceSessionStatus>('idle');
  const [engineMode, setEngineMode] = useState<VoiceEngineMode>('voice-turn');
  const [error, setError] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [liveUserCaption, setLiveUserCaption] = useState('');
  const [liveAiCaption, setLiveAiCaption] = useState('');
  const [transcripts, setTranscripts] = useState<VoiceTranscriptEntry[]>([]);

  // Core refs for zero-stale-closure audio and 60fps orb reactivity
  const configRef = useRef<VoiceSessionConfig>({
    language: 'Auto (Any Indian Language)',
    voiceName: 'Zephyr',
    grade: 'Class 3',
    role: 'student',
  });
  const transcriptsRef = useRef<VoiceTranscriptEntry[]>([]);
  const wsRef = useRef<WebSocket | null>(null);
  const wsTimeoutRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const htmlAudioRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const silenceTimerRef = useRef<number | null>(null);
  const hasSpokenRef = useRef<boolean>(false);
  const meterRafRef = useRef<number>(0);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const outputMeterRafRef = useRef<number>(0);
  const isMutedRef = useRef<boolean>(false);
  const sessionReadyRef = useRef<boolean>(false);
  const engineModeRef = useRef<VoiceEngineMode>('voice-turn');
  const abortedRef = useRef<boolean>(false);

  const inputLevelRef = useRef<number>(0);
  const outputLevelRef = useRef<number>(0);

  const currentUserTurnRef = useRef<string>('');
  const currentAiTurnRef = useRef<string>('');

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

  const flushTranscriptTurn = useCallback(
    (role: 'user' | 'assistant') => {
      const text =
        role === 'user' ? currentUserTurnRef.current.trim() : currentAiTurnRef.current.trim();
      if (!text) return;
      if (role === 'user') currentUserTurnRef.current = '';
      else currentAiTurnRef.current = '';
      appendTranscript(role, text);
    },
    [appendTranscript]
  );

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

  const stopOutputMeter = useCallback(() => {
    if (outputMeterRafRef.current) {
      window.cancelAnimationFrame(outputMeterRafRef.current);
      outputMeterRafRef.current = 0;
    }
    outputLevelRef.current = 0;
  }, []);

  const stopAllPlayback = useCallback(() => {
    stopOutputMeter();
    activeSourcesRef.current.forEach((node) => {
      try {
        node.stop();
        node.disconnect();
      } catch {
        // Ignore already-stopped nodes
      }
    });
    activeSourcesRef.current.clear();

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

    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
  }, [stopOutputMeter]);

  const stopInputMeter = useCallback(() => {
    if (meterRafRef.current) {
      window.cancelAnimationFrame(meterRafRef.current);
      meterRafRef.current = 0;
    }
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    inputLevelRef.current = 0;
  }, []);

  const playWavReply = useCallback(
    async (base64Audio: string | null, mimeType: string, fallbackText: string) => {
      stopAllPlayback();

      if (!base64Audio) {
        // Graceful fallback if TTS was unavailable: use browser speechSynthesis where available
        if (typeof window !== 'undefined' && 'speechSynthesis' in window && fallbackText) {
          setStatus('speaking');
          outputLevelRef.current = 0.42;
          const utter = new SpeechSynthesisUtterance(fallbackText);
          utter.lang = 'hi-IN';
          utter.onend = () => {
            outputLevelRef.current = 0;
            setStatus('idle');
          };
          utter.onerror = () => {
            outputLevelRef.current = 0;
            setStatus('idle');
          };
          window.speechSynthesis.speak(utter);
          return;
        }
        setStatus('idle');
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
          analyser.getByteTimeDomainData(dataArr);
          let sum = 0;
          for (let i = 0; i < dataArr.length; i++) {
            const v = (dataArr[i] - 128) / 128;
            sum += v * v;
          }
          outputLevelRef.current = Math.min(1, Math.sqrt(sum / dataArr.length) * 3.8);
          outputMeterRafRef.current = window.requestAnimationFrame(tickOutput);
        };

        activeSourcesRef.current.add(source);
        setStatus('speaking');
        outputMeterRafRef.current = window.requestAnimationFrame(tickOutput);

        source.onended = () => {
          activeSourcesRef.current.delete(source);
          stopOutputMeter();
          if (engineModeRef.current === 'live-ws' && sessionReadyRef.current) {
            setStatus(isMutedRef.current ? 'muted' : 'listening');
          } else {
            setStatus('idle');
          }
        };

        source.start(0);
      } catch {
        // Fallback to HTML5 Audio element if WebAudio decode/autoplay is restricted
        try {
          const audio = new Audio(`data:${mimeType || 'audio/wav'};base64,${base64Audio}`);
          htmlAudioRef.current = audio;
          setStatus('speaking');
          const pulse = () => {
            outputLevelRef.current = 0.35 + Math.random() * 0.25;
            outputMeterRafRef.current = window.requestAnimationFrame(pulse);
          };
          outputMeterRafRef.current = window.requestAnimationFrame(pulse);
          audio.onended = () => {
            stopOutputMeter();
            setStatus('idle');
          };
          audio.onerror = () => {
            stopOutputMeter();
            setStatus('idle');
          };
          await audio.play();
        } catch {
          stopOutputMeter();
          setStatus('idle');
        }
      }
    },
    [ensureOutputContext, stopAllPlayback, stopOutputMeter]
  );

  const runHttpVoiceTurn = useCallback(
    async (payload: { audioBase64?: string; mimeType?: string; text?: string }) => {
      abortedRef.current = false;
      setError(null);
      setStatus('thinking');
      if (payload.text) {
        setLiveUserCaption(payload.text);
      }

      try {
        const res = await fetch('/api/voice-turn', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...payload,
            language: configRef.current.language,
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
          error?: string;
        };

        if (!res.ok) {
          throw new Error(data.error || `Voice tutor returned status ${res.status}`);
        }

        if (abortedRef.current) return;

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

        await playWavReply(data.audioBase64 ?? null, data.audioMimeType || 'audio/wav', reply);
      } catch (err) {
        if (abortedRef.current) return;
        const msg =
          err instanceof Error ? err.message : 'Could not complete voice reply. Tap to retry.';
        setError(msg);
        setStatus('error');
      }
    },
    [appendTranscript, playWavReply]
  );

  const stopRecorderAndSend = useCallback(() => {
    stopInputMeter();
    const rec = mediaRecorderRef.current;
    if (rec && rec.state === 'recording') {
      try {
        rec.stop();
      } catch {
        // Ignore
      }
    }
  }, [stopInputMeter]);

  const startVoiceTurnRecording = useCallback(
    async (stream: MediaStream, autoStopOnSilence: boolean) => {
      stopAllPlayback();
      stopInputMeter();
      setError(null);
      setEngineMode('voice-turn');
      engineModeRef.current = 'voice-turn';

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!inputCtxRef.current || inputCtxRef.current.state === 'closed') {
          inputCtxRef.current = new AudioCtx();
        }
        const ctx = inputCtxRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }

        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        source.connect(analyser);
        sourceNodeRef.current = source;
        analyserRef.current = analyser;

        const mimeType = pickSupportedRecorderMime();
        const recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);

        recordedChunksRef.current = [];
        hasSpokenRef.current = false;
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            recordedChunksRef.current.push(ev.data);
          }
        };

        recorder.onstop = async () => {
          stopInputMeter();
          const chunks = recordedChunksRef.current;
          recordedChunksRef.current = [];
          mediaRecorderRef.current = null;

          if (abortedRef.current || chunks.length === 0) {
            setStatus('idle');
            return;
          }

          const finalMime = recorder.mimeType || mimeType || 'audio/webm';
          const blob = new Blob(chunks, { type: finalMime });
          if (blob.size < 900) {
            setStatus('idle');
            setError('Speak a little longer so Bhasha Setu can hear your question clearly.');
            return;
          }

          try {
            const audioBase64 = await blobToBase64(blob);
            await runHttpVoiceTurn({ audioBase64, mimeType: finalMime });
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Could not process audio.');
            setStatus('error');
          }
        };

        recorder.start(180);
        setStatus('listening');

        // Animate orb with live microphone level + optional gentle silence detection
        const buf = new Uint8Array(analyser.fftSize);
        const startedAt = Date.now();
        const monitor = () => {
          if (!analyserRef.current || mediaRecorderRef.current?.state !== 'recording') return;
          analyserRef.current.getByteTimeDomainData(buf);
          let sum = 0;
          for (let i = 0; i < buf.length; i++) {
            const v = (buf[i] - 128) / 128;
            sum += v * v;
          }
          const rms = Math.min(1, Math.sqrt(sum / buf.length) * 4.2);
          inputLevelRef.current = inputLevelRef.current * 0.45 + rms * 0.55;

          if (autoStopOnSilence) {
            if (rms > 0.085) {
              hasSpokenRef.current = true;
              if (silenceTimerRef.current) {
                window.clearTimeout(silenceTimerRef.current);
                silenceTimerRef.current = null;
              }
            } else if (
              hasSpokenRef.current &&
              Date.now() - startedAt > 1200 &&
              !silenceTimerRef.current
            ) {
              silenceTimerRef.current = window.setTimeout(() => {
                stopRecorderAndSend();
              }, 1700);
            }
          }

          meterRafRef.current = window.requestAnimationFrame(monitor);
        };
        meterRafRef.current = window.requestAnimationFrame(monitor);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : 'Could not start audio recording on this device.'
        );
        setStatus('error');
      }
    },
    [runHttpVoiceTurn, stopAllPlayback, stopInputMeter, stopRecorderAndSend]
  );

  const schedulePcmPlayback = useCallback(
    (base64Audio: string) => {
      const ctx = ensureOutputContext();
      const float32 = base64Pcm24kToFloat32(base64Audio);
      if (float32.length === 0) return;

      const rms = computeRms(float32);
      outputLevelRef.current = Math.max(outputLevelRef.current * 0.45, rms);

      const buffer = ctx.createBuffer(1, float32.length, 24000);
      buffer.getChannelData(0).set(float32);

      const source = ctx.createBufferSource();
      source.buffer = buffer;
      source.connect(ctx.destination);

      const now = ctx.currentTime;
      const startTime = Math.max(now + 0.015, nextStartTimeRef.current);
      nextStartTimeRef.current = startTime + buffer.duration;

      activeSourcesRef.current.add(source);
      setStatus('speaking');

      source.onended = () => {
        activeSourcesRef.current.delete(source);
        if (activeSourcesRef.current.size === 0) {
          outputLevelRef.current = 0;
          if (sessionReadyRef.current) {
            setStatus(isMutedRef.current ? 'muted' : 'listening');
          }
        }
      };

      source.start(startTime);
    },
    [ensureOutputContext]
  );

  const disconnect = useCallback(() => {
    abortedRef.current = true;
    sessionReadyRef.current = false;

    if (wsTimeoutRef.current) {
      window.clearTimeout(wsTimeoutRef.current);
      wsTimeoutRef.current = null;
    }

    stopInputMeter();
    stopAllPlayback();

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore
      }
    }
    mediaRecorderRef.current = null;
    recordedChunksRef.current = [];

    if (wsRef.current) {
      try {
        if (wsRef.current.readyState === WebSocket.OPEN) {
          wsRef.current.send(JSON.stringify({ type: 'end' }));
        }
        wsRef.current.close();
      } catch {
        // Ignore
      }
      wsRef.current = null;
    }

    if (processorRef.current) {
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

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }

    if (inputCtxRef.current && inputCtxRef.current.state !== 'closed') {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }

    inputLevelRef.current = 0;
    outputLevelRef.current = 0;
    setStatus('idle');
  }, [stopAllPlayback, stopInputMeter]);

  const ensureMicStream = useCallback(async (): Promise<MediaStream> => {
    if (streamRef.current && streamRef.current.active) {
      return streamRef.current;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error(
        'Microphone capture is unavailable in this browser. You can still type in "Ask Bhasha Setu" below to hear Gemini reply aloud.'
      );
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });
    streamRef.current = stream;
    return stream;
  }, []);

  /**
   * Starts a voice session:
   * - Synchronously unlocks Output AudioContext on user tap (fixes iOS/Android Safari/Chrome hangs).
   * - Attempts Gemini Live WebSocket with a strict 3.5s handshake timeout if `preferLiveStream` is true.
   * - Automatically and seamlessly falls back to HTTP Gemini Voice-Turn (Transcribe + Hydrogen + 24kHz TTS WAV)
   *   so the user is NEVER stuck on "Connecting...".
   */
  const startVoiceInteraction = useCallback(
    async (
      opts: VoiceSessionConfig & {
        preferLiveStream?: boolean;
        autoStopOnSilence?: boolean;
      }
    ) => {
      configRef.current = {
        language: opts.language,
        voiceName: opts.voiceName,
        grade: opts.grade,
        role: opts.role,
      };
      abortedRef.current = false;
      setError(null);

      // Unlock playback AudioContext synchronously within the tap gesture
      ensureOutputContext();

      // If currently recording in voice-turn mode, tapping again immediately sends the speech!
      if (
        engineModeRef.current === 'voice-turn' &&
        mediaRecorderRef.current?.state === 'recording'
      ) {
        stopRecorderAndSend();
        return;
      }

      // If currently speaking, tapping interrupts playback and listens immediately
      if (status === 'speaking') {
        stopAllPlayback();
      }

      try {
        const stream = await ensureMicStream();

        // Fast, zero-hang path when Tap-to-Speak mode is preferred
        if (opts.preferLiveStream === false) {
          await startVoiceTurnRecording(stream, opts.autoStopOnSilence ?? true);
          return;
        }

        // Otherwise try real-time Gemini Live WebSocket with a strict 3.5s timeout fallback
        setStatus('connecting');
        const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${wsProto}//${window.location.host}/api/live-voice`);
        wsRef.current = ws;

        let settled = false;
        const fallbackToVoiceTurn = () => {
          if (settled || abortedRef.current) return;
          settled = true;
          if (wsTimeoutRef.current) {
            window.clearTimeout(wsTimeoutRef.current);
            wsTimeoutRef.current = null;
          }
          try {
            ws.close();
          } catch {
            // Ignore
          }
          wsRef.current = null;
          sessionReadyRef.current = false;
          startVoiceTurnRecording(stream, opts.autoStopOnSilence ?? true);
        };

        wsTimeoutRef.current = window.setTimeout(fallbackToVoiceTurn, 3500);

        ws.onopen = () => {
          if (settled || abortedRef.current) return;
          ws.send(
            JSON.stringify({
              type: 'start',
              language: opts.language,
              voiceName: opts.voiceName,
              grade: opts.grade,
              role: opts.role,
            })
          );
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data as string) as {
              type: string;
              audio?: string;
              text?: string;
              error?: string;
            };

            if (msg.type === 'ready') {
              if (wsTimeoutRef.current) {
                window.clearTimeout(wsTimeoutRef.current);
                wsTimeoutRef.current = null;
              }
              settled = true;
              sessionReadyRef.current = true;
              engineModeRef.current = 'live-ws';
              setEngineMode('live-ws');
              setStatus(isMutedRef.current ? 'muted' : 'listening');

              // Attach 16kHz PCM mic streamer using native AudioContext rate (never forcing sampleRate!)
              try {
                const AudioCtx =
                  window.AudioContext ||
                  (window as unknown as { webkitAudioContext: typeof AudioContext })
                    .webkitAudioContext;
                const inputCtx = new AudioCtx();
                inputCtxRef.current = inputCtx;
                if (inputCtx.state === 'suspended') {
                  inputCtx.resume().catch(() => {});
                }
                const source = inputCtx.createMediaStreamSource(stream);
                const processor = inputCtx.createScriptProcessor(4096, 1, 1);
                const silentGain = inputCtx.createGain();
                silentGain.gain.value = 0;

                sourceNodeRef.current = source;
                processorRef.current = processor;

                source.connect(processor);
                processor.connect(silentGain);
                silentGain.connect(inputCtx.destination);

                processor.onaudioprocess = (audioEvent) => {
                  const channelData = audioEvent.inputBuffer.getChannelData(0);
                  if (isMutedRef.current) {
                    inputLevelRef.current *= 0.7;
                    return;
                  }
                  const rms = computeRms(channelData);
                  inputLevelRef.current = inputLevelRef.current * 0.5 + rms * 0.5;
                  if (
                    sessionReadyRef.current &&
                    wsRef.current &&
                    wsRef.current.readyState === WebSocket.OPEN
                  ) {
                    const pcm16k = downsampleTo16k(channelData, inputCtx.sampleRate);
                    const base64 = float32ToPcm16Base64(pcm16k);
                    wsRef.current.send(JSON.stringify({ type: 'audio', audio: base64 }));
                  }
                };
              } catch {
                fallbackToVoiceTurn();
              }
              return;
            }

            if (msg.type === 'audio' && msg.audio) {
              schedulePcmPlayback(msg.audio);
              return;
            }

            if (msg.type === 'inputTranscript' && msg.text) {
              if (currentAiTurnRef.current.trim()) flushTranscriptTurn('assistant');
              currentUserTurnRef.current += msg.text;
              setLiveUserCaption(currentUserTurnRef.current.trim());
              return;
            }

            if (msg.type === 'outputTranscript' && msg.text) {
              if (currentUserTurnRef.current.trim()) flushTranscriptTurn('user');
              currentAiTurnRef.current += msg.text;
              setLiveAiCaption(currentAiTurnRef.current.trim());
              return;
            }

            if (msg.type === 'interrupted') {
              stopAllPlayback();
              flushTranscriptTurn('assistant');
              setLiveAiCaption('');
              if (sessionReadyRef.current) {
                setStatus(isMutedRef.current ? 'muted' : 'listening');
              }
              return;
            }

            if (msg.type === 'turnComplete') {
              flushTranscriptTurn('user');
              flushTranscriptTurn('assistant');
              return;
            }

            if (msg.type === 'error') {
              if (!settled) {
                fallbackToVoiceTurn();
              } else {
                setError(msg.error || 'Voice stream interrupted. Tap the orb to continue.');
                setStatus('error');
              }
              return;
            }

            if (msg.type === 'closed') {
              sessionReadyRef.current = false;
              if (!settled) {
                fallbackToVoiceTurn();
              } else {
                setStatus('idle');
              }
            }
          } catch {
            // Ignore malformed WS frames
          }
        };

        ws.onerror = () => {
          fallbackToVoiceTurn();
        };

        ws.onclose = () => {
          if (!settled) {
            fallbackToVoiceTurn();
          } else {
            sessionReadyRef.current = false;
          }
        };
      } catch (err) {
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Microphone permission was denied. Allow mic access, or type a question below to hear Gemini speak.'
            : err instanceof Error
              ? err.message
              : 'Could not access microphone.';
        setError(msg);
        setStatus('error');
      }
    },
    [
      ensureMicStream,
      ensureOutputContext,
      flushTranscriptTurn,
      schedulePcmPlayback,
      startVoiceTurnRecording,
      status,
      stopAllPlayback,
      stopRecorderAndSend,
    ]
  );

  const toggleMute = useCallback(() => {
    if (engineModeRef.current === 'voice-turn') {
      if (mediaRecorderRef.current?.state === 'recording') {
        stopRecorderAndSend();
      }
      return;
    }
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      if (sessionReadyRef.current && activeSourcesRef.current.size === 0) {
        setStatus(next ? 'muted' : 'listening');
      }
      return next;
    });
  }, [stopRecorderAndSend]);

  const setMutedExplicit = useCallback((muted: boolean) => {
    isMutedRef.current = muted;
    setIsMuted(muted);
    if (sessionReadyRef.current && activeSourcesRef.current.size === 0) {
      setStatus(muted ? 'muted' : 'listening');
    }
  }, []);

  /**
   * Works immediately even without mic permission or active WebSocket:
   * - If Gemini Live WS is open & ready, sends directly over WS.
   * - Otherwise calls POST /api/voice-turn and speaks the 24kHz Gemini WAV answer aloud!
   */
  const sendTextPrompt = useCallback(
    async (text: string, opts: VoiceSessionConfig) => {
      const clean = text.trim();
      if (!clean) return;
      configRef.current = opts;
      ensureOutputContext();

      if (
        engineModeRef.current === 'live-ws' &&
        wsRef.current &&
        wsRef.current.readyState === WebSocket.OPEN &&
        sessionReadyRef.current
      ) {
        stopAllPlayback();
        appendTranscript('user', clean);
        setLiveUserCaption(clean);
        wsRef.current.send(JSON.stringify({ type: 'text', text: clean }));
        return;
      }

      await runHttpVoiceTurn({ text: clean });
    },
    [appendTranscript, ensureOutputContext, runHttpVoiceTurn, stopAllPlayback]
  );

  const updateSessionContext = useCallback((opts: VoiceSessionConfig) => {
    configRef.current = opts;
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN && sessionReadyRef.current) {
      wsRef.current.send(
        JSON.stringify({
          type: 'context',
          language: opts.language,
          grade: opts.grade,
          role: opts.role,
        })
      );
    }
  }, []);

  const clearTranscripts = useCallback(() => {
    setTranscripts([]);
    setLiveUserCaption('');
    setLiveAiCaption('');
  }, []);

  useEffect(() => {
    return () => {
      disconnect();
    };
  }, [disconnect]);

  return {
    status,
    engineMode,
    error,
    isMuted,
    liveUserCaption,
    liveAiCaption,
    transcripts,
    inputLevelRef,
    outputLevelRef,
    startVoiceInteraction,
    stopRecorderAndSend,
    disconnect,
    toggleMute,
    setMutedExplicit,
    sendTextPrompt,
    updateSessionContext,
    clearTranscripts,
  };
}
