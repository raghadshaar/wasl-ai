import React from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib';

interface Step { time: string; title: string; say: string; action?: { label: string; run: (nav: ReturnType<typeof useNavigate>) => Promise<void> | void } }

const STEPS: Step[] = [
  { time: '0:00', title: 'المشكلة', say: 'بسبب الأزمة المالية يداوم المعلم 3 أيام فقط. عمر غاب يومين: يختار الأيام فيبني له «وَصْل» مسار تعويض من دروس معلمه.',
    action: { label: '↺ تجهيز العرض وفتح مسار عمر', run: async (nav) => { await api('/demo/reset', {}); nav('/student/s07/catchup'); } } },
  { time: '0:30', title: 'المعلم يحدد الأسلوب', say: 'تحضير في أقل من دقيقة: اختيار الدرس ← ما دُرِّس فعلاً ← الطريقة + ملاحظات (كتابة أو صوت) ← «اعتماد ونشر الدرس».',
    action: { label: 'فتح تحضير الدرس', run: (nav) => nav('/teacher/prep') } },
  { time: '1:15', title: 'طالب أ مقابل طالب ب', say: 'السؤال نفسه «كيف أحسب ١/٢ + ١/٤؟»: عمر (فجوة في الكسور المتكافئة) يحصل على مراجعة للمتطلب، وليان (متطلبات قوية) تحصل على تلميح موجز وتطبيق جديد. افتح «لماذا فعل المعلم الذكي هذا؟».',
    action: { label: 'فتح المقارنة', run: (nav) => nav('/compare') } },
  { time: '1:00', title: 'جلسة الطالب: التشخيص', say: 'أحمد يكتب خطواته: «1/2 = 1/4» ثم «1/4 + 1/4 = 2/4». فعّل «عرض لوحة المعلم» لترى الأشعة: الخطوة الخاطئة مظللة.',
    action: { label: 'فتح جلسة أحمد', run: (nav) => nav('/student/s01/session') } },
  { time: '2:00', title: 'التحقق والعلاج', say: 'سؤال تحقق (أجب 1) ← المفهوم يتحول للأحمر ← شرح بأسلوب المعلم + تلميحات دون إعطاء الجواب ← إعادة تقييم ← أخضر ← العودة للسؤال الأصلي.' },
  { time: '3:15', title: 'المعلم يرى ويقرّر', say: 'إنهاء الجلسة ← ملخص مشجّع للطالب ← المعلم يرى الدليل ويؤكد الفجوة أو يرفضها. الخريطة الحرارية تتحدث فوراً.',
    action: { label: 'موجز العودة للمعلم', run: (nav) => nav('/teacher/brief') } },
  { time: '3:45', title: 'وسيلة تفاعلية', say: 'ظلّل 1/4 ← تلميح «قارِن نهاية الجزء المظلّل…» ← ظلّل 2/4 ← 1/2 = 2/4 ← سؤال تحقق جديد بلا تلميحات: 2/3 على شريط من 6 أجزاء (4/6). المحاولة الأولى تُسجَّل وتحدّث الإتقان.',
    action: { label: 'فتح الوسيلة لأحمد', run: (nav) => nav('/student/s01/activity') } },
  { time: '4:00', title: 'شبكة الأمان', say: 'نوقف Gemini: الشارة تتحول إلى «قواعد محلية» والجلسة تستمر دون انقطاع.',
    action: { label: 'إيقاف Gemini وفتح جلسة ليان', run: async (nav) => { await api('/ai/toggle', { enabled: false }); nav('/student/s02/session'); location.reload(); } } },
  { time: '4:30', title: 'الأخلاقيات والشفافية', say: 'ما يفعله الذكاء الاصطناعي وما لا يفعله، الخصوصية، اعتماد المعلم، والتكلفة. ثم نعيد تشغيل Gemini.',
    action: { label: 'تشغيل Gemini وفتح التصريح', run: async (nav) => { await api('/ai/toggle', { enabled: true }); nav('/ai'); location.reload(); } } },
];

export default function JudgeMode() {
  const nav = useNavigate();
  const [start, setStart] = React.useState<number | null>(null);
  const [now, setNow] = React.useState(Date.now());
  React.useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const secs = start ? Math.floor((now - start) / 1000) : 0;
  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-4">
      <div className="card tatreez p-6 flex flex-wrap items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold">🎬 وضع لجنة التحكيم — 5 دقائق</h1>
          <p className="muted text-sm">كل خطوة بنقرة واحدة. يعمل مباشرة أو في تسجيل.</p>
        </div>
        <div className="ms-auto text-3xl font-extrabold tabular-nums" dir="ltr" style={{ color: secs > 300 ? 'var(--accent)' : 'var(--primary)' }}>
          {String(Math.floor(secs / 60)).padStart(1, '0')}:{String(secs % 60).padStart(2, '0')}
        </div>
        <button className="btn btn-ghost" onClick={() => setStart(start ? null : Date.now())}>{start ? 'إيقاف المؤقت' : '▶ بدء المؤقت'}</button>
      </div>
      <ol className="space-y-3">
        {STEPS.map((s, i) => (
          <li key={i} className="card p-4 flex flex-wrap gap-3 items-start">
            <span className="badge badge-gemini" dir="ltr">{s.time}</span>
            <div className="flex-1 min-w-[220px]">
              <b>{i + 1}. {s.title}</b>
              <p className="text-sm muted"><bdi>{s.say}</bdi></p>
            </div>
            {s.action && <button className="btn btn-primary text-sm" onClick={() => s.action!.run(nav)}>{s.action.label}</button>}
          </li>
        ))}
      </ol>
    </div>
  );
}
