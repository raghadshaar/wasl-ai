import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../lib';

/**
 * Interactive Learning Tool — manipulable fraction bars (guided inquiry: predict -> explore -> observe -> conclude -> checkpoint).
 * Predefined, validated component (no AI-generated code). Works without Gemini.
 * Preview mode (/activity/preview) uses the same player and writes NO student records.
 */

function Bar({ parts, shaded, onToggle, label, highlight }: {
  parts: number; shaded: boolean[]; onToggle?: (i: number) => void; label: string; highlight?: boolean;
}) {
  return (
    <div>
      <div className="text-sm font-bold mb-1">{label}</div>
      <div className="flex w-full h-16 rounded-xl overflow-hidden" dir="ltr" role="group" aria-label={label}
        style={{ border: `3px solid ${highlight ? 'var(--olive)' : 'var(--border)'}`, transition: 'border-color 600ms' }}>
        {Array.from({ length: parts }, (_, i) => {
          const on = shaded[i];
          const style: React.CSSProperties = {
            flex: 1,
            borderInlineStart: i ? '2px solid var(--text-muted)' : undefined,
            // Selection shown by fill + stripe pattern + check mark, never by color alone.
            background: on ? 'repeating-linear-gradient(45deg, var(--olive) 0 10px, color-mix(in srgb, var(--olive) 75%, white) 10px 14px)' : 'var(--surface)',
            color: on ? 'white' : 'var(--text-muted)',
            transition: 'background 300ms',
          };
          return onToggle ? (
            <button key={i} style={style} aria-pressed={on} aria-label={`الجزء ${i + 1} من ${parts}${on ? '، مظلّل' : ''}`}
              className="font-bold text-lg" onClick={() => onToggle(i)}>{on ? '✓' : ''}</button>
          ) : (
            <div key={i} style={style} className="grid place-items-center font-bold text-lg" aria-hidden>{on ? '✓' : ''}</div>
          );
        })}
      </div>
    </div>
  );
}

const HINT_1 = 'قارِن نهاية الجزء المظلّل في الشريطين. هل يصل التظليل إلى المكان نفسه؟';
const STEP_NAMES = ['توقّع', 'استكشف', 'لاحِظ', 'استنتج', 'تحقّق'];

export default function FractionBarsActivity() {
  const { id } = useParams(); // undefined => teacher preview
  const preview = !id;
  const [step, setStep] = React.useState(0);
  const [prediction, setPrediction] = React.useState('');
  const [bottom, setBottom] = React.useState<boolean[]>(Array(4).fill(false));
  const [feedback, setFeedback] = React.useState<{ text: string; ok: boolean } | null>(null);
  const [hints, setHints] = React.useState(0);
  const [choice, setChoice] = React.useState<number | null>(null);
  const [cp, setCp] = React.useState<boolean[]>(Array(6).fill(false));
  const [first, setFirst] = React.useState<number | null>(null);
  const [cpDone, setCpDone] = React.useState(false);
  const [saved, setSaved] = React.useState<string | null>(null);

  const count = (a: boolean[]) => a.filter(Boolean).length;
  const toggle = (set: React.Dispatch<React.SetStateAction<boolean[]>>) => (i: number) => {
    setFeedback(null);
    set((a) => a.map((v, j) => (j === i ? !v : v)));
  };

  function checkExplore() {
    const n = count(bottom);
    if (n === 2) {
      setFeedback({ text: 'ممتاز! التظليل يصل إلى المكان نفسه تماماً. ✓', ok: true });
      setTimeout(() => { setFeedback(null); setStep(2); }, 900);
    } else {
      setHints((h) => h + 1);
      setFeedback({ text: n === 1 ? HINT_1 : n === 0 ? 'ابدأ بالضغط على الأجزاء لتظليلها.' : 'التظليل تجاوز نهاية النصف. ' + HINT_1, ok: false });
    }
  }

  async function checkCheckpoint() {
    const n = count(cp);
    const isFirst = first === null;
    if (isFirst) {
      setFirst(n);
      if (!preview) {
        try {
          const r = await api(`/activities/fraction-bars-equivalent/result`, { studentId: id, hintsUsed: hints, completed: true, firstShaded: n });
          setSaved(r.firstAttemptCorrect ? 'سُجّلت نتيجتك: صحيحة من المحاولة الأولى ✓' : 'سُجّلت محاولتك الأولى، وسيطّلع عليها معلمك.');
        } catch (e: any) {
          setSaved(`تعذّر الحفظ: ${e.message}`);
        }
      } else {
        setSaved('وضع المعاينة: لم يُسجَّل أي شيء.');
      }
    }
    if (n === 4) {
      setFeedback({ text: 'صحيح! ⟨2/3 = 4/6⟩ — ضربنا البسط والمقام في 2.', ok: true });
      setCpDone(true);
    } else {
      setFeedback({ text: 'ليس بعد. هذا سؤال بلا تلميحات — جرّب مرة أخرى بالمقارنة مع الشريط العلوي.', ok: false });
    }
  }

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-4">
      <div className="card tatreez p-5">
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="text-xl font-bold">🧩 أشرطة الكسور: الكسور المتكافئة</h1>
          {preview && <span className="badge" style={{ color: 'var(--accent)', borderColor: 'var(--accent)' }}>معاينة كطالب — لا يُسجَّل شيء</span>}
          <span className="badge badge-local ms-auto" title="وسيلة محددة مسبقاً تعمل دون ذكاء اصطناعي">⚙ تعمل دون اتصال بالذكاء الاصطناعي</span>
        </div>
        <p className="text-sm muted mt-1">الهدف: أن يكتب الطالب كسوراً مكافئة لكسر معطى — بأسلوب المعلم: أشرطة الكسور.</p>
        <ol className="flex gap-1 mt-3 text-xs" aria-label="مراحل النشاط">
          {STEP_NAMES.map((s, i) => (
            <li key={s} className="flex-1 text-center rounded-lg py-1 font-bold"
              style={{ background: i <= step ? 'var(--primary)' : 'var(--surface-2)', color: i <= step ? 'var(--primary-fg)' : 'var(--text-muted)' }}
              aria-current={i === step ? 'step' : undefined}>{i + 1}. {s}</li>
          ))}
        </ol>
      </div>

      <div className="card p-5 space-y-4" aria-live="polite">
        {step < 4 && (
          <>
            <Bar parts={2} shaded={[true, false]} label="الشريط الأول: ½ مظلّل" highlight={step >= 2} />
            {step >= 1 && <Bar parts={4} shaded={bottom} onToggle={step === 1 ? toggle(setBottom) : undefined} label={`الشريط الثاني: مقسوم إلى 4 أجزاء متساوية — مظلّل ${count(bottom)}/4`} highlight={step >= 2} />}
          </>
        )}

        {step === 0 && (
          <div className="space-y-2">
            <p className="font-bold">توقّع: إذا قسمنا شريطاً مماثلاً إلى 4 أجزاء متساوية، كم جزءاً نظلّل ليغطي المساحة نفسها؟</p>
            <div className="flex gap-2">
              <input value={prediction} onChange={(e) => setPrediction(e.target.value)} inputMode="numeric" aria-label="توقّعك"
                className="w-24 rounded-xl p-2 text-center" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
              <button className="btn btn-primary" disabled={!prediction.trim()} onClick={() => setStep(1)}>سجّل توقّعي وجرّب</button>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-2">
            <p className="font-bold">استكشف: اضغط على أجزاء الشريط الثاني لتظليلها (أو استخدم Tab ثم Enter). توقّعك كان: <span className="math">{prediction}</span></p>
            <button className="btn btn-primary" onClick={checkExplore}>تحقّق</button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <p className="text-2xl font-extrabold text-center" style={{ color: 'var(--olive-text)' }}><span className="math">1/2 = 2/4</span></p>
            <p className="font-bold">لاحِظ: ما الذي تغيّر، وما الذي بقي ثابتاً؟</p>
            {['تغيّر عدد الأجزاء وحجمها، وبقيت المساحة المظلّلة نفسها', 'تضاعفت المساحة المظلّلة', 'لم يتغيّر أي شيء'].map((c, i) => (
              <button key={c} className="btn btn-ghost w-full justify-start" aria-pressed={choice === i}
                style={choice === i ? { outline: `3px solid ${i === 0 ? 'var(--olive)' : 'var(--st-weak)'}` } : undefined}
                onClick={() => { setChoice(i); if (i === 0) setTimeout(() => setStep(3), 900); else setHints((h) => h + 1); }}>
                {choice === i ? (i === 0 ? '✓ ' : '✗ ') : ''}{c}
              </button>
            ))}
            {choice !== null && choice !== 0 && <p className="text-sm" style={{ color: 'var(--st-dev)' }}>💡 انظر إلى نهاية التظليل في الشريطين: هل تغيّرت المساحة؟</p>}
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <p className="font-bold">استنتج:</p>
            <p className="rounded-xl p-3" style={{ background: 'var(--surface-2)' }}>
              عندما نقسم كل جزء إلى جزأين، يتضاعف عدد الأجزاء (المقام) ويتضاعف عدد الأجزاء المظلّلة (البسط)، لكن المساحة لا تتغيّر:
              <br /><span className="math">1/2 = (1×2)/(2×2) = 2/4</span>
            </p>
            <button className="btn btn-primary" onClick={() => setStep(4)}>إلى سؤال التحقق (بلا تلميحات)</button>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <Bar parts={3} shaded={[true, true, false]} label="الشريط الأول: ⅔ مظلّل" highlight={cpDone} />
            <Bar parts={6} shaded={cp} onToggle={cpDone ? undefined : toggle(setCp)} label={`الشريط الثاني: 6 أجزاء — مظلّل ${count(cp)}/6`} highlight={cpDone} />
            <p className="font-bold">تحقّق: ظلّل في الشريط الثاني كسراً يساوي <span className="math">2/3</span>.</p>
            {!cpDone && <button className="btn btn-primary" onClick={checkCheckpoint}>تحقّق من إجابتي</button>}
            {first !== null && <p className="text-xs muted">المحاولة الأولى: <span className="math">{first}/6</span> {first === 4 ? '✓' : '✗'}</p>}
          </div>
        )}

        {feedback && (
          <p className="rounded-xl p-3 font-semibold" style={{ background: 'var(--surface-2)', borderInlineStart: `4px solid ${feedback.ok ? 'var(--olive)' : 'var(--st-dev)'}` }}>
            {feedback.ok ? '' : '💡 '}{feedback.text.split(/⟨|⟩/).map((p, i) => (i % 2 ? <span key={i} className="math">{p}</span> : p))}
          </p>
        )}
        {saved && <p className="text-sm muted">{saved}</p>}
        {cpDone && (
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
