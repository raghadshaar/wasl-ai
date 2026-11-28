import { Link, Route, Routes } from 'react-router-dom';
import Landing from './pages/Landing';
import TeacherHome from './pages/TeacherHome';
import StudentHome from './pages/StudentHome';

export default function App() {
  return (
    <div dir="rtl" className="min-h-screen flex flex-col">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link to="/" className="text-xl font-extrabold text-teal-700">
            وَصْل <span className="text-slate-400 font-semibold text-base">Wasl AI</span>
          </Link>
          <span className="text-sm text-slate-500 hidden sm:block">المعلم المساند الذكي</span>
        </div>
      </header>
      <main className="flex-1">
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/teacher" element={<TeacherHome />} />
          <Route path="/student" element={<StudentHome />} />
        </Routes>
      </main>
    </div>
  );
}
