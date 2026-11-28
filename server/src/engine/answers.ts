// Generic answer reading + exercise rendering/checking for every lesson (fractions and triangles).
// Numbers are verified by arithmetic; word answers (angle/triangle types, yes/no) by normalized keyword matching.
import type { ChoiceSet, Exercise, Question } from '../data.js';
import { checkExercise, exerciseText as fracText, extractFinal, fmt, fracEq, parseValue, validExercise as validFrac, type Frac, type FracExercise } from './fractions.js';

export interface Answer { num: Frac | null; choice: string | null; display: string }
export type Expect = 'num' | ChoiceSet;

const strip = (s: string) => s.replace(/[ً-ْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه');
// Order matters: «لا يمكن» must win over «يمكن».
const CHOICES: Record<ChoiceSet, { value: string; re: RegExp }[]> = {
  angleType: [
    { value: 'منفرجة', re: /منفرج/ },
    { value: 'قائمة', re: /قايم|قائم/ },
    { value: 'حادة', re: /حاد/ },
  ],
  triType: [
    { value: 'منفرج الزاوية', re: /منفرج/ },
    { value: 'قائم الزاوية', re: /قايم|قائم/ },
    { value: 'حاد الزوايا', re: /حاد/ },
  ],
  yesNo: [
    { value: 'لا', re: /(^|\s)(لا|كلا)(\s|$|[،.!؟])|لا يمكن|مش ممكن|غير ممكن|مستحيل|ما بصير/ },
    { value: 'نعم', re: /نعم|ايوه|اه(\s|$)|يمكن|ممكن|بصير/ },
  ],
};
const DONT_KNOW = /(لا|ما|مش)\s*(اعرف|بعرف|عارف|أعرف)|مش فاهم|لم افهم|لم أفهم/;

/** Read the student's final answer for the expected type, or null when the message is not an answer (=> free question). */
export function readAnswer(text: string, expect: Expect): Answer | null {
  if (DONT_KNOW.test(text)) return null;
  if (expect === 'num') {
    const v = extractFinal(text.replace(/[°ْ]|درجة|درجات/g, ' '));
    return v ? { num: v, choice: null, display: fmt(v) } : null;
  }
  const t = strip(text);
  for (const opt of CHOICES[expect]) if (opt.re.test(t)) return { num: null, choice: opt.value, display: opt.value };
  return null;
}

/** Compare an answer with a target written as "3/4", "70" or a choice value. */
export function sameAnswer(a: Answer, target: string, expect: Expect): boolean {
  if (expect !== 'num') return a.choice === target;
  const t = parseValue(target);
  return !!(a.num && t && fracEq(a.num, t));
}
export const expectOf = (q: Question): Expect => q.choiceSet ?? 'num';

// ---------------- exercises ----------------
const deg = (n: number) => `${n}°`;
const isFrac = (ex: Exercise): ex is FracExercise => ex.kind === 'op' || ex.kind === 'equiv' || ex.kind === 'lcm';

export function exerciseExpect(ex: Exercise): Expect {
  if (ex.kind === 'angleType') return 'angleType';
  if (ex.kind === 'triType') return 'triType';
  if (ex.kind === 'canTri') return 'yesNo';
  return 'num';
}

export function exerciseText(ex: Exercise): string {
  if (isFrac(ex)) return fracText(ex);
  switch (ex.kind) {
    case 'sub': return `احسب: ⟨${ex.a} - ${ex.b}⟩`;
    case 'missing': return `مثلث فيه زاويتان قياسهما ⟨${deg(ex.angles[0])}⟩ و ⟨${deg(ex.angles[1])}⟩. ما قياس الزاوية الثالثة؟`;
    case 'angleType': return `زاوية قياسها ⟨${deg(ex.angle)}⟩. ما نوعها؟ (حادة / قائمة / منفرجة)`;
    case 'triType': return `مثلث قياسات زواياه ${ex.angles.map((x) => `⟨${deg(x)}⟩`).join(' و ')}. ما نوعه حسب زواياه؟ (حاد الزوايا / قائم الزاوية / منفرج الزاوية)`;
    case 'canTri': return `هل يمكن رسم مثلث قياسات زواياه ${ex.angles.map((x) => `⟨${deg(x)}⟩`).join(' و ')}؟ (نعم / لا)`;
  }
}

/** The correct answer, computed (never stored), as a target string for sameAnswer. */
export function exerciseTarget(ex: Exercise): string | null {
  switch (ex.kind) {
    case 'sub': return String(ex.a - ex.b);
    case 'missing': return String(180 - ex.angles[0] - ex.angles[1]);
    case 'angleType': return ex.angle < 90 ? 'حادة' : ex.angle === 90 ? 'قائمة' : 'منفرجة';
    case 'triType': { const mx = Math.max(...ex.angles); return mx < 90 ? 'حاد الزوايا' : mx === 90 ? 'قائم الزاوية' : 'منفرج الزاوية'; }
    case 'canTri': return ex.angles.reduce((a, b) => a + b, 0) === 180 ? 'نعم' : 'لا';
    default: return null; // fraction kinds are checked by checkExercise
  }
}

export function checkEx(ex: Exercise, a: Answer): boolean {
  if (isFrac(ex)) return !!a.num && checkExercise(ex, a.num);
  return sameAnswer(a, exerciseTarget(ex)!, exerciseExpect(ex));
}

/** Validate an AI-proposed exercise of any kind (small positive integers, a real triangle where required). */
export function validExercise(ex: any): ex is Exercise {
  if (validFrac(ex)) return true;
  const ang = (n: any) => Number.isInteger(n) && n > 0 && n < 180;
  if (!ex || typeof ex !== 'object') return false;
  switch (ex.kind) {
    case 'sub': return Number.isInteger(ex.a) && Number.isInteger(ex.b) && ex.a > ex.b && ex.b > 0 && ex.a <= 360;
    case 'missing': return Array.isArray(ex.angles) && ex.angles.length === 2 && ex.angles.every(ang) && ex.angles[0] + ex.angles[1] < 180;
    case 'angleType': return ang(ex.angle);
    case 'triType': return Array.isArray(ex.angles) && ex.angles.length === 3 && ex.angles.every(ang) && ex.angles.reduce((a: number, b: number) => a + b, 0) === 180;
    case 'canTri': return Array.isArray(ex.angles) && ex.angles.length === 3 && ex.angles.every(ang);
  }
  return false;
}
