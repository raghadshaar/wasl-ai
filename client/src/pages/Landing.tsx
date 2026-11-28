import { Link } from 'react-router-dom';

function Welcome() {
  // Lightweight illustration: teacher + student + fraction bars + olive branch, palette colors only.
  return (
    <svg viewBox="0 0 320 180" className="w-full max-w-sm" aria-hidden>
      <rect x="20" y="120" width="280" height="10" rx="5" fill="var(--olive)" opacity=".25" />
      <circle cx="90" cy="55" r="18" fill="var(--primary)" opacity=".85" />
      <rect x="68" y="76" width="44" height="46" rx="14" fill="var(--primary)" opacity=".6" />
      <circle cx="215" cy="70" r="14" fill="var(--secondary)" opacity=".85" />
      <rect x="198" y="86" width="34" height="36" rx="12" fill="var(--secondary)" opacity=".6" />
      <g transform="translate(128 40)">
        <rect width="64" height="14" rx="3" fill="none" stroke="var(--text-muted)" />
        <rect width="32" height="14" rx="3" fill="var(--olive)" />
        <rect y="22" width="64" height="14" rx="3" fill="none" stroke="var(--text-muted)" />
        <rect y="22" width="32" height="14" rx="3" fill="var(--olive)" opacity=".75" />
        <line x1="16" y1="22" x2="16" y2="36" stroke="var(--surface)" strokeWidth="2" />
        <line x1="48" y1="22" x2="48" y2="36" stroke="var(--text-muted)" />
      </g>
      <path d="M250 30 q30 10 50 40" stroke="var(--olive)" strokeWidth="3" fill="none" />
      {[0, 1, 2, 3].map((i) => <ellipse key={i} cx={258 + i * 11} cy={34 + i * 9} rx="7" ry="3.5" fill="var(--olive)" transform={`rotate(35 ${258 + i * 11} ${34 + i * 9})`} />)}
    </svg>
  );
}

export default function Landing() {
  return (
    <div className="max-w-5xl mx-auto px-4 py-10">
      <section className="card tatreez p-8 md:p-12 grid md:grid-cols-2 gap-8 items-center">
        <div>
          <h1 className="text-3xl md:text-4xl font-extrabold leading-snug">
            المعلم المساند الذكي <span style={{ color: 'var(--olive-text)' }}>وَصْل</span>
          </h1>
          <p className="mt-3 text-lg muted">«قد ينقطع الدوام، لكن لا ينبغي أن ينقطع التعلّم»</p>
          <p className="mt-3">
            في أيام غياب الدوام، يواصل «وَصْل» مع كل طالب من حيث توقّف: يشخّص <b>لماذا</b> يخطئ، ويعالج الفجوة بأسلوب معلمه، ثم يُعلم المعلم بما حدث — والمعلم هو صاحب القرار.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/teacher" className="btn btn-primary text-lg">دخول كمعلم</Link>
            <Link to="/student" className="btn btn-secondary text-lg">دخول كطالب</Link>
          </div>
          <p className="mt-4 text-sm muted">الذكاء الاصطناعي يدعم ويحلّل، والمعلم يعلّم ويعتمد.</p>
        </div>
        <div className="flex justify-center"><Welcome /></div>
      </section>
    </div>
  );
}
