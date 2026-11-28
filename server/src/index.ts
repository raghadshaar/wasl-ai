import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { readDb, resetDb, writeDb, type Db, type Session } from './data.js';
import { geminiModel, isGeminiConfigured, pingGemini } from './ai/gemini.js';
import { aiRecommend, aiSummarize, runtime } from './ai/agents.js';
import { handleMessage, startSession } from './engine/session.js';
import { applyMastery } from './engine/mastery.js';
import { registerFeatures } from './features.js';
import { registerTextbooks } from './textbooks.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '50kb' }));

// --- tiny per-session rate limit (protects the free Gemini quota) ---
const lastHit = new Map<string, number>();
function rateLimited(key: string, ms = 1200) {
  const t = Date.now();
  const prev = lastHit.get(key) ?? 0;
  lastHit.set(key, t);
  return t - prev < ms;
}

const studentView = (db: Db, id: string) => {
  const st = db.students.find((s) => s.id === id);
  return st ? { ...st, mastery: db.mastery[id] ?? {} } : null;
};

app.get('/api/health', (_req, res) => {
  const db = readDb();
  res.json({ ok: true, lesson: db.lesson.title, concepts: db.concepts.length, students: db.students.length });
});

app.get('/api/health/ai', async (_req, res) => {
  if (!runtime.aiEnabled) return res.json({ ok: false, source: 'local-rules', model: geminiModel(), error: 'disabled by demo toggle', enabled: false });
  if (!isGeminiConfigured()) return res.json({ ok: false, source: 'local-rules', model: geminiModel(), error: 'GEMINI_API_KEY not set', enabled: true });
  const { result, meta } = await pingGemini();
  res.json({ ok: !!result, source: result ? 'gemini' : 'local-rules', model: meta?.model, latencyMs: meta?.latencyMs, error: meta?.error, enabled: true });
});

// Demo toggle: turn Gemini off/on to prove the local-rules safety net.
app.get('/api/ai/status', (_req, res) => res.json({ enabled: runtime.aiEnabled, configured: isGeminiConfigured(), model: geminiModel() }));
app.post('/api/ai/toggle', (req, res) => {
  runtime.aiEnabled = typeof req.body?.enabled === 'boolean' ? req.body.enabled : !runtime.aiEnabled;
  res.json({ enabled: runtime.aiEnabled });
});

app.get('/api/lesson', (_req, res) => res.json(readDb().lesson));
app.put('/api/lesson', (req, res) => {
  const db = readDb();
  const { objectives, teacherStyle, title } = req.body ?? {};
  if (Array.isArray(objectives)) db.lesson.objectives = objectives.map(String).slice(0, 10);
  if (typeof teacherStyle === 'string') db.lesson.teacherStyle = teacherStyle.slice(0, 1000);
  if (typeof title === 'string' && title.trim()) db.lesson.title = title.slice(0, 100);
  writeDb(db);
  res.json(db.lesson);
});

app.get('/api/concepts', (_req, res) => res.json(readDb().concepts));

app.get('/api/students', (_req, res) => {
  const db = readDb();
  res.json(db.students.map((s) => ({ ...s, mastery: db.mastery[s.id] ?? {} })));
});

app.get('/api/students/:id', (req, res) => {
  const db = readDb();
  const st = studentView(db, req.params.id);
  if (!st) return res.status(404).json({ error: 'not found' });
  const sessions = db.sessions
    .filter((s) => s.studentId === st.id)
    .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
    .map(({ ctx, ...rest }) => rest);
  const activities = (db.activities ?? []).filter((a) => a.studentId === st.id).reverse();
  res.json({ student: st, mastery: st.mastery, sessions, activities });
});

const sessionOut = (db: Db, s: Session) => ({
  sessionId: s.id,
  messages: s.messages,
  mastery: db.mastery[s.studentId] ?? {},
  state: s.state,
  ended: !!s.endedAt,
});

app.post('/api/sessions', (req, res) => {
  const db = readDb();
  const studentId = String(req.body?.studentId ?? '');
  if (!db.students.some((s) => s.id === studentId)) return res.status(400).json({ error: 'unknown student' });
  // Resume an open session after reload instead of starting over.
  const open = db.sessions.find((s) => s.studentId === studentId && !s.endedAt && s.ctx);
  const s = open ?? startSession(db, studentId);
  writeDb(db);
  res.json({ ...sessionOut(db, s), resumed: !!open });
});

app.get('/api/sessions/:id', (req, res) => {
  const db = readDb();
  const s = db.sessions.find((x) => x.id === req.params.id);
  if (!s) return res.status(404).json({ error: 'not found' });
  res.json(sessionOut(db, s));
});

app.post('/api/sessions/:id/message', async (req, res) => {
  const text = String(req.body?.text ?? '').trim().slice(0, 1000);
  if (!text) return res.status(400).json({ error: 'empty' });
  if (rateLimited(req.params.id)) return res.status(429).json({ error: 'تمهّل قليلاً 🙂' });
  const db = readDb();
  const s = db.sessions.find((x) => x.id === req.params.id);
  if (!s || !s.ctx) return res.status(404).json({ error: 'not found' });
  if (s.endedAt) return res.status(400).json({ error: 'session ended' });
  const { messages, xray } = await handleMessage(db, s, text);
  writeDb(db);
  res.json({ messages, mastery: db.mastery[s.studentId] ?? {}, xray, state: s.state });
});

app.post('/api/sessions/:id/end', async (req, res) => {
  const db = readDb();
  const s = db.sessions.find((x) => x.id === req.params.id);
  if (!s) return res.status(404).json({ error: 'not found' });
  const cn = (id: string) => db.concepts.find((c) => c.id === id)?.nameAr ?? id;
  const correct = s.attempts.filter((a) => a.isCorrect).length;
  const events = {
    attempts: s.attempts.map(({ questionId, finalAnswer, isCorrect, evidenceAr }) => ({ questionId, finalAnswer, isCorrect, evidenceAr })),
    gaps: s.gaps.map((g) => ({ concept: cn(g.conceptId), evidence: g.evidenceAr, statusAfter: g.statusAfter })),
    mastery: Object.fromEntries(Object.entries(db.mastery[s.studentId] ?? {}).map(([k, v]) => [cn(k), v.score])),
  };
  const ai = await aiSummarize(events);
  const gapNames = [...new Set(s.gaps.map((g) => cn(g.conceptId)))];
  s.summaryAr =
    ai?.summaryAr ??
    `أجاب الطالب ${correct} إجابة صحيحة من ${s.attempts.length} محاولة. ` +
      (gapNames.length ? `ظهرت فجوة محتملة في: ${gapNames.join('، ')}، وتمت معالجتها بتمارين علاجية.` : 'لم تظهر فجوات واضحة.');
  s.recommendationsAr = ai?.recommendationsAr ?? (gapNames.length ? `مراجعة «${gapNames[0]}» في الحصة القادمة باستخدام أشرطة الكسور.` : 'تقديم مسائل كلامية لتعميق الفهم.');
  s.source = ai ? 'gemini' : 'local-rules';
  s.endedAt = new Date().toISOString();
  s.state = 'END';
  const fixed = s.gaps.filter((g) => g.statusAfter === 'green').map((g) => cn(g.conceptId));
  const toReview = s.gaps.filter((g) => g.statusAfter !== 'green').map((g) => cn(g.conceptId));
  const student = {
    learned: fixed.length ? `أتقنت اليوم: ${[...new Set(fixed)].join('، ')}` : 'تدرّبت على جمع الكسور وطرحها',
    practiced: `حللت ${correct} سؤالاً بشكل صحيح من ${s.attempts.length}`,
    toReview: toReview.length ? `راجع: ${[...new Set(toReview)].join('، ')}` : 'لا شيء الآن — عمل رائع!',
    nextStep: 'في الجلسة القادمة سنكمل من حيث توقفنا. معلمك سيطّلع على تقدّمك.',
  };
  writeDb(db);
  res.json({ summaryAr: s.summaryAr, gaps: s.gaps, recommendationsAr: s.recommendationsAr, source: s.source, student });
});

app.post('/api/sessions/:id/review', (req, res) => {
  const status = req.body?.status;
  if (status !== 'confirmed' && status !== 'rejected') return res.status(400).json({ error: 'bad status' });
  const db = readDb();
  const s = db.sessions.find((x) => x.id === req.params.id);
  if (!s) return res.status(404).json({ error: 'not found' });
  s.teacherStatus = status;
  writeDb(db);
  res.json({ ok: true, teacherStatus: status });
});

function classStats(db: Db) {
  return db.concepts.map((c) => {
    let weak = 0, developing = 0, mastered = 0, untested = 0;
    for (const st of db.students) {
      const m = db.mastery[st.id]?.[c.id];
      if (!m) untested++;
      else if (m.status === 'red') weak++;
      else if (m.status === 'yellow') developing++;
      else mastered++;
    }
    const tested = db.students.length - untested;
    return {
      conceptId: c.id,
      nameAr: c.nameAr,
      weak, developing, mastered, untested,
      pctWeak: tested ? Math.round((weak / tested) * 100) : 0,
      pctMastered: tested ? Math.round((mastered / tested) * 100) : 0,
    };
  });
}

app.get('/api/class/map', (_req, res) => res.json(classStats(readDb())));

let recCache: { key: string; ai: string[] } | null = null; // saves Gemini quota: recompute only when numbers change
app.get('/api/class/recommendations', async (_req, res) => {
  const db = readDb();
  const stats = classStats(db);
  const key = JSON.stringify(stats);
  const ai = recCache?.key === key ? recCache.ai : await aiRecommend({ classSize: db.students.length, concepts: stats.map(({ nameAr, weak, developing, mastered, untested }) => ({ nameAr, weak, developing, mastered, untested })), teacherStyle: db.lesson.teacherStyle });
  if (ai && recCache?.key !== key) recCache = { key, ai };
  const fallback = [...stats]
    .sort((a, b) => b.weak - a.weak)
    .filter((s) => s.weak > 0)
    .slice(0, 2)
    .map((s) => `${s.weak} طلاب يحتاجون دعماً في «${s.nameAr}». يُنصح بمراجعته في الحصة القادمة باستخدام أشرطة الكسور.`);
  res.json({ recommendations: ai ?? (fallback.length ? fallback : ['لا توجد فجوات بارزة في الصف حالياً.']), source: ai ? 'gemini' : 'local-rules' });
});

// Interactive activity result -> skill-linked attempt -> deterministic mastery update.
const ACTIVITIES: Record<string, { titleAr: string; skillId: string; checkpoint: { shadedOf: [number, number]; parts: number } }> = {
  'fraction-bars-equivalent': { titleAr: 'أشرطة الكسور: الكسور المتكافئة', skillId: 'F1', checkpoint: { shadedOf: [2, 3], parts: 6 } },
};
app.post('/api/activities/:id/result', (req, res) => {
  const act = ACTIVITIES[req.params.id];
  const { studentId, hintsUsed, completed, firstShaded } = req.body ?? {};
  if (!act) return res.status(404).json({ error: 'unknown activity' });
  const db = readDb();
  if (!db.students.some((s) => s.id === studentId)) return res.status(400).json({ error: 'unknown student' });
  const shaded = Number(firstShaded);
  if (!Number.isInteger(shaded) || shaded < 0 || shaded > act.checkpoint.parts) return res.status(400).json({ error: 'bad answer' });
  // Verify the checkpoint by arithmetic on the server, never trust the client's verdict.
  const [n, d] = act.checkpoint.shadedOf;
  const firstAttemptCorrect = shaded * d === n * act.checkpoint.parts;
  const answer = `${shaded}/${act.checkpoint.parts}`;
  const result = {
    id: `act-${Date.now()}`,
    studentId,
    activityId: req.params.id,
    titleAr: act.titleAr,
    skillId: act.skillId,
    completed: !!completed,
    hintsUsed: Math.max(0, Math.min(10, Number(hintsUsed) || 0)),
    firstAttemptCorrect,
    firstAttemptAnswer: answer,
    at: new Date().toISOString(),
  };
  (db.activities ??= []).push(result);
  applyMastery(db, studentId, act.skillId, firstAttemptCorrect ? 'correct' : 'likelyGap',
    firstAttemptCorrect ? `الوسيلة التفاعلية: ظلّل ${answer} = ${n}/${d} من المحاولة الأولى دون تلميح` : `الوسيلة التفاعلية: ظلّل ${answer} بدلاً من ${(n * act.checkpoint.parts) / d}/${act.checkpoint.parts} في المحاولة الأولى`);
  writeDb(db);
  res.json({ ...result, mastery: db.mastery[studentId] });
});

app.post('/api/demo/reset', (_req, res) => {
  resetDb();
  runtime.aiEnabled = true;
  res.json({ ok: true });
});

registerFeatures(app);
registerTextbooks(app);

const PORT = Number(process.env.PORT) || 3001;
app.listen(PORT, () => console.log(`Wasl server listening on http://localhost:${PORT}`));
