// Live check: Gemini drafts an activity spec that passes server validation.
import 'dotenv/config';
import fs from 'node:fs';
import { geminiDraft } from '../src/activities.js';
import { getLastGeminiCall } from '../src/ai/gemini.js';
import { scope, type Db } from '../src/data.js';
const db: Db = JSON.parse(fs.readFileSync(new URL('../data/seed.json', import.meta.url), 'utf-8'));
for (const [lesson, skill, method] of [['L-FR-1', 'F1', 'inquiry'], ['L-TRI-1', 'T3', 'practice']] as const) {
  const t = Date.now();
  const d = await geminiDraft(scope(db, lesson), skill, 'هدف: ' + skill, method);
  console.log(lesson, method, d ? `OK ${d.template} ${JSON.stringify(d.config)} -> ${JSON.stringify(d.checkpoint.config)} | ${d.title}` : 'NULL', `${Date.now() - t}ms`, JSON.stringify(getLastGeminiCall()).slice(0, 200));
  if (d) console.log('   ', d.steps.map((s) => `${s.kind}: ${s.instruction.slice(0, 70)}`).join('\n    '));
}
