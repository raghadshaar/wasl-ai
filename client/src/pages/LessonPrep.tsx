import React from 'react';
import { Link } from 'react-router-dom';
import { api, getLessonId, setLessonId, SourceBadge, useApi, type Concept } from '../lib';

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

const QUALITY: Record<string, { label: string; color: string }> = {
  clean: { label: 'نص واضح', color: 'var(--st-strong)' },
  partial: { label: 'قراءة جزئية', color: 'var(--st-dev)' },
  unreadable: { label: 'تعذّرت القراءة آلياً — يحتاج مراجعة المعلم', color: 'var(--st-weak)' },
};
// Book lessons the engine can teach today -> the app lesson they map to (grade 4 book: unit 4 fractions, unit 5 triangles).
const SUPPORTED = (bookId: string, unit: number | null, n: number): string | null =>
  bookId !== 'math-g4-term1' ? null : unit === 4 && n <= 3 ? 'L-FR-1' : unit === 5 && (n === 2 || n === 3) ? 'L-TRI-1' : null;

/** Step 1: textbook library built from text-only extraction (no AI). */
function Library({ onUse, fallbackTitle }: { onUse: () => void; fallbackTitle: string }) {
  const use = (lessonId: string | null) => {
    if (lessonId && lessonId !== getLessonId()) {
      setLessonId(lessonId); // switch the whole app to that lesson, continue at step 2
      location.href = '/teacher/prep?step=2';
    } else onUse();
  };
  const { data: books, error } = useApi<any[]>('/textbooks');
  const [open, setOpen] = React.useState<{ bookId: string; unit: number | null; number: number } | null>(null);
  const { data: preview } = useApi<any>(open ? `/textbooks/${open.bookId}/lessons/${open.unit}/${open.number}` : null, [open]);
  if (error) return <div className="card p-5" style={{ color: 'var(--st-weak)' }}>تعذّر تحميل المكتبة: {error}</div>;
  if (!books) return <div className="card p-5 muted">جارٍ تحميل المكتبة…</div>;
  if (!books.length) return (
    <div className="card p-5 space-y-2">
      <h2 className="font-bold">مكتبة الكتب المدرسية</h2>
      <p className="muted text-sm">لم يُستخرج أي كتاب على هذا الجهاز بعد. شغّل: <code dir="ltr">npm run textbook --prefix server -- file.pdf book-id "العنوان" الصف</code></p>
      <button className="btn btn-primary" onClick={onUse}>المتابعة بالدرس الحالي: {fallbackTitle}</button>
    </div>
  );
  return (
    <div className="card p-5 space-y-4">
      <h2 className="font-bold">مكتبة الكتب المدرسية</h2>
      {books.map((b) => (
        <div key={b.id} className="rounded-xl p-3 space-y-2" style={{ background: 'var(--surface-2)' }}>
          <div className="flex flex-wrap items-center gap-2">
            <b>📘 {b.titleAr}</b>
            <span className="text-xs muted">{b.stats.pages} صفحة · واضحة {b.stats.clean} · جزئية {b.stats.partial} · تعذّرت {b.stats.unreadable}</span>
          </div>
          <p className="text-xs muted">استخراج نصّي دون ذكاء اصطناعي. {b.sourceNote}</p>
          {b.units.filter((u: any) => b.lessons.some((l: any) => l.unit === u.number)).map((u: any) => (
            <div key={u.number}>
              <div className="text-sm font-bold">الوحدة {u.number}: {u.titleAr}</div>
              <div className="flex flex-wrap gap-1 mt-1">
                {b.lessons.filter((l: any) => l.unit === u.number).map((l: any) => {
                  const sel = !!open && open.bookId === b.id && open.unit === l.unit && open.number === l.number;
                  return (
                    <button key={l.number} className="btn btn-ghost !py-1 !px-2 text-xs" aria-pressed={sel}
                      style={sel ? { outline: '3px solid var(--primary)' } : SUPPORTED(b.id, l.unit, l.number) ? { borderColor: 'var(--olive)' } : undefined}
                      onClick={() => setOpen({ bookId: b.id, unit: l.unit, number: l.number })}>
                      {SUPPORTED(b.id, l.unit, l.number) ? '✓ ' : ''}{l.titleAr} <span className="muted">(ص {l.startPrintedPage ?? l.startPdfPage})</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          {b.lessons.length < 6 && <p className="text-xs muted">بعض دروس هذا الكتاب لم تُفهرس لأن عناوينها لم تُقرأ بوضوح.</p>}
        </div>
      ))}
      {open && preview && (
        <div className="rounded-xl p-3 space-y-2 bubble-in" style={{ border: '1px solid var(--border)' }}>
          <div className="flex flex-wrap items-center gap-2">
            <b>معاينة: {preview.lesson.titleAr}</b>
            {SUPPORTED(open.bookId, open.unit, open.number)
              ? <button className="btn btn-primary !py-1 text-sm ms-auto" onClick={() => use(SUPPORTED(open.bookId, open.unit, open.number))}>استخدام هذا الدرس</button>
              : <span className="text-xs ms-auto" style={{ color: 'var(--st-dev)' }}>بنك الأسئلة لهذا الدرس غير متوفر بعد في النموذج الأولي.</span>}
          </div>
          <div className="max-h-72 overflow-y-auto space-y-2 text-sm">
            {preview.pages.map((p: any) => (
              <div key={p.page}>
                <div className="text-xs font-bold" style={{ color: QUALITY[p.quality].color }}>صفحة {p.page} — {QUALITY[p.quality].label}{p.droppedLines ? ` (حُذف ${p.droppedLines} سطراً غير مقروء)` : ''}</div>
                {p.lines.slice(0, 6).map((l: string, i: number) => <p key={i} className="muted">{l}</p>)}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/** Book excerpt that grounds a concept, with the printed page number. */
function ConceptSource({ id }: { id: string }) {
  const { data } = useApi<any>(`/concepts/${id}/source`);
  if (!data?.available || !data.rules.length) return null;
  const r = data.rules[0];
  return <p className="w-full text-xs muted">📖 {data.lessonTitleAr} (ص {r.page}): «{r.text}»</p>;
}

export default function LessonPrep() {
  const { data: lesson } = useApi<any>('/lesson');
  const { data: concepts } = useApi<Concept[]>('/concepts');
  const [step, setStep] = React.useState(() => (new URLSearchParams(location.search).get('step') === '2' ? 2 : 1));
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

      {step === 1 && <Library onUse={() => setStep(2)} fallbackTitle={lesson.title} />}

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
              <ConceptSource id={c.id} />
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
