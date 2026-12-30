import { useCallback, useEffect, useRef, useState } from 'react';
import { getLanguageMeta } from '../data/i18n';
import { requestSpeechAudio } from '../services/api';
import type { LanguageName } from '../types';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

/**
 * Honestly distinguishes languages supported by browser Web Speech APIs
 * from low-resource Munda tribal languages (Ho, Mundari, Santhali).
 */
export function isLanguageSpeechSupported(lang: LanguageName): boolean {
  const meta = getLanguageMeta(lang);
  return Boolean(meta.speechLocale) && !meta.isTribalBridge;
}

export function getSpeechLocale(lang: LanguageName): string | null {
  const meta = getLanguageMeta(lang);
  if (meta.isTribalBridge) return null;
  return meta.speechLocale ?? null;
}

export function useBrowserSpeech(speechRate = 0.95) {
  const [isListening, setIsListening] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const hasSTT =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: SpeechRecognitionCtor }).SpeechRecognition ||
        (window as unknown as { webkitSpeechRecognition?: SpeechRecognitionCtor })
          .webkitSpeechRecognition
    );

  const hasTTS = typeof window !== 'undefined' && typeof Audio !== 'undefined';

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      audioRef.current?.pause();
      audioRef.current = null;
    };
  }, []);

  const startListening = useCallback(
    (
      lang: LanguageName,
      onTranscript: (finalText: string, interimText: string) => void
    ) => {
      setSpeechError(null);

      if (!isLanguageSpeechSupported(lang)) {
        setSpeechError(
          `Browser speech recognition does not support ${lang} audio yet. Type phonetically or open the Live Voice Tutor.`
        );
        return false;
      }

      if (!hasSTT) {
        setSpeechError(
          'Speech recognition is not available in this browser. Try Chrome or open Live Voice Tutor.'
        );
        return false;
      }

      try {
        const Ctor =
          (window as unknown as { SpeechRecognition?: SpeechRecognitionCtor }).SpeechRecognition ||
          (window as unknown as { webkitSpeechRecognition?: SpeechRecognitionCtor })
            .webkitSpeechRecognition;

        if (!Ctor) return false;

        recognitionRef.current?.stop();
        const recognition = new Ctor();
        recognition.lang = getSpeechLocale(lang) ?? 'hi-IN';
        recognition.continuous = false;
        recognition.interimResults = true;

        let accumulatedFinal = '';

        recognition.onresult = (event: SpeechRecognitionEventLike) => {
          let interim = '';
          for (let i = event.resultIndex; i < event.results.length; i++) {
            const segment = event.results[i][0]?.transcript ?? '';
            if (event.results[i].isFinal) {
              accumulatedFinal += (accumulatedFinal ? ' ' : '') + segment;
            } else {
              interim += segment;
            }
          }
          onTranscript(accumulatedFinal.trim(), interim.trim());
        };

        recognition.onerror = (event: { error: string }) => {
          setIsListening(false);
          if (event.error === 'not-allowed') {
            setSpeechError('Microphone permission was denied. Allow microphone access in browser settings.');
          } else if (event.error === 'no-speech') {
            setSpeechError('No speech detected. Speak clearly closer to the microphone and try again.');
          } else {
            setSpeechError(`Voice input paused (${event.error}). You can type or retry.`);
          }
        };

        recognition.onend = () => {
          setIsListening(false);
        };

        recognitionRef.current = recognition;
        setIsListening(true);
        recognition.start();
        return true;
      } catch {
        setIsListening(false);
        setSpeechError('Could not start microphone capture. You can type directly.');
        return false;
      }
    },
    [hasSTT]
  );

  const stopListening = useCallback(() => {
    recognitionRef.current?.stop();
    setIsListening(false);
  }, []);

  const speakText = useCallback(
    (text: string, _lang: LanguageName) => {
      setSpeechError(null);
      if (!hasTTS) {
        setSpeechError('Audio playback is not supported in this browser.');
        return false;
      }

      audioRef.current?.pause();
      const audio = new Audio();
      audioRef.current = audio;
      audio.onended = () => setIsSpeaking(false);
      audio.onerror = () => {
        setIsSpeaking(false);
        setSpeechError('Groq speech playback failed. Please try again.');
      };

      requestSpeechAudio({ text, speed: speechRate })
        .then(({ audioBase64, mimeType }) => {
          if (audioRef.current !== audio) return;
          audio.src = `data:${mimeType};base64,${audioBase64}`;
          return audio.play();
        })
        .catch((err: unknown) => {
          if (audioRef.current !== audio) return;
          setIsSpeaking(false);
          setSpeechError(err instanceof Error ? err.message : 'Could not generate Groq speech.');
        });
      setIsSpeaking(true);
      return true;
    },
    [hasTTS, speechRate]
  );

  const stopSpeaking = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    setIsSpeaking(false);
  }, []);

  return {
    hasSTT,
    hasTTS,
    isListening,
    isSpeaking,
    speechError,
    setSpeechError,
    startListening,
    stopListening,
    speakText,
    stopSpeaking,
  };
}
