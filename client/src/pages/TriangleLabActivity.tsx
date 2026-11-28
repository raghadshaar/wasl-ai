import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib';

/**
 * Interactive Learning Tool — triangle angle lab (guided inquiry: predict -> explore -> observe -> conclude -> checkpoint).
 * Mirrors the textbook activity (grade 4, p.105): cut the three angles and place them side by side on a straight line.
 * Predefined, validated component (no AI-generated code). Works without Gemini. Preview mode writes NO student records.
 */

const STEP_NAMES = ['توقّع', 'استكشف', 'لاحِظ', 'استنتج', 'تحقّق'];
const rad = (d: number) => (d * Math.PI) / 180;

/** Triangle with angles A (left vertex) and B (right vertex), base fixed; apex by the law of sines. */
export function Triangle({ A, B, hideC = false }: { A: number; B: number; hideC?: boolean }) {
  const C = 180 - A - B;
  const L = 240;
  const d = (L * Math.sin(rad(B))) / Math.sin(rad(A + B)); // side from left vertex to apex
  const P0: [number, number] = [0, 0], P1: [number, number] = [L, 0];
  const P2: [number, number] = [d * Math.cos(rad(A)), -d * Math.sin(rad(A))];
  const xs = [P0[0], P1[0], P2[0]], ys = [P0[1], P1[1], P2[1]];
  const minX = Math.min(...xs) - 40, maxX = Math.max(...xs) + 40, minY = Math.min(...ys) - 40, maxY = 30;
  const k = Math.max(1, (maxY - minY) / 220); // tall triangles get a bigger viewBox: scale labels with it
  const label = (p: [number, number], text: string, dx: number, dy: number, color: string) => (
    <text x={p[0] + dx * k} y={p[1] + dy * k} fontSize={16 * k} fontWeight={800} fill={color} textAnchor="middle">{text}</text>
  );
  return (
    <svg viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`} className="w-full max-h-56" style={{ direction: "ltr" }} role="img" aria-label={hideC ? `مثلث فيه زاويتان ${A}° و ${B}°` : `مثلث زواياه ${A}° و ${B}° و ${C}°`}>
      <polygon points={[P0, P1, P2].map((p) => p.join(',')).join(' ')} fill="var(--surface-2)" stroke="var(--text)" strokeWidth={2.5 * k} />
      {label(P0, `أ ${A}°`, 30, -10, 'var(--olive-text)')}
      {label(P1, `ب ${B}°`, -30, -10, 'var(--secondary)')}
      {label(P2, hideC ? 'ج ؟' : `ج ${C}°`, 0, -12, 'var(--accent)')}
    </svg>
  );
}

/** The three angles "cut and placed" side by side on a straight line: they always fill a straight angle (180°). */
export function StraightLine({ A, B }: { A: number; B: number }) {
  const C = 180 - A - B;
  const r = 80, cx = 110, cy = 100;
  const wedge = (from: number, to: number, color: string, pattern: string, text: string) => {
    const p = (a: number) => [cx + r * Math.cos(rad(180 - a)), cy - r * Math.sin(rad(180 - a))];
    const [x1, y1] = p(from), [x2, y2] = p(to);
    const mid = p((from + to) / 2);
    return (
      <g>
        <path d={`M${cx},${cy} L${x1},${y1} A${r},${r} 0 0 1 ${x2},${y2} Z`} fill={`url(#${pattern})`} stroke={color} strokeWidth={2} />
        <text x={cx + (mid[0] - cx) * 0.62} y={cy + (mid[1] - cy) * 0.62 + 5} fontSize="12" fontWeight={800} textAnchor="middle" fill="var(--text)">{text}</text>
      </g>
    );
  };
  const pat = (id: string, color: string, d: string) => (
    <pattern id={id} width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill={color} opacity={0.25} /><path d={d} stroke={color} strokeWidth={1.5} /></pattern>
  );
  return (
    <svg viewBox="0 0 220 115" className="w-full max-h-48" style={{ direction: "ltr" }} role="img" aria-label={`الزوايا الثلاث متجاورة على خط مستقيم: ${A} + ${B} + ${C} = 180`}>
      <defs>
        {pat('pa', 'var(--olive)', 'M0 8 L8 0')}
        {pat('pb', 'var(--secondary)', 'M0 0 L8 8')}
        {pat('pc', 'var(--accent)', 'M4 0 L4 8')}
      </defs>
      {wedge(0, A, 'var(--olive)', 'pa', `أ`)}
      {wedge(A, A + B, 'var(--secondary)', 'pb', `ب`)}
      {wedge(A + B, 180, 'var(--accent)', 'pc', `ج`)}
      <line x1={10} y1={cy} x2={210} y2={cy} stroke="var(--text)" strokeWidth={3} />
      <text x={110} y={113} fontSize="10" textAnchor="middle" fill="var(--text-muted)">خط مستقيم = زاوية مستقيمة</text>
    </svg>
  );
}

export default function TriangleLabActivity() {
  const { id } = useParams(); // undefined => teacher preview
  const preview = !id;
  const [step, setStep] = React.useState(0);
  const [prediction, setPrediction] = React.useState('');
  const [A, setA] = React.useState(60);
  const [B, setB] = React.useState(50);
  const [tried, setTried] = React.useState<[number, number][]>([]);
  const [choice, setChoice] = React.useState<number | null>(null);
  const [hints, setHints] = React.useState(0);
  const [answer, setAnswer] = React.useState('');
  const [first, setFirst] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);
  const [fb, setFb] = React.useState<{ ok: boolean; text: string } | null>(null);
  const [saved, setSaved] = React.useState<string | null>(null);
  const C = 180 - A - B;

  const setAngle = (which: 'A' | 'B', v: number) => {
    const other = which === 'A' ? B : A;
    const val = Math.min(v, 160 - other); // keep the third angle >= 20°
    which === 'A' ? setA(val) : setB(val);
  };
  function record() {
    setTried((t) => (t.some(([a, b]) => a === A && b === B) ? t : [...t, [A, B]]));
  }

  async function check() {
    const n = parseInt(answer.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[^\d]/g, ''), 10);
    if (Number.isNaN(n)) { setFb({ ok: false, text: 'اكتب قياس الزاوية بالأرقام.' }); return; }
    if (first === null) {
      setFirst(`${n}°`);
      if (preview) setSaved('وضع المعاينة: لم يُسجَّل أي شيء.');
      else {
        try {
          const r = await api('/activities/triangle-angle-sum/result', { studentId: id, hintsUsed: hints, completed: true, firstAnswer: n });
          setSaved(r.firstAttemptCorrect ? 'سُجّلت نتيجتك: صحيحة من المحاولة الأولى ✓' : 'سُجّلت محاولتك الأولى، وسيطّلع عليها معلمك.');
        } catch (e: any) { setSaved(`تعذّر الحفظ: ${e.message}`); }
      }
    }
    if (n === 50) { setFb({ ok: true, text: 'صحيح! 55 + 75 = 130، و 180 − 130 = 50°.' }); setDone(true); }
    else setFb({ ok: false, text: 'ليس بعد. هذا سؤال بلا تلميحات — تذكّر ما استنتجته عن مجموع الزوايا.' });
  }

  const field = { background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text)' };
  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <div className="card tatreez p-5">
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="text-xl font-bold">📐 مختبر زوايا المثلث</h1>
          {preview && <span className="badge" style={{ color: 'var(--accent)', borderColor: 'var(--accent)' }}>معاينة كطالب — لا يُسجَّل شيء</span>}
          <span className="badge badge-local ms-auto">⚙ تعمل دون اتصال بالذكاء الاصطناعي</span>
        </div>
        <p className="text-sm muted mt-1">الهدف: أن يستنتج الطالب أن مجموع زوايا المثلث ١٨٠° — بطريقة الكتاب: قصّ الزوايا وتجميعها على خط مستقيم (ص ١٠٥).</p>
        <ol className="flex gap-1 mt-3 text-xs" aria-label="مراحل النشاط">
          {STEP_NAMES.map((s, i) => (
            <li key={s} className="flex-1 text-center rounded-lg py-1 font-bold" aria-current={i === step ? 'step' : undefined}
              style={{ background: i <= step ? 'var(--primary)' : 'var(--surface-2)', color: i <= step ? 'var(--primary-fg)' : 'var(--text-muted)' }}>{i + 1}. {s}</li>
          ))}
        </ol>
      </div>

      <div className="card p-5 space-y-4" aria-live="polite">
        {step === 0 && (
          <div className="space-y-3">
            <Triangle A={60} B={50} />
            <p className="font-bold">توقّع: كم يساوي مجموع قياسات زوايا المثلث الثلاث (بالدرجات)؟</p>
            <div className="flex gap-2">
              <input value={prediction} onChange={(e) => setPrediction(e.target.value)} inputMode="numeric" aria-label="توقّعك" className="w-28 rounded-xl p-2 text-center" dir="ltr" style={field} />
              <button className="btn btn-primary" disabled={!prediction.trim()} onClick={() => setStep(1)}>سجّل توقّعي وجرّب</button>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3">
            <p className="font-bold">استكشف: غيّر الزاويتين أ و ب، وراقب الزوايا الثلاث بعد «قصّها» ووضعها متجاورة. جرّب مثلثين مختلفين على الأقل.</p>
            <div className="grid md:grid-cols-2 gap-4 items-center">
              <Triangle A={A} B={B} />
              <StraightLine A={A} B={B} />
            </div>
            <div className="grid sm:grid-cols-2 gap-3 text-sm">
              <label className="space-y-1"><span className="font-bold" style={{ color: 'var(--olive-text)' }}>الزاوية أ: {A}°</span>
                <input type="range" min={20} max={120} value={A} onChange={(e) => setAngle('A', +e.target.value)} className="w-full" aria-label="الزاوية أ" /></label>
              <label className="space-y-1"><span className="font-bold" style={{ color: 'var(--secondary)' }}>الزاوية ب: {B}°</span>
                <input type="range" min={20} max={120} value={B} onChange={(e) => setAngle('B', +e.target.value)} className="w-full" aria-label="الزاوية ب" /></label>
            </div>
            <p className="text-center font-bold" dir="ltr">{A}° + {B}° + {C}° = {A + B + C}°</p>
            <div className="flex flex-wrap gap-2 items-center">
              <button className="btn btn-ghost text-sm" onClick={record}>📝 سجّل هذا المثلث</button>
              <span className="text-xs muted">جرّبت {tried.length} مثلثات: {tried.map(([a, b]) => `${a}+${b}+${180 - a - b}`).join(' ، ')}</span>
              <button className="btn btn-primary ms-auto" disabled={tried.length < 2} onClick={() => setStep(2)}>التالي</button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <p className="font-bold">لاحِظ: ماذا لاحظت عن مجموع الزوايا في كل المثلثات التي جرّبتها؟ (توقّعك كان {prediction})</p>
            {['يساوي ١٨٠° دائماً، مهما تغيّر شكل المثلث', 'يتغيّر حسب حجم المثلث', 'يساوي ٣٦٠° دائماً'].map((c, i) => (
              <button key={c} className="btn btn-ghost w-full justify-start" aria-pressed={choice === i}
                style={choice === i ? { outline: `3px solid ${i === 0 ? 'var(--olive)' : 'var(--st-weak)'}` } : undefined}
                onClick={() => { setChoice(i); if (i === 0) setTimeout(() => setStep(3), 900); else setHints((h) => h + 1); }}>
                {choice === i ? (i === 0 ? '✓ ' : '✗ ') : ''}{c}
              </button>
            ))}
            {choice !== null && choice !== 0 && <p className="text-sm" style={{ color: 'var(--st-dev)' }}>💡 انظر إلى الزوايا الثلاث على الخط المستقيم: هل ملأت نصف دائرة كاملة دائماً؟ نصف الدائرة = ١٨٠°.</p>}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <p className="font-bold">استنتج:</p>
            <p className="rounded-xl p-3" style={{ background: 'var(--surface-2)' }}>
              الزوايا الثلاث معاً تكوّن زاوية مستقيمة، لذلك: <b>مجموع زوايا المثلث = ١٨٠°</b>.<br />
              ولإيجاد زاوية مجهولة: نجمع الزاويتين المعلومتين ونطرح المجموع من ١٨٠.
              <br /><span className="text-xs muted">📖 كتاب الرياضيات للصف الرابع، ص ١٠٥: «أستنتج مجموع زوايا المثلث = ١٨٠°»</span>
            </p>
            <button className="btn btn-primary" onClick={() => setStep(4)}>إلى سؤال التحقق (بلا تلميحات)</button>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3">
            <Triangle A={55} B={75} hideC={!done} />
            <p className="font-bold">تحقّق: مثلث فيه زاويتان ٥٥° و ٧٥°. ما قياس الزاوية الثالثة؟</p>
            <div className="flex gap-2">
              <input value={answer} onChange={(e) => setAnswer(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && !done && answer.trim() && check()} disabled={done}
                aria-label="قياس الزاوية الثالثة" className="w-28 rounded-xl p-2 text-center" dir="ltr" style={field} />
              {!done && <button className="btn btn-primary" onClick={check} disabled={!answer.trim()}>تحقّق من إجابتي</button>}
            </div>
            {first && <p className="text-xs muted">المحاولة الأولى: <span className="math">{first}</span> {first === '50°' ? '✓' : '✗'}</p>}
          </div>
        )}

        {fb && (
          <p className="rounded-xl p-3 font-semibold" style={{ background: 'var(--surface-2)', borderInlineStart: `4px solid ${fb.ok ? 'var(--olive)' : 'var(--st-dev)'}` }}>
            {fb.ok ? '' : '💡 '}{fb.text}
          </p>
        )}
        {saved && <p className="text-sm muted">{saved}</p>}
        {done && (
          <div className="flex gap-2">
            {preview ? <Link to="/teacher" className="btn btn-primary">العودة إلى لوحة المعلم</Link>
              : <Link to={`/student/${id}/session`} className="btn btn-primary">العودة إلى الجلسة</Link>}
            <span className="text-sm muted self-center">تلميحات مستخدمة: {hints}</span>
          </div>
        )}
      </div>
    </div>
  );
}
