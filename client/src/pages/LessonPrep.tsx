import React from 'react';
import { Link } from 'react-router-dom';
import { api, SourceBadge, useApi, type Concept } from '../lib';

type Cov = 'covered' | 'partial' | 'not_covered';
const COV: Record<Cov, { label: string; icon: string; color: string }> = {
  covered: { label: 'دُرِّس', icon: '✓', color: 'var(--st-strong)' },
  partial: { label: 'جزئياً', icon: '◐', color: 'var(--st-dev)' },
  not_covered: { label: 'لم يُدرَّس', icon: '–', color: 'var(--st-none)' },
};
const METHODS = [
  { id: 'book', label: 'من الكتاب المدرسي', text: 'أتبع طريقة الكتاب: مثال محلول خطوة بخطوة، ثم تمارين متدرجة. أوحّد المقامات باستخدام المضاعف المشترك الأصغر.' },
  { id: 'profile', label: 'ملفي التدريسي المحفوظ', text: '' }, // filled from the current lesson style
  { id: 'custom', label: 'طريقة مخصّصة', text: '' },
];

export default function LessonPrep() {
  const { data: lesson } = useApi<any>('/lesson');
  const { data: concepts } = useApi<Concept[]>('/concepts');
  const [step, setStep] = React.useState(1);
  const [coverage, setCoverage] = React.useState<Record<string, Cov>>({});
  const [method, setMethod] = React.useState('profile');
  const [style, setStyle] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [structured, setStructured] = React.useState<any>(null);
  const [busy, setBusy] = React.useState(false);
  const [listening, setListening] = React.useState(false);
  const [published, setPublished] = React.useState<any>(null);
  const [err, setErr] = React.useState<string | null>(null);
  const [t0] = React.useState(Date.now());

  React.useEffect(() => {
    if (lesson && !Object.keys(coverage).length) {
      setCoverage(lesson.coverage ?? {});
      setStyle(lesson.teacherStyle);
    }
  }, [lesson]);

  const SpeechRec: any = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
  function dictate() {
    if (!SpeechRec) return;
    const rec = new SpeechRec();
    rec.lang = 'ar';
    rec.interimResults = false;
    rec.onresult = (e: any) => setNotes((n) => (n ? n + ' ' : '') + e.results[0][0].transcript);
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    setListening(true);
    rec.start();
  }

  async function structure() {
    setBusy(true); setErr(null);
    try { setStructured(await api('/lesson/notes', { notes })); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  async function publish() {
    setBusy(true); setErr(null);
    try { setPublished(await api('/lesson/publish', { coverage, teacherStyle: style, teacherNotes: structured })); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  const field = { background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text)' };
  if (!lesson || !concepts) return <p className="p-6 muted">جارٍ التحميل…</p>;

  if (published) {
    const secs = Math.round((Date.now() - t0) / 1000);
    return (
      <div className="max-w-3xl mx-auto px-4 py-6 space-y-4">
        <div className="card tatreez p-6 bubble-in">
          <h1 className="text-2xl font-bold">✅ نُشر الدرس (الإصدار {published.lesson.version})</h1>
          <p className="muted">استغرق التحضير {secs} ثانية. «وَصْل» يستخدم الآن أسلوبك المعتمد في كل شرح وتلميح.</p>
        </div>
        <div className="card p-4">
          <h2 className="font-bold mb-2">📦 المواد الجاهزة للطلاب</h2>
          <ul className="space-y-2 text-sm">
            {published.materials.map((m: any) => (
              <li key={m.conceptId} className="rounded-xl p-2" style={{ background: 'var(--surface-2)' }}>
                <b>{m.nameAr}</b> <span style={{ color: COV[m.coverage as Cov].color }}>({COV[m.coverage as Cov].label})</span>
                <div className="muted">{m.summaryAr}</div>
                <div className="text-xs muted">تلخيص · {m.explanations} شرح · {m.exercises} تمارين · {m.hints} تلميحات (بنك معتمد مسبقاً)</div>
              </li>
            ))}
          </ul>
        </div>
        <div className="flex gap-2"><Link to="/teacher" className="btn btn-primary">لوحة المعلم</Link><Link to="/activity/preview" className="btn btn-ghost">معاينة الوسيلة التفاعلية</Link></div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-4">
      <div className="card tatreez p-5">
        <h1 className="text-2xl font-bold">📚 تحضير الدرس في 3 خطوات</h1>
        <ol className="flex gap-1 mt-3 text-xs">
          {['اختيار الدرس', 'ما الذي دُرِّس؟', 'الطريقة والملاحظات'].map((s, i) => (
            <li key={s} className="flex-1 text-center rounded-lg py-1 font-bold" aria-current={step === i + 1 ? 'step' : undefined}
              style={{ background: i < step ? 'var(--primary)' : 'var(--surface-2)', color: i < step ? 'var(--primary-fg)' : 'var(--text-muted)' }}>{i + 1}. {s}</li>
          ))}
        </ol>
      </div>

      {step === 1 && (
        <div className="card p-5 space-y-3">
          <h2 className="font-bold">مكتبة الكتب المدرسية</h2>
          <button className="card p-4 w-full text-start hover:-translate-y-0.5 transition-transform" style={{ outline: '3px solid var(--primary)' }} onClick={() => setStep(2)}>
            <b>الرياضيات — الصف السادس · الوحدة: الكسور</b>
            <div>الدرس: {lesson.title}</div>
            <div className="text-xs muted">{lesson.sourceNote}</div>
          </button>
          <p className="text-xs muted">رفع ملف PDF وتحليله تلقائياً غير مفعّل في هذا النموذج الأولي.</p>
        </div>
      )}

      {step === 2 && (
        <div className="card p-5 space-y-3">
          <h2 className="font-bold">حدّد ما دُرِّس فعلاً (لا نفترض أن الكتاب كله دُرِّس)</h2>
          {concepts.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-2 rounded-xl p-2" style={{ background: 'var(--surface-2)' }}>
              <b className="flex-1 min-w-[160px]">{c.nameAr}</b>
              {(Object.keys(COV) as Cov[]).map((k) => (
                <button key={k} className="btn btn-ghost !py-1 !px-3 text-sm" aria-pressed={coverage[c.id] === k}
                  style={coverage[c.id] === k ? { outline: `3px solid ${COV[k].color}`, color: COV[k].color, fontWeight: 800 } : undefined}
                  onClick={() => setCoverage((cv) => ({ ...cv, [c.id]: k }))}>{COV[k].icon} {COV[k].label}</button>
              ))}
            </div>
          ))}
          <div className="flex gap-2"><button className="btn btn-ghost" onClick={() => setStep(1)}>رجوع</button>
            <button className="btn btn-primary" disabled={!concepts.every((c) => coverage[c.id])} onClick={() => setStep(3)}>التالي</button></div>
        </div>
      )}

      {step === 3 && (
        <div className="card p-5 space-y-3">
          <h2 className="font-bold">طريقة التدريس</h2>
          <div className="flex flex-wrap gap-2">
            {METHODS.map((m) => (
              <button key={m.id} className="btn btn-ghost text-sm" aria-pressed={method === m.id} style={method === m.id ? { outline: '3px solid var(--primary)' } : undefined}
                onClick={() => { setMethod(m.id); if (m.id === 'book') setStyle(m.text); if (m.id === 'profile') setStyle(lesson.teacherStyle); if (m.id === 'custom') setStyle(''); }}>
                {method === m.id ? '✓ ' : ''}{m.label}
              </button>
            ))}
          </div>
          <textarea rows={3} value={style} onChange={(e) => { setStyle(e.target.value); setMethod('custom'); }} aria-label="أسلوب التدريس" className="w-full rounded-xl p-2 text-sm" style={field} />

          <h2 className="font-bold">ملاحظاتك عن الحصة (اختياري)</h2>
          <textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="مثال: شرحت الكسور المتكافئة بالأشرطة، كثير من الطلاب ضربوا المقام فقط…" aria-label="ملاحظات المعلم" className="w-full rounded-xl p-2 text-sm" style={field} />
          <div className="flex flex-wrap gap-2 items-center">
            {SpeechRec
              ? <button className="btn btn-ghost text-sm" onClick={dictate} disabled={listening}>{listening ? '🎙️ أستمع…' : '🎙️ إملاء صوتي'}</button>
              : <span className="text-xs muted">الإملاء الصوتي غير متاح في هذا المتصفح — استخدم الكتابة.</span>}
            <button className="btn btn-secondary text-sm" onClick={structure} disabled={busy || !notes.trim()}>تنظيم الملاحظات</button>
          </div>
          {structured && (
            <div className="rounded-xl p-3 text-sm space-y-1 bubble-in" style={{ background: 'var(--surface-2)' }}>
              <div className="flex items-center gap-2"><b>ملاحظاتك منظّمة — راجعها قبل النشر</b><SourceBadge source={structured.source} /></div>
              {structured.note && <div className="muted text-xs">{structured.note}</div>}
              <div><b>ما دُرِّس:</b> {structured.coveredAr}</div>
              <div><b>الطريقة:</b> {structured.methodAr}</div>
              <div><b>صعوبات ملاحظة:</b> {structured.difficultiesAr}</div>
              <div><b>ما يحتاج تعزيزاً:</b> {structured.reinforcementAr}</div>
            </div>
          )}
          {err && <p style={{ color: 'var(--st-weak)' }}>{err}</p>}
          <div className="flex gap-2">
            <button className="btn btn-ghost" onClick={() => setStep(2)}>رجوع</button>
            <button className="btn btn-primary text-lg" onClick={publish} disabled={busy || !style.trim()}>اعتماد ونشر الدرس</button>
          </div>
        </div>
      )}
    </div>
  );
}
