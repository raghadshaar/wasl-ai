import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { readDb } from './data.js';
import { geminiModel, isGeminiConfigured, pingGemini } from './ai/gemini.js';

const app = express();
app.use(cors());
app.use(express.json());

// Skeleton health check — confirms the server runs and the data module can read db.json.
app.get('/api/health', (_req, res) => {
  const db = readDb();
  res.json({
    ok: true,
    lesson: db.lesson.title,
    concepts: db.concepts.length,
    students: db.students.length,
  });
});

// AI health: live structured-JSON probe. Returns source "gemini" or "local-rules" (fallback).
app.get('/api/health/ai', async (_req, res) => {
  if (!isGeminiConfigured()) {
    return res.json({ ok: false, source: 'local-rules', model: geminiModel(), error: 'GEMINI_API_KEY not set' });
  }
  const { result, meta } = await pingGemini();
  res.json({
    ok: !!result,
    source: result ? 'gemini' : 'local-rules',
    model: meta?.model,
    latencyMs: meta?.latencyMs,
    status: meta?.status,
    error: meta?.error,
  });
});

const PORT = Number(process.env.PORT) || 3001;
app.listen(PORT, () => {
  console.log(`Wasl server listening on http://localhost:${PORT}`);
});
