// Gemini "Layer 2" agents. Each returns validated data or null -> caller uses Layer 1 (local rules).
// Privacy: no student names or ids are ever sent; only educational data.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { callGemini } from './gemini.js';
import { validExercise } from '../engine/answers.js';
import type { Concept, Exercise } from '../data.js';

const PROMPTS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'prompts');
const prompt = (name: string) => fs.readFileSync(path.join(PROMPTS, `${name}.md`), 'utf-8'); // re-read each call: editable live

const AI_ENABLED = () => process.env.AI_DISABLED !== '1' && runtime.aiEnabled;
export const runtime = { aiEnabled: true, turnDeadline: 0 };
/** Remaining AI budget for this student turn; agents are skipped when < 3 s remain. */
const budget = () => (runtime.turnDeadline ? runtime.turnDeadline - Date.now() : 10000);
const opts = (extra: object = {}) => ({ timeoutMs: Math.min(10000, budget()), ...extra }); // toggled from the demo UI to prove the safety net

// ---------- diagnose ----------
export interface Diagnosis {
  isCorrect: boolean;
  errorStepIndex: number;
  errorDescriptionAr: string;
  gapConceptId: string;
  confidence: number;
  evidenceAr: string;
  needsProbe: boolean;
}
export async function aiDiagnose(input: {
  question: string;
  correctAnswer: string;
  steps: string[];
  ruleCandidates: string[];
  concepts: Concept[];
}): Promise<Diagnosis | null> {
  if (!AI_ENABLED() || budget() < 3000) return null;
  const schema = {
    type: 'OBJECT',
    properties: {
      isCorrect: { type: 'BOOLEAN' },
      errorStepIndex: { type: 'INTEGER' },
      errorDescriptionAr: { type: 'STRING' },
      gapConceptId: { type: 'STRING' },
      confidence: { type: 'NUMBER' },
      evidenceAr: { type: 'STRING' },
      needsProbe: { type: 'BOOLEAN' },
    },
    required: ['isCorrect', 'errorStepIndex', 'errorDescriptionAr', 'gapConceptId', 'confidence', 'evidenceAr', 'needsProbe'],
  };
  const out = await callGemini<Diagnosis>(
    prompt('diagnose'),
    JSON.stringify({ ...input, concepts: input.concepts.map(({ id, nameAr, prerequisites }) => ({ id, nameAr, prerequisites })) }),
    schema,
    opts(),
  );
  if (!out || !input.concepts.some((c) => c.id === out.gapConceptId)) return null;
  out.confidence = Math.max(0, Math.min(1, Number(out.confidence) || 0));
  return out;
}

// ---------- tutor ----------
export interface TutorOut { messageAr: string; exercise: Exercise | null }
export async function aiTutor(input: {
  mode: 'explain' | 'hint' | 'simpler';
  concept: { id: string; nameAr: string; description: string };
  teacherStyle: string;
  hintLevel?: number;
  currentExercise?: string;
  evidence?: string;
  textbookRules?: { text: string; page: number | null }[]; // RAG: approved textbook excerpts
}): Promise<TutorOut | null> {
  if (!AI_ENABLED() || budget() < 3000) return null;
  const frac = { type: 'ARRAY', items: { type: 'INTEGER' } };
  const schema = {
    type: 'OBJECT',
    properties: {
      messageAr: { type: 'STRING' },
      exercise: {
        type: 'OBJECT',
        nullable: true,
        properties: {
          kind: { type: 'STRING', enum: ['op', 'equiv', 'lcm', 'sub', 'missing', 'angleType', 'triType', 'canTri'] },
          angles: frac,
          angle: { type: 'INTEGER' },
          a: frac,
          b: frac,
          op: { type: 'STRING', enum: ['+', '-'] },
          den: { type: 'INTEGER' },
          dens: frac,
        },
        required: ['kind'],
      },
    },
    required: ['messageAr'],
  };
  const out = await callGemini<any>(prompt('tutor'), JSON.stringify(input), schema, opts({ temperature: 0.6 }));
  if (!out?.messageAr || typeof out.messageAr !== 'string') return null;
  const lines = out.messageAr.split('\n').filter((l: string) => l.trim()).slice(0, 4).join('\n');
  let exercise: Exercise | null = null;
  if (out.exercise && validExercise(out.exercise)) {
    const e = out.exercise;
    const pick: Record<string, string[]> = { op: ['a', 'op', 'b'], equiv: ['a', 'den'], lcm: ['dens'], sub: ['a', 'b'], missing: ['angles'], angleType: ['angle'], triType: ['angles'], canTri: ['angles'] };
    exercise = Object.fromEntries([['kind', e.kind], ...pick[e.kind].map((k) => [k, e[k]])]) as Exercise; // keep only validated fields
  }
  if (input.mode !== 'hint' && !exercise) return { messageAr: lines, exercise: null }; // caller supplies a bank exercise
  return { messageAr: lines, exercise };
}

// ---------- free question ----------
export async function aiFreeQuestion(input: { question: string; teacherStyle: string; currentStep: string }) {
  if (!AI_ENABLED() || budget() < 3000) return null;
  const schema = {
    type: 'OBJECT',
    properties: { replyAr: { type: 'STRING' }, onTopic: { type: 'BOOLEAN' }, distress: { type: 'BOOLEAN' } },
    required: ['replyAr', 'onTopic', 'distress'],
  };
  return callGemini<{ replyAr: string; onTopic: boolean; distress: boolean }>(prompt('freeQuestion'), JSON.stringify(input), schema, opts());
}

// ---------- summarize ----------
export async function aiSummarize(events: object) {
  if (!AI_ENABLED() || budget() < 3000) return null;
  const schema = {
    type: 'OBJECT',
    properties: { summaryAr: { type: 'STRING' }, recommendationsAr: { type: 'STRING' } },
    required: ['summaryAr', 'recommendationsAr'],
  };
  return callGemini<{ summaryAr: string; recommendationsAr: string }>(prompt('summarize'), JSON.stringify(events), schema);
}

// ---------- class recommendations ----------
export async function aiRecommend(stats: object) {
  if (!AI_ENABLED() || budget() < 3000) return null;
  const schema = {
    type: 'OBJECT',
    properties: { recommendationsAr: { type: 'ARRAY', items: { type: 'STRING' } } },
    required: ['recommendationsAr'],
  };
  const out = await callGemini<{ recommendationsAr: string[] }>(prompt('recommend'), JSON.stringify(stats), schema);
  return out?.recommendationsAr?.length ? out.recommendationsAr.slice(0, 3) : null;
}

// ---------- intervention (Student A vs B) ----------
export async function aiIntervention(input: {
  nextAction: string;
  question: string;
  focusConcept: { id: string; nameAr: string; description: string };
  studentLevel: string; // anonymized: concept levels only
  teacherStyle: string;
}) {
  if (!AI_ENABLED() || budget() < 3000) return null;
  const schema = { type: 'OBJECT', properties: { studentResponseAr: { type: 'STRING' } }, required: ['studentResponseAr'] };
  const out = await callGemini<{ studentResponseAr: string }>(prompt('intervention'), JSON.stringify(input), schema, opts({ temperature: 0.5 }));
  return out?.studentResponseAr ? out.studentResponseAr.split('\n').filter((l) => l.trim()).slice(0, 4).join('\n') : null;
}

// ---------- Monday Brief ----------
export async function aiBrief(stats: object) {
  if (!AI_ENABLED() || budget() < 3000) return null;
  const schema = { type: 'OBJECT', properties: { headlineAr: { type: 'STRING' } }, required: ['headlineAr'] };
  const out = await callGemini<{ headlineAr: string }>(prompt('brief'), JSON.stringify(stats), schema, opts());
  return out?.headlineAr ?? null;
}

// ---------- teacher notes structuring ----------
export async function aiStructureNotes(notes: string) {
  if (!AI_ENABLED() || budget() < 3000) return null;
  const schema = {
    type: 'OBJECT',
    properties: { coveredAr: { type: 'STRING' }, methodAr: { type: 'STRING' }, difficultiesAr: { type: 'STRING' }, reinforcementAr: { type: 'STRING' } },
    required: ['coveredAr', 'methodAr', 'difficultiesAr', 'reinforcementAr'],
  };
  return callGemini<{ coveredAr: string; methodAr: string; difficultiesAr: string; reinforcementAr: string }>(prompt('notes'), JSON.stringify({ notes }), schema, opts());
}
