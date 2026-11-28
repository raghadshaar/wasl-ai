import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, SourceBadge, useApi } from '../lib';
import { Bar } from './FractionBarsActivity';
import { StraightLine, Triangle } from './TriangleLabActivity';

/**
 * Plays a teacher-created activity from its validated spec using predefined components only (no AI code).
 * The same player is used for the teacher's preview (writes NO student records) and for students.
 */
const KIND_AR: Record<string, string> = { predict: 'توقّع', explore: 'استكشف', observe: 'لاحِظ', conclude: 'استنتج', demo: 'مثال محلول', independent: 'دورك', checkpoint: 'تحقّق' };
const toInt = (s: string) => parseInt(s.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[^\d]/g, ''), 10);
const field = { background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text)' };

export function ActivityPlayer({ spec, studentId, onExit }: { spec: any; studentId?: string; onExit: React.ReactNode }) {
  const preview = !studentId;
  const phases = [...spec.steps, { id: 'cp', kind: 'checkpoint', instruction: spec.checkpoint.question, hints: [] }];
  const [i, setI] = React.useState(0);
  const step = phases[i];
  const isFr = spec.template === 'fractionBars';
  const cfg = step.kind === 'checkpoint' ? spec.checkpoint.config : spec.config;
  const target = isFr ? (cfg.base[0] * cfg.parts) / cfg.base[1] : 180 - cfg.a - cfg.b;

  const [shaded, setShaded] = React.useState<boolean[]>(Array(cfg.parts ?? 0).fill(false));
  const [num, setNum] = React.useState('');
  const [A, setA] = React.useState(spec.config.a ?? 60);
  const [B, setB] = React.useState(spec.config.b ?? 50);
  const [tried, setTried] = React.useState(0);
  const [hintIdx, setHintIdx] = React.useState(0);
  const [hintsUsed, setHintsUsed] = React.useState(0);
  const [fb, setFb] = React.useState<{ ok: boolean; text: string } | null>(null);
  const [first, setFirst] = React.useState<string | null>(null);
  const [done, setDone] = React.useState(false);
  const [saved, setSaved] = React.useState<string | null>(null);

  function go(next: number) {
    const c = next < phases.length && phases[next].kind === 'checkpoint' ? spec.checkpoint.config : spec.config;
    setI(next); setFb(null); setNum(''); setHintIdx(0); setShaded(Array(c.parts ?? 0).fill(false));
  }
  const count = shaded.filter(Boolean).length;
  const answer = isFr ? count : toInt(num);

  function practiceCheck() {
    if (!isFr && Number.isNaN(answer)) return setFb({ ok: false, text: 'اكتب القياس بالأرقام.' });
    if (answer === target) { setFb({ ok: true, text: 'أحسنت! ✓' }); setTimeout(() => go(i + 1), 900); return; }
    const h = step.hints[hintIdx];
    if (h) { setHintIdx(hintIdx + 1); setHintsUsed((x) => x + 1); }
    setFb({ ok: false, text: h ?? 'حاول مرة أخرى بهدوء.' });
  }
  async function checkpointCheck() {
    if (!isFr && Number.isNaN(answer)) return setFb({ ok: false, text: 'اكتب القياس بالأرقام.' });
    if (first === null) {
      setFirst(isFr ? `${answer}/${cfg.parts}` : `${answer}°`);
      if (preview) setSaved('وضع المعاينة: لم يُسجَّل أي شيء.');
      else {
        try {
          const r = await api(`/custom-activities/${spec.id}/result`, { studentId, hintsUsed, completed: true, firstAnswer: answer });
          setSaved(r.firstAttemptCorrect ? 'سُجّلت نتيجتك: صحيحة من المحاولة الأولى ✓' : 'سُجّلت محاولتك الأولى، وسيطّلع عليها معلمك.');
        } catch (e: any) { setSaved(`تعذّر الحفظ: ${e.message}`); }
      }
    }
    if (answer === target) { setFb({ ok: true, text: `صحيح! ${spec.checkpoint.explanation}` }); setDone(true); }
    else setFb({ ok: false, text: 'ليس بعد. هذا سؤال بلا تلميحات — جرّب مرة أخرى.' });
  }

  const interactive = step.kind === 'explore' || step.kind === 'independent' || step.kind === 'checkpoint';
  const showAnswer = step.kind === 'observe' || step.kind === 'demo' || step.kind === 'conclude';
  const fullBar = Array.from({ length: cfg.parts ?? 0 }, (_, k) => k < target);

  return (
    <div className="space-y-4">
      <div className="card tatreez p-5">
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="text-xl font-bold">🧩 {spec.title}</h1>
          {preview && <span className="badge" style={{ color: 'var(--accent)', borderColor: 'var(--accent)' }}>معاينة كطالب — لا يُسجَّل شيء</span>}
          <span className="badge badge-local ms-auto">⚙ تعمل دون اتصال بالذكاء الاصطناعي</span>
        </div>
        <p className="text-sm muted mt-1">الهدف: {spec.objectiveAr}</p>
        <ol className="flex gap-1 mt-3 text-xs" aria-label="مراحل النشاط">
          {phases.map((p, k) => (
            <li key={p.id} className="flex-1 text-center rounded-lg py-1 font-bold" aria-current={k === i ? 'step' : undefined}
              style={{ background: k <= i ? 'var(--primary)' : 'var(--surface-2)', color: k <= i ? 'var(--primary-fg)' : 'var(--text-muted)' }}>{k + 1}. {KIND_AR[p.kind]}</li>
          ))}
        </ol>
      </div>

      <div className="card p-5 space-y-4" aria-live="polite">
        <p className="font-bold">{KIND_AR[step.kind]}: {step.instruction}</p>

        {isFr && (
          <>
            <Bar parts={cfg.base[1]} shaded={Array.from({ length: cfg.base[1] }, (_, k) => k < cfg.base[0])} label={`الشريط الأول: ${cfg.base[0]}/${cfg.base[1]}`} highlight={showAnswer || done} />
            {step.kind !== 'predict' && (
              <Bar parts={cfg.parts} shaded={showAnswer ? fullBar : shaded} highlight={showAnswer || done}
                onToggle={interactive && !done ? (k) => { setFb(null); setShaded((s) => s.map((v, j) => (j === k ? !v : v))); } : undefined}
                label={`الشريط الثاني: ${cfg.parts} أجزاء${interactive ? ` — مظلّل ${count}/${cfg.parts}` : ''}`} />
            )}
            {showAnswer && step.kind !== 'conclude' && <p className="text-2xl font-extrabold text-center" style={{ color: 'var(--olive-text)' }}><span className="math">{cfg.base[0]}/{cfg.base[1]} = {target}/{cfg.parts}</span></p>}
          </>
        )}
        {!isFr && (
          <>
            {step.kind === 'explore' ? (
              <>
                <div className="grid md:grid-cols-2 gap-4 items-center"><Triangle A={A} B={B} /><StraightLine A={A} B={B} /></div>
                <div className="grid sm:grid-cols-2 gap-3 text-sm">
                  <label>الزاوية أ: {A}°<input type="range" min={20} max={120} value={A} onChange={(e) => setA(Math.min(+e.target.value, 160 - B))} className="w-full" aria-label="الزاوية أ" /></label>
                  <label>الزاوية ب: {B}°<input type="range" min={20} max={120} value={B} onChange={(e) => setB(Math.min(+e.target.value, 160 - A))} className="w-full" aria-label="الزاوية ب" /></label>
                </div>
                <p className="text-center font-bold" dir="ltr">{A}° + {B}° + {180 - A - B}° = 180°</p>
              </>
            ) : step.kind === 'observe' ? <StraightLine A={cfg.a} B={cfg.b} /> : <Triangle A={cfg.a} B={cfg.b} hideC={(step.kind === 'independent' || step.kind === 'checkpoint') && !done} />}
          </>
        )}

        {step.kind === 'predict' && (
          <div className="flex gap-2">
            <input value={num} onChange={(e) => setNum(e.target.value)} aria-label="توقّعك" className="w-28 rounded-xl p-2 text-center" dir="ltr" style={field} />
            <button className="btn btn-primary" disabled={!num.trim()} onClick={() => go(i + 1)}>سجّل توقّعي</button>
          </div>
        )}
        {step.kind === 'explore' && !isFr && (
          <div className="flex flex-wrap gap-2 items-center">
            <button className="btn btn-ghost text-sm" onClick={() => setTried((t) => t + 1)}>📝 سجّل هذا المثلث ({tried})</button>
            {step.hints[hintIdx] && <button className="btn btn-ghost text-sm" onClick={() => { setFb({ ok: false, text: step.hints[hintIdx] }); setHintIdx(hintIdx + 1); setHintsUsed((x) => x + 1); }}>💡 أحتاج تلميحاً</button>}
            <button className="btn btn-primary ms-auto" disabled={tried < 2} onClick={() => go(i + 1)}>التالي</button>
          </div>
        )}
        {((step.kind === 'explore' && isFr) || step.kind === 'independent') && (
          <div className="flex gap-2">
            {!isFr && <input value={num} onChange={(e) => setNum(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && num.trim() && practiceCheck()} aria-label="إجابتك" className="w-28 rounded-xl p-2 text-center" dir="ltr" style={field} />}
            <button className="btn btn-primary" onClick={practiceCheck} disabled={!isFr && !num.trim()}>تحقّق</button>
          </div>
        )}
        {showAnswer && <button className="btn btn-primary" onClick={() => go(i + 1)}>{i + 1 === phases.length - 1 ? 'إلى سؤال التحقق (بلا تلميحات)' : 'التالي'}</button>}
        {step.kind === 'checkpoint' && !done && (
          <div className="flex gap-2">
            {!isFr && <input value={num} onChange={(e) => setNum(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && num.trim() && checkpointCheck()} aria-label="إجابتك" className="w-28 rounded-xl p-2 text-center" dir="ltr" style={field} />}
            <button className="btn btn-primary" onClick={checkpointCheck} disabled={!isFr && !num.trim()}>تحقّق من إجابتي</button>
          </div>
        )}
        {first && <p className="text-xs muted">المحاولة الأولى: <span className="math">{first}</span></p>}
        {fb && (
          <p className="rounded-xl p-3 font-semibold" style={{ background: 'var(--surface-2)', borderInlineStart: `4px solid ${fb.ok ? 'var(--olive)' : 'var(--st-dev)'}` }}>{fb.ok ? '' : '💡 '}{fb.text}</p>
        )}
        {saved && <p className="text-sm muted">{saved}</p>}
        {done && <div className="flex gap-2 items-center">{onExit}<span className="text-sm muted">تلميحات مستخدمة: {hintsUsed}</span></div>}
      </div>
      <p className="text-xs muted flex items-center gap-2">أنشأها المعلم {spec.source === 'gemini' ? 'بمساعدة' : 'من قالب'} <SourceBadge source={spec.source} /> · {spec.templateAr}</p>
    </div>
  );
}

/** Route: /student/:id/activity/:actId (student) or /teacher/activities/:actId/preview (teacher preview). */
export default function CustomActivityPlayer() {
  const { id, actId } = useParams();
  const { data: spec, error } = useApi<any>(`/custom-activities/${actId}`);
  if (error) return <p style={{ color: 'var(--st-weak)' }}>تعذّر التحميل: {error}</p>;
  if (!spec) return <p className="muted">جارٍ التحميل…</p>;
  if (id && spec.status !== 'published') return <p className="muted">هذه الوسيلة غير منشورة بعد.</p>;
  return (
    <div className="max-w-3xl mx-auto">
      <ActivityPlayer key={spec.updatedAt} spec={spec} studentId={id}
        onExit={id ? <Link to={`/student/${id}`} className="btn btn-primary">العودة إلى رحلتي</Link> : <Link to={`/teacher/activities/${spec.id}`} className="btn btn-primary">العودة إلى التحرير</Link>} />
    </div>
  );
}
