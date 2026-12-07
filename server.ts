import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  askBhashaTutor,
  generateEducationalContent,
  translateClassroomTurn,
} from './server/gemini.ts';
import {
  getUserFromBearer,
  loginUser,
  signupUser,
  updateAuthenticatedUser,
} from './server/auth.ts';
import { attachLiveVoiceServer } from './server/live.ts';
import { handleVoiceTurn } from './server/voiceTurn.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '10mb' }));

  // Health & capability status (never exposes secrets)
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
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

  // Zero-fail HTTP Voice-to-Voice Turn endpoint (Gemini Transcribe + Hydrogen + TTS WAV)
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
      const message = err instanceof Error ? err.message : 'Voice turn failed.';
      console.error('[/api/voice-turn] Error:', message);
      return res.status(500).json({ error: message });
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
      const message = err instanceof Error ? err.message : 'Translation failed.';
      console.error('[/api/translate] Error:', message);
      return res.status(500).json({
        error: message.includes('GEMINI_API_KEY')
          ? 'Gemini API service is not configured on the server. Please check Settings > Secrets.'
          : `Could not complete translation: ${message}`,
      });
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
      const message = err instanceof Error ? err.message : 'AI Tutor request failed.';
      console.error('[/api/tutor] Error:', message);
      return res.status(500).json({
        error: message.includes('GEMINI_API_KEY')
          ? 'Gemini API service is not configured on the server. Please check Settings > Secrets.'
          : `AI Tutor could not answer right now: ${message}`,
      });
    }
  });

  // Educational Content Generator endpoint
  app.post('/api/generate-content', async (req, res) => {
    try {
      const { contentType, subject, grade, topic, teachingLanguage, studentLanguage } = req.body ?? {};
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
      const message = err instanceof Error ? err.message : 'Content generation failed.';
      console.error('[/api/generate-content] Error:', message);
      return res.status(500).json({
        error: message.includes('GEMINI_API_KEY')
          ? 'Gemini API service is not configured on the server. Please check Settings > Secrets.'
          : `Could not generate content: ${message}`,
      });
    }
  });

  // Serve Vite in dev or static dist in production
  const isProd = process.env.NODE_ENV === 'production';
  const distPath = path.resolve(__dirname, 'dist');

  if (!isProd || !fs.existsSync(distPath)) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);
  attachLiveVoiceServer(server);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Bhasha Setu server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
