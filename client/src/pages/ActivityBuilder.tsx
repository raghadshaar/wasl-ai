import React from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { Eye, Pencil, Plus, RefreshCw, Save, Send, Sparkles, Trash2, Undo2 } from 'lucide-react';
import { Heading, PanelHeader } from '../components/Shell';
import { ACTIVITY_INFO, api, getLessonId, SourceBadge, useApi, type Concept } from '../lib';

const field = { background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text)' };
const KIND_AR: Record<string, string> = { predict: 'توقّع', explore: 'استكشف', observe: 'لاحِظ', conclude: 'استنتج', demo: 'مثال محلول', independent: 'تدريب مستقل' };
const METHOD_AR = { inquiry: 'استقصاء موجّه (توقّع ← استكشف ← لاحِظ ← استنتج)', practice: 'شرح ثم تدريب (مثال محلول ← تدريب مستقل)' };
const STATUS_AR: Record<string, { t: string; c: string }> = { draft: { t: 'مسودة', c: 'var(--st-dev)' }, published: { t: 'منشورة للصف', c: 'var(--st-strong)' } };

/** /teacher/activities — list + create («إنشاء وسيلة تفاعلية»). */
export default function ActivityBuilder() {
  const nav = useNavigate();
  const { data: lesson } = useApi<any>('/lesson');
  const { data: concepts } = useApi<Concept[]>('/concepts');
  const { data, reload } = useApi<any>('/custom-activities');
  const [creating, setCreating] = React.useState(false);
  const [objective, setObjective] = React.useState<string>('');
  const [skill, setSkill] = React.useState('');
  const [method, setMethod] = React.useState<'inquiry' | 'practice'>('inquiry');
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  async function generate() {
    setBusy(true); setErr(null);
    try {
      const r = await api('/custom-activities/draft', { skillId: skill, objectiveAr: objective, method });
      nav(`/teacher/activities/${r.activity.id}`, { state: { note: r.note } });
    } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }
  async function act(path: string, body?: any, method?: string) {
    try { await api(path, body, method); reload(); } catch (e: any) { alert(e.message); }
  }
  const builtin = ACTIVITY_INFO[getLessonId()];

  return (
    <>
      <Heading title="الوسائل التفاعلية" subtitle={`درس «${lesson?.title ?? '…'}» — أنشئ وسيلة من هدف واحد، راجعها، عاينها كطالب، ثم انشرها للصف.`}>
        <button className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={17} />إنشاء وسيلة تفاعلية</button>
      </Heading>

      {creating && (
        <section className="card p-5 mb-4 space-y-4 bubble-in">
          <PanelHeader title="وسيلة جديدة" subtitle="سياق الدرس يُحمَّل تلقائياً: الأهداف، المفاهيم، أسلوبك، ومقتطفات الكتاب." />
          <div>
            <b className="text-sm">١. اختر هدفاً واحداً</b>
            <div className="grid sm:grid-cols-2 gap-2 mt-2">
              {lesson?.objectives?.map((o: string) => (
                <button key={o} className="btn btn-ghost text-sm justify-start text-start" aria-pressed={objective === o}
                  style={objective === o ? { outline: '3px solid var(--primary)' } : undefined} onClick={() => setObjective(o)}>{objective === o ? '✓ ' : ''}{o}</button>
              ))}
            </div>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="text-sm"><b>٢. المهارة التي تقيسها</b>
              <select value={skill} onChange={(e) => setSkill(e.target.value)} className="w-full mt-1 rounded-xl p-2" style={field}>
                <option value="">— اختر —</option>
                {concepts?.map((c) => <option key={c.id} value={c.id}>{c.nameAr}</option>)}
              </select>
            </label>
            <label className="text-sm"><b>٣. طريقة التدريس</b>
              <select value={method} onChange={(e) => setMethod(e.target.value as any)} className="w-full mt-1 rounded-xl p-2" style={field}>
                {Object.entries(METHOD_AR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
          </div>
          {err && <p style={{ color: 'var(--st-weak)' }}>{err}</p>}
          <div className="flex gap-2">
            <button className="btn btn-primary" disabled={!objective || !skill || busy} onClick={generate}><Sparkles size={17} />{busy ? 'جارٍ التوليد…' : 'توليد الوسيلة'}</button>
            <button className="btn btn-ghost" onClick={() => setCreating(false)}>إلغاء</button>
          </div>
          <p className="text-xs muted">يقترح Gemini قالباً مع سبب قصير، ويصوغ الخطوات والتلميحات وسؤال تحقق جديد. يتحقق الخادم من كل الأرقام. إن تعذّر التوليد تحصل على مسودة من القالب لتعدّلها.</p>
        </section>
      )}

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        <div className="card p-4 space-y-2">
          <div className="flex items-center gap-2"><b>{builtin?.titleAr}</b><span className="badge ms-auto" style={{ color: 'var(--st-strong)', borderColor: 'var(--st-strong)' }}>منشورة للصف</span></div>
          <p className="text-sm muted">وسيلة جاهزة مرافقة للدرس.</p>
          <Link to="/activity/preview" className="btn btn-ghost !py-1 text-sm"><Eye size={16} />معاينة كطالب</Link>
        </div>
        {data?.activities?.map((a: any) => (
          <div key={a.id} className="card p-4 space-y-2">
            <div className="flex items-center gap-2 flex-wrap"><b>{a.title}</b>
              <span className="badge ms-auto" style={{ color: STATUS_AR[a.status].c, borderColor: STATUS_AR[a.status].c }}>{STATUS_AR[a.status].t}</span></div>
            <p className="text-xs muted">{a.objectiveAr}</p>
            <p className="text-xs muted flex items-center gap-1">{a.templateAr} · {a.method === 'inquiry' ? 'استقصاء موجّه' : 'شرح ثم تدريب'} <SourceBadge source={a.source} /></p>
            <div className="flex flex-wrap gap-2">
              <Link to={`/teacher/activities/${a.id}`} className="btn btn-ghost !py-1 text-sm"><Pencil size={15} />تعديل</Link>
              <Link to={`/teacher/activities/${a.id}/preview`} className="btn btn-ghost !py-1 text-sm"><Eye size={15} />معاينة</Link>
              {a.status === 'draft'
                ? <button className="btn btn-primary !py-1 text-sm" onClick={() => act(`/custom-activities/${a.id}/publish`, {})}><Send size={15} />نشر للصف</button>
                : <button className="btn btn-ghost !py-1 text-sm" onClick={() => act(`/custom-activities/${a.id}/publish`, { unpublish: true })}><Undo2 size={15} />إلغاء النشر</button>}
              <button className="btn btn-ghost !py-1 text-sm" aria-label="حذف" onClick={() => confirm(`حذف «${a.title}»؟`) && act(`/custom-activities/${a.id}`, undefined, 'DELETE')}><Trash2 size={15} /></button>
            </div>
          </div>
        ))}
      </div>
      {data && !data.activities.length && !creating && <p className="muted text-sm mt-3">لم تُنشئ وسائل بعد لهذا الدرس. اضغط «إنشاء وسيلة تفاعلية».</p>}
    </>
  );
}

/** /teacher/activities/:actId — editable draft. */
export function ActivityEditor() {
  const { actId } = useParams();
  const nav = useNavigate();
  const { data, error } = useApi<any>(`/custom-activities/${actId}`);
  const [spec, setSpec] = React.useState<any>(null);
  const [errors, setErrors] = React.useState<string[]>([]);
  const loc = useLocation();
  const [msg, setMsg] = React.useState<string | null>(((loc.state as any)?.note as string) ?? null);
  const [busy, setBusy] = React.useState<string | null>(null);
  React.useEffect(() => { if (data && !spec) setSpec(data); }, [data]);
  if (error) return <p style={{ color: 'var(--st-weak)' }}>تعذّر التحميل: {error}</p>;
  if (!spec) return <p className="muted">جارٍ التحميل…</p>;

  const isFr = spec.template === 'fractionBars';
  const set = (patch: any) => setSpec((s: any) => ({ ...s, ...patch }));
  const setCfg = (key: 'config' | 'checkpoint', patch: any) =>
    setSpec((s: any) => key === 'config' ? { ...s, config: { ...s.config, ...patch } } : { ...s, checkpoint: { ...s.checkpoint, config: { ...s.checkpoint.config, ...patch } } });
  const setStep = (k: number, patch: any) => setSpec((s: any) => ({ ...s, steps: s.steps.map((st: any, j: number) => (j === k ? { ...st, ...patch } : st)) }));

  async function save(silent = false) {
    setBusy('save');
    try {
      const r = await api(`/custom-activities/${spec.id}`, { title: spec.title, method: spec.method, config: spec.config, steps: spec.steps, checkpoint: spec.checkpoint }, 'PUT');
      setSpec(r.activity); setErrors(r.errors);
      if (!silent) setMsg(r.errors.length ? 'حُفظت المسودة، لكن فيها أخطاء يجب تصحيحها قبل النشر.' : 'حُفظت المسودة ✓');
      return r.errors as string[];
    } catch (e: any) { setMsg(e.message); return ['error']; } finally { setBusy(null); }
  }
  async function changeMethod(m: 'inquiry' | 'practice') {
    setBusy('save');
    try { const r = await api(`/custom-activities/${spec.id}`, { method: m }, 'PUT'); setSpec(r.activity); setErrors(r.errors); setMsg('تغيّر تسلسل الخطوات حسب طريقة التدريس.'); } finally { setBusy(null); }
  }
  async function regen(stepId: string) {
    const errs = await save(true);
    if (errs.includes('error')) return;
    setBusy(stepId);
    try {
      const r = await api(`/custom-activities/${spec.id}/regenerate-step`, { stepId });
      setSpec(r.activity); setMsg(r.source === 'gemini' ? 'أُعيد توليد الخطوة بـ Gemini، وبقيت تعديلاتك الأخرى كما هي.' : 'تعذّر التوليد الآلي؛ أُعيدت الخطوة إلى نص القالب.');
    } finally { setBusy(null); }
  }
  async function publish() {
    const errs = await save(true);
    if (errs.length) { setMsg('لا يمكن النشر قبل تصحيح الأخطاء.'); return; }
    try { await api(`/custom-activities/${spec.id}/publish`, {}); nav('/teacher/activities'); } catch (e: any) { setMsg(e.message); }
  }
  async function preview() {
    await save(true);
    nav(`/teacher/activities/${spec.id}/preview`);
  }

  const num = (v: any, on: (n: number) => void) => (
    <input type="number" value={v ?? ''} onChange={(e) => on(parseInt(e.target.value, 10))} className="w-20 rounded-lg p-1 text-center" dir="ltr" style={field} />
  );
  const cfgFields = (key: 'config' | 'checkpoint') => {
    const c = key === 'config' ? spec.config : spec.checkpoint.config;
    return isFr ? (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        الكسر: {num(c.base[0], (n) => setCfg(key, { base: [n, c.base[1]] }))} / {num(c.base[1], (n) => setCfg(key, { base: [c.base[0], n] }))}
        <span className="ms-3">أجزاء الشريط الثاني:</span> {num(c.parts, (n) => setCfg(key, { parts: n }))}
      </div>
    ) : (
      <div className="flex flex-wrap items-center gap-2 text-sm">
        الزاوية أ: {num(c.a, (n) => setCfg(key, { a: n }))}° <span className="ms-3">الزاوية ب:</span> {num(c.b, (n) => setCfg(key, { b: n }))}°
        <span className="muted">(الثالثة تُحسب تلقائياً: {180 - (c.a || 0) - (c.b || 0)}°)</span>
      </div>
    );
  };

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      <Heading title="تحرير الوسيلة" subtitle={spec.objectiveAr}>
        <Link to="/teacher/activities" className="btn btn-ghost text-sm">→ كل الوسائل</Link>
      </Heading>
      {msg && <p className="rounded-xl p-3 text-sm" style={{ background: 'var(--surface-2)' }}>{msg}</p>}
      {errors.length > 0 && (
        <ul className="rounded-xl p-3 text-sm list-disc ps-6" style={{ background: 'color-mix(in srgb, var(--st-weak) 10%, transparent)', color: 'var(--st-weak)' }}>
          {errors.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}

      <section className="card p-5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <b>القالب المقترح:</b> {spec.templateAr} <SourceBadge source={spec.source} />
        </div>
        <p className="text-sm muted">💡 {spec.templateReason} <span className="text-xs">(القالب الوحيد المكتمل لهذا الدرس حالياً)</span></p>
        <label className="text-sm block"><b>العنوان</b>
          <input value={spec.title} onChange={(e) => set({ title: e.target.value })} className="w-full mt-1 rounded-xl p-2" style={field} />
        </label>
        <label className="text-sm block"><b>طريقة التدريس</b> <span className="muted">(تغيّر تسلسل الخطوات)</span>
          <select value={spec.method} onChange={(e) => changeMethod(e.target.value as any)} className="w-full mt-1 rounded-xl p-2" style={field}>
            {Object.entries(METHOD_AR).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <div><b className="text-sm">أرقام النشاط</b>{cfgFields('config')}</div>
      </section>

      <section className="space-y-3">
        <PanelHeader title="الخطوات" subtitle="عدّل أي نص، أو أعد توليد خطوة واحدة دون أن تفقد تعديلاتك الأخرى" />
        {spec.steps.map((st: any, k: number) => (
          <div key={st.id} className="card p-4 space-y-2">
            <div className="flex items-center gap-2">
              <span className="badge badge-gemini">{k + 1}. {KIND_AR[st.kind]}</span>
              <button className="btn btn-ghost !py-1 text-xs ms-auto" disabled={!!busy} onClick={() => regen(st.id)}>
                <RefreshCw size={14} className={busy === st.id ? 'animate-spin' : ''} />إعادة توليد هذه الخطوة
              </button>
            </div>
            <textarea rows={2} value={st.instruction} onChange={(e) => setStep(k, { instruction: e.target.value })} aria-label={`تعليمات ${KIND_AR[st.kind]}`} className="w-full rounded-xl p-2 text-sm" style={field} />
            {(st.kind === 'explore' || st.kind === 'independent') && (
              <label className="text-xs block muted">التلميحات (تلميح في كل سطر، بالترتيب):
                <textarea rows={2} value={st.hints.join('\n')} onChange={(e) => setStep(k, { hints: e.target.value.split('\n').filter((h) => h.trim()) })} className="w-full mt-1 rounded-xl p-2 text-sm" style={field} />
              </label>
            )}
          </div>
        ))}
      </section>

      <section className="card p-5 space-y-2">
        <PanelHeader title="سؤال التحقق (بلا تلميحات)" subtitle="سؤال جديد بأرقام مختلفة. تُسجَّل المحاولة الأولى للطالب وتحدّث إتقانه." />
        {cfgFields('checkpoint')}
        <p className="text-sm muted">{spec.checkpoint.question}</p>
      </section>

      <div className="flex flex-wrap gap-2 sticky bottom-2 card p-3">
        <button className="btn btn-ghost" disabled={!!busy} onClick={() => save()}><Save size={17} />حفظ كمسودة</button>
        <button className="btn btn-ghost" disabled={!!busy} onClick={preview}><Eye size={17} />معاينة كطالب</button>
        <button className="btn btn-primary ms-auto" disabled={!!busy} onClick={publish}><Send size={17} />{spec.status === 'published' ? 'حفظ (منشورة)' : 'نشر للصف'}</button>
      </div>
    </div>
  );
}
