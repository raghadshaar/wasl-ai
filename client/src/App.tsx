import React from 'react';
import { Link, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import Landing from './pages/Landing';
import TeacherHome from './pages/TeacherHome';
import TeacherStudent from './pages/TeacherStudent';
import StudentHome from './pages/StudentHome';
import SessionPage from './pages/SessionPage';
import AiDeclaration from './pages/AiDeclaration';
import JudgeMode from './pages/JudgeMode';
import FractionBarsActivity from './pages/FractionBarsActivity';
import TriangleLabActivity from './pages/TriangleLabActivity';
import ComparePage from './pages/ComparePage';
import MondayBrief from './pages/MondayBrief';
import CatchUp from './pages/CatchUp';
import LessonPrep from './pages/LessonPrep';
import { api, getLessonId, setLessonId } from './lib';

/** The interactive tool published for the selected lesson. */
function Activity() {
  return getLessonId() === 'L-TRI-1' ? <TriangleLabActivity /> : <FractionBarsActivity />;
}

/** Lesson switcher: every page and API call follows the selected lesson. */
function LessonSwitch() {
  const [lessons, setLessons] = React.useState<{ id: string; title: string }[]>([]);
  React.useEffect(() => { api('/lessons').then(setLessons).catch(() => setLessons([])); }, []);
  if (lessons.length < 2) return null;
  return (
    <label className="text-sm flex items-center gap-1">📚
      <select value={getLessonId()} aria-label="الدرس" className="rounded-lg p-1 font-semibold" style={{ background: 'var(--surface-2)', color: 'var(--text)', border: '1px solid var(--border)' }}
        onChange={(e) => { setLessonId(e.target.value); location.reload(); }}>
        {lessons.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
      </select>
    </label>
  );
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
    <button className={`badge ${live ? 'badge-gemini' : 'badge-local'} cursor-pointer`} style={{ padding: '.2rem .7rem' }}
      title="تبديل الذكاء الاصطناعي (للعرض): عند الإيقاف يعمل النظام بالقواعد المحلية"
      onClick={async () => setSt({ ...st, ...(await api('/ai/toggle', { enabled: !st.enabled })) })}>
      {live ? '✦ Gemini: يعمل' : '⚙ قواعد محلية فقط'}
    </button>
  );
}

export default function App() {
  const [theme, toggle] = useTheme();
  const nav = useNavigate();
  const link = ({ isActive }: { isActive: boolean }) => `px-3 py-1 rounded-lg text-sm font-semibold ${isActive ? 'btn-primary' : ''}`;
  return (
    <div dir="rtl" className="min-h-screen flex flex-col">
      <header style={{ background: 'var(--surface)', borderBottom: '1px solid var(--border)' }}>
        <div className="max-w-7xl mx-auto px-4 py-2 flex flex-wrap items-center gap-3">
          <Link to="/" className="text-2xl font-extrabold" style={{ color: 'var(--primary)' }}>
            وَصْل <span className="text-sm font-semibold muted">Wasl AI</span>
          </Link>
          <nav className="flex gap-1">
            <NavLink to="/teacher" className={link}>المعلم</NavLink>
            <NavLink to="/student" className={link}>الطالب</NavLink>
            <NavLink to="/ai" className={link}>تصريح الذكاء الاصطناعي</NavLink>
            <NavLink to="/judge" className={link}>🎬 وضع التحكيم</NavLink>
          </nav>
          <div className="ms-auto flex items-center gap-2">
            <LessonSwitch />
            <AiToggle />
            <button className="btn btn-ghost !py-1 !px-2 text-sm" onClick={toggle} aria-label="تبديل الوضع الليلي">{theme === 'dark' ? '☀️' : '🌙'}</button>
            <button className="btn btn-ghost !py-1 !px-2 text-sm" title="إعادة بيانات العرض إلى البداية"
              onClick={async () => { if (confirm('إعادة ضبط بيانات العرض؟')) { await api('/demo/reset', {}); nav('/'); location.reload(); } }}>↺ إعادة العرض</button>
          </div>
        </div>
      </header>
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/teacher" element={<TeacherHome />} />
          <Route path="/teacher/student/:id" element={<TeacherStudent />} />
          <Route path="/student" element={<StudentHome />} />
          <Route path="/student/:id/session" element={<SessionPage />} />
          <Route path="/ai" element={<AiDeclaration />} />
          <Route path="/judge" element={<JudgeMode />} />
          <Route path="/student/:id/activity" element={<Activity />} />
          <Route path="/activity/preview" element={<Activity />} />
          <Route path="/compare" element={<ComparePage />} />
          <Route path="/teacher/brief" element={<MondayBrief />} />
          <Route path="/teacher/prep" element={<LessonPrep />} />
          <Route path="/student/:id/catchup" element={<CatchUp />} />
        </Routes>
      </main>
      <footer className="text-center text-xs muted py-3">«قد ينقطع الدوام، لكن لا ينبغي أن ينقطع التعلّم» — جميع الطلاب في هذا العرض شخصيات خيالية</footer>
    </div>
  );
}
