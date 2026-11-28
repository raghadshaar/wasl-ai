// Teacher-created Interactive Learning Tools.
// Flow: objective -> Gemini recommends a template + drafts a SPEC -> server validates (allowed template, required fields,
// math verified in code) -> one repair attempt -> else a deterministic template draft. Teacher edits, previews, publishes.
// Students only ever run predefined components driven by the validated spec. Published activities work without Gemini.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Express } from 'express';
import { readDb, scope, writeDb, type ActivityConfig, type ActivitySpec, type ActivityStepKind, type ActivityTemplate, type Db, type LessonPack } from './data.js';
import { callGemini } from './ai/gemini.js';
import { runtime } from './ai/agents.js';
import { applyMastery } from './engine/mastery.js';
import { conceptRules } from './textbooks.js';

const PROMPTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'prompts');
const prompt = (name: string) => fs.readFileSync(path.join(PROMPTS, `${name}.md`), 'utf-8');
const aiOn = () => process.env.AI_DISABLED !== '1' && runtime.aiEnabled;

export const SEQUENCE: Record<ActivitySpec['method'], ActivityStepKind[]> = {
  inquiry: ['predict', 'explore', 'observe', 'conclude'], // guided inquiry
  practice: ['demo', 'independent'], // explanation + practice
};
export const TEMPLATE_AR: Record<ActivityTemplate, string> = {
  fractionBars: 'نموذج بصري قابل للتحريك: أشرطة الكسور',
  triangleAngles: 'نموذج بصري قابل للتحريك: زوايا المثلث',
};
/** Templates allowed for a lesson (only templates that fully work are listed). */
export const templatesFor = (L: LessonPack): ActivityTemplate[] => (L.lesson.id === 'L-TRI-1' ? ['triangleAngles'] : ['fractionBars']);

// ---------------- validation (math verified in code) ----------------
const int = (n: unknown): n is number => Number.isInteger(n);
export function configError(template: ActivityTemplate, c: any): string | null {
  if (!c || typeof c !== 'object') return 'الإعدادات مفقودة';
  if (template === 'fractionBars') {
    const [n, d] = Array.isArray(c.base) ? c.base : [];
    if (!int(n) || !int(d) || n < 1 || d < 2 || n >= d || d > 12) return 'الكسر الأساسي يجب أن يكون كسراً حقيقياً مقامه بين ٢ و١٢';
    if (!int(c.parts) || c.parts < 2 || c.parts > 12) return 'عدد أجزاء الشريط الثاني بين ٢ و١٢';
    if (c.parts === d) return 'يجب أن يختلف عدد أجزاء الشريط الثاني عن مقام الكسر';
    if (c.parts % d !== 0) return `لا يمكن تمثيل ${n}/${d} بشريط من ${c.parts} أجزاء: يجب أن يكون عدد الأجزاء من مضاعفات ${d}`;
    return null;
  }
  if (!int(c.a) || !int(c.b) || c.a < 10 || c.b < 10 || c.a > 150 || c.b > 150) return 'الزاويتان أعداد صحيحة بين ١٠° و١٥٠°';
  if (c.a + c.b > 170) return 'مجموع الزاويتين يجب ألا يتجاوز ١٧٠° لتبقى الزاوية الثالثة ١٠° على الأقل';
  return null;
}
/** The correct checkpoint answer, computed: shaded parts (fractions) or the third angle (triangles). */
export function expectedAnswer(template: ActivityTemplate, c: any): number {
  return template === 'fractionBars' ? (c.base[0] * c.parts) / c.base[1] : 180 - c.a - c.b;
}
export function specErrors(spec: Partial<ActivitySpec>, L: LessonPack): string[] {
  const errs: string[] = [];
  if (!spec.template || !templatesFor(L).includes(spec.template)) errs.push('قالب غير متاح لهذا الدرس');
  if (!spec.title?.trim()) errs.push('العنوان مطلوب');
  if (!spec.skillId || !L.concepts.some((c) => c.id === spec.skillId)) errs.push('المهارة غير موجودة في الدرس');
  if (spec.method !== 'inquiry' && spec.method !== 'practice') errs.push('طريقة التدريس غير معروفة');
  if (spec.template) {
    const e1 = configError(spec.template, spec.config);
    if (e1) errs.push(`النشاط: ${e1}`);
    const e2 = configError(spec.template, spec.checkpoint?.config);
    if (e2) errs.push(`سؤال التحقق: ${e2}`);
    if (!e1 && !e2 && JSON.stringify(spec.config) === JSON.stringify(spec.checkpoint?.config)) errs.push('سؤال التحقق يجب أن يكون جديداً (مختلفاً عن النشاط)');
  }
  const kinds = (spec.steps ?? []).map((s) => s.kind).join(',');
  if (spec.method && kinds !== SEQUENCE[spec.method].join(',')) errs.push('ترتيب الخطوات لا يطابق طريقة التدريس');
  if ((spec.steps ?? []).some((s) => !s.instruction?.trim())) errs.push('كل خطوة تحتاج تعليمات');
  if (!spec.checkpoint?.question?.trim()) errs.push('سؤال التحقق مطلوب');
  if (spec.template && spec.config && !configError(spec.template, spec.config))
    (spec.steps ?? []).forEach((st, i) => {
      if (mentionsForeignNumber(st.instruction + ' ' + st.hints.join(' '), spec.template!, spec.config)) errs.push(`الخطوة ${i + 1} تذكر أرقاماً لا تطابق إعدادات النشاط — عدّلها أو أعد توليدها`);
    });
  return errs;
}


/** Numbers a step may mention for a given config (operands, results, 180, small step numbers). */
function allowedNumbers(t: ActivityTemplate, c: any): Set<number> {
  const set = new Set<number>([1, 2, 3, 180, 90, 360]);
  if (t === 'fractionBars') {
    const [n, d] = c.base, f = c.parts / d;
    [n, d, c.parts, n * f, f].forEach((x) => set.add(x));
  } else {
    [c.a, c.b, c.a + c.b, 180 - c.a - c.b].forEach((x) => set.add(x));
  }
  return set;
}
/** True when a text mentions a number that does not belong to this config (e.g. «٤٠°» when the angles are 50° and 60°). */
export function mentionsForeignNumber(text: string, t: ActivityTemplate, c: any): boolean {
  const ok = allowedNumbers(t, c);
  const nums = (text.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).match(/\d+/g) ?? []).map(Number);
  return nums.some((x) => !ok.has(x));
}

// ---------------- deterministic template draft (fallback; also the "editable template") ----------------
const STEP_TEXT: Record<ActivityTemplate, Record<ActivityStepKind, (c: any) => { instruction: string; hints: string[] }>> = {
  fractionBars: {
    predict: (c) => ({ instruction: `الشريط الأول يمثّل ${c.base[0]}/${c.base[1]}. إذا قسمنا شريطاً مماثلاً إلى ${c.parts} أجزاء متساوية، كم جزءاً نظلّل ليغطي المساحة نفسها؟`, hints: [] }),
    explore: (c) => ({ instruction: `ظلّل أجزاء الشريط الثاني (${c.parts} أجزاء) حتى يصل التظليل إلى المكان نفسه في الشريط الأول.`, hints: ['قارِن نهاية الجزء المظلّل في الشريطين. هل يصل التظليل إلى المكان نفسه؟', `كل جزء من الشريط الأول يساوي ${c.parts / c.base[1]} أجزاء من الشريط الثاني.`] }),
    observe: (c) => ({ instruction: `لاحِظ: ${c.base[0]}/${c.base[1]} = ${(c.base[0] * c.parts) / c.base[1]}/${c.parts}. ما الذي تغيّر؟ وما الذي بقي ثابتاً؟`, hints: [] }),
    conclude: () => ({ instruction: 'عندما نضرب البسط والمقام في العدد نفسه نحصل على كسر مكافئ: يتغيّر عدد الأجزاء وحجمها، وتبقى المساحة المظلّلة نفسها.', hints: [] }),
    demo: (c) => ({ instruction: `مثال محلول: ${c.base[0]}/${c.base[1]} = ${(c.base[0] * c.parts) / c.base[1]}/${c.parts}، لأننا ضربنا البسط والمقام في ${c.parts / c.base[1]}. لاحِظ أن التظليل يصل إلى المكان نفسه.`, hints: [] }),
    independent: (c) => ({ instruction: `دورك: ظلّل في الشريط الثاني (${c.parts} أجزاء) كسراً يساوي ${c.base[0]}/${c.base[1]}.`, hints: [`بكم ضربنا المقام لنصل إلى ${c.parts}؟`, 'اضرب البسط في العدد نفسه، ثم ظلّل هذا العدد من الأجزاء.'] }),
  },
  triangleAngles: {
    predict: () => ({ instruction: 'توقّع: كم يساوي مجموع قياسات زوايا المثلث الثلاث بالدرجات؟', hints: [] }),
    explore: () => ({ instruction: 'غيّر الزاويتين أ و ب، وراقب الزوايا الثلاث بعد «قصّها» ووضعها متجاورة على خط مستقيم. جرّب مثلثين مختلفين على الأقل.', hints: ['هل ملأت الزوايا الثلاث نصف دائرة كاملة؟', 'نصف الدائرة زاوية مستقيمة قياسها ١٨٠°.'] }),
    observe: () => ({ instruction: 'لاحِظ: مهما تغيّر شكل المثلث، تملأ زواياه الثلاث زاوية مستقيمة. ماذا تستنتج عن مجموعها؟', hints: [] }),
    conclude: () => ({ instruction: 'مجموع زوايا المثلث = ١٨٠°. لإيجاد زاوية مجهولة: نجمع الزاويتين المعلومتين ونطرح المجموع من ١٨٠.', hints: [] }),
    demo: (c) => ({ instruction: `مثال محلول: مثلث فيه زاويتان ${c.a}° و ${c.b}°. المجموع ${c.a + c.b}°، والثالثة = ١٨٠ − ${c.a + c.b} = ${180 - c.a - c.b}°.`, hints: [] }),
    independent: (c) => ({ instruction: `دورك: مثلث فيه زاويتان ${c.a}° و ${c.b}°. ما قياس الزاوية الثالثة؟`, hints: ['اجمع الزاويتين المعلومتين أولاً.', 'اطرح المجموع من ١٨٠.'] }),
  },
};
const DEFAULT_CONFIG: Record<ActivityTemplate, { config: ActivityConfig; checkpoint: ActivityConfig }> = {
  fractionBars: { config: { base: [1, 3], parts: 6 }, checkpoint: { base: [3, 4], parts: 8 } },
  triangleAngles: { config: { a: 60, b: 50 }, checkpoint: { a: 45, b: 85 } },
};
const checkpointQuestion = (t: ActivityTemplate, c: any) =>
  t === 'fractionBars' ? `ظلّل في الشريط الثاني (${c.parts} أجزاء) كسراً يساوي ${c.base[0]}/${c.base[1]}.` : `مثلث فيه زاويتان ${c.a}° و ${c.b}°. ما قياس الزاوية الثالثة؟`;
const checkpointExplanation = (t: ActivityTemplate, c: any) =>
  t === 'fractionBars' ? `${c.base[0]}/${c.base[1]} = ${(c.base[0] * c.parts) / c.base[1]}/${c.parts} لأننا ضربنا البسط والمقام في ${c.parts / c.base[1]}.` : `${c.a} + ${c.b} = ${c.a + c.b}، و ١٨٠ − ${c.a + c.b} = ${180 - c.a - c.b}°.`;

export function buildSteps(t: ActivityTemplate, method: ActivitySpec['method'], config: any) {
  return SEQUENCE[method].map((kind, i) => ({ id: `s${i + 1}`, kind, ...STEP_TEXT[t][kind](config) }));
}
export function templateDraft(L: LessonPack, skillId: string, objectiveAr: string, method: ActivitySpec['method']): Omit<ActivitySpec, 'id' | 'status' | 'createdAt' | 'updatedAt'> {
  const t = templatesFor(L)[0];
  const { config, checkpoint } = DEFAULT_CONFIG[t];
  const name = L.concepts.find((c) => c.id === skillId)?.nameAr ?? '';
  return {
    lessonId: L.lesson.id, skillId, objectiveAr, method, template: t,
    templateReason: t === 'fractionBars' ? 'لأن الأشرطة تجعل تساوي المساحة المظلّلة مرئياً، وهي طريقة المعلم المعتمدة.' : 'لأن تحريك زوايا المثلث وتجميعها على خط مستقيم هو نشاط الكتاب نفسه (ص ١٠٥).',
    title: `${t === 'fractionBars' ? 'أشرطة الكسور' : 'مختبر زوايا المثلث'}: ${name}`,
    config, steps: buildSteps(t, method, config),
    checkpoint: { question: checkpointQuestion(t, checkpoint), config: checkpoint, explanation: checkpointExplanation(t, checkpoint) },
    source: 'local-rules',
  };
}

// ---------------- Gemini draft (schema-validated, one repair attempt) ----------------
const STEP_SCHEMA = { type: 'OBJECT', properties: { kind: { type: 'STRING', enum: ['predict', 'explore', 'observe', 'conclude', 'demo', 'independent'] }, instruction: { type: 'STRING' }, hints: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['kind', 'instruction', 'hints'] };
const CONFIG_SCHEMA = { type: 'OBJECT', properties: { base: { type: 'ARRAY', items: { type: 'INTEGER' } }, parts: { type: 'INTEGER' }, a: { type: 'INTEGER' }, b: { type: 'INTEGER' } } };
const DRAFT_SCHEMA = {
  type: 'OBJECT',
  properties: {
    templateType: { type: 'STRING', enum: ['fractionBars', 'triangleAngles'] },
    templateReason: { type: 'STRING' },
    title: { type: 'STRING' },
    config: CONFIG_SCHEMA,
    steps: { type: 'ARRAY', items: STEP_SCHEMA },
    checkpoint: { type: 'OBJECT', properties: { question: { type: 'STRING' }, config: CONFIG_SCHEMA, explanation: { type: 'STRING' } }, required: ['question', 'config', 'explanation'] },
  },
  required: ['templateType', 'templateReason', 'title', 'config', 'steps', 'checkpoint'],
};
const pickConfig = (t: ActivityTemplate, c: any): ActivityConfig => (t === 'fractionBars' ? { base: [c?.base?.[0], c?.base?.[1]], parts: c?.parts } : { a: c?.a, b: c?.b });

export async function geminiDraft(L: LessonPack, skillId: string, objectiveAr: string, method: ActivitySpec['method']) {
  if (!aiOn()) return null;
  const concept = L.concepts.find((c) => c.id === skillId)!;
  // Only the lesson information the tool needs — no student data.
  const input = {
    lesson: L.lesson.title, grade: L.lesson.grade, objective: objectiveAr, skill: concept.nameAr, teacherStyle: L.lesson.teacherStyle,
    teachingMethod: method, requiredStepKinds: SEQUENCE[method], allowedTemplates: templatesFor(L),
    textbook: conceptRules(skillId).map((r) => `ص ${r.page}: ${r.text}`),
  };
  let errors: string[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    const out = await callGemini<any>(prompt('activity'), JSON.stringify(attempt ? { ...input, previousErrors: errors } : input), DRAFT_SCHEMA, { temperature: 0.4 });
    if (!out) return null; // timeout / quota -> caller uses the template draft
    const t = out.templateType as ActivityTemplate;
    const spec: Partial<ActivitySpec> = {
      lessonId: L.lesson.id, skillId, objectiveAr, method, template: t, templateReason: String(out.templateReason ?? ''),
      title: String(out.title ?? ''), config: pickConfig(t, out.config),
      steps: (out.steps ?? []).map((s: any, i: number) => ({ id: `s${i + 1}`, kind: s.kind, instruction: String(s.instruction ?? ''), hints: (s.hints ?? []).map(String).slice(0, 3) })),
      checkpoint: { question: String(out.checkpoint?.question ?? ''), config: pickConfig(t, out.checkpoint?.config), explanation: String(out.checkpoint?.explanation ?? '') },
      source: 'gemini',
    };
    // Any step text that quotes numbers not in its config is replaced by the template text (students must never see a mismatch).
    if (t === 'fractionBars' || t === 'triangleAngles') {
      spec.steps = spec.steps!.map((st) => {
        const safe = STEP_TEXT[t]?.[st.kind];
        return spec.config && !configError(t, spec.config) && mentionsForeignNumber(st.instruction + ' ' + st.hints.join(' '), t, spec.config) ? { ...st, ...safe(spec.config) } : st;
      });
      if (spec.checkpoint && !configError(t, spec.checkpoint.config)) spec.checkpoint.question = checkpointQuestion(t, spec.checkpoint.config); // question text always matches its numbers
    }
    errors = specErrors(spec, L);
    if (!errors.length) {
      spec.checkpoint!.explanation = checkpointExplanation(t, spec.checkpoint!.config); // answers always computed by code
      return spec as Omit<ActivitySpec, 'id' | 'status' | 'createdAt' | 'updatedAt'>;
    }
  }
  return null;
}

// ---------------- routes ----------------
const now = () => new Date().toISOString();
const lessonOfReq = (db: Db, req: any) => scope(db, String(req.query.lesson ?? req.body?.lessonId ?? ''));
const publicView = (a: ActivitySpec) => ({ ...a, templateAr: TEMPLATE_AR[a.template], expected: undefined });

export function registerActivityBuilder(app: Express) {
  // List: teacher sees drafts + published; students (?published=1) only published.
  app.get('/api/custom-activities', (req, res) => {
    const db = readDb();
    const L = lessonOfReq(db, req);
    const list = (db.customActivities ?? []).filter((a) => a.lessonId === L.lesson.id && (req.query.published !== '1' || a.status === 'published'));
    res.json({ templates: templatesFor(L).map((t) => ({ id: t, nameAr: TEMPLATE_AR[t] })), activities: list.map(publicView) });
  });

  app.get('/api/custom-activities/:id', (req, res) => {
    const a = (readDb().customActivities ?? []).find((x) => x.id === req.params.id);
    if (!a) return res.status(404).json({ error: 'not found' });
    res.json(publicView(a));
  });

  // 1) objective (+skill, method) -> draft (Gemini, validated) or editable template draft.
  app.post('/api/custom-activities/draft', async (req, res) => {
    const db = readDb();
    const L = lessonOfReq(db, req);
    const skillId = String(req.body?.skillId ?? '');
    const method = req.body?.method === 'practice' ? 'practice' : 'inquiry';
    const objectiveAr = String(req.body?.objectiveAr ?? '').slice(0, 300);
    if (!L.concepts.some((c) => c.id === skillId) || !objectiveAr) return res.status(400).json({ error: 'اختر هدفاً ومهارة من الدرس' });
    const ai = await geminiDraft(L, skillId, objectiveAr, method);
    const base = ai ?? templateDraft(L, skillId, objectiveAr, method);
    const spec: ActivitySpec = { ...base, id: `act-${crypto.randomUUID().slice(0, 8)}`, status: 'draft', createdAt: now(), updatedAt: now() };
    (db.customActivities ??= []).push(spec); // autosave as draft
    writeDb(db);
    res.json({ activity: publicView(spec), note: ai ? null : 'تعذّر التوليد الآلي الآن، فأنشأنا مسودة من القالب يمكنك تعديلها. لم يُفقد أي شيء أدخلته.' });
  });

  // 2) teacher edits (validated; teacher input is kept even when invalid, with Arabic errors)
  app.put('/api/custom-activities/:id', (req, res) => {
    const db = readDb();
    const a = (db.customActivities ?? []).find((x) => x.id === req.params.id);
    if (!a) return res.status(404).json({ error: 'not found' });
    const L = scope(db, a.lessonId);
    const b = req.body ?? {};
    const next: ActivitySpec = {
      ...a,
      title: typeof b.title === 'string' ? b.title.slice(0, 120) : a.title,
      method: b.method === 'practice' || b.method === 'inquiry' ? b.method : a.method,
      config: b.config ? pickConfig(a.template, b.config) : a.config,
      steps: Array.isArray(b.steps) ? b.steps.map((s: any, i: number) => ({ id: `s${i + 1}`, kind: s.kind, instruction: String(s.instruction ?? '').slice(0, 600), hints: (s.hints ?? []).map(String).slice(0, 3) })) : a.steps,
      checkpoint: b.checkpoint ? { question: String(b.checkpoint.question ?? '').slice(0, 300), config: pickConfig(a.template, b.checkpoint.config), explanation: '' } : a.checkpoint,
      updatedAt: now(),
    };
    if (next.method !== a.method && !Array.isArray(b.steps)) next.steps = buildSteps(a.template, next.method, next.config); // method changes the sequence
    const errors = specErrors(next, L);
    if (!configError(next.template, next.checkpoint.config)) next.checkpoint.question = checkpointQuestion(next.template, next.checkpoint.config); // question always matches its numbers
    const errors2 = specErrors(next, L);
    errors.splice(0, errors.length, ...errors2);
    if (!errors.length) next.checkpoint.explanation = checkpointExplanation(next.template, next.checkpoint.config);
    Object.assign(a, next);
    if (errors.length && a.status === 'published') a.status = 'draft'; // never leave an invalid activity published
    writeDb(db);
    res.json({ activity: publicView(a), errors });
  });

  // 3) regenerate ONE step (keeps every other edit)
  app.post('/api/custom-activities/:id/regenerate-step', async (req, res) => {
    const db = readDb();
    const a = (db.customActivities ?? []).find((x) => x.id === req.params.id);
    const step = a?.steps.find((s) => s.id === req.body?.stepId);
    if (!a || !step) return res.status(404).json({ error: 'not found' });
    const L = scope(db, a.lessonId);
    let source: 'gemini' | 'local-rules' = 'local-rules';
    let fresh = STEP_TEXT[a.template][step.kind](a.config);
    if (aiOn()) {
      const out = await callGemini<{ instruction: string; hints: string[] }>(
        prompt('activity'),
        JSON.stringify({ task: 'regenerate one step only', lesson: L.lesson.title, teacherStyle: L.lesson.teacherStyle, objective: a.objectiveAr, template: a.template, config: a.config, stepKind: step.kind, currentInstruction: step.instruction }),
        { type: 'OBJECT', properties: { instruction: { type: 'STRING' }, hints: { type: 'ARRAY', items: { type: 'STRING' } } }, required: ['instruction', 'hints'] },
        { temperature: 0.7 },
      );
      if (out?.instruction?.trim() && !mentionsForeignNumber(out.instruction + ' ' + (out.hints ?? []).join(' '), a.template, a.config)) { fresh = { instruction: out.instruction.slice(0, 600), hints: (out.hints ?? []).map(String).slice(0, 3) }; source = 'gemini'; }
    }
    Object.assign(step, fresh);
    a.updatedAt = now();
    writeDb(db);
    res.json({ activity: publicView(a), source });
  });

  // 4) publish to the class (only when valid)
  app.post('/api/custom-activities/:id/publish', (req, res) => {
    const db = readDb();
    const a = (db.customActivities ?? []).find((x) => x.id === req.params.id);
    if (!a) return res.status(404).json({ error: 'not found' });
    const errors = specErrors(a, scope(db, a.lessonId));
    if (errors.length) return res.status(400).json({ error: 'صحّح الأخطاء قبل النشر', errors });
    a.status = req.body?.unpublish ? 'draft' : 'published';
    a.updatedAt = now();
    writeDb(db);
    res.json({ activity: publicView(a) });
  });

  app.delete('/api/custom-activities/:id', (req, res) => {
    const db = readDb();
    db.customActivities = (db.customActivities ?? []).filter((x) => x.id !== req.params.id);
    writeDb(db);
    res.json({ ok: true });
  });

  // 5) student result: FIRST checkpoint answer verified by the server -> mastery (same rules as built-in tools)
  app.post('/api/custom-activities/:id/result', (req, res) => {
    const db = readDb();
    const a = (db.customActivities ?? []).find((x) => x.id === req.params.id && x.status === 'published');
    if (!a) return res.status(404).json({ error: 'not found' });
    const { studentId, hintsUsed, completed } = req.body ?? {};
    if (!db.students.some((s) => s.id === studentId)) return res.status(400).json({ error: 'unknown student' });
    const given = Number(req.body?.firstAnswer);
    if (!Number.isInteger(given) || given < 0 || given > 360) return res.status(400).json({ error: 'bad answer' });
    const expected = expectedAnswer(a.template, a.checkpoint.config);
    const firstAttemptCorrect = given === expected;
    const show = (n: number) => (a.template === 'fractionBars' ? `${n}/${(a.checkpoint.config as any).parts}` : `${n}°`);
    const result = {
      id: `act-${Date.now()}`, studentId, activityId: a.id, titleAr: a.title, skillId: a.skillId, completed: !!completed,
      hintsUsed: Math.max(0, Math.min(10, Number(hintsUsed) || 0)), firstAttemptCorrect, firstAttemptAnswer: show(given), at: now(),
    };
    (db.activities ??= []).push(result);
    applyMastery(db, studentId, a.skillId, firstAttemptCorrect ? 'correct' : 'likelyGap',
      firstAttemptCorrect ? `الوسيلة «${a.title}»: أجاب ${show(given)} من المحاولة الأولى دون تلميح` : `الوسيلة «${a.title}»: أجاب ${show(given)} بدلاً من ${show(expected)} في المحاولة الأولى`);
    writeDb(db);
    res.json({ ...result, mastery: db.mastery[studentId] });
  });
}
