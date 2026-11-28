import { RichText, SourceBadge, type Concept, type XRay } from '../lib';

const VERDICT: Record<XRay['verdict'], string> = {
  likely: 'فجوة محتملة → علاج مباشر',
  probe: 'غير مؤكد → سؤال تحقق',
  confirmed: 'أكّدها سؤال التحقق → علاج',
  cleared: 'استُبعدت بعد سؤال التحقق',
};

/** Learning X-Ray: teacher-facing explanation of the diagnosis. Never shown in student mode. */
export default function XRayCard({ xray, concepts }: { xray: XRay; concepts: Concept[] }) {
  const name = (id: string | null) => concepts.find((c) => c.id === id)?.nameAr ?? '—';
  return (
    <div className="card p-4 bubble-in" aria-live="polite">
      <div className="flex items-center justify-between mb-2">
        <h3 className="font-bold">🔬 Learning X-Ray</h3>
        <SourceBadge source={xray.source} />
      </div>
      <div className="text-sm space-y-2">
        <div>فجوة محتملة: <b style={{ color: 'var(--accent)' }}>{name(xray.gapConceptId)}</b></div>
        <div className="muted">{VERDICT[xray.verdict]}</div>
        {xray.confidence !== null && (
          <div>
            <div className="flex justify-between text-xs muted"><span>ثقة تقديرية (ليست معايرة)</span><span>{Math.round(xray.confidence * 100)}%</span></div>
            <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--surface-2)' }}>
              <div className="h-full rounded-full" style={{ width: `${xray.confidence * 100}%`, background: 'var(--secondary)', transition: 'width 600ms' }} />
            </div>
          </div>
        )}
        {xray.steps.length > 0 && (
          <ol className="rounded-xl p-2 space-y-1" style={{ background: 'var(--surface-2)' }}>
            {xray.steps.map((s, i) => (
              <li key={i} className="px-2 rounded-lg" dir="ltr" style={i === xray.errorStepIndex ? { outline: '2px dashed var(--st-weak)', color: 'var(--st-weak)', fontWeight: 700 } : undefined}>
                {i === xray.errorStepIndex ? '⚠ ' : ''}{s}
              </li>
            ))}
          </ol>
        )}
        <div><b>الدليل:</b> <RichText text={xray.evidenceAr} /></div>
        {xray.candidates.length > 0 && <div className="muted text-xs">مرشّحات القواعد: {xray.candidates.map(name).join('، ')}</div>}
        <div className="text-xs muted">تبقى «فجوة محتملة» حتى يؤكدها المعلم.</div>
      </div>
    </div>
  );
}
