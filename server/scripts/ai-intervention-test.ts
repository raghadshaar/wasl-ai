// Live check of the intervention agent.
import 'dotenv/config';
import { aiIntervention } from '../src/ai/agents.js';
import { getLastGeminiCall } from '../src/ai/gemini.js';
const t = Date.now();
const r = await aiIntervention({ nextAction: 'hint', question: 'كيف أحسب 1/2 + 1/4؟', focusConcept: { id: 'F3', nameAr: 'جمع الكسور', description: 'x' }, studentLevel: 'الكسور المتكافئة: 88', teacherStyle: 'أشرطة الكسور' });
console.log(Date.now() - t, 'ms', JSON.stringify(r)?.slice(0, 160));
console.log(JSON.stringify(getLastGeminiCall()).slice(0, 300));
