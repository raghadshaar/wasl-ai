// `npx tsx scripts/export-excerpts.ts` — writes data/textbook-excerpts.json: ONLY the short rule lines (≤3 per concept,
// with printed page numbers) that the app quotes. Safe to commit; the full extracted book stays local and git-ignored.
import fs from 'node:fs';
import { conceptRules, conceptSourceMeta } from '../src/textbooks.js';
const ids = ['F1', 'F2', 'F3', 'F4', 'T1', 'T2', 'T3', 'T4'];
const out = {
  source: 'كتاب الرياضيات للصف الرابع، الفصل الأول (الطبعة الرابعة ٢٠٢٢) — وزارة التربية والتعليم الفلسطينية',
  note: 'مقتطفات قصيرة فقط (قاعدة أو تعريف لكل مفهوم مع رقم الصفحة) لأغراض تعليمية، وليست نص الكتاب.',
  concepts: Object.fromEntries(ids.map((id) => [id, { ...conceptSourceMeta(id), rules: conceptRules(id) }])),
};
const empty = ids.filter((id) => !out.concepts[id].rules.length);
if (empty.length === ids.length) { console.error('No textbook extracted on this machine — run the extraction first.'); process.exit(1); }
fs.writeFileSync(new URL('../data/textbook-excerpts.json', import.meta.url), JSON.stringify(out, null, 2));
console.log('Wrote data/textbook-excerpts.json', ids.map((id) => `${id}:${out.concepts[id].rules.length}`).join(' '));
