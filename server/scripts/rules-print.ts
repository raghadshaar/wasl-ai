// Print the textbook rule excerpts that ground each concept (needs data/textbooks/*.json).
import { conceptRules } from '../src/textbooks.js';
for (const c of ['F1', 'F2', 'F3', 'F4', 'T1', 'T2', 'T3', 'T4']) console.log(c, JSON.stringify(conceptRules(c).map((r) => `${r.page}: ${r.text.slice(0, 100)}`)));
