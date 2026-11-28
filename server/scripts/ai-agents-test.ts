// `npm run ai:agents` — live check of the Gemini agents (diagnose + tutor).
import 'dotenv/config';
import fs from 'node:fs';
import { aiDiagnose, aiTutor } from '../src/ai/agents.js';
import { getLastGeminiCall } from '../src/ai/gemini.js';
const db = JSON.parse(fs.readFileSync(new URL('../data/seed.json', import.meta.url), 'utf-8'));
const d = await aiDiagnose({ question: '1/2 + 1/4', correctAnswer: '3/4', steps: ['1/2 = 1/4', '1/4 + 1/4 = 2/4'], ruleCandidates: ['F1', 'F2'], concepts: db.concepts });
console.log('diagnose:', JSON.stringify(d), JSON.stringify(getLastGeminiCall()));
const t = await aiTutor({ mode: 'explain', concept: db.concepts[0], teacherStyle: db.lesson.teacherStyle, evidence: 'كتب 1/2 = 1/4' });
console.log('tutor:', JSON.stringify(t), JSON.stringify(getLastGeminiCall()));
