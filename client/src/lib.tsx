// Shared types, API client and small UI helpers.
import React from 'react';

export type Status = 'gray' | 'red' | 'yellow' | 'green';
export type Source = 'gemini' | 'local-rules';
export interface ConceptMastery { score: number; status: Status; lastEvidence: string | null; updatedAt: string | null }
export type Mastery = Record<string, ConceptMastery>;
export interface Concept { id: string; nameAr: string; description: string; prerequisites: string[] }
export interface Student { id: string; name: string; className: string; mastery: Mastery }
export interface Message { role: 'tutor' | 'student'; text: string; at: string; kind?: string; source?: Source }
export interface XRay {
  gapConceptId: string | null; confidence: number | null; evidenceAr: string; errorStepIndex: number | null;
  errorDescriptionAr: string; steps: string[]; candidates: string[]; verdict: 'likely' | 'probe' | 'confirmed' | 'cleared'; source: Source;
}

// ---- Selected lesson (per-viewer convenience; every API call is scoped to it) ----
const LESSON_KEY = 'wasl-lesson';
export const DEFAULT_LESSON = 'L-FR-1';
export function getLessonId(): string {
  try { return localStorage.getItem(LESSON_KEY) || DEFAULT_LESSON; } catch { return DEFAULT_LESSON; }
}
export function setLessonId(id: string) {
  try { localStorage.setItem(LESSON_KEY, id); } catch {}
}
/** Interactive tool published for each lesson. */
export const ACTIVITY_INFO: Record<string, { titleAr: string; descAr: string }> = {
  'L-FR-1': { titleAr: 'أشرطة الكسور (الكسور المتكافئة)', descAr: 'جرّب الكسور المتكافئة بيدك' },
  'L-TRI-1': { titleAr: 'مختبر زوايا المثلث (مجموع الزوايا ١٨٠°)', descAr: 'غيّر زوايا المثلث واكتشف مجموعها' },
};

export async function api<T = any>(path: string, body?: unknown, method?: string): Promise<T> {
  const url = `/api${path}${path.includes('?') ? '&' : '?'}lesson=${encodeURIComponent(getLessonId())}`;
  const res = await fetch(url, {
    method: method ?? (body !== undefined ? 'POST' : 'GET'),
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `خطأ ${res.status}`);
  return data as T;
}

export function useApi<T>(path: string | null, deps: unknown[] = []) {
  const [data, setData] = React.useState<T | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [n, setN] = React.useState(0);
  React.useEffect(() => {
    if (!path) return;
    let live = true;
    setError(null);
    api<T>(path).then((d) => live && setData(d)).catch((e) => live && setError(e.message));
    return () => { live = false; };
  }, [path, n, ...deps]);
  return { data, error, reload: () => setN((x) => x + 1) };
}

export const STATUS: Record<Status, { label: string; icon: string; color: string }> = {
  green: { label: 'متمكّن', icon: '✓', color: 'var(--st-strong)' },
  yellow: { label: 'قيد التطور', icon: '◐', color: 'var(--st-dev)' },
  red: { label: 'يحتاج دعماً', icon: '!', color: 'var(--st-weak)' },
  gray: { label: 'لا بيانات', icon: '–', color: 'var(--st-none)' },
};
export const statusOf = (m?: ConceptMastery): Status => m?.status ?? 'gray';

export function SourceBadge({ source }: { source?: Source }) {
  if (!source) return null;
  return source === 'gemini'
    ? <span className="badge badge-gemini" title="ناتج عن نموذج Gemini">✦ Gemini</span>
    : <span className="badge badge-local" title="ناتج عن القواعد المحلية دون ذكاء اصطناعي">⚙ قواعد محلية</span>;
}

export function StatusChip({ m, name }: { m?: ConceptMastery; name?: string }) {
  const s = STATUS[statusOf(m)];
  return (
    <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-bold border" style={{ color: s.color, borderColor: s.color }} title={m?.lastEvidence ?? s.label}>
      <span aria-hidden>{s.icon}</span>{name ?? s.label}{m ? <span className="opacity-70">{m.score}</span> : null}
    </span>
  );
}

/** Renders ⟨math⟩ segments and bare fraction expressions left-to-right inside RTL text. */
export function RichText({ text }: { text: string }) {
  const parts = text.split(/(⟨[^⟩]*⟩|-?\d+\s*\/\s*\d+(?:\s*[+\-=×]\s*(?:-?\d+\s*\/\s*\d+|\?\/\d+|\d+))*)/g);
  return (
    <>
      {parts.map((p, i) =>
        !p ? null : p.startsWith('⟨') ? <span key={i} className="math" dir="ltr">{p.slice(1, -1)}</span>
          : /^-?\d+\s*\/\s*\d+/.test(p) ? <span key={i} className="math" dir="ltr">{p}</span>
          : <React.Fragment key={i}>{p}</React.Fragment>,
      )}
    </>
  );
}
