import React from 'react';
import { Link, useParams } from 'react-router-dom';
import KnowledgeMap from '../components/KnowledgeMap';
import XRayCard from '../components/XRayCard';
import { ACTIVITY_INFO, api, getLessonId, RichText, SourceBadge, useApi, type Concept, type Mastery, type Message, type XRay } from '../lib';

const STATE_LABEL: Record<string, string> = {
  DIAGNOSTIC: 'تشخيص', PROBE: 'تحقّق', REMEDIATE: 'علاج', REASSESS: 'إعادة تقييم', BACK_TO_LESSON: 'عودة للدرس', END: 'انتهت الأسئلة',
};
const KIND_STYLE: Record<string, React.CSSProperties> = {
  hint: { borderInlineStart: '4px solid var(--st-dev)' },
  exercise: { borderInlineStart: '4px solid var(--primary)' },
  question: { borderInlineStart: '4px solid var(--primary)' },
  explain: { borderInlineStart: '4px solid var(--secondary)' },
  feedback: { borderInlineStart: '4px solid var(--olive)' },
};
const KIND_LABEL: Record<string, string> = { hint: '💡 تلميح', exercise: '✏️ تمرين', question: '❓ سؤال', explain: '📘 شرح' };

export default function SessionPage() {
  const { id } = useParams();
  const { data: concepts } = useApi<Concept[]>('/concepts');
  const { data: students } = useApi<any[]>('/students');
  const { data: lesson } = useApi<any>('/lesson');
  const activity = ACTIVITY_INFO[getLessonId()];
  const [sessionId, setSessionId] = React.useState<string | null>(null);
  const [messages, setMessages] = React.useState<Message[]>([]);
  const [mastery, setMastery] = React.useState<Mastery>({});
  const [state, setState] = React.useState('');
  const [xray, setXray] = React.useState<XRay | null>(null);
  const [text, setText] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);
  const [teacherView, setTeacherView] = React.useState(false);
  const [summary, setSummary] = React.useState<any>(null);
  const endRef = React.useRef<HTMLDivElement>(null);

  const start = React.useCallback(() => {
    setErr(null);
    api('/sessions', { studentId: id })
      .then((r) => { setSessionId(r.sessionId); setMessages(r.messages); setMastery(r.mastery); setState(r.state); })
      .catch((e) => setErr(e.message));
  }, [id]);
  React.useEffect(start, [start]);
  React.useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages, busy]);

  async function send(t = text) {
    const msg = t.trim();
    if (!msg || !sessionId || busy) return;
    setText('');
    setMessages((m) => [...m, { role: 'student', text: msg, at: new Date().toISOString() }]);
    setBusy(true);
    setErr(null);
    try {
      const r = await api(`/sessions/${sessionId}/message`, { text: msg });
      setMessages((m) => [...m, ...r.messages]);
      setMastery(r.mastery);
      setState(r.state);
      if (r.xray) setXray(r.xray);
    } catch (e: any) {
      setErr(e.message);
      setText(msg);
      setMessages((m) => m.slice(0, -1));
    } finally {
      setBusy(false);
    }
  }

  async function end() {
    if (!sessionId) return;
    setBusy(true);
    try { setSummary(await api(`/sessions/${sessionId}/end`, {})); } catch (e: any) { setErr(e.message); } finally { setBusy(false); }
  }

  const name = students?.find((s) => s.id === id)?.name;
  const quick = ['ليش؟', 'أعطني مثالاً آخر', 'لا أعرف من أين أبدأ'];

  return (
    <div className="max-w-7xl mx-auto grid lg:grid-cols-[1fr_320px] gap-4">
      {/* Chat (right side in RTL) */}
      <section className="card flex flex-col h-[calc(100vh-150px)] min-h-[480px]">
        <div className="flex items-center gap-2 p-3" style={{ borderBottom: '1px solid var(--border)' }}>
          <div>
            <div className="font-bold">جلسة {name ?? ''} مع «وَصْل»</div>
            <div className="text-xs muted">{lesson?.title ?? ''}</div>
          </div>
          {state && <span className="ms-auto badge" style={{ color: 'var(--primary)', borderColor: 'var(--primary)' }}>المرحلة: {STATE_LABEL[state] ?? state}</span>}
          <button className="btn btn-ghost !py-1 text-sm" onClick={end} disabled={busy || !sessionId || !!summary}>إنهاء الجلسة</button>
        </div>
        <div className="flex-1 overflow-y-auto p-4 space-y-3" aria-live="polite">
          {messages.map((m, i) => (
            <div key={i} className={`bubble-in flex ${m.role === 'student' ? 'justify-start' : 'justify-end'}`}>
              <div className="max-w-[85%] rounded-2xl px-4 py-2 whitespace-pre-wrap"
                style={m.role === 'student'
                  ? { background: 'var(--primary)', color: 'var(--primary-fg)' }
                  : { background: 'var(--surface-2)', ...(KIND_STYLE[m.kind ?? ''] ?? {}) }}>
                {m.role === 'tutor' && (KIND_LABEL[m.kind ?? ''] || m.source === 'gemini') && (
                  <div className="flex gap-2 items-center text-xs mb-1 muted">{KIND_LABEL[m.kind ?? '']}<SourceBadge source={m.source === 'gemini' ? 'gemini' : undefined} /></div>
                )}
                {m.role === 'student' ? <span dir="auto">{m.text}</span> : <RichText text={m.text} />}
              </div>
            </div>
          ))}
          {busy && <div className="flex justify-end"><div className="rounded-2xl px-4 py-2 text-lg" style={{ background: 'var(--surface-2)' }} aria-label="وصل يكتب"><span className="dot">●</span><span className="dot" style={{ animationDelay: '.2s' }}>●</span><span className="dot" style={{ animationDelay: '.4s' }}>●</span></div></div>}
          {err && <div className="text-sm text-center" style={{ color: 'var(--st-weak)' }}>{err} <button className="underline" onClick={() => (sessionId ? send(text) : start())}>إعادة المحاولة</button></div>}
          <div ref={endRef} />
        </div>
        <div className="p-3 space-y-2" style={{ borderTop: '1px solid var(--border)' }}>
          <div className="flex gap-2 flex-wrap">
            {quick.map((q) => <button key={q} className="btn btn-ghost !py-1 !px-3 text-sm" disabled={busy || !!summary} onClick={() => send(q)}>{q}</button>)}
          </div>
          <div className="flex gap-2">
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={2} disabled={!!summary}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder="اكتب خطواتك، كل خطوة في سطر (Shift+Enter لسطر جديد)" aria-label="رسالتك"
              className="flex-1 rounded-xl p-2 resize-none" style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
            <button className="btn btn-primary" onClick={() => send()} disabled={busy || !text.trim() || !!summary}>إرسال</button>
          </div>
        </div>
      </section>

      {/* Knowledge map + X-Ray (left side) */}
      <aside className="space-y-4">
        <div className="card p-4">
          <h2 className="font-bold mb-1">🗺️ خريطة المعرفة</h2>
          <p className="text-xs muted mb-2">تتغيّر الألوان مباشرة مع كل إجابة. اضغط على مفهوم لرؤية الدليل.</p>
          {concepts && <KnowledgeMap concepts={concepts} mastery={mastery} />}
        </div>
        <Link to={`/student/${id}/catchup`} className="card p-4 flex items-center gap-3 hover:-translate-y-0.5 transition-transform">
          <span className="text-2xl" aria-hidden>🎒</span>
          <span><b>غبت عن بعض الحصص؟</b><br /><span className="text-xs muted">ابنِ مسار تعويض قصيراً من دروس معلمك</span></span>
        </Link>
        <Link to={`/student/${id}/activity`} className="card p-4 flex items-center gap-3 hover:-translate-y-0.5 transition-transform">
          <span className="text-2xl" aria-hidden>🧩</span>
          <span><b>وسيلة تفاعلية: {activity?.titleAr}</b><br /><span className="text-xs muted">{activity?.descAr} (نشرها معلمك)</span></span>
        </Link>
        <label className="flex items-center gap-2 text-sm muted">
          <input type="checkbox" checked={teacherView} onChange={(e) => setTeacherView(e.target.checked)} />
          عرض لوحة المعلم (Learning X-Ray) — لا تظهر للطالب
        </label>
        {teacherView && (xray && concepts ? <XRayCard xray={xray} concepts={concepts} /> : <div className="card p-4 text-sm muted">ستظهر هنا نتيجة التشخيص بعد أول إجابة خاطئة.</div>)}
      </aside>

      {summary && (
        <div className="fixed inset-0 grid place-items-center p-4 z-50" style={{ background: 'rgb(0 0 0 / .45)' }} role="dialog" aria-modal="true">
          <div className="card tatreez p-6 max-w-md w-full bubble-in">
            <h2 className="text-xl font-bold mb-3">🌿 أحسنت يا {name}!</h2>
            <ul className="space-y-2">
              <li>✅ {summary.student.learned}</li>
              <li>✏️ {summary.student.practiced}</li>
              <li>🔁 {summary.student.toReview}</li>
              <li>➡️ {summary.student.nextStep}</li>
            </ul>
            <div className="mt-5 flex gap-2">
              <Link to={`/student/${id}`} className="btn btn-primary">العودة إلى رحلتي</Link>
              <Link to={`/teacher/student/${id}`} className="btn btn-ghost">ماذا يرى المعلم؟</Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
