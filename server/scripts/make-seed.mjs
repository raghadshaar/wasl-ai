// Generates server/data/seed.json (fractions lesson). Run: node scripts/make-seed.mjs
// Content was written by the team by hand (the textbook PDFs were not available in time) and is labeled as such in the UI.
import fs from 'node:fs';

const lesson = {
  id: 'L-FR-1',
  title: 'جمع الكسور وطرحها',
  grade: 4,
  sourceNote: 'القواعد والمصطلحات مستندة إلى كتاب الرياضيات للصف الرابع (الفصل الأول، ٢٠٢٢)، الوحدة الرابعة، ص ٦٨–٧٩. الأسئلة والتمارين أعدّها الفريق.',
  objectives: [
    'أن يكتب الطالب كسوراً مكافئة لكسر معطى',
    'أن يجد الطالب المضاعف المشترك الأصغر لتوحيد المقامات',
    'أن يجمع الطالب كسرين مختلفي المقامات',
    'أن يطرح الطالب كسرين مختلفي المقامات',
  ],
  teacherStyle:
    'أبدأ دائماً بأشرطة الكسور أو خط الأعداد ليرى الطالب الكسر بعينه، ثم أوحّد المقامات باستخدام المضاعف المشترك الأصغر. أطرح سؤالاً يقود الطالب للخطوة التالية ولا أعطي الجواب النهائي.',
};

const concepts = [
  { id: 'F1', nameAr: 'الكسور المتكافئة', description: 'ضرب البسط والمقام في العدد نفسه يعطي كسراً مكافئاً', prerequisites: [] },
  { id: 'F2', nameAr: 'توحيد المقامات (م.م.أ)', description: 'إيجاد المضاعف المشترك الأصغر للمقامات', prerequisites: ['F1'] },
  { id: 'F3', nameAr: 'جمع الكسور', description: 'جمع كسرين بعد توحيد مقاميهما', prerequisites: ['F1', 'F2'] },
  { id: 'F4', nameAr: 'طرح الكسور', description: 'طرح كسرين بعد توحيد مقاميهما', prerequisites: ['F1', 'F2'] },
];

const q = (id, text, answer, conceptIds, errorPatterns) => ({ id, text, answer, conceptIds, errorPatterns, isProbe: false });
const questions = [
  q('Q1', '1/2 + 1/4', '3/4', ['F3', 'F2', 'F1'], [
    { answer: '2/6', gaps: ['F2'], explanationAr: 'جمع البسطين وجمع المقامين بدلاً من توحيد المقامات' },
    { answer: '2/4', gaps: ['F1', 'F2'], explanationAr: 'حوّل 1/2 إلى 1/4 دون ضرب البسط، أو لم يوحّد المقامات بشكل صحيح' },
  ]),
  q('Q2', '1/3 + 1/6', '1/2', ['F3', 'F2', 'F1'], [
    { answer: '2/9', gaps: ['F2'], explanationAr: 'جمع البسطين والمقامين مباشرة' },
    { answer: '2/6', gaps: ['F1'], explanationAr: 'غيّر المقام من 3 إلى 6 دون ضرب البسط' },
  ]),
  q('Q3', '3/4 - 1/2', '1/4', ['F4', 'F2', 'F1'], [
    { answer: '2/2', gaps: ['F2'], explanationAr: 'طرح البسطين والمقامين مباشرة' },
    { answer: '2/4', gaps: ['F1'], explanationAr: 'حوّل 1/2 إلى 1/4 دون ضرب البسط' },
  ]),
  q('Q4', '2/3 + 1/4', '11/12', ['F3', 'F2', 'F1'], [
    { answer: '3/7', gaps: ['F2'], explanationAr: 'جمع البسطين والمقامين مباشرة' },
    { answer: '3/12', gaps: ['F1'], explanationAr: 'وحّد المقام إلى 12 دون تعديل البسطين' },
  ]),
  q('Q5', '5/6 - 1/3', '1/2', ['F4', 'F2', 'F1'], [
    { answer: '4/3', gaps: ['F2'], explanationAr: 'طرح البسطين والمقامين مباشرة' },
    { answer: '4/6', gaps: ['F1'], explanationAr: 'غيّر 1/3 إلى 1/6 دون ضرب البسط' },
  ]),
];

const probes = [
  { id: 'P-F1', text: 'أكمل الكسر المكافئ: 1/2 = ?/4 (اكتب البسط فقط أو الكسر كاملاً)', answer: '1/2', acceptInts: [2], conceptIds: ['F1'], errorPatterns: [], isProbe: true, probeConceptId: 'F1' },
  { id: 'P-F2', text: 'ما المضاعف المشترك الأصغر للعددين 3 و 4؟', answer: '12', conceptIds: ['F2'], errorPatterns: [], isProbe: true, probeConceptId: 'F2' },
  { id: 'P-F3', text: 'احسب: 1/5 + 2/5', answer: '3/5', conceptIds: ['F3'], errorPatterns: [], isProbe: true, probeConceptId: 'F3' },
  { id: 'P-F4', text: 'احسب: 4/7 - 1/7', answer: '3/7', conceptIds: ['F4'], errorPatterns: [], isProbe: true, probeConceptId: 'F4' },
];

// Fallback remedial bank (Layer 1). Exercises are structured; the server computes their answers.
const remedial = {
  F1: {
    explanations: [
      'تخيّل شريطين متساويين: الأول مقسوم إلى جزأين ظلّلنا واحداً (1/2)، والثاني مقسوم إلى 4 أجزاء. كم جزءاً نظلّل ليصل التظليل إلى المكان نفسه؟ هذا هو الكسر المكافئ.',
      'لنحصل على كسر مكافئ نضرب البسط والمقام في العدد نفسه: 1/2 = (1×2)/(2×2) = 2/4. لو ضربنا المقام فقط لتغيّر الكسر!',
    ],
    exercises: [
      { kind: 'equiv', a: [1, 3], den: 6 },
      { kind: 'equiv', a: [3, 4], den: 8 },
      { kind: 'equiv', a: [2, 5], den: 10 },
    ],
    hints: ['بكم ضربنا المقام لنصل إلى المقام الجديد؟', 'اضرب البسط في العدد نفسه الذي ضربت فيه المقام.'],
  },
  F2: {
    explanations: [
      'على خط الأعداد، لا نستطيع جمع أنصاف وأرباع مباشرة لأن القطع مختلفة الطول. نبحث عن قطع متساوية تناسب الكسرين معاً: هذا هو المقام المشترك.',
      'المضاعف المشترك الأصغر لعددين هو أصغر عدد يقبل القسمة على كليهما. مضاعفات 2: 2، 4، 6… ومضاعفات 4: 4، 8… أول عدد مشترك هو 4.',
    ],
    exercises: [
      { kind: 'lcm', dens: [2, 3] },
      { kind: 'lcm', dens: [4, 6] },
      { kind: 'lcm', dens: [3, 5] },
    ],
    hints: ['اكتب أول بضعة مضاعفات لكل عدد.', 'ابحث عن أول عدد يظهر في القائمتين.'],
  },
  F3: {
    explanations: [
      'لجمع كسرين: نوحّد المقامين أولاً، ثم نجمع البسطين ونُبقي المقام كما هو. المقام يخبرنا بحجم القطعة، والبسط بعددها.',
      'باستخدام أشرطة الكسور: حوّل الكسرين إلى قطع من الحجم نفسه، ثم عُدّ القطع كلها.',
    ],
    exercises: [
      { kind: 'op', a: [1, 2], op: '+', b: [1, 3] },
      { kind: 'op', a: [1, 4], op: '+', b: [1, 8] },
      { kind: 'op', a: [2, 5], op: '+', b: [1, 10] },
    ],
    hints: ['ما المقام المشترك للكسرين؟', 'حوّل كل كسر إلى المقام المشترك، ثم اجمع البسطين فقط.'],
  },
  F4: {
    explanations: [
      'لطرح كسرين: نوحّد المقامين أولاً، ثم نطرح البسطين ونُبقي المقام كما هو.',
      'على خط الأعداد: ابدأ من الكسر الأول وارجع إلى الخلف بمقدار الكسر الثاني، بعد أن تكون القطع بالحجم نفسه.',
    ],
    exercises: [
      { kind: 'op', a: [1, 2], op: '-', b: [1, 4] },
      { kind: 'op', a: [2, 3], op: '-', b: [1, 6] },
      { kind: 'op', a: [3, 4], op: '-', b: [1, 8] },
    ],
    hints: ['ما المقام المشترك للكسرين؟', 'حوّل كل كسر إلى المقام المشترك، ثم اطرح البسطين فقط.'],
  },
};

const names = ['أحمد', 'ليان', 'محمد', 'سارة', 'يوسف', 'مريم', 'عمر', 'هبة', 'خالد', 'نور', 'كريم', 'جنى'];
const students = names.map((name, i) => ({ id: `s${String(i + 1).padStart(2, '0')}`, name, className: 'الرابع أ' }));

const statusOf = (s) => (s >= 70 ? 'green' : s >= 40 ? 'yellow' : 'red');
const ev = {
  F1: ['كتب 1/3 = 2/6 بشكل صحيح', 'كتب 1/3 = 1/6 (ضرب المقام فقط)'],
  F2: ['وجد م.م.أ للعددين 4 و 6 = 12', 'جمع 1/2 + 1/3 = 2/5 (جمع المقامين)'],
  F3: ['جمع 1/4 + 1/8 = 3/8', 'كتب 1/2 + 1/4 = 2/6'],
  F4: ['طرح 2/3 - 1/6 = 1/2', 'كتب 3/4 - 1/2 = 2/2'],
};
// Pre-filled mastery: ~60% weak in F2 (common denominator), realistic mix. s01 أحمد = demo (empty), s02 ليان = strong prerequisites.
const scores = {
  s02: { F1: 88, F2: 82, F3: 60 },
  s03: { F1: 72, F2: 30, F3: 35, F4: 40 },
  s04: { F1: 80, F2: 75, F3: 78, F4: 70 },
  s05: { F1: 45, F2: 25, F3: 30 },
  s06: { F1: 70, F2: 35, F3: 45, F4: 38 },
  s07: { F1: 30, F2: 20, F3: 25, F4: 22 },
  s08: { F1: 85, F2: 72, F3: 80, F4: 75 },
  s09: { F1: 60, F2: 32, F3: 40 },
  s10: { F1: 75, F2: 38, F3: 50, F4: 45 },
  s11: { F1: 55, F2: 65, F3: 58 },
  s12: { F1: 78, F2: 28, F3: 33, F4: 30 },
};
const day = (d) => new Date(Date.UTC(2026, 10, 20 + d, 8, 0)).toISOString();
const mastery = { s01: {} };
const sessions = [];
for (const [sid, m] of Object.entries(scores)) {
  mastery[sid] = {};
  for (const [cid, score] of Object.entries(m)) {
    mastery[sid][cid] = { score, status: statusOf(score), lastEvidence: ev[cid][score >= 70 ? 0 : 1], updatedAt: day(3) };
  }
  const weak = Object.entries(m).filter(([, s]) => s < 40).map(([c]) => c);
  sessions.push({
    id: `past-${sid}`,
    studentId: sid,
    startedAt: day(3),
    endedAt: day(3),
    state: 'END',
    messages: [],
    attempts: [],
    summaryAr: weak.length
      ? `تدرّب الطالب على جمع الكسور. ظهرت فجوة محتملة في: ${weak.map((c) => concepts.find((x) => x.id === c).nameAr).join('، ')}.`
      : 'أنهى الطالب التدريب بنجاح وأظهر فهماً جيداً لتوحيد المقامات.',
    gaps: weak.map((c) => ({ conceptId: c, evidenceAr: ev[c][1], statusAfter: 'red' })),
    recommendationsAr: weak.includes('F2') ? 'مراجعة إيجاد المضاعف المشترك الأصغر باستخدام قوائم المضاعفات.' : 'الانتقال إلى مسائل كلامية.',
    teacherStatus: weak.length ? 'pending' : 'confirmed',
    source: 'local-rules',
  });
}

// Teacher-published timeline (what was taught on which school day) — used by the catch-up flow.
lesson.version = 1;
lesson.publishedAt = "2026-11-23T08:00:00.000Z";
lesson.coverage = { F1: "covered", F2: "covered", F3: "covered", F4: "partial" };
const timeline = [
  { date: "2026-11-23", conceptId: "F1", titleAr: "الكسور المتكافئة", summaryAr: "نضرب البسط والمقام في العدد نفسه فنحصل على كسر يساوي الكسر الأصلي، مثل 1/2 = 2/4." },
  { date: "2026-11-24", conceptId: "F2", titleAr: "توحيد المقامات", summaryAr: "نبحث عن المضاعف المشترك الأصغر للمقامين لنحوّل الكسرين إلى قطع بالحجم نفسه." },
  { date: "2026-11-25", conceptId: "F3", titleAr: "جمع الكسور", summaryAr: "نوحّد المقامات، ثم نجمع البسطين ونُبقي المقام كما هو." },
  { date: "2026-11-26", conceptId: "F4", titleAr: "طرح الكسور", summaryAr: "نوحّد المقامات، ثم نطرح البسطين ونُبقي المقام كما هو." },
];
const db = { lesson, timeline, concepts, questions, probes, remedial, students, mastery, sessions };
fs.writeFileSync(new URL('../data/seed.json', import.meta.url), JSON.stringify(db, null, 2));
console.log('seed.json written:', students.length, 'students,', questions.length, 'questions');
