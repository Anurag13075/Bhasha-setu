import express from 'express';
import {
  getUserFromBearer,
  loginUser,
  signupUser,
  updateAuthenticatedUser,
} from './auth.ts';
import { getGeminiApiKey } from './env.ts';
import {
  askBhashaTutor,
  generateEducationalContent,
  translateClassroomTurn,
} from './gemini.ts';
import { handleVoiceTurn } from './voiceTurn.ts';

function formatGeminiError(err: unknown, fallbackPrefix: string): string {
  const message = err instanceof Error ? err.message : fallbackPrefix;
  if (message.includes('GEMINI_API_KEY')) {
    return 'Gemini API key is missing on the server. Add GEMINI_API_KEY in your environment variables and redeploy.';
  }
  if (message.includes('API_KEY_INVALID') || message.includes('403') || message.includes('PERMISSION_DENIED')) {
    return 'The configured Gemini API key was rejected by Google AI. Please verify GEMINI_API_KEY in your deployment environment variables.';
  }
  if (message.includes('429') || message.includes('RESOURCE_EXHAUSTED')) {
    return 'Gemini API rate limit or quota was reached. Please wait a moment and try again.';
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
      geminiConfigured: Boolean(getGeminiApiKey()),
      runtime: process.env.VERCEL ? 'vercel-serverless' : 'node-server',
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
        mimeType: typeof mimeType === 'string' ? mimeType : 'audio/webm',
        text: typeof text === 'string' ? text.trim().slice(0, 1000) : undefined,
        language: String(language || 'Auto (Any Indian Language)'),
        voiceName: String(voiceName || 'Zephyr'),
        grade: String(grade || 'Class 3'),
        role: String(role || 'student'),
        history: Array.isArray(history) ? history.slice(-6) : [],
      });
      return res.json(result);
    } catch (err: unknown) {
      const formatted = formatGeminiError(err, 'Voice tutor could not respond');
      console.error('[/api/voice-turn] Error:', formatted);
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
      const formatted = formatGeminiError(err, 'Could not complete translation');
      console.error('[/api/translate] Error:', formatted);
      return res.status(500).json({ error: formatted });
    }
  });

  // Gemini AI Teaching Assistant endpoint
  app.post('/api/tutor', async (req, res) => {
    try {
      const { question, history, studentLanguage, grade } = req.body ?? {};
      if (!question || typeof question !== 'string' || !question.trim()) {
        return res.status(400).json({ error: 'Please ask a question for the AI Tutor.' });
      }
      const result = await askBhashaTutor({
        question: question.trim().slice(0, 1000),
        history: Array.isArray(history) ? history.slice(-6) : [],
        studentLanguage: String(studentLanguage || 'Ho'),
        grade: String(grade || 'Class 3'),
      });
      return res.json(result);
    } catch (err: unknown) {
      const formatted = formatGeminiError(err, 'AI Tutor could not answer right now');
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
        return res.status(400).json({ error: 'Please enter a topic to generate educational content.' });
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
      const formatted = formatGeminiError(err, 'Could not generate content');
      console.error('[/api/generate-content] Error:', formatted);
      return res.status(500).json({ error: formatted });
    }
  });

  return app;
}
