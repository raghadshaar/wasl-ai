import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Backpack, BookOpenText, Bot, CircleCheck, Dumbbell, Hourglass, Lightbulb, Puzzle, Sparkles, X } from 'lucide-react';
import { Heading, PanelHeader, StatCard } from '../components/Shell';
import KnowledgeMap from '../components/KnowledgeMap';
import { ACTIVITY_INFO, api, getLessonId, RichText, STATUS, statusOf, useApi, type Concept } from '../lib';

type Mode = 'summary' | 'simple' | 'practice';

/** Modal for a concept card: summary / simple explanation / practice (checked by the server). */
function ConceptModal({ concept, mode, studentId, onClose, onDone }: { concept: Concept; mode: Mode; studentId: string; onClose: () => void; onDone: () => void }) {
  const { data: mat, error } = useApi<any>(`/concepts/${concept.id}/material`);
  const [answer, setAnswer] = React.useState('');
  const [fb, setFb] = React.useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = React.useState(false);
  async function check() {
    setBusy(true);
    try {
      const r = await api(`/students/${studentId}/practice`, { conceptId: concept.id, answer });
      setFb(r.correct ? { ok: true, text: 'صحيح! أحسنت ✓' } : { ok: false, text: r.hintAr });
      if (r.correct) onDone();
    } catch (e: any) { setFb({ ok: false, text: e.message }); } finally { setBusy(false); }
  }
  const title = { summary: 'التلخيص', simple: 'شرح مبسّط', practice: 'تدرّب على المفهوم' }[mode];
  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
      <div className="card p-6 max-w-lg w-full bubble-in space-y-3" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <h2 className="text-lg font-bold">{title}: {concept.nameAr}</h2>
          <button className="btn btn-ghost !p-1 ms-auto" onClick={onClose} aria-label="إغلاق"><X size={18} /></button>
        </div>
        {error && <p style={{ color: 'var(--st-weak)' }}>{error}</p>}
        {!mat && !error && <p className="muted">جارٍ التحميل…</p>}
        {mat && mode === 'summary' && (
          <>
            <p className="rounded-xl p-3" style={{ background: 'var(--surface-2)' }}>📘 <RichText text={mat.summaryAr} /></p>
            {mat.bookRule && <p className="text-sm muted">📖 من كتابك (ص {mat.bookRule.page}): «{mat.bookRule.text}»</p>}
          </>
        )}
        {mat && mode === 'simple' && <p className="rounded-xl p-3 leading-loose" style={{ background: 'var(--surface-2)' }}><RichText text={mat.simpleAr} /></p>}
        {mat && mode === 'practice' && (
          <div className="space-y-2">
            <p className="font-semibold"><RichText text={mat.exerciseAr} /></p>
            <div className="flex gap-2">
              <input value={answer} onChange={(e) => setAnswer(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && answer.trim() && !fb?.ok && check()} aria-label="إجابتك" disabled={fb?.ok}
                className="flex-1 rounded-xl p-2" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
              <button className="btn btn-primary" onClick={check} disabled={busy || !answer.trim() || fb?.ok}>تحقّق</button>
            </div>
            {fb && <p className="text-sm font-semibold" style={{ color: fb.ok ? 'var(--olive-text)' : 'var(--st-dev)' }}>{fb.ok ? '' : '💡 '}{fb.text}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

const FRIENDLY: Record<string, string> = { green: 'أتقنته 🌟', yellow: 'في الطريق', red: 'لنتدرّب عليه معاً', gray: 'لم نبدأ بعد' };

export default function StudentDashboard() {
  const { id } = useParams();
  const { data: concepts } = useApi<Concept[]>('/concepts');
  const { data: lesson } = useApi<any>('/lesson');
  const { data, error, reload } = useApi<any>(`/students/${id}`);
  const [open, setOpen] = React.useState<{ c: Concept; mode: Mode } | null>(null);
  const { data: published } = useApi<any>('/custom-activities?published=1');
  if (error) return <p style={{ color: 'var(--st-weak)' }}>تعذّر التحميل: {error}</p>;
  if (!data || !concepts) return <p className="muted">جارٍ التحميل…</p>;
  const m = data.mastery;
  const count = (s: string) => concepts.filter((c) => statusOf(m[c.id]) === s).length;
  const activity = ACTIVITY_INFO[getLessonId()];

  return (
    <>
      <Heading title={`أهلاً يا ${data.student.name} 👋`} subtitle={`درسنا: «${lesson?.title ?? '…'}» — كل خطوة صغيرة تُحدث فرقاً.`} />

      <div className="banner">
        <div>
          <h2>جاهز لجلسة اليوم مع «وَصْل»؟</h2>
          <p>سأسألك أسئلة قصيرة لأفهم طريقة تفكيرك، ثم نتدرّب معاً على ما تحتاجه — بأسلوب معلمك.</p>
          <div className="flex flex-wrap gap-2">
            <Link to={`/student/${id}/session`} className="btn btn-primary"><Bot size={17} />ابدأ الجلسة</Link>
            <Link to={`/student/${id}/catchup`} className="btn btn-ghost"><Backpack size={17} />غبت عن حصص؟</Link>
          </div>
        </div>
        <Sparkles size={64} className="hidden md:block" style={{ color: 'var(--secondary)', opacity: 0.7 }} />
      </div>

      <div className="stat-grid">
        <StatCard title="أتقنتها" value={count('green')} foot="مفاهيم باللون الأخضر" icon={CircleCheck} tone="olive" />
        <StatCard title="في الطريق" value={count('yellow')} foot="نكمل التدريب عليها" icon={Hourglass} tone="dev" />
        <StatCard title="لنتدرّب عليها" value={count('red')} foot="سنعمل عليها معاً" icon={Dumbbell} tone="weak" />
        <StatCard title="لم نبدأ بعد" value={count('gray')} foot="ستظهر بعد أول تدريب" icon={Lightbulb} tone="secondary" />
      </div>

      <PanelHeader title="مفاهيم الدرس" subtitle="اختر ما تحتاجه: تلخيص، شرح أبسط، سؤال للمعلم الذكي، أو تدريب" />
      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4 mb-4">
        {concepts.map((c) => {
          const st = statusOf(m[c.id]);
          const score = m[c.id]?.score ?? 0;
          return (
            <div key={c.id} className="card p-4 space-y-3">
              <div className="flex items-center gap-2">
                <b className="text-lg">{c.nameAr}</b>
                <span className="ms-auto text-xs font-bold" style={{ color: STATUS[st].color }}>{STATUS[st].icon} {FRIENDLY[st]}</span>
              </div>
              <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--surface-2)' }} aria-label={`التقدّم ${score} من 100`}>
                <div className="h-full rounded-full" style={{ width: `${score}%`, background: STATUS[st].color, transition: 'width 600ms' }} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button className="btn btn-ghost !py-1.5 text-sm justify-center" onClick={() => setOpen({ c, mode: 'summary' })}><BookOpenText size={16} />عرض التلخيص</button>
                <button className="btn btn-ghost !py-1.5 text-sm justify-center" onClick={() => setOpen({ c, mode: 'simple' })}><Lightbulb size={16} />شرح مبسّط</button>
                <Link to={`/student/${id}/session`} className="btn btn-ghost !py-1.5 text-sm justify-center"><Bot size={16} />اسأل المعلم الذكي</Link>
                <button className="btn btn-primary !py-1.5 text-sm justify-center" onClick={() => setOpen({ c, mode: 'practice' })}><Dumbbell size={16} />تدرّب على المفهوم</button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-[1fr_340px] gap-4">
        <section className="card p-5">
          <PanelHeader title="خريطتي المعرفية" subtitle="اضغط على أي مفهوم لترى آخر ما أنجزته فيه" />
          <KnowledgeMap concepts={concepts} mastery={m} />
        </section>
        <Link to={`/student/${id}/activity`} className="card p-5 flex flex-col gap-2 hover:-translate-y-0.5 transition-transform">
          <Puzzle size={30} style={{ color: 'var(--secondary)' }} />
          <b className="text-lg">وسيلة تفاعلية</b>
          <span>{activity?.titleAr}</span>
          <span className="text-sm muted">{activity?.descAr} — نشرها معلمك.</span>
          <span className="btn btn-secondary mt-auto self-start text-sm">ابدأ النشاط<ArrowLeft size={16} /></span>
        </Link>
      </div>

      {published?.activities?.length > 0 && (
        <section className="mt-4">
          <PanelHeader title="وسائل نشرها معلمك" subtitle="أنشطة قصيرة تتعلّم فيها بيدك" />
          <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
            {published.activities.map((a: any) => (
              <Link key={a.id} to={`/student/${id}/activity/${a.id}`} className="card p-4 flex items-center gap-3 hover:-translate-y-0.5 transition-transform">
                <Puzzle size={24} style={{ color: 'var(--secondary)', flexShrink: 0 }} />
                <span><b>{a.title}</b><br /><span className="text-xs muted">{a.objectiveAr}</span></span>
                <ArrowLeft size={16} className="ms-auto muted" />
              </Link>
            ))}
          </div>
        </section>
      )}

      {open && <ConceptModal concept={open.c} mode={open.mode} studentId={id!} onClose={() => setOpen(null)} onDone={reload} />}
    </>
  );
}
