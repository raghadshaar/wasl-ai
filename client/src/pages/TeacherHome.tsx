import React from 'react';
import { Link } from 'react-router-dom';
import KnowledgeMap from '../components/KnowledgeMap';
import { ACTIVITY_INFO, api, getLessonId, SourceBadge, STATUS, statusOf, useApi, type Concept, type Student } from '../lib';

function LessonSetup() {
  const { data: lesson, reload } = useApi<any>('/lesson');
  const [style, setStyle] = React.useState('');
  const [saved, setSaved] = React.useState(false);
  React.useEffect(() => { if (lesson) setStyle(lesson.teacherStyle); }, [lesson]);
  if (!lesson) return null;
  return (
    <div className="card p-4">
      <h2 className="font-bold">📚 {lesson.title} — الصف {lesson.grade === 4 ? 'الرابع' : lesson.grade}</h2>
      <p className="text-xs muted mb-2">{lesson.sourceNote}</p>
      <ul className="text-sm space-y-1 mb-3">{lesson.objectives.map((o: string) => <li key={o}>☑ {o}</li>)}</ul>
      <label className="text-sm font-bold" htmlFor="style">تعليمات أسلوب التدريس للمعلم المساند الذكي</label>
      <textarea id="style" rows={3} value={style} onChange={(e) => { setStyle(e.target.value); setSaved(false); }}
        className="w-full mt-1 rounded-xl p-2 text-sm" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
      <button className="btn btn-primary mt-2 text-sm" onClick={async () => { await api('/lesson', { teacherStyle: style }, 'PUT'); setSaved(true); reload(); }}>
        {saved ? '✓ تم الحفظ — سيلتزم به المعلم الذكي' : 'حفظ واعتماد'}
      </button>
    </div>
  );
}

export default function TeacherHome() {
  const { data: concepts } = useApi<Concept[]>('/concepts');
  const { data: students, error } = useApi<Student[]>('/students');
  const { data: map } = useApi<any[]>('/class/map');
  const { data: rec } = useApi<{ recommendations: string[]; source: any }>('/class/recommendations');
  const stats = map ? Object.fromEntries(map.map((m) => [m.conceptId, m])) : undefined;

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-4">
      <div className="flex items-end justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold">لوحة المعلم — صف الرابع أ</h1>
          <p className="muted text-sm">Learning X-Ray: صورة الصف مبنية على إجابات الطلاب الفعلية فقط.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/teacher/brief" className="btn btn-secondary text-sm">☀️ موجز العودة</Link>
          <Link to="/teacher/prep" className="btn btn-primary text-sm">📚 تحضير ونشر الدرس</Link>
          <Link to="/compare" className="btn btn-ghost text-sm">👥 طالب أ مقابل طالب ب</Link>
        </div>
      </div>
      {error && <p style={{ color: 'var(--st-weak)' }}>تعذّر التحميل: {error}</p>}

      <div className="grid lg:grid-cols-[1fr_380px] gap-4">
        {/* Heatmap students x concepts */}
        <div className="card p-4 overflow-x-auto">
          <h2 className="font-bold mb-3">🔬 خريطة حرارية: الطلاب × المفاهيم</h2>
          <table className="w-full text-sm border-separate" style={{ borderSpacing: '4px' }}>
            <thead>
              <tr><th className="text-start">الطالب</th>{concepts?.map((c) => <th key={c.id} className="font-semibold text-xs">{c.nameAr}</th>)}</tr>
            </thead>
            <tbody>
              {students?.map((s) => (
                <tr key={s.id}>
                  <td><Link to={`/teacher/student/${s.id}`} className="font-bold underline-offset-4 hover:underline" style={{ color: 'var(--primary)' }}>{s.name}</Link></td>
                  {concepts?.map((c) => {
                    const st = STATUS[statusOf(s.mastery[c.id])];
                    return (
                      <td key={c.id} className="text-center rounded-lg py-1" title={s.mastery[c.id]?.lastEvidence ?? st.label}
                        style={{ background: `color-mix(in srgb, ${st.color} 18%, transparent)`, color: st.color, fontWeight: 800 }}>
                        {st.icon} <span className="text-xs">{s.mastery[c.id]?.score ?? ''}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="space-y-4">
          <div className="card p-4">
            <h2 className="font-bold mb-1">🗺️ خريطة الصف</h2>
            <p className="text-xs muted">النسبة = من اختُبروا ويحتاجون دعماً</p>
            {concepts && stats && <KnowledgeMap concepts={concepts} mastery={{}} classStats={stats} />}
          </div>
          <div className="card p-4">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-bold">📝 توصيات للحصة القادمة</h2>
              <SourceBadge source={rec?.source} />
            </div>
            {rec ? <ul className="text-sm space-y-2 list-disc ps-5">{rec.recommendations.map((r) => <li key={r}>{r}</li>)}</ul> : <p className="text-sm muted">جارٍ التحليل…</p>}
          </div>
        </div>
      </div>
      <div className="card p-4 flex flex-wrap items-center gap-3">
        <span className="text-2xl" aria-hidden>🧩</span>
        <div className="flex-1 min-w-[220px]">
          <b>الوسيلة التفاعلية المنشورة: {ACTIVITY_INFO[getLessonId()]?.titleAr}</b>
          <div className="text-xs muted">قالب «نموذج بصري قابل للتحريك» بأسلوب الاستقصاء الموجّه: توقّع ← استكشف ← لاحِظ ← استنتج ← تحقّق بلا تلميحات.</div>
        </div>
        <Link to="/activity/preview" className="btn btn-secondary text-sm">معاينة كطالب</Link>
      </div>
      <LessonSetup />
    </div>
  );
}
