import { Link } from 'react-router-dom';
import { ArrowLeft, BookOpen, CircleAlert, Lightbulb, Puzzle, ScanLine, SunMedium, Target, TrendingUp, Users } from 'lucide-react';
import { Heading, PanelHeader, StatCard } from '../components/Shell';
import { WorkflowArt } from '../components/Art';
import { SourceBadge, StatusChip, useApi, type Concept, type Student } from '../lib';

/** Teacher overview: every number is computed from recorded student data (no invented figures). */
export default function TeacherDashboard() {
  const { data: concepts } = useApi<Concept[]>('/concepts');
  const { data: students, error } = useApi<Student[]>('/students');
  const { data: lesson } = useApi<any>('/lesson');
  const { data: rec } = useApi<{ recommendations: string[]; source: any }>('/class/recommendations');

  const ids = concepts?.map((c) => c.id) ?? [];
  const cells = students?.flatMap((s) => ids.map((id) => s.mastery[id]).filter(Boolean)) ?? [];
  const greenPct = cells.length ? Math.round((cells.filter((m) => m!.status === 'green').length / cells.length) * 100) : 0;
  const needSupport = (students ?? [])
    .map((s) => ({ s, red: ids.filter((id) => s.mastery[id]?.status === 'red') }))
    .filter((x) => x.red.length)
    .sort((a, b) => b.red.length - a.red.length);
  const covered = lesson?.coverage ? Object.values(lesson.coverage).filter((v) => v !== 'not_covered').length : ids.length;

  const actions = [
    { to: '/teacher/xray', icon: ScanLine, title: 'الأشعة التعليمية', desc: 'خريطة حرارية للطلاب × المفاهيم' },
    { to: '/teacher/brief', icon: SunMedium, title: 'موجز العودة', desc: 'ماذا أعيد تدريسه بعد الانقطاع؟' },
    { to: '/teacher/prep', icon: BookOpen, title: 'تحضير الدرس ونشره', desc: 'من الكتاب إلى الطلاب في أقل من دقيقة' },
    { to: '/compare', icon: Users, title: 'طالب أ وطالب ب', desc: 'السؤال نفسه، تدخّل مختلف' },
    { to: '/teacher/activities', icon: Puzzle, title: 'الوسائل التفاعلية', desc: 'أنشئ وسيلة من هدف واحد وانشرها' },
  ];

  return (
    <>
      <Heading title="أهلاً بك 👋" subtitle={`درس اليوم: «${lesson?.title ?? '…'}» — إليك صورة تعلّم صفك.`}>
        <Link to="/teacher/prep" className="btn btn-primary"><BookOpen size={17} />تحضير درس</Link>
      </Heading>

      <div className="banner">
        <div>
          <span className="badge badge-gemini">● المعلم المساند الذكي جاهز</span>
          <h2 className="mt-2">أنت ترسم الطريق، وَصْل يواصل الرحلة.</h2>
          <p>سياقك التعليمي يصل إلى كل طالب في أيام الانقطاع: يشرح وَصْل بأسلوبك، ويتابع التدريب، ويعيد إليك صورة أوضح عن تعلّم الصف — والقرار لك دائماً.</p>
          <Link to="/teacher/brief" className="btn btn-secondary text-sm">ماذا أعيد تدريسه غداً؟<ArrowLeft size={16} /></Link>
        </div>
        <span className="hidden md:block" style={{ color: 'var(--secondary)' }}><WorkflowArt /></span>
      </div>

      {error && <p style={{ color: 'var(--st-weak)' }}>تعذّر التحميل: {error}</p>}
      <div className="stat-grid">
        <StatCard title="طلاب الصف" value={students?.length ?? '…'} foot="الرابع أ · بيانات تجريبية لطلاب خياليين" icon={Users} />
        <StatCard title="مفاهيم الدرس" value={concepts ? `${covered}/${ids.length}` : '…'} foot="دُرِّست كلياً أو جزئياً" icon={Target} tone="secondary" />
        <StatCard title="يحتاجون دعماً" value={students ? needSupport.length : '…'} foot="لديهم مفهوم واحد على الأقل بحاجة لدعم" icon={CircleAlert} tone="weak" />
        <StatCard title="نسبة الإتقان" value={students ? `${greenPct}%` : '…'} foot="من المفاهيم التي اختُبرت" icon={TrendingUp} tone="olive" />
      </div>

      <div className="grid xl:grid-cols-[1fr_380px] gap-4">
        <section className="card p-5">
          <PanelHeader title="طلاب يحتاجون متابعة" subtitle="مرتّبون حسب عدد المفاهيم التي تحتاج دعماً — مبني على إجاباتهم المسجّلة">
            <Link to="/teacher/xray" className="text-sm font-bold" style={{ color: 'var(--primary)' }}>عرض الكل</Link>
          </PanelHeader>
          {!students && <p className="muted text-sm">جارٍ التحميل…</p>}
          {students && !needSupport.length && <p className="muted text-sm">لا يوجد طلاب بحاجة لدعم في هذا الدرس حالياً 🌿</p>}
          <ul className="space-y-2">
            {needSupport.slice(0, 6).map(({ s, red }) => (
              <li key={s.id}>
                <Link to={`/teacher/student/${s.id}`} className="flex flex-wrap items-center gap-3 rounded-xl p-2 hover:opacity-90" style={{ background: 'var(--surface-2)' }}>
                  <span className="avatar">{s.name[0]}</span>
                  <b className="min-w-[70px]">{s.name}</b>
                  <span className="flex flex-wrap gap-1">{red.map((id) => <StatusChip key={id} m={s.mastery[id]} name={concepts?.find((c) => c.id === id)?.nameAr} />)}</span>
                  <ArrowLeft size={16} className="ms-auto muted" />
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="card p-5">
          <PanelHeader title="رؤى وَصْل التعليمية" subtitle="توصيات قصيرة مبنية على أرقام الصف"><SourceBadge source={rec?.source} /></PanelHeader>
          {rec ? (
            <ul className="space-y-2">
              {rec.recommendations.map((r) => (
                <li key={r} className="rounded-xl p-3 text-sm flex gap-2" style={{ background: 'color-mix(in srgb, var(--secondary) 9%, transparent)' }}>
                  <Lightbulb size={17} style={{ color: 'var(--secondary)', flexShrink: 0 }} />{r}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm muted">جارٍ التحليل…</p>}
          <p className="text-xs muted mt-3">استخدام الطالب للمحادثة وحده لا يُعدّ دليلاً على الضعف. القرار النهائي للمعلم.</p>
        </section>
      </div>

      <section className="mt-4">
        <PanelHeader title="اختصارات سريعة" />
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {actions.map((a) => (
            <Link key={a.to} to={a.to} className="card p-4 hover:-translate-y-0.5 transition-transform">
              <a.icon size={22} style={{ color: 'var(--primary)' }} />
              <b className="block mt-2">{a.title}</b>
              <span className="text-xs muted">{a.desc}</span>
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
