import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { lessonList, readDb, resetDb, scope, writeDb, type Db, type LessonPack, type Session } from './data.js';
import { geminiModel, isGeminiConfigured, pingGemini } from './ai/gemini.js';
import { aiRecommend, aiSummarize, runtime } from './ai/agents.js';
import { handleMessage, startSession } from './engine/session.js';
import { applyMastery } from './engine/mastery.js';
import { lessonOf, registerFeatures } from './features.js';
import { registerTextbooks } from './textbooks.js';
import { registerActivityBuilder } from './activities.js';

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
  res.json({ ok: true, lessons: lessonList(db).map((l) => l.title), students: db.students.length });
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

app.get('/api/lessons', (_req, res) => res.json(lessonList(readDb())));
app.get('/api/lesson', (req, res) => res.json(lessonOf(readDb(), req).lesson));
app.put('/api/lesson', (req, res) => {
  const db = readDb();
  const lesson = lessonOf(db, req).lesson;
  const { objectives, teacherStyle, title } = req.body ?? {};
  if (Array.isArray(objectives)) lesson.objectives = objectives.map(String).slice(0, 10);
  if (typeof teacherStyle === 'string') lesson.teacherStyle = teacherStyle.slice(0, 1000);
  if (typeof title === 'string' && title.trim()) lesson.title = title.slice(0, 100);
  writeDb(db);
  res.json(lesson);
});

app.get('/api/concepts', (req, res) => res.json(lessonOf(readDb(), req).concepts));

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
  const L = lessonOf(db, req);
  // Resume an open session of the same lesson after reload instead of starting over.
  const open = db.sessions.find((s) => s.studentId === studentId && !s.endedAt && s.ctx && (s.lessonId ?? db.lesson.id) === L.lesson.id);
  const s = open ?? startSession(db, studentId, L.lesson.id);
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
  const L = scope(db, s.lessonId);
  const cn = (id: string) => L.concepts.find((c) => c.id === id)?.nameAr ?? id;
  const correct = s.attempts.filter((a) => a.isCorrect).length;
  const lessonMastery = Object.entries(db.mastery[s.studentId] ?? {}).filter(([k]) => L.concepts.some((c) => c.id === k));
  const events = {
    lesson: L.lesson.title,
    attempts: s.attempts.map(({ questionId, finalAnswer, isCorrect, evidenceAr }) => ({ questionId, finalAnswer, isCorrect, evidenceAr })),
    gaps: s.gaps.map((g) => ({ concept: cn(g.conceptId), evidence: g.evidenceAr, statusAfter: g.statusAfter })),
    mastery: Object.fromEntries(lessonMastery.map(([k, v]) => [cn(k), v.score])),
  };
  const ai = await aiSummarize(events);
  const gapNames = [...new Set(s.gaps.map((g) => cn(g.conceptId)))];
  s.summaryAr =
    ai?.summaryAr ??
    `أجاب الطالب ${correct} إجابة صحيحة من ${s.attempts.length} محاولة. ` +
      (gapNames.length ? `ظهرت فجوة محتملة في: ${gapNames.join('، ')}، وتمت معالجتها بتمارين علاجية.` : 'لم تظهر فجوات واضحة.');
  s.recommendationsAr = ai?.recommendationsAr ?? (gapNames.length ? `مراجعة «${gapNames[0]}» في الحصة القادمة بأسلوب المعلم المعتمد.` : 'تقديم مسائل تطبيقية لتعميق الفهم.');
  s.source = ai ? 'gemini' : 'local-rules';
  s.endedAt = new Date().toISOString();
  s.state = 'END';
  const fixed = s.gaps.filter((g) => g.statusAfter === 'green').map((g) => cn(g.conceptId));
  const toReview = s.gaps.filter((g) => g.statusAfter !== 'green').map((g) => cn(g.conceptId));
  const student = {
    learned: fixed.length ? `أتقنت اليوم: ${[...new Set(fixed)].join('، ')}` : `تدرّبت على درس «${L.lesson.title}»`,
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

function classStats(db: Db, L: LessonPack) {
  return L.concepts.map((c) => {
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

app.get('/api/class/map', (req, res) => {
  const db = readDb();
  res.json(classStats(db, lessonOf(db, req)));
});

let recCache: { key: string; ai: string[] } | null = null; // saves Gemini quota: recompute only when numbers change
app.get('/api/class/recommendations', async (req, res) => {
  const db = readDb();
  const L = lessonOf(db, req);
  const stats = classStats(db, L);
  const key = JSON.stringify(stats);
  const ai = recCache?.key === key ? recCache.ai : await aiRecommend({ classSize: db.students.length, concepts: stats.map(({ nameAr, weak, developing, mastered, untested }) => ({ nameAr, weak, developing, mastered, untested })), teacherStyle: L.lesson.teacherStyle, lesson: L.lesson.title });
  if (ai && recCache?.key !== key) recCache = { key, ai };
  const fallback = [...stats]
    .sort((a, b) => b.weak - a.weak)
    .filter((s) => s.weak > 0)
    .slice(0, 2)
    .map((s) => `${s.weak} طلاب يحتاجون دعماً في «${s.nameAr}». يُنصح بمراجعته في الحصة القادمة.`);
  res.json({ recommendations: ai ?? (fallback.length ? fallback : ['لا توجد فجوات بارزة في الصف حالياً.']), source: ai ? 'gemini' : 'local-rules' });
});

// Interactive activity result -> skill-linked attempt -> deterministic mastery update.
// The server verifies the FIRST checkpoint answer itself; the client verdict is never trusted.
interface ActivityDef { titleAr: string; skillId: string; max: number; check: (n: number) => boolean; show: (n: number) => string; correctShow: string }
const ACTIVITIES: Record<string, ActivityDef> = {
  'fraction-bars-equivalent': { titleAr: 'أشرطة الكسور: الكسور المتكافئة', skillId: 'F1', max: 6, check: (n) => n * 3 === 2 * 6, show: (n) => `${n}/6`, correctShow: '4/6' },
  // Checkpoint: a triangle with angles 55° and 75° -> third angle = 50°.
  'triangle-angle-sum': { titleAr: 'مختبر زوايا المثلث: مجموع الزوايا ١٨٠°', skillId: 'T2', max: 360, check: (n) => n === 180 - 55 - 75, show: (n) => `${n}°`, correctShow: '50°' },
};
app.post('/api/activities/:id/result', (req, res) => {
  const act = ACTIVITIES[req.params.id];
  const { studentId, hintsUsed, completed } = req.body ?? {};
  if (!act) return res.status(404).json({ error: 'unknown activity' });
  const db = readDb();
  if (!db.students.some((s) => s.id === studentId)) return res.status(400).json({ error: 'unknown student' });
  const given = Number(req.body?.firstAnswer ?? req.body?.firstShaded);
  if (!Number.isInteger(given) || given < 0 || given > act.max) return res.status(400).json({ error: 'bad answer' });
  const firstAttemptCorrect = act.check(given);
  const answer = act.show(given);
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
    firstAttemptCorrect ? `الوسيلة التفاعلية: أجاب ${answer} من المحاولة الأولى دون تلميح` : `الوسيلة التفاعلية: أجاب ${answer} بدلاً من ${act.correctShow} في المحاولة الأولى`);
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
registerActivityBuilder(app);

// ---- Production: serve the built client (client/dist) from the same origin, with SPA fallback ----
const CLIENT_DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'client', 'dist');
if (fs.existsSync(path.join(CLIENT_DIST, 'index.html'))) {
  app.use(express.static(CLIENT_DIST, { index: false, maxAge: '1h' }));
  app.use('/api', (_req, res) => res.status(404).json({ error: 'not found' })); // unknown API routes stay JSON
  app.get('*', (_req, res) => res.sendFile(path.join(CLIENT_DIST, 'index.html')));
  console.log('Serving built client from', CLIENT_DIST);
}

const PORT = Number(process.env.PORT) || 3001;
app.listen(PORT, () => console.log(`Wasl server listening on http://localhost:${PORT}`));
