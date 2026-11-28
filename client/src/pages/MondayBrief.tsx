import { Link } from 'react-router-dom';
import { RichText, SourceBadge, useApi } from '../lib';

export default function MondayBrief() {
  const { data, error, reload } = useApi<any>('/teacher/brief');
  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-4">
      <div className="card tatreez p-6">
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="text-2xl font-bold">☀️ موجز العودة — ماذا حدث في أيام الغياب؟</h1>
          <SourceBadge source={data?.source} />
        </div>
        {error && <p style={{ color: 'var(--st-weak)' }}>تعذّر التحميل: {error} <button className="underline" onClick={reload}>إعادة المحاولة</button></p>}
        {data ? <p className="mt-3 text-lg leading-relaxed">{data.headlineAr}</p> : !error && <p className="muted mt-3">جارٍ إعداد الموجز…</p>}
        <p className="text-xs muted mt-2">مبني فقط على إجابات الطلاب المسجّلة. القرار النهائي للمعلم.</p>
      </div>
      {data && (
        <div className="grid md:grid-cols-2 gap-4">
          <div className="card p-4">
            <h2 className="font-bold mb-2">📌 ماذا أعيد تدريسه؟ (حسب الأولوية)</h2>
            <ol className="space-y-2">
              {data.reteach.map((r: any, i: number) => (
                <li key={r.conceptId} className="rounded-xl p-2" style={{ background: 'var(--surface-2)' }}>
                  <div className="flex justify-between"><b>{i + 1}. {r.nameAr}</b>
                    <span className="text-sm"><b style={{ color: 'var(--st-weak)' }}>! {r.weak}</b> · <b style={{ color: 'var(--st-dev)' }}>◐ {r.developing}</b></span>
                  </div>
                  {r.commonEvidenceAr && <div className="text-xs muted">الخطأ الأكثر تكراراً: <RichText text={r.commonEvidenceAr} /></div>}
                </li>
              ))}
            </ol>
          </div>
          <div className="space-y-4">
            <div className="card p-4">
              <h2 className="font-bold mb-2">🤝 من يحتاج دعماً؟ ({data.support.length})</h2>
              <ul className="space-y-1 text-sm">
                {data.support.map((s: any) => (
                  <li key={s.id}>
                    <Link to={`/teacher/student/${s.id}`} className="font-bold hover:underline" style={{ color: 'var(--primary)' }}>{s.name}</Link>
                    <span className="muted"> — {s.red.map((r: any) => r.nameAr).join('، ')}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="card p-4 text-sm space-y-1">
              <div>📝 جلسات تنتظر مراجعتك: <b>{data.pendingReviews}</b></div>
              <div>🧩 نتائج الوسائل التفاعلية: <b>{data.activities.firstAttemptCorrect}</b> صحيحة من المحاولة الأولى من أصل <b>{data.activities.count}</b></div>
              <Link to="/teacher" className="btn btn-ghost !py-1 text-sm mt-2">فتح الخريطة الحرارية</Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
