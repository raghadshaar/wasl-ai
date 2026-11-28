import { Route, Routes } from 'react-router-dom';
import Shell from './components/Shell';
import Landing from './pages/Landing';
import TeacherDashboard from './pages/TeacherDashboard';
import TeacherHome from './pages/TeacherHome';
import TeacherStudent from './pages/TeacherStudent';
import StudentHome from './pages/StudentHome';
import StudentDashboard from './pages/StudentDashboard';
import SessionPage from './pages/SessionPage';
import AiDeclaration from './pages/AiDeclaration';
import JudgeMode from './pages/JudgeMode';
import FractionBarsActivity from './pages/FractionBarsActivity';
import TriangleLabActivity from './pages/TriangleLabActivity';
import ComparePage from './pages/ComparePage';
import MondayBrief from './pages/MondayBrief';
import CatchUp from './pages/CatchUp';
import LessonPrep from './pages/LessonPrep';
import ActivityBuilder, { ActivityEditor } from './pages/ActivityBuilder';
import CustomActivityPlayer from './pages/CustomActivityPlayer';
import { getLessonId } from './lib';

/** The interactive tool published for the selected lesson. */
function Activity() {
  return getLessonId() === 'L-TRI-1' ? <TriangleLabActivity /> : <FractionBarsActivity />;
}

export default function App() {
  return (
    <div dir="rtl">
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route
          path="*"
          element={
            <Shell>
              <Routes>
                <Route path="/teacher" element={<TeacherDashboard />} />
                <Route path="/teacher/xray" element={<TeacherHome />} />
                <Route path="/teacher/student/:id" element={<TeacherStudent />} />
                <Route path="/teacher/brief" element={<MondayBrief />} />
                <Route path="/teacher/prep" element={<LessonPrep />} />
                <Route path="/compare" element={<ComparePage />} />
                <Route path="/activity/preview" element={<Activity />} />
                <Route path="/teacher/activities" element={<ActivityBuilder />} />
                <Route path="/teacher/activities/:actId" element={<ActivityEditor />} />
                <Route path="/teacher/activities/:actId/preview" element={<CustomActivityPlayer />} />
                <Route path="/student/:id/activity/:actId" element={<CustomActivityPlayer />} />
                <Route path="/student" element={<StudentHome />} />
                <Route path="/student/:id" element={<StudentDashboard />} />
                <Route path="/student/:id/session" element={<SessionPage />} />
                <Route path="/student/:id/activity" element={<Activity />} />
                <Route path="/student/:id/catchup" element={<CatchUp />} />
                <Route path="/ai" element={<AiDeclaration />} />
                <Route path="/judge" element={<JudgeMode />} />
                <Route path="*" element={<p className="muted">الصفحة غير موجودة.</p>} />
              </Routes>
            </Shell>
          }
        />
      </Routes>
    </div>
  );
}
