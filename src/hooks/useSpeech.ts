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
 * from low-resource tribal languages (Ho, Mundari, Santhali, Bodo).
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

/** Detects BCP-47 locale from Unicode script first, then language name. */
export function detectScriptLocale(text: string, fallbackLang?: string): string {
  if (/[\u0980-\u09FF]/.test(text)) {
    return fallbackLang === 'Assamese' ? 'as-IN' : 'bn-IN';
  }
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta-IN';
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te-IN';
  if (/[\u0A80-\u0AFF]/.test(text)) return 'gu-IN';
  if (/[\u0C80-\u0CFF]/.test(text)) return 'kn-IN';
  if (/[\u0D00-\u0D7F]/.test(text)) return 'ml-IN';
  if (/[\u0A00-\u0A7F]/.test(text)) return 'pa-IN';
  if (/[\u0B00-\u0B7F]/.test(text)) return 'or-IN';
  if (/[\u0600-\u06FF]/.test(text)) return 'ur-IN';
  if (/[\u0900-\u097F]/.test(text)) {
    return fallbackLang === 'Marathi'
      ? 'mr-IN'
      : fallbackLang === 'Nepali'
        ? 'ne-NP'
        : 'hi-IN';
  }
  if (fallbackLang) {
    const meta = getLanguageMeta(fallbackLang as LanguageName);
    if (meta?.speechLocale) return meta.speechLocale;
  }
  return 'en-IN';
}

function isPlainEnglishText(text: string): boolean {
  const letters = text.match(/\p{L}/gu);
  if (!letters || letters.length === 0) return false;
  const latinCount = letters.filter((ch) => /[A-Za-z]/.test(ch)).length;
  return latinCount / letters.length >= 0.85;
}

function scoreVoiceQuality(voice: SpeechSynthesisVoice, target: string, base: string): number {
  const lang = voice.lang.toLowerCase();
  const name = voice.name.toLowerCase();
  let score = 0;

  if (lang === target) score += 100;
  else if (lang.startsWith(`${base}-`)) score += 80;
  else if (lang === base) score += 70;
  else if (base === 'en' && lang.startsWith('en-')) score += 45;
  else if (lang.startsWith('hi-')) score += 20;
  else return -1;

  // Strongly prefer natural neural voices over robotic legacy SAPI5 desktop voices!
  if (name.includes('natural')) score += 60;
  if (name.includes('neural')) score += 55;
  if (name.includes('online')) score += 40;
  if (name.includes('google')) score += 45;
  if (name.includes('wavenet') || name.includes('premium') || name.includes('enhanced')) score += 35;
  if (name.includes('microsoft') && !name.includes('natural') && !name.includes('online')) {
    score -= 25;
  }
  if (name.includes('desktop') || name.includes('espeak')) score -= 30;
  return score;
}

/** Picks the highest-quality natural/neural browser voice for the given locale. */
export function pickBestIndianVoice(locale: string): SpeechSynthesisVoice | undefined {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return undefined;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return undefined;
  const target = locale.toLowerCase();
  const base = target.split('-')[0];

  let best: SpeechSynthesisVoice | undefined;
  let bestScore = -1;
  for (const v of voices) {
    const s = scoreVoiceQuality(v, target, base);
    if (s > bestScore) {
      bestScore = s;
      best = v;
    }
  }
  return best;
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

  const hasBrowserTTS = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const hasTTS =
    hasBrowserTTS || (typeof window !== 'undefined' && typeof Audio !== 'undefined');

  useEffect(() => {
    return () => {
      recognitionRef.current?.stop();
      audioRef.current?.pause();
      audioRef.current = null;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const stopSpeaking = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.src = '';
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const speakWithBrowser = useCallback(
    (text: string, locale: string) => {
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setIsSpeaking(false);
        return false;
      }
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = locale;
      utter.rate = Math.max(0.7, Math.min(1.25, speechRate));
      const voice = pickBestIndianVoice(locale);
      if (voice) {
        utter.voice = voice;
      }
      utter.onend = () => setIsSpeaking(false);
      utter.onerror = () => setIsSpeaking(false);
      setIsSpeaking(true);
      window.speechSynthesis.speak(utter);
      return true;
    },
    [speechRate]
  );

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

  /**
   * Hybrid zero-fail TTS:
   * - For ALL Indian scripts (Hindi, Tamil, Bengali, Telugu, Marathi, etc.) or offline mode:
   *   speaks instantaneously via browser SpeechSynthesis with exact Indic locale matching (0ms latency!).
   * - For short English text online: uses Groq Orpheus WAV with seamless browser fallback.
   */
  const speakText = useCallback(
    (text: string, lang: LanguageName | string) => {
      setSpeechError(null);
      const clean = text.trim();
      if (!clean) return false;
      stopSpeaking();

      const locale = detectScriptLocale(clean, lang);

      // Indian scripts & offline playback -> instant 0ms native browser voice
      if (!isPlainEnglishText(clean) || !navigator.onLine || clean.length > 210) {
        if (hasBrowserTTS) {
          return speakWithBrowser(clean, locale);
        }
        setSpeechError('Speech playback is unavailable on this device.');
        return false;
      }

      // Short English online -> Groq Orpheus studio voice with instant fallback
      const audio = new Audio();
      audioRef.current = audio;
      audio.onended = () => setIsSpeaking(false);
      audio.onerror = () => {
        if (audioRef.current !== audio) return;
        speakWithBrowser(clean, locale);
      };

      setIsSpeaking(true);
      requestSpeechAudio({ text: clean, voiceName: 'autumn', speed: speechRate })
        .then(({ audioBase64, mimeType, speechLocale, ttsUnavailable }) => {
          if (audioRef.current !== audio) return;
          if (!audioBase64 || ttsUnavailable) {
            audioRef.current = null;
            speakWithBrowser(clean, speechLocale || locale);
            return;
          }
          audio.src = `data:${mimeType};base64,${audioBase64}`;
          return audio.play();
        })
        .catch(() => {
          if (audioRef.current !== audio) return;
          audioRef.current = null;
          speakWithBrowser(clean, locale);
        });
      return true;
    },
    [hasBrowserTTS, speakWithBrowser, speechRate, stopSpeaking]
  );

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
