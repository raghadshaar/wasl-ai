import { Link, useParams } from 'react-router-dom';
import KnowledgeMap from '../components/KnowledgeMap';
import { api, RichText, SourceBadge, StatusChip, useApi, type Concept } from '../lib';

const REVIEW: Record<string, { label: string; color: string }> = {
  pending: { label: 'بانتظار مراجعتك', color: 'var(--st-dev)' },
  confirmed: { label: '✓ أكّدها المعلم', color: 'var(--st-strong)' },
  rejected: { label: '✗ رفضها المعلم', color: 'var(--text-muted)' },
};

export default function TeacherStudent() {
  const { id } = useParams();
  const { data: concepts } = useApi<Concept[]>('/concepts');
  const { data, error, reload } = useApi<any>(`/students/${id}`);
  const cn = (cid: string) => concepts?.find((c) => c.id === cid)?.nameAr ?? cid;
  if (error) return <p className="p-6" style={{ color: 'var(--st-weak)' }}>تعذّر التحميل: {error}</p>;
  if (!data || !concepts) return <p className="p-6 muted">جارٍ التحميل…</p>;
  const sessions = data.sessions.filter((s: any) => s.endedAt);

  return (
    <div className="max-w-6xl mx-auto grid lg:grid-cols-[380px_1fr] gap-4">
      <div className="space-y-4">
        <Link to="/teacher/xray" className="text-sm" style={{ color: 'var(--primary)' }}>→ العودة إلى الأشعة التعليمية</Link>
        <div className="card p-4">
          <h1 className="text-xl font-bold">{data.student.name}</h1>
          <div className="flex flex-wrap gap-1 mt-2">{concepts.map((c) => <StatusChip key={c.id} m={data.mastery[c.id]} name={c.nameAr} />)}</div>
          <div className="mt-3"><KnowledgeMap concepts={concepts} mastery={data.mastery} /></div>
        </div>
      </div>
      <div className="space-y-3">
        {data.activities?.length > 0 && (
          <div className="card p-4">
            <h2 className="font-bold mb-2">🧩 نتائج الوسائل التفاعلية</h2>
            <ul className="text-sm space-y-1">
              {data.activities.map((a: any) => (
                <li key={a.id} className="rounded-lg p-2" style={{ background: 'var(--surface-2)' }}>
                  <b>{a.titleAr}</b> — {a.completed ? 'مكتمل' : 'غير مكتمل'} · تلميحات: {a.hintsUsed} · المحاولة الأولى في سؤال التحقق: <span className="math">{a.firstAttemptAnswer}</span>{' '}
                  <b style={{ color: a.firstAttemptCorrect ? 'var(--st-strong)' : 'var(--st-weak)' }}>{a.firstAttemptCorrect ? '✓ صحيحة' : '✗ خاطئة'}</b>
                </li>
              ))}
            </ul>
          </div>
        )}
        <h2 className="font-bold text-lg">ملخصات الجلسات والفجوات المحتملة</h2>
        {sessions.length === 0 && <div className="card p-4 muted">لا توجد جلسات منتهية بعد.</div>}
        {sessions.map((s: any) => (
          <div key={s.id} className="card p-4 space-y-2">
            <div className="flex items-center gap-2 flex-wrap">
              <b>{new Date(s.startedAt).toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' })}</b>
              <SourceBadge source={s.source} />
              <span className="ms-auto text-sm font-bold" style={{ color: REVIEW[s.teacherStatus].color }}>{REVIEW[s.teacherStatus].label}</span>
            </div>
            <p>{s.summaryAr}</p>
            {s.gaps.length > 0 && (
              <ul className="text-sm space-y-1">
                {s.gaps.map((g: any, i: number) => (
                  <li key={i} className="rounded-lg p-2" style={{ background: 'var(--surface-2)' }}>
                    فجوة محتملة: <b>{cn(g.conceptId)}</b> — الدليل: <RichText text={g.evidenceAr} />
                    <span className="muted"> (الحالة بعد الجلسة: {g.statusAfter === 'green' ? 'تحسّن ✓' : g.statusAfter === 'yellow' ? 'قيد التطور ◐' : 'يحتاج دعماً !'})</span>
                  </li>
                ))}
              </ul>
            )}
            {s.recommendationsAr && <p className="text-sm"><b>التوصية:</b> {s.recommendationsAr}</p>}
            {s.gaps.length > 0 && (
              <div className="flex gap-2">
                <button className="btn btn-primary !py-1 text-sm" onClick={async () => { await api(`/sessions/${s.id}/review`, { status: 'confirmed' }); reload(); }}>تأكيد الفجوة</button>
                <button className="btn btn-ghost !py-1 text-sm" onClick={async () => { await api(`/sessions/${s.id}/review`, { status: 'rejected' }); reload(); }}>رفض</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
