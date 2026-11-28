import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ---- Types (Shared Learning Memory) ----
export type ConceptId = string; // F1..F4
export type MasteryStatus = 'gray' | 'red' | 'yellow' | 'green';
export type AiSource = 'gemini' | 'local-rules';

export interface Lesson {
  id: string;
  title: string;
  grade: number;
  sourceNote: string;
  objectives: string[];
  teacherStyle: string;
  version?: number;
  publishedAt?: string;
  coverage?: Record<ConceptId, 'covered' | 'partial' | 'not_covered'>;
  targetConceptId?: ConceptId;
  compareQuestionAr?: string;
  teacherNotes?: { coveredAr: string; methodAr: string; difficultiesAr: string; reinforcementAr: string; source: AiSource } | null;
}
export interface TimelineEntry { date: string; conceptId: ConceptId; titleAr: string; summaryAr: string }
export interface Concept { id: ConceptId; nameAr: string; description: string; prerequisites: ConceptId[] }
export interface ErrorPattern { answer: string; gaps: ConceptId[]; explanationAr: string }
export interface Question {
  id: string;
  text: string;
  answer: string; // "3/4" or "12"
  acceptInts?: number[];
  promptAr?: string; // full prompt (math in ⟨⟩); defaults to "احسب ⟨text⟩"
  choiceSet?: ChoiceSet; // word answers (e.g. «منفرج الزاوية», «لا»)
  conceptIds: ConceptId[];
  errorPatterns: ErrorPattern[];
  isProbe: boolean;
  probeConceptId?: ConceptId;
}
export type Exercise =
  | { kind: 'op'; a: [number, number]; op: '+' | '-'; b: [number, number] }
  | { kind: 'equiv'; a: [number, number]; den: number }
  | { kind: 'lcm'; dens: [number, number] }
  | { kind: 'sub'; a: number; b: number }
  | { kind: 'missing'; angles: [number, number] }
  | { kind: 'angleType'; angle: number }
  | { kind: 'triType'; angles: [number, number, number] }
  | { kind: 'canTri'; angles: [number, number, number] };
export type ChoiceSet = 'angleType' | 'triType' | 'yesNo';
export interface RemedialEntry { explanations: string[]; exercises: Exercise[]; hints: string[] }

export interface Student { id: string; name: string; className: string }
export interface ConceptMastery { score: number; status: MasteryStatus; lastEvidence: string | null; updatedAt: string | null }
export type StudentMastery = Record<ConceptId, ConceptMastery>;

export interface Attempt {
  questionId: string;
  steps: string[];
  finalAnswer: string | null;
  isCorrect: boolean;
  ruleCandidates: ConceptId[];
  aiGapConceptId: ConceptId | null;
  aiConfidence: number | null;
  aiErrorStep: number | null;
  evidenceAr: string | null;
  source: AiSource;
}
export interface Message {
  role: 'tutor' | 'student';
  text: string;
  at: string;
  kind?: 'question' | 'hint' | 'exercise' | 'explain' | 'feedback' | 'info';
  source?: AiSource;
}
export interface SessionCtx {
  qIndex: number; // position in the diagnostic queue
  candidates: ConceptId[]; // remaining probe candidates
  gap: ConceptId | null; // concept being remediated
  exercise: Exercise | null;
  exerciseIdx: number;
  hints: number;
  loops: number;
  pendingPrompt: string; // what the student must answer now (repeated after free questions)
}
export interface Session {
  id: string;
  studentId: string;
  lessonId?: string;
  startedAt: string;
  endedAt: string | null;
  state: string;
  messages: Message[];
  attempts: Attempt[];
  ctx?: SessionCtx;
  summaryAr: string | null;
  gaps: { conceptId: ConceptId; evidenceAr: string; statusAfter: MasteryStatus }[];
  recommendationsAr: string | null;
  teacherStatus: 'pending' | 'confirmed' | 'rejected';
  source?: AiSource;
}
export interface Db {
  lesson: Lesson;
  timeline: TimelineEntry[];
  concepts: Concept[];
  questions: Question[];
  probes: Question[];
  remedial: Record<ConceptId, RemedialEntry>;
  students: Student[];
  mastery: Record<string, StudentMastery>;
  sessions: Session[];
  activities?: ActivityResult[];
  extraLessons?: Record<string, LessonPack>;
  customActivities?: ActivitySpec[];
}

// ---- Teacher-created interactive activities: a validated SPEC rendered by predefined components (never AI code) ----
export type ActivityTemplate = 'fractionBars' | 'triangleAngles';
export type ActivityStepKind = 'predict' | 'explore' | 'observe' | 'conclude' | 'demo' | 'independent';
/** fractionBars: top bar shows base (n/d); student shades `parts`-bar to an equal amount. triangleAngles: angles a, b (third = 180 − a − b). */
export type ActivityConfig = { base: [number, number]; parts: number } | { a: number; b: number };
export interface ActivitySpec {
  id: string;
  lessonId: string;
  skillId: ConceptId;
  objectiveAr: string;
  title: string;
  method: 'inquiry' | 'practice';
  template: ActivityTemplate;
  templateReason: string;
  config: ActivityConfig;
  steps: { id: string; kind: ActivityStepKind; instruction: string; hints: string[] }[];
  checkpoint: { question: string; config: ActivityConfig; explanation: string };
  status: 'draft' | 'published';
  source: AiSource;
  createdAt: string;
  updatedAt: string;
}

/** One lesson with its own concepts, question bank and timeline. The first lesson lives at the top level of Db. */
export interface LessonPack {
  lesson: Lesson;
  concepts: Concept[];
  questions: Question[];
  probes: Question[];
  remedial: Record<ConceptId, RemedialEntry>;
  timeline: TimelineEntry[];
}
/** Resolve a lesson by id (unknown/empty id => the default lesson). Returned objects are live references into db. */
export function scope(db: Db, lessonId?: string | null): LessonPack {
  const extra = lessonId ? db.extraLessons?.[lessonId] : undefined;
  if (extra) return extra;
  return { lesson: db.lesson, concepts: db.concepts, questions: db.questions, probes: db.probes, remedial: db.remedial, timeline: db.timeline };
}
export function lessonList(db: Db) {
  return [db.lesson, ...Object.values(db.extraLessons ?? {}).map((p) => p.lesson)].map((l) => ({ id: l.id, title: l.title, grade: l.grade }));
}
/** Result of an interactive activity (e.g. fraction bars). Preview runs never create one. */
export interface ActivityResult {
  id: string;
  studentId: string;
  activityId: string;
  titleAr: string;
  skillId: ConceptId;
  completed: boolean;
  hintsUsed: number;
  firstAttemptCorrect: boolean;
  firstAttemptAnswer: string;
  at: string;
}

// ---- File locations ----
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const SEED_PATH = path.join(DATA_DIR, 'seed.json');

export function resetDb(): Db {
  fs.copyFileSync(SEED_PATH, DB_PATH);
  return readDb();
}
export function readDb(): Db {
  if (!fs.existsSync(DB_PATH)) fs.copyFileSync(SEED_PATH, DB_PATH);
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf-8')) as Db;
}
export function writeDb(db: Db): void {
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmp, DB_PATH);
}
