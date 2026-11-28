/** Lightweight inline illustration (palette tokens only): teacher -> shared memory -> student, with fraction bars + olive branch. */
export function WorkflowArt({ className = 'w-56' }: { className?: string }) {
  return (
    <svg viewBox="0 0 300 190" className={className} fill="none" aria-hidden>
      <path d="M55 100H245" stroke="currentColor" strokeOpacity=".3" strokeWidth="2" strokeDasharray="5 5" />
      <circle cx="150" cy="100" r="40" fill="var(--surface)" stroke="currentColor" strokeOpacity=".5" />
      <path d="M133 95l17-9 17 9-17 9-17-9zm6 6v11c7 5 15 5 22 0v-11" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
      <rect x="16" y="72" width="58" height="56" rx="10" fill="var(--surface)" stroke="currentColor" strokeOpacity=".5" />
      <circle cx="45" cy="92" r="7" stroke="var(--primary)" strokeWidth="2.2" />
      <path d="M31 118c0-16 28-16 28 0" stroke="var(--primary)" strokeWidth="2.2" />
      <rect x="226" y="72" width="58" height="56" rx="10" fill="var(--surface)" stroke="currentColor" strokeOpacity=".5" />
      <circle cx="255" cy="94" r="6" stroke="var(--secondary)" strokeWidth="2.2" />
      <path d="M243 117c0-14 24-14 24 0" stroke="var(--secondary)" strokeWidth="2.2" />
      <g transform="translate(118 12)">
        <rect width="64" height="12" rx="3" stroke="currentColor" strokeOpacity=".5" />
        <rect width="32" height="12" rx="3" fill="var(--olive)" />
        <rect y="17" width="64" height="12" rx="3" stroke="currentColor" strokeOpacity=".5" />
        <rect y="17" width="32" height="12" rx="3" fill="var(--olive)" opacity=".7" />
      </g>
      <path d="M238 150q25 8 45 32" stroke="var(--olive)" strokeWidth="3" />
      {[0, 1, 2].map((i) => <ellipse key={i} cx={246 + i * 12} cy={155 + i * 9} rx="7" ry="3.5" fill="var(--olive)" transform={`rotate(35 ${246 + i * 12} ${155 + i * 9})`} />)}
      <text x="150" y="162" textAnchor="middle" fill="currentColor" fontSize="11" fontFamily="Cairo" fontWeight="700">ذاكرة تعليمية مشتركة</text>
    </svg>
  );
}
