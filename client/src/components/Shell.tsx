import React from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Backpack, BookOpen, Bot, Clapperboard, GraduationCap, Home, LayoutDashboard, Leaf, Menu, Moon, Puzzle, RotateCcw,
  ScanLine, ShieldCheck, Sun, SunMedium, UserRound, Users, X, type LucideIcon,
} from 'lucide-react';
import { api, getLessonId, setLessonId, useApi } from '../lib';

export function Brand() {
  return (
    <div className="brand">
      <div className="brand-symbol" aria-hidden>و</div>
      <div>
        <div className="brand-name">وَصْل <span className="text-xs font-semibold">AI</span></div>
        <div className="brand-subtitle">رحلة تعليمية واحدة، دون انقطاع</div>
      </div>
    </div>
  );
}

export function Heading({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="page-heading">
      <div><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </div>
  );
}

export function PanelHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="panel-header">
      <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
      {children}
    </div>
  );
}

export function StatCard({ title, value, foot, icon: Icon, tone = 'primary' }: { title: string; value: React.ReactNode; foot?: string; icon: LucideIcon; tone?: 'primary' | 'secondary' | 'olive' | 'weak' | 'dev' }) {
  const color = { primary: 'var(--primary)', secondary: 'var(--secondary)', olive: 'var(--olive-text)', weak: 'var(--st-weak)', dev: 'var(--st-dev)' }[tone];
  return (
    <div className="card stat-card">
      <div className="stat-top"><span>{title}</span><span className="stat-icon" style={{ color, background: `color-mix(in srgb, ${color} 14%, transparent)` }}><Icon size={19} /></span></div>
      <div className="stat-value">{value}</div>
      {foot && <div className="stat-foot">{foot}</div>}
    </div>
  );
}

// ---- role + navigation ----
interface NavItem { to: string; label: string; icon: LucideIcon; end?: boolean }
const TEACHER_NAV: NavItem[] = [
  { to: '/teacher', label: 'نظرة عامة', icon: LayoutDashboard, end: true },
  { to: '/teacher/xray', label: 'الأشعة التعليمية', icon: ScanLine },
  { to: '/teacher/brief', label: 'موجز العودة', icon: SunMedium },
  { to: '/teacher/prep', label: 'تحضير الدرس ونشره', icon: BookOpen },
  { to: '/compare', label: 'طالب أ وطالب ب', icon: Users },
  { to: '/teacher/activities', label: 'الوسائل التفاعلية', icon: Puzzle },
];
const studentNav = (id: string): NavItem[] => [
  { to: `/student/${id}`, label: 'رحلتي', icon: Home, end: true },
  { to: `/student/${id}/session`, label: 'المعلم المساند الذكي', icon: Bot },
  { to: `/student/${id}/activity`, label: 'الوسيلة التفاعلية', icon: Puzzle },
  { to: `/student/${id}/catchup`, label: 'العودة من الغياب', icon: Backpack },
  { to: '/student', label: 'تغيير الطالب', icon: UserRound, end: true },
];
const GENERAL_NAV: NavItem[] = [
  { to: '/ai', label: 'تصريح الذكاء الاصطناعي', icon: ShieldCheck },
  { to: '/judge', label: 'وضع التحكيم', icon: Clapperboard },
];

const TITLES: [RegExp, string][] = [
  [/^\/teacher\/xray/, 'الأشعة التعليمية'], [/^\/teacher\/brief/, 'موجز العودة'], [/^\/teacher\/prep/, 'تحضير الدرس ونشره'],
  [/^\/teacher\/student\//, 'تفاصيل الطالب'], [/^\/teacher/, 'نظرة عامة'], [/^\/compare/, 'طالب أ وطالب ب'],
  [/^\/activity\/preview/, 'معاينة الوسيلة التفاعلية'], [/^\/teacher\/activities\/[^/]+\/preview/, 'معاينة كطالب'],
  [/^\/teacher\/activities\/[^/]+/, 'تحرير الوسيلة'], [/^\/teacher\/activities/, 'الوسائل التفاعلية'], [/^\/student\/[^/]+\/activity\/[^/]+/, 'وسيلة من معلمك'], [/^\/student\/[^/]+\/session/, 'المعلم المساند الذكي'],
  [/^\/student\/[^/]+\/activity/, 'الوسيلة التفاعلية'], [/^\/student\/[^/]+\/catchup/, 'العودة من الغياب'],
  [/^\/student\/[^/]+$/, 'رحلتي'], [/^\/student$/, 'اختيار الطالب'], [/^\/ai/, 'تصريح استخدام الذكاء الاصطناعي'], [/^\/judge/, 'وضع التحكيم'],
];

const STUDENT_KEY = 'wasl-student';
function rememberStudent(id?: string) {
  try { if (id) localStorage.setItem(STUDENT_KEY, id); return localStorage.getItem(STUDENT_KEY) || undefined; } catch { return id; }
}

function useTheme() {
  const [theme, setTheme] = React.useState<'light' | 'dark'>(() => {
    try {
      const saved = localStorage.getItem('wasl-theme');
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {}
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  React.useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('wasl-theme', theme); } catch {}
  }, [theme]);
  return [theme, () => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))] as const;
}

/** AI status chip + demo toggle that turns Gemini off to prove the local-rules safety net. */
function AiToggle() {
  const [st, setSt] = React.useState<{ enabled: boolean; configured: boolean } | null>(null);
  React.useEffect(() => { api('/ai/status').then(setSt).catch(() => setSt(null)); }, []);
  if (!st) return null;
  const live = st.enabled && st.configured;
  return (
    <button className={`badge ${live ? 'badge-gemini' : 'badge-local'} cursor-pointer`} style={{ padding: '.25rem .7rem' }}
      title="تبديل الذكاء الاصطناعي (للعرض): عند الإيقاف يعمل النظام بالقواعد المحلية"
      onClick={async () => setSt({ ...st, ...(await api('/ai/toggle', { enabled: !st.enabled })) })}>
      {live ? '✦ Gemini يعمل' : '⚙ قواعد محلية'}
    </button>
  );
}

/** Lesson switcher: every page and API call follows the selected lesson. */
function LessonSwitch() {
  const { data: lessons } = useApi<{ id: string; title: string }[]>('/lessons');
  if (!lessons || lessons.length < 2) return null;
  return (
    <label className="text-sm flex items-center gap-1" title="الدرس الحالي">
      <BookOpen size={16} className="muted" />
      <select value={getLessonId()} aria-label="الدرس" className="rounded-lg py-1 px-2 font-semibold" style={{ background: 'var(--surface-2)', color: 'var(--text)', border: '1px solid var(--border)' }}
        onChange={(e) => { setLessonId(e.target.value); location.reload(); }}>
        {lessons.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
      </select>
    </label>
  );
}

export default function Shell({ children }: { children: React.ReactNode }) {
  const loc = useLocation();
  const nav = useNavigate();
  const [theme, toggleTheme] = useTheme();
  const [open, setOpen] = React.useState(false);
  const [roles, setRoles] = React.useState(false);
  React.useEffect(() => setOpen(false), [loc.pathname]);

  const pathStudent = loc.pathname.match(/^\/student\/([^/]+)/)?.[1];
  const studentId = rememberStudent(pathStudent);
  const isStudent = loc.pathname.startsWith('/student');
  const { data: students } = useApi<any[]>('/students');
  const student = students?.find((s) => s.id === (pathStudent ?? (isStudent ? studentId : undefined)));
  const items = isStudent ? (pathStudent ? studentNav(pathStudent) : []) : TEACHER_NAV;
  // Most specific match wins (longest pattern), so /teacher/activities/x is not titled «نظرة عامة».
  const title = TITLES.filter(([re]) => re.test(loc.pathname)).sort((a, b) => b[0].source.length - a[0].source.length)[0]?.[1] ?? 'وَصْل';
  const today = new Date().toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  const link = ({ isActive }: { isActive: boolean }) => `nav-item ${isActive ? 'active' : ''}`;
  return (
    <div className="app-layout">
      <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="القائمة الرئيسية">
        <div className="flex justify-between items-center">
          <Link to="/"><Brand /></Link>
          <button className="mobile-only btn btn-ghost !p-2" aria-label="إغلاق القائمة" onClick={() => setOpen(false)}><X size={18} /></button>
        </div>
        <div className="nav-label">{isStudent ? 'مساحة الطالب' : 'مساحة المعلم'}</div>
        <nav>
          {items.map((it) => <NavLink key={it.to} to={it.to} end={it.end} className={link}><it.icon /><span>{it.label}</span></NavLink>)}
          {isStudent && !pathStudent && <p className="text-xs muted px-3">اختر اسمك لتظهر قائمتك.</p>}
        </nav>
        <div className="nav-label">عام</div>
        <nav>{GENERAL_NAV.map((it) => <NavLink key={it.to} to={it.to} className={link}><it.icon /><span>{it.label}</span></NavLink>)}</nav>
        <div className="sidebar-footer space-y-3">
          <div className="continuity-note"><Leaf size={20} className="mb-1" /><b>التعلّم لا يتوقف.</b><br />قد ينقطع الدوام، لكن لا ينبغي أن ينقطع التعلّم.</div>
          <div className="flex items-center gap-3 px-1 pt-3" style={{ borderTop: '1px solid var(--border)' }}>
            <div className="avatar">{isStudent ? (student?.name?.[0] ?? '؟') : 'م'}</div>
            <div className="text-sm">
              <b>{isStudent ? (student?.name ?? 'طالب') : 'المعلم الأساسي'}</b>
              <div className="text-xs muted">{isStudent ? (student?.className ?? 'لم يُختر بعد') : 'الرياضيات · الرابع أ'}</div>
            </div>
          </div>
        </div>
      </aside>

      <header className="topbar">
        <div className="flex items-center gap-2 min-w-0">
          <button className="mobile-only btn btn-ghost !p-2" aria-label="فتح القائمة" onClick={() => setOpen(true)}><Menu size={18} /></button>
          <div className="min-w-0">
            <div className="topbar-title truncate">{title}</div>
            <div className="topbar-date">{today}</div>
          </div>
        </div>
        <div className="flex items-center gap-2 flex-wrap justify-end">
          <LessonSwitch />
          <AiToggle />
          <button className="btn btn-ghost !p-2" onClick={toggleTheme} aria-label="تبديل الوضع الليلي" title="الوضع الليلي">{theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}</button>
          <button className="btn btn-ghost !py-1 text-sm" onClick={() => setRoles(true)}><GraduationCap size={17} />{isStudent ? 'الطالب' : 'المعلم'}</button>
        </div>
      </header>

      <main className="content">
        {children}
        <footer className="mt-8 pt-4 flex flex-wrap justify-between items-center gap-3 text-xs muted" style={{ borderTop: '1px solid var(--border)' }}>
          <span>وَصْل AI · تعليم متصل، أثر مستمر · نموذج أولي — جميع الطلاب شخصيات خيالية</span>
          <button className="btn btn-ghost !py-1 text-xs" title="إعادة بيانات العرض إلى البداية"
            onClick={async () => { if (confirm('إعادة ضبط بيانات العرض؟ ستُحذف الجلسات والإجابات الجديدة.')) { await api('/demo/reset', {}); nav('/'); location.reload(); } }}>
            <RotateCcw size={14} />إعادة ضبط العرض
          </button>
        </footer>
      </main>

      {open && <div className="modal-backdrop mobile-only" style={{ zIndex: 35 }} onClick={() => setOpen(false)} aria-hidden />}
      {roles && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="اختيار المساحة" onClick={() => setRoles(false)}>
          <div className="card p-6 max-w-lg w-full bubble-in" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-xl font-bold">مرحباً بك في وَصْل</h2>
            <p className="muted text-sm mb-4">اختر مساحتك لتكمل الرحلة التعليمية.</p>
            <div className="grid grid-cols-2 gap-3">
              <button className="role-card card" onClick={() => { setRoles(false); nav('/teacher'); }}>
                <GraduationCap style={{ color: 'var(--primary)' }} /><b className="block mt-2">المعلم الأساسي</b><span className="text-xs muted">اعتماد المحتوى ومتابعة تقدّم الصف</span>
              </button>
              <button className="role-card card" onClick={() => { setRoles(false); nav(studentId ? `/student/${studentId}` : '/student'); }}>
                <Bot style={{ color: 'var(--secondary)' }} /><b className="block mt-2">الطالب</b><span className="text-xs muted">التعلّم والتدريب مع المعلم الذكي</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
