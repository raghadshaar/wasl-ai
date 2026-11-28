// Fraction parsing + verification by arithmetic (never string compare).
import type { Exercise } from '../data.js';
export type FracExercise = Extract<Exercise, { kind: 'op' | 'equiv' | 'lcm' }>;

export type Frac = [number, number];

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
export function normalizeDigits(s: string): string {
  return s
    .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
    .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
    .replace(/[÷⁄∕]/g, '/')
    .replace(/٫/g, '.')
    .replace(/−/g, '-');
}

export const gcd = (a: number, b: number): number => (b === 0 ? Math.abs(a) : gcd(b, a % b));
export const lcm = (a: number, b: number) => Math.abs(a * b) / gcd(a, b);
export const simplify = ([n, d]: Frac): Frac => {
  const g = gcd(n, d) || 1;
  return d < 0 ? [-n / g, -d / g] : [n / g, d / g];
};
export const fracEq = (a: Frac, b: Frac) => a[0] * b[1] === b[0] * a[1];
export const fmt = ([n, d]: Frac) => (d === 1 ? String(n) : `${n}/${d}`);

/** Parse one value: "3/4", "0.75", "2", "1 1/2" (mixed). */
export function parseValue(s: string): Frac | null {
  const t = normalizeDigits(s).trim();
  let m = t.match(/^(-?\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (m) {
    const w = +m[1], n = +m[2], d = +m[3];
    if (!d) return null;
    return [w * d + Math.sign(w || 1) * n, d];
  }
  m = t.match(/^(-?\d+)\s*\/\s*(-?\d+)$/);
  if (m) return +m[2] === 0 ? null : [+m[1], +m[2]];
  m = t.match(/^-?\d+(\.\d+)?$/);
  if (m) {
    const dec = m[1] ? m[1].length - 1 : 0;
    const den = 10 ** dec;
    return [Math.round(parseFloat(t) * den), den];
  }
  return null;
}

/**
 * Extract the student's FINAL answer from multi-line steps: last line, value after the last "=".
 * Returns null when no number is present (=> it is a free question / chat, not an answer).
 */
export function extractFinal(text: string): Frac | null {
  const lines = normalizeDigits(text).split(/\n/).map((l) => l.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].replace(/^(x|س|الجواب|الناتج|الحل)\s*[:=]?\s*/i, '');
    const rhs = line.includes('=') ? line.split('=').pop()!.trim() : line;
    const v = parseValue(rhs);
    if (v) return v;
    const all = rhs.match(/-?\d+\s*\/\s*\d+|-?\d+(\.\d+)?/g);
    if (all?.length) {
      const last = parseValue(all[all.length - 1]);
      if (last) return last;
    }
  }
  return null;
}

export function exerciseAnswer(ex: FracExercise): Frac {
  if (ex.kind === 'lcm') return [lcm(ex.dens[0], ex.dens[1]), 1];
  if (ex.kind === 'equiv') return [ex.a[0], ex.a[1]]; // any equivalent fraction (or the numerator, see check)
  const d = lcm(ex.a[1], ex.b[1]);
  const n = ex.a[0] * (d / ex.a[1]) + (ex.op === '+' ? 1 : -1) * ex.b[0] * (d / ex.b[1]);
  return simplify([n, d]);
}

export function exerciseText(ex: FracExercise): string {
  if (ex.kind === 'lcm') return `ما المضاعف المشترك الأصغر للعددين ${ex.dens[0]} و ${ex.dens[1]}؟`;
  if (ex.kind === 'equiv') return `أكمل الكسر المكافئ: ⟨${ex.a[0]}/${ex.a[1]} = ?/${ex.den}⟩`;
  return `احسب: ⟨${ex.a[0]}/${ex.a[1]} ${ex.op} ${ex.b[0]}/${ex.b[1]}⟩`;
}

export function checkExercise(ex: FracExercise, val: Frac): boolean {
  if (ex.kind === 'equiv') {
    const factor = ex.den / ex.a[1];
    if (val[1] === 1 && val[0] === ex.a[0] * factor) return true; // numerator only
    return fracEq(val, ex.a);
  }
  return fracEq(val, exerciseAnswer(ex));
}

/** Validate an AI-proposed exercise: small positive integers, sensible shape, non-negative result. */
export function validExercise(ex: any): ex is FracExercise {
  const ok = (n: any) => Number.isInteger(n) && n > 0 && n <= 20;
  if (!ex || typeof ex !== 'object') return false;
  if (ex.kind === 'lcm') return Array.isArray(ex.dens) && ex.dens.length === 2 && ex.dens.every(ok);
  if (ex.kind === 'equiv')
    return Array.isArray(ex.a) && ex.a.every(ok) && ok(ex.den) && ex.den % ex.a[1] === 0 && ex.den !== ex.a[1];
  if (ex.kind === 'op')
    return (
      (ex.op === '+' || ex.op === '-') &&
      [ex.a, ex.b].every((f: any) => Array.isArray(f) && f.length === 2 && f.every(ok) && f[0] < f[1]) &&
      exerciseAnswer(ex)[0] >= 0
    );
  return false;
}
