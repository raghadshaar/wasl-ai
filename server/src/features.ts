// Routes for: Student A vs B intervention, Monday Brief, absence catch-up, 3-step lesson prep/publish.
import type { Express } from 'express';
import { readDb, writeDb, type Db, type ConceptId } from './data.js';
import { aiBrief, aiIntervention, aiStructureNotes } from './ai/agents.js';
import { applyMastery } from './engine/mastery.js';
import { checkExercise, exerciseText, extractFinal, normalizeDigits } from './engine/fractions.js';

const cname = (db: Db, id: ConceptId) => db.concepts.find((c) => c.id === id)?.nameAr ?? id;

// ---------------- Smart intervention (deterministic decision, Gemini wording) ----------------
const ACTION_AR: Record<string, string> = {
  review_prerequisite: 'مراجعة متطلب سابق ثم العودة',
  hint: 'تلميح موجز + تطبيق جديد',
  ask_diagnostic: 'سؤال تشخيصي أولاً',
};

function decide(db: Db, studentId: string, question: string) {
  const q = normalizeDigits(question);
  const target: ConceptId = /-|طرح|اطرح/.test(q) ? 'F4' : 'F3';
  const m = db.mastery[studentId] ?? {};
  const prereqs: ConceptId[] = ['F1', 'F2'];
  const untested = prereqs.find((p) => !m[p]);
  const weak = prereqs.find((p) => m[p] && m[p].score < 70);
  if (weak) {
    return {
      nextAction: 'review_prerequisite', focus: weak, target,
      rationaleAr: `لأن آخر دليل في «${cname(db, weak)}» يشير إلى حاجة للدعم (${m[weak].score}/100): «${m[weak].lastEvidence ?? '—'}». جمع الكسور يعتمد عليه، فنبدأ به ثم نعود إلى السؤال.`,
    };
  }
  if (untested) {
    return {
      nextAction: 'ask_diagnostic', focus: untested, target,
      rationaleAr: `لا توجد بيانات كافية عن «${cname(db, untested)}»، لذلك نسأل سؤالاً تشخيصياً قصيراً قبل الشرح بدلاً من التخمين.`,
    };
  }
  return {
    nextAction: 'hint', focus: target, target,
    rationaleAr: `المتطلبات السابقة قوية (${prereqs.map((p) => `${cname(db, p)} ${m[p].score}`).join('، ')})، فيكفي تلميح موجز ثم تطبيق جديد لبناء الاستقلالية.`,
  };
}

const FALLBACK: Record<string, (db: Db, focus: ConceptId) => string> = {
  review_prerequisite: (db, f) =>
    f === 'F1'
      ? 'سؤال رائع! قبل الجمع لنتأكد من فكرة صغيرة: الكسور المتكافئة.\nتخيّل شريطين متساويين: نصف الأول يساوي كم ربعاً من الثاني؟ ⟨1/2 = ?/4⟩\nأجبني، ثم نعود مباشرة إلى سؤالك ⟨1/2 + 1/4⟩.'
      : 'سؤال رائع! لنجمع كسرين نحتاج قطعاً بالحجم نفسه.\nما المضاعف المشترك الأصغر للعددين 2 و 4؟\nبعدها نعود مباشرة إلى سؤالك ⟨1/2 + 1/4⟩.',
  hint: () => 'سؤال جيد! المقامان مختلفان: ما المقام المشترك الأصغر للعددين 2 و 4؟\nحوّل ⟨1/2⟩ إليه ثم اجمع البسطين.\nبعدها جرّب وحدك تطبيقاً جديداً: ⟨1/3 + 1/6⟩',
  ask_diagnostic: (db, f) => `قبل أن أشرح، أريد أن أعرف من أين نبدأ:\n${f === 'F1' ? 'كيف تكتب ⟨1/2⟩ بكسر مقامه 4؟' : 'ما المضاعف المشترك الأصغر للعددين 2 و 4؟'}`,
};

export function registerFeatures(app: Express) {
  app.post('/api/tutor/ask', async (req, res) => {
    const question = String(req.body?.question ?? '').trim().slice(0, 300);
    const studentId = String(req.body?.studentId ?? '');
    const db = readDb();
    if (!question || !db.students.some((s) => s.id === studentId)) return res.status(400).json({ error: 'bad input' });
    const d = decide(db, studentId, question);
    const m = db.mastery[studentId] ?? {};
    const concept = db.concepts.find((c) => c.id === d.focus)!;
    // Privacy: only anonymized concept levels go to the model, never the name or id.
    const studentLevel = db.concepts.map((c) => `${c.nameAr}: ${m[c.id] ? m[c.id].score : 'لا بيانات'}`).join('؛ ');
    const ai = await aiIntervention({ nextAction: d.nextAction, question, focusConcept: concept, studentLevel, teacherStyle: db.lesson.teacherStyle });
    // Asking a question is NOT evidence of weakness: mastery is not changed here.
    res.json({
      ...d,
      nextActionAr: ACTION_AR[d.nextAction],
      focusNameAr: concept.nameAr,
      responseAr: ai ?? FALLBACK[d.nextAction](db, d.focus),
      source: ai ? 'gemini' : 'local-rules',
      mastery: m,
    });
  });

  // ---------------- Monday Brief ----------------
  let briefCache: { key: string; headline: string } | null = null;
  app.get('/api/teacher/brief', async (_req, res) => {
    const db = readDb();
    const reteach = db.concepts
      .map((c) => {
        const weakStudents = db.students.filter((s) => db.mastery[s.id]?.[c.id]?.status === 'red');
        const developing = db.students.filter((s) => db.mastery[s.id]?.[c.id]?.status === 'yellow').length;
        const ev = weakStudents.map((s) => db.mastery[s.id][c.id].lastEvidence).filter(Boolean) as string[];
        const common = ev.sort((a, b) => ev.filter((x) => x === b).length - ev.filter((x) => x === a).length)[0] ?? null;
        return { conceptId: c.id, nameAr: c.nameAr, weak: weakStudents.length, developing, commonEvidenceAr: common };
      })
      .sort((a, b) => b.weak - a.weak);
    const support = db.students
      .map((s) => ({
        id: s.id, name: s.name,
        red: db.concepts.filter((c) => db.mastery[s.id]?.[c.id]?.status === 'red').map((c) => ({ nameAr: c.nameAr, evidenceAr: db.mastery[s.id][c.id].lastEvidence })),
      }))
      .filter((s) => s.red.length)
      .sort((a, b) => b.red.length - a.red.length);
    const pending = db.sessions.filter((s) => s.endedAt && s.gaps.length && s.teacherStatus === 'pending').length;
    const acts = db.activities ?? [];
    const stats = {
      classSize: db.students.length,
      reteach: reteach.map(({ nameAr, weak, developing, commonEvidenceAr }) => ({ nameAr, weak, developing, commonEvidenceAr })),
      studentsNeedingSupport: support.length,
      pendingReviews: pending,
      activities: { count: acts.length, firstAttemptCorrect: acts.filter((a) => a.firstAttemptCorrect).length },
    };
    const key = JSON.stringify(stats);
    let headline = briefCache?.key === key ? briefCache.headline : await aiBrief(stats);
    const source = headline ? 'gemini' : 'local-rules';
    if (headline && briefCache?.key !== key) briefCache = { key, headline };
    if (!headline) {
      const top = reteach[0];
      headline = top && top.weak
        ? `ابدأ الحصة بمراجعة «${top.nameAr}»: ${top.weak} من ${db.students.length} طلاب يحتاجون دعماً فيه. ${support.length} طلاب لديهم مفهوم واحد على الأقل يحتاج دعماً، و${pending} جلسات تنتظر مراجعتك.`
        : 'لا توجد فجوات بارزة في الصف. يمكنك متابعة الدرس التالي.';
    }
    res.json({ headlineAr: headline, source, reteach, support, pendingReviews: pending, activities: stats.activities });
  });

  // ---------------- Return from absence: catch-up path ----------------
  app.get('/api/timeline', (_req, res) => res.json(readDb().timeline ?? []));

  app.post('/api/students/:id/catchup', (req, res) => {
    const db = readDb();
    if (!db.students.some((s) => s.id === req.params.id)) return res.status(404).json({ error: 'not found' });
    const dates: string[] = Array.isArray(req.body?.dates) ? req.body.dates.map(String) : [];
    const m = db.mastery[req.params.id] ?? {};
    const steps = (db.timeline ?? [])
      .filter((t) => dates.includes(t.date))
      .map((t) => {
        const ex = db.remedial[t.conceptId].exercises[0];
        return {
          ...t,
          status: m[t.conceptId]?.status ?? 'gray',
          alreadyStrong: m[t.conceptId]?.status === 'green',
          exerciseAr: exerciseText(ex),
          minutes: m[t.conceptId]?.status === 'green' ? 2 : 5,
        };
      });
    res.json({ steps, totalMinutes: steps.reduce((a, s) => a + s.minutes, 0) });
  });

  app.post('/api/students/:id/practice', (req, res) => {
    const db = readDb();
    const studentId = req.params.id;
    const conceptId = String(req.body?.conceptId ?? '');
    if (!db.students.some((s) => s.id === studentId) || !db.remedial[conceptId]) return res.status(400).json({ error: 'bad input' });
    const ex = db.remedial[conceptId].exercises[0];
    const val = extractFinal(String(req.body?.answer ?? ''));
    if (!val) return res.json({ correct: false, hintAr: 'اكتب الناتج بالأرقام، مثل 2/6.' });
    const correct = checkExercise(ex, val);
    if (correct) applyMastery(db, studentId, conceptId, 'correct', `مسار التعويض: حلّ ${exerciseText(ex).replace(/[⟨⟩]/g, '')} = ${val[0]}/${val[1]}`);
    writeDb(db);
    res.json({ correct, hintAr: correct ? null : db.remedial[conceptId].hints[0], mastery: db.mastery[studentId] ?? {} });
  });

  // ---------------- 3-step lesson prep ----------------
  app.post('/api/lesson/notes', async (req, res) => {
    const notes = String(req.body?.notes ?? '').trim().slice(0, 2000);
    if (!notes) return res.status(400).json({ error: 'empty' });
    const ai = await aiStructureNotes(notes);
    res.json(ai
      ? { ...ai, source: 'gemini' }
      : { coveredAr: '—', methodAr: '—', difficultiesAr: notes, reinforcementAr: '—', source: 'local-rules', note: 'تعذّر التنظيم الآلي؛ حُفظت الملاحظات كما هي.' });
  });

  app.post('/api/lesson/publish', (req, res) => {
    const db = readDb();
    const { coverage, teacherStyle, teacherNotes } = req.body ?? {};
    const allowed = ['covered', 'partial', 'not_covered'];
    if (!coverage || !db.concepts.every((c) => allowed.includes(coverage[c.id]))) return res.status(400).json({ error: 'حدّد حالة كل مفهوم' });
    if (typeof teacherStyle !== 'string' || !teacherStyle.trim()) return res.status(400).json({ error: 'اختر طريقة التدريس' });
    db.lesson.coverage = Object.fromEntries(db.concepts.map((c) => [c.id, coverage[c.id]]));
    db.lesson.teacherStyle = teacherStyle.slice(0, 1000);
    db.lesson.teacherNotes = teacherNotes && typeof teacherNotes === 'object'
      ? { coveredAr: String(teacherNotes.coveredAr ?? '—'), methodAr: String(teacherNotes.methodAr ?? '—'), difficultiesAr: String(teacherNotes.difficultiesAr ?? '—'), reinforcementAr: String(teacherNotes.reinforcementAr ?? '—'), source: teacherNotes.source === 'gemini' ? 'gemini' : 'local-rules' }
      : null;
    db.lesson.version = (db.lesson.version ?? 1) + 1;
    db.lesson.publishedAt = new Date().toISOString();
    writeDb(db);
    // Materials ready for students (from the approved, pre-written bank — grounded in the published lesson).
    const materials = db.concepts
      .filter((c) => coverage[c.id] !== 'not_covered')
      .map((c) => ({
        conceptId: c.id, nameAr: c.nameAr, coverage: coverage[c.id],
        summaryAr: db.timeline.find((t) => t.conceptId === c.id)?.summaryAr ?? c.description,
        explanations: db.remedial[c.id].explanations.length,
        exercises: db.remedial[c.id].exercises.length,
        hints: db.remedial[c.id].hints.length,
      }));
    res.json({ lesson: db.lesson, materials });
  });
}
