// Routes for: Student A vs B intervention, Monday Brief, absence catch-up, 3-step lesson prep/publish.
// Every route works on the lesson selected by ?lesson=<id> (default: the fractions lesson).
import type { Express, Request } from 'express';
import { readDb, scope, writeDb, type ConceptId, type Db, type LessonPack } from './data.js';
import { aiBrief, aiIntervention, aiStructureNotes } from './ai/agents.js';
import { applyMastery } from './engine/mastery.js';
import { normalizeDigits } from './engine/fractions.js';
import { checkEx, exerciseExpect, exerciseText, readAnswer } from './engine/answers.js';
import { conceptRules } from './textbooks.js';

export const lessonOf = (db: Db, req: Request) => scope(db, String(req.query.lesson ?? req.body?.lessonId ?? ''));
const cname = (L: LessonPack, id: ConceptId) => L.concepts.find((c) => c.id === id)?.nameAr ?? id;

// ---------------- Smart intervention (deterministic decision, Gemini wording) ----------------
const ACTION_AR: Record<string, string> = {
  review_prerequisite: 'مراجعة متطلب سابق ثم العودة',
  hint: 'تلميح موجز + تطبيق جديد',
  ask_diagnostic: 'سؤال تشخيصي أولاً',
};
const isFractions = (L: LessonPack) => L.lesson.id === 'L-FR-1';

function decide(db: Db, L: LessonPack, studentId: string, question: string) {
  const q = normalizeDigits(question);
  const target: ConceptId = isFractions(L) ? (/-|طرح|اطرح/.test(q) ? 'F4' : 'F3') : (L.lesson.targetConceptId ?? L.concepts[L.concepts.length - 1].id);
  const m = db.mastery[studentId] ?? {};
  const prereqs = L.concepts.find((c) => c.id === target)!.prerequisites;
  const untested = prereqs.find((p) => !m[p]);
  const weak = [...prereqs].filter((p) => m[p] && m[p].score < 70).sort((a, b) => m[a].score - m[b].score)[0];
  if (weak) {
    return {
      nextAction: 'review_prerequisite', focus: weak, target,
      rationaleAr: `لأن آخر دليل في «${cname(L, weak)}» يشير إلى حاجة للدعم (${m[weak].score}/100): «${m[weak].lastEvidence ?? '—'}». «${cname(L, target)}» يعتمد عليه، فنبدأ به ثم نعود إلى السؤال.`,
    };
  }
  if (untested) {
    return {
      nextAction: 'ask_diagnostic', focus: untested, target,
      rationaleAr: `لا توجد بيانات كافية عن «${cname(L, untested)}»، لذلك نسأل سؤالاً تشخيصياً قصيراً قبل الشرح بدلاً من التخمين.`,
    };
  }
  return {
    nextAction: 'hint', focus: target, target,
    rationaleAr: `المتطلبات السابقة قوية (${prereqs.map((p) => `${cname(L, p)} ${m[p].score}`).join('، ')})، فيكفي تلميح موجز ثم تطبيق جديد لبناء الاستقلالية.`,
  };
}

function fallbackReply(L: LessonPack, action: string, focus: ConceptId): string {
  if (isFractions(L)) {
    if (action === 'review_prerequisite') return focus === 'F1'
      ? 'سؤال رائع! قبل الجمع لنتأكد من فكرة صغيرة: الكسور المتكافئة.\nتخيّل شريطين متساويين: نصف الأول يساوي كم ربعاً من الثاني؟ ⟨1/2 = ?/4⟩\nأجبني، ثم نعود مباشرة إلى سؤالك ⟨1/2 + 1/4⟩.'
      : 'سؤال رائع! لنجمع كسرين نحتاج قطعاً بالحجم نفسه.\nما المضاعف المشترك الأصغر للعددين 2 و 4؟\nبعدها نعود مباشرة إلى سؤالك ⟨1/2 + 1/4⟩.';
    if (action === 'hint') return 'سؤال جيد! المقامان مختلفان: ما المقام المشترك الأصغر للعددين 2 و 4؟\nحوّل ⟨1/2⟩ إليه ثم اجمع البسطين.\nبعدها جرّب وحدك تطبيقاً جديداً: ⟨1/3 + 1/6⟩';
  }
  const r = L.remedial[focus];
  if (action === 'review_prerequisite') return `سؤال رائع! قبل أن نجيب، لنتأكد من «${cname(L, focus)}»:\n${r.explanations[0]}\nثم نعود مباشرة إلى سؤالك.`;
  if (action === 'hint') return `سؤال جيد! ${r.hints[0]}\nبعدها جرّب وحدك تطبيقاً جديداً: ${exerciseText(r.exercises[1])}`;
  return `قبل أن أشرح، أريد أن أعرف من أين نبدأ:\n${exerciseText(r.exercises[0])}`;
}

export function registerFeatures(app: Express) {
  app.post('/api/tutor/ask', async (req, res) => {
    const question = String(req.body?.question ?? '').trim().slice(0, 300);
    const studentId = String(req.body?.studentId ?? '');
    const db = readDb();
    const L = lessonOf(db, req);
    if (!question || !db.students.some((s) => s.id === studentId)) return res.status(400).json({ error: 'bad input' });
    const d = decide(db, L, studentId, question);
    const m = db.mastery[studentId] ?? {};
    const concept = L.concepts.find((c) => c.id === d.focus)!;
    // Privacy: only anonymized concept levels go to the model, never the name or id.
    const studentLevel = L.concepts.map((c) => `${c.nameAr}: ${m[c.id] ? m[c.id].score : 'لا بيانات'}`).join('؛ ');
    const ai = await aiIntervention({ nextAction: d.nextAction, question, focusConcept: concept, studentLevel, teacherStyle: L.lesson.teacherStyle });
    // Asking a question is NOT evidence of weakness: mastery is not changed here.
    res.json({
      ...d,
      nextActionAr: ACTION_AR[d.nextAction],
      focusNameAr: concept.nameAr,
      responseAr: ai ?? fallbackReply(L, d.nextAction, d.focus),
      source: ai ? 'gemini' : 'local-rules',
      mastery: m,
    });
  });

  // ---------------- Monday Brief ----------------
  const briefCache = new Map<string, string>();
  app.get('/api/teacher/brief', async (req, res) => {
    const db = readDb();
    const L = lessonOf(db, req);
    const reteach = L.concepts
      .map((c) => {
        const weakStudents = db.students.filter((s) => db.mastery[s.id]?.[c.id]?.status === 'red');
        const developing = db.students.filter((s) => db.mastery[s.id]?.[c.id]?.status === 'yellow').length;
        const ev = weakStudents.map((s) => db.mastery[s.id][c.id].lastEvidence).filter(Boolean) as string[];
        const common = [...ev].sort((a, b) => ev.filter((x) => x === b).length - ev.filter((x) => x === a).length)[0] ?? null;
        return { conceptId: c.id, nameAr: c.nameAr, weak: weakStudents.length, developing, commonEvidenceAr: common };
      })
      .sort((a, b) => b.weak - a.weak);
    const support = db.students
      .map((s) => ({
        id: s.id, name: s.name,
        red: L.concepts.filter((c) => db.mastery[s.id]?.[c.id]?.status === 'red').map((c) => ({ nameAr: c.nameAr, evidenceAr: db.mastery[s.id][c.id].lastEvidence })),
      }))
      .filter((s) => s.red.length)
      .sort((a, b) => b.red.length - a.red.length);
    const pending = db.sessions.filter((s) => s.endedAt && s.gaps.length && s.teacherStatus === 'pending' && (s.lessonId ?? db.lesson.id) === L.lesson.id).length;
    const acts = (db.activities ?? []).filter((a) => L.concepts.some((c) => c.id === a.skillId));
    const stats = {
      lesson: L.lesson.title,
      classSize: db.students.length,
      reteach: reteach.map(({ nameAr, weak, developing, commonEvidenceAr }) => ({ nameAr, weak, developing, commonEvidenceAr })),
      studentsNeedingSupport: support.length,
      pendingReviews: pending,
      activities: { count: acts.length, firstAttemptCorrect: acts.filter((a) => a.firstAttemptCorrect).length },
    };
    const key = JSON.stringify(stats);
    let headline = briefCache.get(key) ?? (await aiBrief(stats));
    const source = headline ? 'gemini' : 'local-rules';
    if (headline) briefCache.set(key, headline);
    if (!headline) {
      const top = reteach[0];
      headline = top && top.weak
        ? `ابدأ الحصة بمراجعة «${top.nameAr}»: ${top.weak} من ${db.students.length} طلاب يحتاجون دعماً فيه. ${support.length} طلاب لديهم مفهوم واحد على الأقل يحتاج دعماً، و${pending} جلسات تنتظر مراجعتك.`
        : 'لا توجد فجوات بارزة في الصف. يمكنك متابعة الدرس التالي.';
    }
    res.json({ headlineAr: headline, source, reteach, support, pendingReviews: pending, activities: stats.activities });
  });

  // ---------------- Return from absence: catch-up path ----------------
  app.get('/api/timeline', (req, res) => res.json(lessonOf(readDb(), req).timeline ?? []));

  app.post('/api/students/:id/catchup', (req, res) => {
    const db = readDb();
    const L = lessonOf(db, req);
    if (!db.students.some((s) => s.id === req.params.id)) return res.status(404).json({ error: 'not found' });
    const dates: string[] = Array.isArray(req.body?.dates) ? req.body.dates.map(String) : [];
    const m = db.mastery[req.params.id] ?? {};
    const steps = (L.timeline ?? [])
      .filter((t) => dates.includes(t.date))
      .map((t) => ({
        ...t,
        status: m[t.conceptId]?.status ?? 'gray',
        alreadyStrong: m[t.conceptId]?.status === 'green',
        exerciseAr: exerciseText(L.remedial[t.conceptId].exercises[0]),
        minutes: m[t.conceptId]?.status === 'green' ? 2 : 5,
      }));
    res.json({ steps, totalMinutes: steps.reduce((a, s) => a + s.minutes, 0) });
  });

  app.post('/api/students/:id/practice', (req, res) => {
    const db = readDb();
    const L = lessonOf(db, req);
    const studentId = req.params.id;
    const conceptId = String(req.body?.conceptId ?? '');
    if (!db.students.some((s) => s.id === studentId) || !L.remedial[conceptId]) return res.status(400).json({ error: 'bad input' });
    const ex = L.remedial[conceptId].exercises[0];
    const ans = readAnswer(String(req.body?.answer ?? ''), exerciseExpect(ex));
    if (!ans) return res.json({ correct: false, hintAr: exerciseExpect(ex) === 'num' ? 'اكتب الناتج بالأرقام.' : 'اكتب إحدى الإجابات المقترحة بين القوسين.' });
    const correct = checkEx(ex, ans);
    if (correct) applyMastery(db, studentId, conceptId, 'correct', `مسار التعويض: ${exerciseText(ex).replace(/[⟨⟩]/g, '')} ← ${ans.display}`);
    writeDb(db);
    res.json({ correct, hintAr: correct ? null : L.remedial[conceptId].hints[0], mastery: db.mastery[studentId] ?? {} });
  });

  // ---------------- Concept card materials (from the approved lesson bank + textbook excerpt) ----------------
  app.get('/api/concepts/:id/material', (req, res) => {
    const db = readDb();
    const L = lessonOf(db, req);
    const c = L.concepts.find((x) => x.id === req.params.id);
    if (!c || !L.remedial[c.id]) return res.status(404).json({ error: 'not found' });
    const r = L.remedial[c.id];
    const rule = conceptRules(c.id)[0] ?? null;
    res.json({
      id: c.id,
      nameAr: c.nameAr,
      summaryAr: L.timeline.find((t) => t.conceptId === c.id)?.summaryAr ?? c.description,
      explanationAr: r.explanations[0],
      simpleAr: r.explanations[1] ?? r.explanations[0],
      exerciseAr: exerciseText(r.exercises[0]),
      bookRule: rule,
      coverage: L.lesson.coverage?.[c.id] ?? 'covered',
    });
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
    const L = lessonOf(db, req);
    const { coverage, teacherStyle, teacherNotes } = req.body ?? {};
    const allowed = ['covered', 'partial', 'not_covered'];
    if (!coverage || !L.concepts.every((c) => allowed.includes(coverage[c.id]))) return res.status(400).json({ error: 'حدّد حالة كل مفهوم' });
    if (typeof teacherStyle !== 'string' || !teacherStyle.trim()) return res.status(400).json({ error: 'اختر طريقة التدريس' });
    L.lesson.coverage = Object.fromEntries(L.concepts.map((c) => [c.id, coverage[c.id]]));
    L.lesson.teacherStyle = teacherStyle.slice(0, 1000);
    L.lesson.teacherNotes = teacherNotes && typeof teacherNotes === 'object'
      ? { coveredAr: String(teacherNotes.coveredAr ?? '—'), methodAr: String(teacherNotes.methodAr ?? '—'), difficultiesAr: String(teacherNotes.difficultiesAr ?? '—'), reinforcementAr: String(teacherNotes.reinforcementAr ?? '—'), source: teacherNotes.source === 'gemini' ? 'gemini' : 'local-rules' }
      : null;
    L.lesson.version = (L.lesson.version ?? 1) + 1;
    L.lesson.publishedAt = new Date().toISOString();
    writeDb(db);
    const materials = L.concepts
      .filter((c) => coverage[c.id] !== 'not_covered')
      .map((c) => ({
        conceptId: c.id, nameAr: c.nameAr, coverage: coverage[c.id],
        summaryAr: L.timeline.find((t) => t.conceptId === c.id)?.summaryAr ?? c.description,
        explanations: L.remedial[c.id].explanations.length,
        exercises: L.remedial[c.id].exercises.length,
        hints: L.remedial[c.id].hints.length,
      }));
    res.json({ lesson: L.lesson, materials });
  });
}
