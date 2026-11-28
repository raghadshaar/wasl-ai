// `npm run test:engine` — Layer 1 flow for Student A (no AI): wrong -> PROBE -> REMEDIATE -> REASSESS -> back to lesson.
process.env.AI_DISABLED = '1';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { extractFinal, fracEq, checkExercise } from '../src/engine/fractions.js';
import { handleMessage, startSession } from '../src/engine/session.js';
import type { Db } from '../src/data.js';

// parsing utils
assert.deepEqual(extractFinal('1/2 = 2/4\n2/4 + 1/4 = ٣/٤'), [3, 4]);
assert.ok(fracEq(extractFinal('0.75')!, [3, 4]));
assert.equal(extractFinal('ليش نوحد المقامات؟'), null);
assert.ok(checkExercise({ kind: 'equiv', a: [1, 3], den: 6 }, [2, 1]));
assert.ok(checkExercise({ kind: 'op', a: [1, 2], op: '+', b: [1, 3] }, [5, 6]));
console.log('✓ parsing/verification');

const db: Db = JSON.parse(fs.readFileSync(new URL('../data/seed.json', import.meta.url), 'utf-8'));
const s = startSession(db, 's01');
const say = async (t: string) => {
  const r = await handleMessage(db, s, t);
  console.log(`> ${t.replace(/\n/g, ' | ')}  => [${s.state}] ${r.xray ? `xray:${r.xray.verdict}/${r.xray.gapConceptId}` : ''}`);
  return r;
};
let r = await say('1/2 = 1/4\n1/4 + 1/4 = 2/4'); // ambiguous [F1,F2] -> PROBE F1
assert.equal(s.state, 'PROBE');
r = await say('1'); // probe F1 wrong -> confirmed gap F1 -> REMEDIATE
assert.equal(s.state, 'REMEDIATE');
assert.equal(db.mastery.s01.F1.status, 'red');
r = await say('ليش لازم نضرب البسط؟'); // free question keeps state
assert.equal(s.state, 'REMEDIATE');
r = await say('1'); // wrong -> hint
assert.equal(r.messages.some((m) => m.kind === 'hint'), true);
r = await say('2'); // 1/3 = ?/6 -> 2 correct -> REASSESS
assert.equal(s.state, 'REASSESS');
r = await say('6/8'); // 3/4 = ?/8 -> correct -> BACK_TO_LESSON
assert.equal(s.state, 'BACK_TO_LESSON');
assert.equal(db.mastery.s01.F1.status, 'green');
r = await say('3/4'); // original question correct -> next question
assert.equal(s.state, 'DIAGNOSTIC');
assert.equal(s.ctx!.qIndex, 1);
r = await say('2/9'); // Q2 single candidate F2 -> likely -> REMEDIATE
assert.equal(s.state, 'REMEDIATE');
assert.equal(db.mastery.s01.F2.status, 'yellow');
console.log('✓ Student A flow (Layer 1):', JSON.stringify(Object.fromEntries(Object.entries(db.mastery.s01).map(([k, v]) => [k, `${v.score}/${v.status}`]))));
