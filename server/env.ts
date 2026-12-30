/** Resolves the server-side Groq API key. */
export function getGroqApiKey(): string {
  return (process.env.GROQ_API_KEY || process.env.GROK_API_KEY || '').trim();
}

const LANGUAGE_TO_LOCALE: Record<string, string> = {
  English: 'en-IN',
  Hindi: 'hi-IN',
  Bengali: 'bn-IN',
  Tamil: 'ta-IN',
  Telugu: 'te-IN',
  Marathi: 'mr-IN',
  Gujarati: 'gu-IN',
  Kannada: 'kn-IN',
  Malayalam: 'ml-IN',
  Punjabi: 'pa-IN',
  Odia: 'or-IN',
  Assamese: 'as-IN',
  Urdu: 'ur-IN',
  Sanskrit: 'hi-IN',
  Maithili: 'hi-IN',
  Bhojpuri: 'hi-IN',
  Dogri: 'hi-IN',
  Konkani: 'mr-IN',
  Nepali: 'ne-NP',
  Kashmiri: 'ur-IN',
  Sindhi: 'ur-IN',
  Bodo: 'hi-IN',
  Manipuri: 'bn-IN',
  Nagpuri: 'hi-IN',
  Chhattisgarhi: 'hi-IN',
  Rajasthani: 'hi-IN',
  Haryanavi: 'hi-IN',
  Tulu: 'kn-IN',
  Hinglish: 'hi-IN',
  Ho: 'hi-IN',
  Mundari: 'hi-IN',
  Santhali: 'hi-IN',
};

/** Detects the best BCP-47 speech locale from Unicode script first, then language label. */
export function detectIndicSpeechLocale(text: string, preferredLanguage?: string): string {
  if (/[\u0980-\u09FF]/.test(text)) {
    return preferredLanguage === 'Assamese' ? 'as-IN' : 'bn-IN';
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
    return preferredLanguage === 'Marathi'
      ? 'mr-IN'
      : preferredLanguage === 'Nepali'
        ? 'ne-NP'
        : 'hi-IN';
  }
  if (preferredLanguage && LANGUAGE_TO_LOCALE[preferredLanguage]) {
    return LANGUAGE_TO_LOCALE[preferredLanguage];
  }
  return 'en-IN';
}

/** True if text is primarily plain ASCII/Latin suitable for English-only TTS. */
export function isMostlyEnglishLatin(text: string): boolean {
  const letters = text.match(/\p{L}/gu);
  if (!letters || letters.length === 0) return false;
  const latinCount = letters.filter((ch) => /[A-Za-z]/.test(ch)).length;
  return latinCount / letters.length >= 0.85;
}
