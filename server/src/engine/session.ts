// Layer 1 session state machine (deterministic) with optional Gemini Layer 2.
// GREETING -> DIAGNOSTIC -> (PROBE) -> REMEDIATE -> REASSESS -> BACK_TO_LESSON -> ... -> END
import crypto from 'node:crypto';
import type { AiSource, Attempt, ConceptId, Db, Exercise, Message, Question, Session, SessionCtx } from '../data.js';
import { applyMastery } from './mastery.js';
import { checkExercise, exerciseText, extractFinal, fmt, fracEq, parseValue, simplify } from './fractions.js';
import { aiDiagnose, aiFreeQuestion, aiTutor, runtime } from '../ai/agents.js';
import { conceptRules } from '../textbooks.js';

export interface XRay {
  gapConceptId: ConceptId | null;
  confidence: number | null;
  evidenceAr: string;
  errorStepIndex: number | null;
  errorDescriptionAr: string;
  steps: string[];
  candidates: ConceptId[];
  verdict: 'likely' | 'probe' | 'confirmed' | 'cleared';
  source: AiSource;
}
export interface TurnResult { messages: Message[]; xray?: XRay }

const now = () => new Date().toISOString();
const m = (text: string, kind: Message['kind'] = 'info', source: AiSource = 'local-rules'): Message => ({ role: 'tutor', text, at: now(), kind, source });
const math = (s: string) => `⟨${s}⟩`;
const cname = (db: Db, id: ConceptId) => db.concepts.find((c) => c.id === id)?.nameAr ?? id;

function qPrompt(q: Question, i: number, total: number) {
  return `السؤال ${i + 1} من ${total}: احسب ${math(q.text)}\nاكتب خطواتك، كل خطوة في سطر، ثم الناتج.`;
}

// ---------------- start ----------------
export function startSession(db: Db, studentId: string): Session {
  const mastery = db.mastery[studentId] ?? {};
  const prev = db.sessions.filter((s) => s.studentId === studentId && s.endedAt).sort((a, b) => b.startedAt.localeCompare(a.startedAt))[0];
  const weakest = Object.entries(mastery).sort((a, b) => a[1].score - b[1].score)[0];
  const greet: string[] = [];
  if (prev && weakest) {
    greet.push(`أهلاً بعودتك! 👋 آخر مرة توقفنا عند «${cname(db, weakest[0])}». لنكمل من هناك.`);
  } else {
    greet.push('أهلاً بك! أنا «وَصْل»، معلمك المساند الذكي. معلمك أعدّ لنا درس «' + db.lesson.title + '».');
  }
  greet.push('سأطرح عليك أسئلة قصيرة لأفهم طريقة تفكيرك. لا بأس بالخطأ، فهو جزء من التعلّم.');
  const q = db.questions[0];
  const pendingPrompt = qPrompt(q, 0, db.questions.length);
  const ctx: SessionCtx = { qIndex: 0, candidates: [], gap: null, exercise: null, exerciseIdx: 0, hints: 0, loops: 0, pendingPrompt };
  const s: Session = {
    id: crypto.randomUUID(),
    studentId,
    startedAt: now(),
    endedAt: null,
    state: 'DIAGNOSTIC',
    messages: [m(greet.join('\n')), m(pendingPrompt, 'question')],
    attempts: [],
    ctx,
    summaryAr: null,
    gaps: [],
    recommendationsAr: null,
    teacherStatus: 'pending',
  };
  db.sessions.push(s);
  return s;
}

// ---------------- helpers ----------------
function pickExercise(db: Db, gap: ConceptId, ctx: SessionCtx): Exercise {
  const bank = db.remedial[gap].exercises;
  const ex = bank[ctx.exerciseIdx % bank.length];
  ctx.exerciseIdx++;
  return ex;
}

async function explainAndExercise(db: Db, s: Session, gap: ConceptId, mode: 'explain' | 'simpler', evidence: string): Promise<Message[]> {
  const ctx = s.ctx!;
  const concept = db.concepts.find((c) => c.id === gap)!;
  const textbookRules = conceptRules(gap);
  const ai = await aiTutor({ mode, concept, teacherStyle: db.lesson.teacherStyle, evidence, textbookRules });
  const ex = ai?.exercise ?? pickExercise(db, gap, ctx);
  ctx.exercise = ex;
  ctx.hints = 0;
  ctx.pendingPrompt = `تمرين: ${exerciseText(ex)}`;
  const bank = db.remedial[gap];
  const bookLine = textbookRules[0] ? `
📖 من كتابك (ص ${textbookRules[0].page}): «${textbookRules[0].text.replace(/^[^:]{0,16}:s*/, '').replace(/ـ/g, '')}»` : '';
  const explanation = ai?.messageAr ?? (mode === 'explain' ? bank.explanations[0] + bookLine : 'لا بأس، لنجرّب تمريناً أبسط خطوة بخطوة. ' + bank.explanations[1]);
  return [m(explanation, 'explain', ai ? 'gemini' : 'local-rules'), m(ctx.pendingPrompt, 'exercise')];
}

async function hint(db: Db, s: Session): Promise<Message> {
  const ctx = s.ctx!;
  ctx.hints++;
  const concept = db.concepts.find((c) => c.id === ctx.gap)!;
  const ai = await aiTutor({ mode: 'hint', concept, teacherStyle: db.lesson.teacherStyle, hintLevel: ctx.hints, currentExercise: ctx.exercise ? exerciseText(ctx.exercise) : '' });
  const text = ai?.messageAr ?? `تلميح ${ctx.hints}: ${db.remedial[ctx.gap!].hints[ctx.hints - 1]}`;
  return m(`${text}\nحاول مرة أخرى: ${ctx.exercise ? exerciseText(ctx.exercise) : ''}`, 'hint', ai ? 'gemini' : 'local-rules');
}

function nextDiagnostic(db: Db, s: Session): Message[] {
  const ctx = s.ctx!;
  ctx.qIndex++;
  ctx.gap = null;
  ctx.exercise = null;
  ctx.loops = 0;
  if (ctx.qIndex >= db.questions.length) {
    s.state = 'END';
    ctx.pendingPrompt = '';
    return [m('أنهينا أسئلة اليوم! 🌿 اضغط «إنهاء الجلسة» لترى ملخص ما تعلّمته.', 'feedback')];
  }
  s.state = 'DIAGNOSTIC';
  ctx.pendingPrompt = qPrompt(db.questions[ctx.qIndex], ctx.qIndex, db.questions.length);
  return [m(ctx.pendingPrompt, 'question')];
}

function probeFor(db: Db, concept: ConceptId) {
  return db.probes.find((p) => p.probeConceptId === concept)!;
}
function startProbe(db: Db, s: Session): Message[] {
  const ctx = s.ctx!;
  const p = probeFor(db, ctx.candidates[0]);
  s.state = 'PROBE';
  ctx.pendingPrompt = `سؤال تحقّق قصير: ${p.text.replace(/(\d+\/\d+\s*[=+\-]\s*[\d?]+\/\d+|\d+\/\d+\s*[+\-]\s*\d+\/\d+)/, (x) => math(x))}`;
  return [m('قبل أن نكمل، أريد أن أتأكد من نقطة صغيرة.', 'info'), m(ctx.pendingPrompt, 'question')];
}

const DISTRESS = /(انتحار|أؤذي نفسي|اقتل|يضربني|خايف|خائف جدا|حزين جدا|بدي اموت|أريد أن أموت)/;

// ---------------- main turn ----------------
export async function handleMessage(db: Db, s: Session, text: string): Promise<TurnResult> {
  runtime.turnDeadline = Date.now() + 14000; // max AI wait per student turn
  try {
    return await turn(db, s, text);
  } finally {
    runtime.turnDeadline = 0;
  }
}

async function turn(db: Db, s: Session, text: string): Promise<TurnResult> {
  const ctx = s.ctx!;
  s.messages.push({ role: 'student', text, at: now() });
  const out: Message[] = [];
  let xray: XRay | undefined;
  const steps = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const val = extractFinal(text);

  if (s.state === 'END') {
    out.push(m('أنهينا الأسئلة. اضغط «إنهاء الجلسة» لترى ملخصك.', 'info'));
  } else if (!val || DISTRESS.test(text)) {
    // Free question / chat: answer within the lesson, then return to the current step.
    const ai = await aiFreeQuestion({ question: text, teacherStyle: db.lesson.teacherStyle, currentStep: ctx.pendingPrompt });
    if (DISTRESS.test(text) || ai?.distress) {
      out.push(m('أنا هنا وأسمعك. ما تشعر به مهم. أرجو أن تتحدث الآن مع شخص بالغ تثق به: والدك أو والدتك أو معلمك أو المرشد في المدرسة. 💚', 'info', ai ? 'gemini' : 'local-rules'));
    } else if (ai) {
      out.push(m(ai.replyAr, 'explain', 'gemini'));
    } else if (/(ليش|لماذا|لم\s|كيف|مثال)/.test(text) && ctx.gap) {
      out.push(m(db.remedial[ctx.gap].explanations[1], 'explain'));
    } else if (/(ليش|لماذا|كيف|مثال)/.test(text)) {
      out.push(m('سؤال جميل! عند جمع الكسور أو طرحها نوحّد المقامات أولاً لأن القطع يجب أن تكون بالحجم نفسه، ثم نجمع البسطين أو نطرحهما.', 'explain'));
    } else {
      out.push(m('أستطيع مساعدتك فقط في درس الكسور الآن. لنعد إلى سؤالنا 🙂', 'info'));
    }
    if (ctx.pendingPrompt) out.push(m(ctx.pendingPrompt, 'question'));
  } else if (s.state === 'DIAGNOSTIC' || s.state === 'BACK_TO_LESSON') {
    const q = db.questions[ctx.qIndex];
    const correct = parseValue(q.answer)!;
    const isCorrect = fracEq(val, correct);
    const attempt: Attempt = { questionId: q.id, steps, finalAnswer: fmt(val), isCorrect, ruleCandidates: [], aiGapConceptId: null, aiConfidence: null, aiErrorStep: null, evidenceAr: null, source: 'local-rules' };
    s.attempts.push(attempt);
    if (isCorrect) {
      q.conceptIds.forEach((c) => applyMastery(db, s.studentId, c, 'correct', `أجاب صحيحاً: ${q.text} = ${fmt(val)}`));
      out.push(m(s.state === 'BACK_TO_LESSON' ? 'رائع! 🎉 حللت السؤال الأصلي هذه المرة. هذا دليل على أنك فهمت.' : 'إجابة صحيحة! أحسنت 👏', 'feedback'));
      out.push(...nextDiagnostic(db, s));
    } else {
      // Rule layer
      const pattern = q.errorPatterns.find((p) => fracEq(parseValue(p.answer)!, val));
      const candidates = pattern?.gaps ?? [];
      attempt.ruleCandidates = candidates;
      // AI layer
      const ai = await aiDiagnose({ question: q.text, correctAnswer: q.answer, steps, ruleCandidates: candidates, concepts: db.concepts });
      const wrongStep = ai && ai.errorStepIndex >= 0 && ai.errorStepIndex < steps.length ? steps[ai.errorStepIndex] : steps[steps.length - 1];
      const evidence = ai?.evidenceAr || `كتب: «${wrongStep}» — ${pattern?.explanationAr ?? 'الناتج لا يساوي ' + q.answer}`;
      attempt.aiGapConceptId = ai?.gapConceptId ?? null;
      attempt.aiConfidence = ai?.confidence ?? null;
      attempt.aiErrorStep = ai ? ai.errorStepIndex : null;
      attempt.evidenceAr = evidence;
      attempt.source = ai ? 'gemini' : 'local-rules';

      // Combine
      let likely: ConceptId | null = null;
      if (candidates.length === 1 && (!ai || ai.gapConceptId === candidates[0] || ai.confidence < 0.7)) likely = candidates[0];
      if (ai && candidates.includes(ai.gapConceptId) && ai.confidence >= 0.7) likely = ai.gapConceptId;
      const probeList = likely ? [] : candidates.length ? [...candidates] : ai ? [ai.gapConceptId] : [...q.conceptIds].reverse();

      xray = {
        gapConceptId: likely ?? probeList[0] ?? null,
        confidence: ai?.confidence ?? null,
        evidenceAr: evidence,
        errorStepIndex: ai ? ai.errorStepIndex : steps.length - 1,
        errorDescriptionAr: ai?.errorDescriptionAr ?? pattern?.explanationAr ?? 'خطأ لم يُطابق نمطاً معروفاً',
        steps,
        candidates,
        verdict: likely ? 'likely' : 'probe',
        source: attempt.source,
      };
      out.push(m('شكراً لأنك كتبت خطواتك، هذا يساعدني أن أفهم تفكيرك.', 'feedback'));
      if (likely) {
        applyMastery(db, s.studentId, likely, 'likelyGap', evidence);
        s.gaps.push({ conceptId: likely, evidenceAr: evidence, statusAfter: 'yellow' });
        ctx.gap = likely;
        s.state = 'REMEDIATE';
        out.push(m(`يبدو أن «${cname(db, likely)}» يحتاج إلى مراجعة صغيرة. لنتدرب عليه معاً.`, 'info'));
        out.push(...(await explainAndExercise(db, s, likely, 'explain', evidence)));
      } else {
        ctx.candidates = probeList;
        out.push(...startProbe(db, s));
      }
    }
  } else if (s.state === 'PROBE') {
    const concept = ctx.candidates[0];
    const p = probeFor(db, concept);
    const ok = fracEq(val, parseValue(p.answer)!) || (val[1] === 1 && (p.acceptInts ?? []).includes(val[0]));
    s.attempts.push({ questionId: p.id, steps, finalAnswer: fmt(val), isCorrect: ok, ruleCandidates: [concept], aiGapConceptId: null, aiConfidence: null, aiErrorStep: null, evidenceAr: null, source: 'local-rules' });
    if (!ok) {
      const evidence = `في سؤال التحقق «${p.text.split('(')[0].trim()}» أجاب ${fmt(val)}`;
      applyMastery(db, s.studentId, concept, 'confirmedGap', evidence);
      s.gaps.push({ conceptId: concept, evidenceAr: evidence, statusAfter: 'red' });
      xray = { gapConceptId: concept, confidence: null, evidenceAr: evidence, errorStepIndex: null, errorDescriptionAr: 'سؤال التحقق أكّد الفجوة المحتملة', steps, candidates: ctx.candidates, verdict: 'confirmed', source: 'local-rules' };
      ctx.gap = concept;
      s.state = 'REMEDIATE';
      out.push(m(`شكراً! الآن عرفت من أين نبدأ: «${cname(db, concept)}».`, 'info'));
      out.push(...(await explainAndExercise(db, s, concept, 'explain', evidence)));
    } else {
      applyMastery(db, s.studentId, concept, 'probeCorrect', `أجاب سؤال التحقق صحيحاً: ${fmt(val)}`);
      xray = { gapConceptId: concept, confidence: null, evidenceAr: `أجاب سؤال التحقق في «${cname(db, concept)}» صحيحاً`, errorStepIndex: null, errorDescriptionAr: 'استُبعدت هذه الفجوة', steps, candidates: ctx.candidates, verdict: 'cleared', source: 'local-rules' };
      ctx.candidates.shift();
      out.push(m('صحيح! 👍', 'feedback'));
      if (ctx.candidates.length) {
        out.push(...startProbe(db, s));
      } else {
        const q = db.questions[ctx.qIndex];
        const target = q.conceptIds[0];
        ctx.gap = target;
        s.state = 'REMEDIATE';
        out.push(m(`أساسياتك جيدة. لنتدرب قليلاً على «${cname(db, target)}» نفسه.`, 'info'));
        out.push(...(await explainAndExercise(db, s, target, 'explain', 'المتطلبات السابقة سليمة')));
      }
    }
  } else if (s.state === 'REMEDIATE' || s.state === 'REASSESS') {
    const ex = ctx.exercise!;
    const ok = checkExercise(ex, val);
    s.attempts.push({ questionId: `EX-${ctx.gap}`, steps, finalAnswer: fmt(val), isCorrect: ok, ruleCandidates: [ctx.gap!], aiGapConceptId: null, aiConfidence: null, aiErrorStep: null, evidenceAr: exerciseText(ex), source: 'local-rules' });
    if (ok && s.state === 'REMEDIATE') {
      applyMastery(db, s.studentId, ctx.gap!, 'remediationCorrect', `حلّ تمرين العلاج: ${exerciseText(ex).replace(/[⟨⟩]/g, '')} = ${fmt(val)}`);
      s.state = 'REASSESS';
      const next = pickExercise(db, ctx.gap!, ctx);
      ctx.exercise = next;
      ctx.hints = 0;
      ctx.pendingPrompt = `سؤال جديد بلا تلميحات: ${exerciseText(next)}`;
      out.push(m('ممتاز! 🌱 الآن لنتأكد أن الفهم ثابت بسؤال جديد.', 'feedback'), m(ctx.pendingPrompt, 'exercise'));
    } else if (ok) {
      applyMastery(db, s.studentId, ctx.gap!, 'reassessCorrect', `أعاد التقييم بنجاح: ${exerciseText(ex).replace(/[⟨⟩]/g, '')} = ${fmt(val)}`);
      const g = s.gaps.find((x) => x.conceptId === ctx.gap);
      if (g) g.statusAfter = 'green';
      s.state = 'BACK_TO_LESSON';
      const q = db.questions[ctx.qIndex];
      ctx.pendingPrompt = `لنعد إلى السؤال الأصلي: احسب ${math(q.text)}`;
      out.push(m(`رائع! أتقنت «${cname(db, ctx.gap!)}» ✅`, 'feedback'), m(ctx.pendingPrompt, 'question'));
    } else if (ctx.hints < 2) {
      out.push(m('اقتربت! لنفكر معاً.', 'feedback'), await hint(db, s));
    } else if (ctx.loops < 2) {
      ctx.loops++;
      s.state = 'REMEDIATE';
      out.push(...(await explainAndExercise(db, s, ctx.gap!, 'simpler', '')));
    } else {
      s.gaps.push({ conceptId: ctx.gap!, evidenceAr: 'لم يتمكن من حل تمارين العلاج بعد محاولتين — يحتاج متابعة من المعلم', statusAfter: 'red' });
      out.push(m('لقد بذلت جهداً رائعاً اليوم 💪 سأخبر معلمك ليساعدك في هذه النقطة في الحصة القادمة. لننتقل إلى السؤال التالي.', 'info'));
      out.push(...nextDiagnostic(db, s));
    }
  }

  s.messages.push(...out);
  return { messages: out, xray };
}

export function simplifyText(f: [number, number]) {
  return fmt(simplify(f));
}
