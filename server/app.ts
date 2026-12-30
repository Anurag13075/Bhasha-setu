import express from 'express';
import {
  getUserFromBearer,
  loginUser,
  signupUser,
  updateAuthenticatedUser,
} from './auth.ts';
import { getGroqApiKey } from './env.ts';
import {
  askBhashaTutor,
  generateConceptPrism,
  generateEducationalContent,
  generateVisualLesson,
  translateClassroomTurn,
} from './groq.ts';
import { PRIMARY_MODELS } from './groqClient.ts';
import { handleVoiceTurn, synthesizeSpeech } from './voiceTurn.ts';

function formatGroqError(err: unknown, fallbackPrefix: string): string {
  const message = err instanceof Error ? err.message : fallbackPrefix;
  if (message.includes('GROQ_API_KEY')) {
    return 'Groq API key is missing on the server. In Vercel → Settings → Environment Variables, add GROQ_API_KEY for Production and redeploy.';
  }
  if (
    message.includes('401') ||
    message.includes('403') ||
    message.toLowerCase().includes('invalid_api_key') ||
    message.toLowerCase().includes('invalid api key')
  ) {
    return 'The configured Groq API key was rejected. Verify your gsk_... key in GROQ_API_KEY and redeploy.';
  }
  if (message.includes('429') || message.toLowerCase().includes('rate_limit')) {
    return 'Groq API rate limit reached. Please wait a second and try again.';
  }
  return `${fallbackPrefix}: ${message}`;
}

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: '10mb' }));

  // Health & capability status (never exposes secrets)
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      groqConfigured: Boolean(getGroqApiKey()),
      runtime: process.env.VERCEL ? 'vercel-serverless' : 'node-server',
      models: PRIMARY_MODELS,
      supportedLanguages: 32,
      timestamp: new Date().toISOString(),
    });
  });

  // Simple Email & Password Authentication endpoints (server-side scrypt hashing + Bearer token)
  app.post('/api/auth/signup', (req, res) => {
    try {
      const result = signupUser(req.body ?? {});
      return res.status(201).json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not create account.';
      return res.status(400).json({ error: message });
    }
  });

  app.post('/api/auth/login', (req, res) => {
    try {
      const result = loginUser(req.body ?? {});
      return res.json(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Invalid email or password.';
      return res.status(401).json({ error: message });
    }
  });

  app.get('/api/auth/me', (req, res) => {
    const user = getUserFromBearer(req.headers.authorization);
    if (!user) {
      return res.status(401).json({ error: 'Not signed in.' });
    }
    return res.json({ user });
  });

  app.patch('/api/auth/profile', (req, res) => {
    try {
      const user = updateAuthenticatedUser(req.headers.authorization, req.body ?? {});
      return res.json({ user });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Could not update profile.';
      return res.status(401).json({ error: message });
    }
  });

  // Zero-fail HTTP Voice-to-Voice Turn endpoint (works on both Node and Vercel Serverless)
  app.post('/api/voice-turn', async (req, res) => {
    try {
      const { audioBase64, mimeType, text, language, voiceName, grade, role, history } =
        req.body ?? {};
      if (!audioBase64 && (!text || typeof text !== 'string' || !text.trim())) {
        return res.status(400).json({ error: 'Please provide voice audio or text.' });
      }
      const result = await handleVoiceTurn({
        audioBase64: typeof audioBase64 === 'string' ? audioBase64 : undefined,
        mimeType: typeof mimeType === 'string' ? mimeType : 'audio/wav',
        text: typeof text === 'string' ? text.trim().slice(0, 1000) : undefined,
        language: String(language || 'Auto (Any Language)'),
        activeLanguage:
          typeof req.body?.activeLanguage === 'string' ? req.body.activeLanguage : undefined,
        voiceName: String(voiceName || 'autumn'),
        grade: String(grade || 'All levels'),
        role: String(role || 'student'),
        history: Array.isArray(history) ? history.slice(-6) : [],
      });
      return res.json(result);
    } catch (err: unknown) {
      const formatted = formatGroqError(err, 'Voice tutor could not respond');
      console.error('[/api/voice-turn] Error:', formatted);
      return res.status(500).json({ error: formatted });
    }
  });

  // Hybrid Speech endpoint: Orpheus WAV for English, graceful fallback flag for Indic scripts
  app.post('/api/speech', async (req, res) => {
    try {
      const { text, voiceName, speed } = req.body ?? {};
      if (!text || typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'Please provide text to speak.' });
      }
      const requestedSpeed = Number(speed);
      const result = await synthesizeSpeech(
        text.trim().slice(0, 3000),
        String(voiceName || 'autumn'),
        Number.isFinite(requestedSpeed) ? requestedSpeed : 1
      );
      return res.json(result);
    } catch (err: unknown) {
      const formatted = formatGroqError(err, 'Could not synthesize speech');
      console.error('[/api/speech] Error:', formatted);
      return res.status(500).json({ error: formatted });
    }
  });

  // Visual Lesson Studio — Playable Slides, Interactive Mind Map & Quiz Game
  app.post('/api/visual-lesson', async (req, res) => {
    try {
      const { topic, language, grade } = req.body ?? {};
      if (!topic || typeof topic !== 'string' || !topic.trim()) {
        return res.status(400).json({ error: 'Please enter any topic to build a visual lesson.' });
      }
      const result = await generateVisualLesson({
        topic: topic.trim().slice(0, 300),
        language: String(language || 'Auto (Any Language)'),
        grade: String(grade || 'Class 8'),
      });
      return res.json(result);
    } catch (err: unknown) {
      const formatted = formatGroqError(err, 'Could not build visual lesson');
      console.error('[/api/visual-lesson] Error:', formatted);
      return res.status(500).json({ error: formatted });
    }
  });

  // Concept Prism — 5-Lens Cultural & Pedagogical Transcreation Engine
  app.post('/api/concept-prism', async (req, res) => {
    try {
      const { input, targetLanguage, regionContext, grade } = req.body ?? {};
      if (!input || typeof input !== 'string' || !input.trim()) {
        return res
          .status(400)
          .json({ error: 'Please enter a concept, sentence, idiom, or question.' });
      }
      const result = await generateConceptPrism({
        input: input.trim().slice(0, 800),
        targetLanguage: String(targetLanguage || 'Auto (Any Indian Language)'),
        regionContext: String(regionContext || 'Auto (Best Indian Context)'),
        grade: String(grade || 'Class 8'),
      });
      return res.json(result);
    } catch (err: unknown) {
      const formatted = formatGroqError(err, 'Concept Prism could not transform this concept');
      console.error('[/api/concept-prism] Error:', formatted);
      return res.status(500).json({ error: formatted });
    }
  });

  // Live Classroom & Translation Studio endpoint
  app.post('/api/translate', async (req, res) => {
    try {
      const { text, sourceLang, targetLang, context } = req.body ?? {};
      if (!text || typeof text !== 'string' || !text.trim()) {
        return res.status(400).json({ error: 'Please provide text to translate.' });
      }
      if (!sourceLang || !targetLang) {
        return res.status(400).json({ error: 'Source and target languages are required.' });
      }
      const result = await translateClassroomTurn({
        text: text.trim().slice(0, 1500),
        sourceLang: String(sourceLang),
        targetLang: String(targetLang),
        context: context ? String(context).slice(0, 300) : undefined,
      });
      return res.json(result);
    } catch (err: unknown) {
      const formatted = formatGroqError(err, 'Could not complete translation');
      console.error('[/api/translate] Error:', formatted);
      return res.status(500).json({ error: formatted });
    }
  });

  // Groq AI Teaching Assistant endpoint
  app.post('/api/tutor', async (req, res) => {
    try {
      const { question, history, studentLanguage, grade } = req.body ?? {};
      if (!question || typeof question !== 'string' || !question.trim()) {
        return res.status(400).json({ error: 'Please ask a question for the AI Tutor.' });
      }
      const result = await askBhashaTutor({
        question: question.trim().slice(0, 1000),
        history: Array.isArray(history) ? history.slice(-6) : [],
        studentLanguage: String(studentLanguage || 'Auto (Any Indian Language)'),
        grade: String(grade || 'Class 3'),
      });
      return res.json(result);
    } catch (err: unknown) {
      const formatted = formatGroqError(err, 'AI Tutor could not answer right now');
      console.error('[/api/tutor] Error:', formatted);
      return res.status(500).json({ error: formatted });
    }
  });

  // Educational Content Generator endpoint
  app.post('/api/generate-content', async (req, res) => {
    try {
      const { contentType, subject, grade, topic, teachingLanguage, studentLanguage } =
        req.body ?? {};
      if (!topic || typeof topic !== 'string' || !topic.trim()) {
        return res
          .status(400)
          .json({ error: 'Please enter a topic to generate educational content.' });
      }
      const result = await generateEducationalContent({
        contentType: String(contentType || 'Bilingual Worksheet'),
        subject: String(subject || 'Science'),
        grade: String(grade || 'Class 3'),
        topic: topic.trim().slice(0, 300),
        teachingLanguage: String(teachingLanguage || 'Hindi'),
        studentLanguage: String(studentLanguage || 'Ho'),
      });
      return res.json(result);
    } catch (err: unknown) {
      const formatted = formatGroqError(err, 'Could not generate content');
      console.error('[/api/generate-content] Error:', formatted);
      return res.status(500).json({ error: formatted });
    }
  });

  return app;
}
