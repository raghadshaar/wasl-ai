import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ---- Types (mirror CLAUDE.md §6) ----
export type ConceptId = 'C1' | 'C2' | 'C3' | 'C4' | 'C5' | 'C6';
export type MasteryStatus = 'gray' | 'red' | 'yellow' | 'green';

export interface Lesson {
  id: string;
  title: string;
  grade: number;
  objectives: string[];
  teacherStyle: string;
}

export interface Concept {
  id: ConceptId;
  nameAr: string;
  description: string;
  prerequisites: ConceptId[];
}

export interface ErrorPattern {
  answer: string;
  gaps: ConceptId[];
  explanationAr: string;
}

export interface Question {
  id: string;
  text: string;
  correctAnswer: string;
  conceptIds: ConceptId[];
  errorPatterns: ErrorPattern[];
  isProbe: boolean;
  probeConceptId?: ConceptId;
}

export interface Student {
  id: string;
  name: string;
  className: string;
}

export interface ConceptMastery {
  score: number;
  status: MasteryStatus;
  lastEvidence: string | null;
  updatedAt: string | null;
}

export type StudentMastery = Partial<Record<ConceptId, ConceptMastery>>;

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
}

export interface Session {
  id: string;
  studentId: string;
  startedAt: string;
  endedAt: string | null;
  state: string;
  messages: { role: 'tutor' | 'student'; text: string; at: string }[];
  attempts: Attempt[];
  summaryAr: string | null;
  gaps: { conceptId: ConceptId; evidenceAr: string; statusAfter: MasteryStatus }[];
  recommendationsAr: string | null;
  teacherStatus: 'pending' | 'confirmed' | 'rejected';
}

export interface Db {
  lesson: Lesson;
  concepts: Concept[];
  questions: Question[];
  students: Student[];
  mastery: Record<string, StudentMastery>;
  sessions: Session[];
}

// ---- File locations ----
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const SEED_PATH = path.join(DATA_DIR, 'seed.json');

/** Copy seed.json → db.json (used on first run and by "reset demo"). */
export function resetDb(): Db {
  fs.copyFileSync(SEED_PATH, DB_PATH);
  return readDb();
}

/** Read the whole database. Creates db.json from the seed if it does not exist. */
export function readDb(): Db {
  if (!fs.existsSync(DB_PATH)) {
    fs.copyFileSync(SEED_PATH, DB_PATH);
  }
  return JSON.parse(fs.readFileSync(DB_PATH, 'utf-8')) as Db;
}

/** Write the whole database (temp file + rename to avoid half-written JSON). */
export function writeDb(db: Db): void {
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmp, DB_PATH);
}

/** Read → mutate → write in one call. */
export function updateDb<T>(fn: (db: Db) => T): T {
  const db = readDb();
  const result = fn(db);
  writeDb(db);
  return result;
}
