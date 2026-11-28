import React from 'react';
import { api, RichText, SourceBadge, StatusChip, useApi, type Concept, type Student } from '../lib';

/** Student A vs B: same teacher, same question, different evidence -> visibly different interventions. */
interface Answer { nextAction: string; nextActionAr: string; focusNameAr: string; rationaleAr: string; responseAr: string; source: any; mastery: any }

function Column({ student, concepts, answer, loading, tag }: { student?: Student; concepts: Concept[]; answer: Answer | null; loading: boolean; tag: string }) {
  if (!student) return null;
  return (
    <div className="card p-4 space-y-3">
      <div className="flex items-center gap-2">
        <span className="badge" style={{ color: 'var(--primary)', borderColor: 'var(--primary)' }}>{tag}</span>
        <b className="text-lg">{student.name}</b>
      </div>
      <div className="flex flex-wrap gap-1">{concepts.map((c) => <StatusChip key={c.id} m={student.mastery[c.id]} name={c.nameAr} />)}</div>
      {loading && <p className="muted">«وَصْل» يفكّر…</p>}
      {answer && (
        <>
          <div className="rounded-2xl px-4 py-3 whitespace-pre-wrap bubble-in" style={{ background: 'var(--surface-2)', borderInlineStart: '4px solid var(--secondary)' }}>
            <div className="flex gap-2 items-center text-xs muted mb-1">رد المعلم الذكي <SourceBadge source={answer.source} /></div>
            <RichText text={answer.responseAr} />
          </div>
          <div className="text-sm">
            <div><b>الإجراء المختار:</b> <span style={{ color: 'var(--accent)' }}>{answer.nextActionAr}</span> — حول «{answer.focusNameAr}»</div>
            <details className="mt-1">
              <summary className="cursor-pointer font-semibold" style={{ color: 'var(--primary)' }}>لماذا فعل المعلم الذكي هذا؟</summary>
              <p className="muted mt-1">{answer.rationaleAr}</p>
              <p className="text-xs muted">القرار تتخذه قواعد ثابتة من أدلة الإتقان المسجّلة؛ Gemini يصوغ الرد فقط. السؤال وحده لا يغيّر الإتقان.</p>
            </details>
          </div>
        </>
      )}
    </div>
  );
}

export default function ComparePage() {
  const { data: concepts } = useApi<Concept[]>('/concepts');
  const { data: students } = useApi<Student[]>('/students');
  const [a, setA] = React.useState('s07');
  const [b, setB] = React.useState('s02');
  const { data: lesson } = useApi<any>('/lesson');
  const [question, setQuestion] = React.useState('');
  React.useEffect(() => { if (lesson?.compareQuestionAr && !question) setQuestion(lesson.compareQuestionAr); }, [lesson]);
  const [res, setRes] = React.useState<{ a: Answer | null; b: Answer | null }>({ a: null, b: null });
  const [loading, setLoading] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  async function ask() {
    setLoading(true);
    setErr(null);
    setRes({ a: null, b: null });
    try {
      const [ra, rb] = await Promise.all([api('/tutor/ask', { studentId: a, question }), api('/tutor/ask', { studentId: b, question })]);
      setRes({ a: ra, b: rb });
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setLoading(false);
    }
  }

  const sel = (v: string, set: (x: string) => void, label: string) => (
    <label className="text-sm flex items-center gap-1">{label}
      <select value={v} onChange={(e) => set(e.target.value)} className="rounded-lg p-1" style={{ background: 'var(--surface-2)', color: 'var(--text)', border: '1px solid var(--border)' }}>
        {students?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
    </label>
  );

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 space-y-4">
      <div className="card tatreez p-5 space-y-3">
        <h1 className="text-2xl font-bold">👥 طالبان، سؤال واحد، تدخّلان مختلفان</h1>
        <p className="muted text-sm">المعلم نفسه، الدرس نفسه، السؤال نفسه — لكن «وَصْل» يختار التدخّل حسب أدلة كل طالب.</p>
        <div className="flex flex-wrap gap-3 items-center">
          {sel(a, setA, 'الطالب أ:')}
          {sel(b, setB, 'الطالب ب:')}
          <input value={question} onChange={(e) => setQuestion(e.target.value)} aria-label="السؤال" className="flex-1 min-w-[200px] rounded-xl p-2"
            style={{ background: 'var(--surface-2)', border: '1px solid var(--border)', color: 'var(--text)' }} />
          <button className="btn btn-primary" onClick={ask} disabled={loading || !question.trim()}>اسأل الاثنين</button>
        </div>
        {err && <p style={{ color: 'var(--st-weak)' }}>{err} <button className="underline" onClick={ask}>إعادة المحاولة</button></p>}
      </div>
      {concepts && students && (
        <div className="grid md:grid-cols-2 gap-4">
          <Column tag="الطالب أ" student={students.find((s) => s.id === a)} concepts={concepts} answer={res.a} loading={loading} />
          <Column tag="الطالب ب" student={students.find((s) => s.id === b)} concepts={concepts} answer={res.b} loading={loading} />
        </div>
      )}
    </div>
  );
}
