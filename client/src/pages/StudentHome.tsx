import { Link } from 'react-router-dom';
import { Heading } from '../components/Shell';
import { useApi, type Student } from '../lib';

/** Student picker (no real auth in the prototype). */
export default function StudentHome() {
  const { data: students, error } = useApi<Student[]>('/students');
  const { data: lesson } = useApi<any>('/lesson');
  return (
    <>
      <Heading title="من أنت؟ 👋" subtitle={`اختر اسمك لتبدأ رحلتك في درس «${lesson?.title ?? '…'}».`} />
      {error && <p style={{ color: 'var(--st-weak)' }}>تعذّر التحميل: {error}</p>}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-3">
        {students?.map((s) => (
          <Link key={s.id} to={`/student/${s.id}`} className="card p-5 text-center hover:-translate-y-0.5 transition-transform">
            <div className="avatar mx-auto" style={{ width: 54, height: 54, fontSize: 22 }}>{s.name[0]}</div>
            <div className="mt-2 font-bold text-lg">{s.name}</div>
            <div className="text-xs muted">{s.className}</div>
          </Link>
        )) ?? <p className="muted">جارٍ التحميل…</p>}
      </div>
    </>
  );
}
