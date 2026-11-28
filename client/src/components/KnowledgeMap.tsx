import React from 'react';
import { STATUS, statusOf, type Concept, type Mastery } from '../lib';

// Fixed layout for the 4-concept fractions graph. RTL: prerequisites on the right, targets on the left.
const POS: Record<string, [number, number]> = { F1: [330, 130], F2: [200, 130], F3: [70, 60], F4: [70, 200] };

interface Props {
  concepts: Concept[];
  mastery: Mastery;
  /** Class mode: label each node with "% weak" instead of the student's score. */
  classStats?: Record<string, { pctWeak: number; weak: number }>;
}

export default function KnowledgeMap({ concepts, mastery, classStats }: Props) {
  const [selected, setSelected] = React.useState<string | null>(null);
  const prev = React.useRef<Mastery>(mastery);
  const [pulse, setPulse] = React.useState<Record<string, number>>({});
  React.useEffect(() => {
    const changed: Record<string, number> = {};
    for (const c of concepts) if (prev.current[c.id]?.status !== mastery[c.id]?.status) changed[c.id] = Date.now();
    if (Object.keys(changed).length) setPulse((p) => ({ ...p, ...changed }));
    prev.current = mastery;
  }, [mastery, concepts]);

  const sel = concepts.find((c) => c.id === selected);
  return (
    <div>
      <svg viewBox="0 0 400 260" className="w-full" role="img" aria-label="خريطة المعرفة">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" fill="var(--text-muted)" />
          </marker>
        </defs>
        {concepts.flatMap((c) =>
          c.prerequisites.map((p) => {
            const [x1, y1] = POS[p], [x2, y2] = POS[c.id];
            const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), r = 36;
            return <line key={p + c.id} x1={x1 + (dx / len) * r} y1={y1 + (dy / len) * r} x2={x2 - (dx / len) * (r + 4)} y2={y2 - (dy / len) * (r + 4)} stroke="var(--text-muted)" strokeWidth={1.5} strokeOpacity={0.6} markerEnd="url(#arrow)" />;
          }),
        )}
        {concepts.map((c) => {
          const [x, y] = POS[c.id];
          const st = STATUS[statusOf(mastery[c.id])];
          const cs = classStats?.[c.id];
          const fill = classStats ? (cs && cs.pctWeak >= 40 ? STATUS.red.color : cs && cs.pctWeak >= 20 ? STATUS.yellow.color : STATUS.green.color) : st.color;
          return (
            <g key={c.id} role="button" tabIndex={0} aria-label={`${c.nameAr}: ${st.label}`} onClick={() => setSelected(c.id)} onKeyDown={(e) => e.key === 'Enter' && setSelected(c.id)} style={{ cursor: 'pointer' }}>
              <circle key={pulse[c.id] ?? 0} className={pulse[c.id] ? 'node-pulse' : ''} cx={x} cy={y} r={34} fill={fill} fillOpacity={0.18} stroke={fill} strokeWidth={selected === c.id ? 4 : 2.5} style={{ transition: 'fill 600ms, stroke 600ms' }} />
              <text x={x} y={y - 4} textAnchor="middle" fontSize="20" fontWeight={800} fill={fill} style={{ transition: 'fill 600ms' }}>
                {classStats ? `${cs?.pctWeak ?? 0}%` : st.icon}
              </text>
              <text x={x} y={y + 16} textAnchor="middle" fontSize="10" fill="var(--text-muted)">{classStats ? 'يحتاج دعماً' : mastery[c.id]?.score ?? ''}</text>
              <text x={x} y={y + 52} textAnchor="middle" fontSize="12" fontWeight={700} fill="var(--text)">{c.nameAr}</text>
            </g>
          );
        })}
      </svg>
      <div className="flex flex-wrap gap-3 justify-center text-xs muted">
        {(['green', 'yellow', 'red', 'gray'] as const).map((s) => (
          <span key={s} className="inline-flex items-center gap-1"><b style={{ color: STATUS[s].color }}>{STATUS[s].icon}</b>{STATUS[s].label}</span>
        ))}
      </div>
      {sel && !classStats && (
        <div className="mt-3 p-3 rounded-xl text-sm" style={{ background: 'var(--surface-2)' }}>
          <b>{sel.nameAr}</b> — {STATUS[statusOf(mastery[sel.id])].label}
          <div className="muted">{mastery[sel.id]?.lastEvidence ? `آخر دليل: ${mastery[sel.id]!.lastEvidence}` : 'لا توجد أدلة بعد.'}</div>
        </div>
      )}
    </div>
  );
}
