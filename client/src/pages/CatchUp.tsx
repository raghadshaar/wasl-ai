import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, RichText, STATUS, useApi, type Status } from '../lib';

interface Step { date: string; conceptId: string; titleAr: string; summaryAr: string; status: Status; alreadyStrong: boolean; exerciseAr: string; minutes: number }

const dayName = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' });

function PracticeStep({ step, studentId, onDone }: { step: Step; studentId: string; onDone: () => void }) {
  const [answer, setAnswer] = React.useState('');
  const [fb, setFb] = React.useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = React.useState(false);
  async function check() {
    setBusy(true);
    try {
      const r = await api(`/students/${studentId}/practice`, { conceptId: step.conceptId, answer });
      setFb(r.correct ? { ok: true, text: 'صحيح! أحسنت ✓' } : { ok: false, text: r.hintAr });
      if (r.correct) onDone();
    } catch (e: any) {
      setFb({ ok: false, text: e.message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-2">
      <p className="font-semibold"><RichText text={step.exerciseAr} /></p>
      <div className="flex gap-2">
        <input value={answer} onChange={(e) => setAnswer(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && answer.trim() && check()} aria-label="إجابتك"
          disabled={fb?.ok} className="w-32 rounded-xl p-2 text-center" dir="ltr" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
        <button className="btn btn-primary" onClick={check} disabled={busy || !answer.trim() || fb?.ok}>تحقّق</button>
      </div>
      {fb && <p className="text-sm font-semibold" style={{ color: fb.ok ? 'var(--olive-text)' : 'var(--st-dev)' }}>{fb.ok ? '' : '💡 '}{fb.text}</p>}
    </div>
  );
}

export default function CatchUp() {
  const { id } = useParams();
  const { data: timeline } = useApi<{ date: string; conceptId: string; titleAr: string }[]>('/timeline');
  const [picked, setPicked] = React.useState<string[]>([]);
  const [path, setPath] = React.useState<{ steps: Step[]; totalMinutes: number } | null>(null);
  const [done, setDone] = React.useState<Record<string, boolean>>({});
  const [err, setErr] = React.useState<string | null>(null);

  async function build() {
    setErr(null);
    try { setPath(await api(`/students/${id}/catchup`, { dates: picked })); setDone({}); } catch (e: any) { setErr(e.message); }
  }
  const allDone = path && path.steps.every((s) => done[s.conceptId] || s.alreadyStrong);

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-4">
      <div className="card tatreez p-6">
        <h1 className="text-2xl font-bold">🎒 العودة من الغياب</h1>
        <p className="muted">اختر الأيام التي غبت فيها، وسيبني لك «وَصْل» مساراً قصيراً من دروس معلمك المنشورة.</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {timeline?.map((t) => {
            const on = picked.includes(t.date);
            return (
              <button key={t.date} className="btn btn-ghost text-sm" aria-pressed={on}
                style={on ? { outline: '3px solid var(--primary)', fontWeight: 800 } : undefined}
                onClick={() => setPicked((p) => (on ? p.filter((x) => x !== t.date) : [...p, t.date]))}>
                {on ? '✓ ' : ''}{dayName(t.date)} — {t.titleAr}
              </button>
            );
          })}
        </div>
        <button className="btn btn-primary mt-4" disabled={!picked.length} onClick={build}>ابنِ مساري</button>
        {err && <p style={{ color: 'var(--st-weak)' }}>{err}</p>}
      </div>

      {path && (
        <>
          <p className="font-bold">مسارك: {path.steps.length} خطوات · حوالي {path.totalMinutes} دقيقة</p>
          <ol className="space-y-3">
            {path.steps.map((s, i) => (
              <li key={s.conceptId} className="card p-4 space-y-2 bubble-in">
                <div className="flex items-center gap-2 flex-wrap">
                  <b>{i + 1}. {s.titleAr}</b>
                  <span className="text-xs muted">({dayName(s.date)} · {s.minutes} دقائق)</span>
                  <span className="ms-auto text-xs font-bold" style={{ color: STATUS[done[s.conceptId] ? 'green' : s.status].color }}>
                    {STATUS[done[s.conceptId] ? 'green' : s.status].icon} {done[s.conceptId] ? 'أنجزت' : s.alreadyStrong ? 'تتقنه — مراجعة سريعة' : STATUS[s.status].label}
                  </span>
                </div>
                <p className="rounded-xl p-2" style={{ background: 'var(--surface-2)' }}>📘 <RichText text={s.summaryAr} /></p>
                {!s.alreadyStrong && <PracticeStep step={s} studentId={id!} onDone={() => setDone((d) => ({ ...d, [s.conceptId]: true }))} />}
              </li>
            ))}
          </ol>
          {allDone && (
            <div className="card p-4 bubble-in flex flex-wrap items-center gap-3">
              <span>🌿 أكملت مسار التعويض! الآن أنت جاهز لمتابعة الدرس مع صفك.</span>
              <Link to={`/student/${id}/session`} className="btn btn-primary ms-auto">ابدأ جلسة مع «وَصْل»</Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}
