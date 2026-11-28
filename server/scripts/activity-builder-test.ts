// `npx tsx scripts/activity-builder-test.ts` — validation + template drafts for teacher-made activities (no AI, no HTTP).
process.env.AI_DISABLED = '1';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { configError, expectedAnswer, specErrors, templateDraft, buildSteps } from '../src/activities.js';
import { scope, type Db } from '../src/data.js';

const db: Db = JSON.parse(fs.readFileSync(new URL('../data/seed.json', import.meta.url), 'utf-8'));
const FR = scope(db, 'L-FR-1');
const TRI = scope(db, 'L-TRI-1');

// math verified in code
assert.equal(configError('fractionBars', { base: [2, 3], parts: 6 }), null);
assert.ok(configError('fractionBars', { base: [2, 3], parts: 8 })); // 8 is not a multiple of 3
assert.ok(configError('fractionBars', { base: [3, 3], parts: 6 })); // not a proper fraction
assert.ok(configError('triangleAngles', { a: 100, b: 90 })); // no room for a third angle
assert.equal(expectedAnswer('fractionBars', { base: [2, 3], parts: 6 }), 4);
assert.equal(expectedAnswer('triangleAngles', { a: 55, b: 75 }), 50);
console.log('✓ config validation + computed answers');

// template drafts are valid and follow the method's sequence
for (const [L, skill] of [[FR, 'F1'], [TRI, 'T2']] as const) {
  for (const method of ['inquiry', 'practice'] as const) {
    const d = templateDraft(L, skill, 'هدف تجريبي', method);
    assert.deepEqual(specErrors(d, L), [], `${L.lesson.id}/${method}`);
    assert.deepEqual(d.steps.map((s) => s.kind), method === 'inquiry' ? ['predict', 'explore', 'observe', 'conclude'] : ['demo', 'independent']);
  }
}
console.log('✓ template drafts valid for both lessons and both methods');

// teacher errors are caught with Arabic messages; wrong template for the lesson is rejected
const bad = { ...templateDraft(FR, 'F1', 'هدف', 'inquiry'), config: { base: [2, 3], parts: 8 } as any };
assert.ok(specErrors(bad, FR).some((e) => e.includes('مضاعفات')));
const wrongTpl = { ...templateDraft(FR, 'F1', 'هدف', 'inquiry'), template: 'triangleAngles' as const };
assert.ok(specErrors(wrongTpl, FR).some((e) => e.includes('قالب')));
const same = templateDraft(TRI, 'T3', 'هدف', 'practice');
assert.ok(specErrors({ ...same, checkpoint: { ...same.checkpoint, config: same.config } }, TRI).some((e) => e.includes('جديداً')));
assert.equal(buildSteps('triangleAngles', 'practice', { a: 70, b: 40 })[1].instruction.includes('70°'), true);
console.log('✓ invalid edits rejected (non-multiple parts, wrong template, checkpoint = activity)');

// AI text that quotes numbers outside the config is detected (then replaced by the template text)
const { mentionsForeignNumber } = await import('../src/activities.js');
assert.equal(mentionsForeignNumber('احسب الزاوية الثالثة في مثلث زاويتاه ٤٠ و ٦٠', 'triangleAngles', { a: 50, b: 60 }), true);
assert.equal(mentionsForeignNumber('زاويتان ٥٠ و ٦٠، المجموع ١١٠، والثالثة = ١٨٠ − ١١٠', 'triangleAngles', { a: 50, b: 60 }), false);
assert.equal(mentionsForeignNumber('ظلّل 4 أجزاء من 6 لتساوي 2/3', 'fractionBars', { base: [2, 3], parts: 6 }), false);
console.log('✓ number-consistency guard for AI step texts');
