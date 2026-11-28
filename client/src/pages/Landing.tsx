import { Link } from 'react-router-dom';
import { ArrowLeft, Bot, GraduationCap, ShieldCheck } from 'lucide-react';
import { Brand } from '../components/Shell';
import { WorkflowArt } from '../components/Art';

export default function Landing() {
  return (
    <div className="min-h-screen p-4 md:p-8 flex flex-col gap-6" style={{ background: 'var(--bg)' }}>
      <section className="welcome tatreez max-w-6xl w-full mx-auto">
        <div>
          <Brand />
          <h1 className="text-3xl md:text-4xl font-extrabold leading-snug mt-6">المعلم المساند الذكي<br />لاستمرارية التعلّم</h1>
          <p className="mt-3 text-lg opacity-90">«قد ينقطع الدوام، لكن لا ينبغي أن ينقطع التعلّم»</p>
          <p className="mt-2 opacity-80 leading-loose">
            في أيام الانقطاع، يواصل «وَصْل» مع كل طالب من حيث توقّف: يشخّص <b>لماذا</b> يخطئ، ويعالج الفجوة بأسلوب معلمه، ثم يُعلم المعلم بما حدث — والمعلم هو صاحب القرار.
          </p>
        </div>
        <div className="flex justify-center" style={{ color: 'var(--primary-fg)' }}><WorkflowArt className="w-full max-w-sm" /></div>
      </section>

      <section className="max-w-6xl w-full mx-auto grid md:grid-cols-2 gap-4">
        <Link to="/teacher" className="role-card card flex items-start gap-4">
          <span className="stat-icon" style={{ width: 52, height: 52, color: 'var(--primary)', background: 'color-mix(in srgb, var(--primary) 14%, transparent)' }}><GraduationCap size={28} /></span>
          <span className="flex-1">
            <b className="text-xl block">دخول كمعلم</b>
            <span className="muted text-sm">حضّر الدرس وانشره، تابع صفك بالأشعة التعليمية، واعتمد الفجوات قبل أي إجراء.</span>
          </span>
          <ArrowLeft className="self-center muted" />
        </Link>
        <Link to="/student" className="role-card card flex items-start gap-4">
          <span className="stat-icon" style={{ width: 52, height: 52, color: 'var(--secondary)', background: 'color-mix(in srgb, var(--secondary) 14%, transparent)' }}><Bot size={28} /></span>
          <span className="flex-1">
            <b className="text-xl block">دخول كطالب</b>
            <span className="muted text-sm">تعلّم وتدرّب مع المعلم الذكي، وعوّض ما فاتك من دروس معلمك.</span>
          </span>
          <ArrowLeft className="self-center muted" />
        </Link>
      </section>

      <p className="max-w-6xl w-full mx-auto text-sm muted flex items-center gap-2">
        <ShieldCheck size={16} /> الذكاء الاصطناعي يدعم ويحلّل، والمعلم يعلّم ويعتمد — <Link to="/ai" className="underline">تصريح استخدام الذكاء الاصطناعي</Link> · <Link to="/judge" className="underline">وضع التحكيم</Link>
      </p>
    </div>
  );
}
