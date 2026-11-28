import { Link } from 'react-router-dom';
import { useApi, type Student } from '../lib';

export default function StudentHome() {
  const { data: students, error } = useApi<Student[]>('/students');
  const { data: lesson } = useApi<any>('/lesson');
  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <h1 className="text-2xl font-bold">من أنت؟</h1>
      <p className="muted">اختر اسمك لتبدأ جلستك في درس «{lesson?.title ?? '…'}».</p>
      {error && <p style={{ color: 'var(--st-weak)' }}>تعذّر التحميل: {error}</p>}
      <div className="mt-5 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
        {students?.map((s) => (
          <Link key={s.id} to={`/student/${s.id}/session`} className="card p-4 text-center hover:-translate-y-0.5 transition-transform">
            <div className="mx-auto w-12 h-12 rounded-full grid place-items-center text-xl font-bold" style={{ background: 'var(--surface-2)', color: 'var(--primary)' }}>{s.name[0]}</div>
            <div className="mt-2 font-bold">{s.name}</div>
            <div className="text-xs muted">{s.className}</div>
          </Link>
        )) ?? <p className="muted">جارٍ التحميل…</p>}
      </div>
    </div>
  );
}
