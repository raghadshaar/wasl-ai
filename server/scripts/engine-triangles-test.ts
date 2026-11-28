// `npx tsx scripts/engine-triangles-test.ts` — Layer 1 flow for the triangles lesson (no AI).
process.env.AI_DISABLED = '1';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { handleMessage, startSession } from '../src/engine/session.js';
import { readAnswer, checkEx } from '../src/engine/answers.js';
import type { Db } from '../src/data.js';

// answer reading
assert.equal(readAnswer('لا، لأن المجموع ١٩٠', 'yesNo')?.choice, 'لا');
assert.equal(readAnswer('لا يمكن', 'yesNo')?.choice, 'لا');
assert.equal(readAnswer('نعم يمكن', 'yesNo')?.choice, 'نعم');
assert.equal(readAnswer('لا أعرف', 'yesNo'), null); // "I don't know" is NOT the answer «لا»
assert.equal(readAnswer('مُنفرِج الزاوية', 'triType')?.choice, 'منفرج الزاوية');
assert.deepEqual(readAnswer('50 + 60 = 110\n180 - 110 = ٧٠°', 'num')?.num, [70, 1]);
assert.ok(checkEx({ kind: 'missing', angles: [70, 40] }, readAnswer('70°', 'num')!));
assert.ok(checkEx({ kind: 'triType', angles: [120, 30, 30] }, readAnswer('منفرج', 'triType')!));
console.log('✓ answer reading');

const db: Db = JSON.parse(fs.readFileSync(new URL('../data/seed.json', import.meta.url), 'utf-8'));
const s = startSession(db, 's01', 'L-TRI-1');
assert.equal(s.lessonId, 'L-TRI-1');
const say = async (t: string) => {
  const r = await handleMessage(db, s, t);
  console.log(`> ${t.replace(/\n/g, ' | ')}  => [${s.state}] ${r.xray ? `xray:${r.xray.verdict}/${r.xray.gapConceptId}` : ''}`);
  return r;
};
await say('50 + 60 = 110\n360 - 110 = 250'); // used 360 -> likely gap T2
assert.equal(s.state, 'REMEDIATE');
assert.equal(db.mastery.s01.T2.status, 'yellow');
let r = await say('لا أعرف'); // free question, state unchanged
assert.equal(s.state, 'REMEDIATE');
r = await say('نعم'); // canTri [90,60,40] = 190 -> wrong -> hint
assert.ok(r.messages.some((m) => m.kind === 'hint'));
await say('لا، لأن المجموع 190'); // correct -> REASSESS
assert.equal(s.state, 'REASSESS');
await say('نعم'); // canTri [70,60,50] = 180 -> correct
assert.equal(s.state, 'BACK_TO_LESSON');
assert.equal(db.mastery.s01.T2.status, 'green');
await say('180 - 110 = 70'); // original question
assert.equal(s.state, 'DIAGNOSTIC');
assert.equal(s.ctx!.qIndex, 1);
await say('180 - 35 = 145'); // ignored the right angle -> [T1, T3] -> PROBE T1
assert.equal(s.state, 'PROBE');
await say('حادة'); // 120° is obtuse -> confirmed gap T1
assert.equal(s.state, 'REMEDIATE');
assert.equal(db.mastery.s01.T1.status, 'red');
console.log('✓ Triangles flow (Layer 1):', JSON.stringify(Object.fromEntries(Object.entries(db.mastery.s01).map(([k, v]) => [k, `${v.score}/${v.status}`]))));
