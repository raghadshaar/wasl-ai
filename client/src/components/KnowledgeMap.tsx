import React from 'react';
import { STATUS, statusOf, type Concept, type Mastery } from '../lib';

/**
 * Layered layout from the prerequisite graph (works for any lesson):
 * column = 1 + deepest prerequisite; RTL so foundations sit on the right and targets on the left.
 */
function layout(concepts: Concept[]) {
  const depth: Record<string, number> = {};
  const d = (id: string, seen = new Set<string>()): number => {
    if (depth[id] !== undefined) return depth[id];
    if (seen.has(id)) return 0;
    seen.add(id);
    const c = concepts.find((x) => x.id === id);
    const pre = (c?.prerequisites ?? []).filter((p) => concepts.some((x) => x.id === p));
    return (depth[id] = pre.length ? 1 + Math.max(...pre.map((p) => d(p, seen))) : 0);
  };
  concepts.forEach((c) => d(c.id));
  const cols = Math.max(...Object.values(depth)) + 1;
  const byCol: string[][] = Array.from({ length: cols }, () => []);
  concepts.forEach((c) => byCol[depth[c.id]].push(c.id));
  const rows = Math.max(...byCol.map((c) => c.length));
  const height = Math.max(260, rows * 95 + 40);
  const pos: Record<string, [number, number]> = {};
  byCol.forEach((ids, col) => {
    const x = cols === 1 ? 200 : 330 - (col * 260) / (cols - 1);
    ids.forEach((id, i) => { pos[id] = [x, ((i + 0.5) * (height - 30)) / ids.length]; });
  });
  return { pos, height, depth };
}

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

  const { pos: POS, height, depth } = React.useMemo(() => layout(concepts), [concepts]);
  const sel = concepts.find((c) => c.id === selected);
  return (
    <div>
      <svg viewBox={`0 0 400 ${height}`} className="w-full" role="img" aria-label="خريطة المعرفة">
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0 0L10 5L0 10z" fill="var(--text-muted)" />
          </marker>
        </defs>
        {concepts.flatMap((c) =>
          c.prerequisites.filter((p) => POS[p]).map((p) => {
            const [x1, y1] = POS[p], [x2, y2] = POS[c.id];
            const dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy), r = 34;
            if (Math.abs(depth[c.id] - depth[p]) > 1) {
              // Edge skips a column: curve it above the nodes in between instead of crossing them.
              const cx = (x1 + x2) / 2, cy = Math.min(y1, y2) - 75;
              const a1 = Math.atan2(cy - y1, cx - x1), a2 = Math.atan2(y2 - cy, x2 - cx);
              const sx = x1 + Math.cos(a1) * r, sy = y1 + Math.sin(a1) * r, ex = x2 - Math.cos(a2) * (r + 4), ey = y2 - Math.sin(a2) * (r + 4);
              return <path key={p + c.id} d={`M${sx},${sy} Q${cx},${cy} ${ex},${ey}`} fill="none" stroke="var(--text-muted)" strokeWidth={1.5} strokeOpacity={0.6} markerEnd="url(#arrow)" />;
            }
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
              <circle key={pulse[c.id] ?? 0} className={pulse[c.id] ? 'node-pulse' : ''} cx={x} cy={y} r={30} fill={fill} fillOpacity={0.18} stroke={fill} strokeWidth={selected === c.id ? 4 : 2.5} style={{ transition: 'fill 600ms, stroke 600ms' }} />
              <text x={x} y={y - 3} textAnchor="middle" fontSize="18" fontWeight={800} fill={fill} style={{ transition: 'fill 600ms' }}>
                {classStats ? `${cs?.pctWeak ?? 0}%` : st.icon}
              </text>
              <text x={x} y={y + 14} textAnchor="middle" fontSize="10" fill="var(--text-muted)">{classStats ? 'يحتاج دعماً' : mastery[c.id]?.score ?? ''}</text>
              <text x={x} y={y + 46} textAnchor="middle" fontSize="11" fontWeight={700} fill="var(--text)">{c.nameAr}</text>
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
