import { useNavigate } from 'react-router-dom';

export default function Landing() {
  const navigate = useNavigate();
  return (
    <div className="max-w-3xl mx-auto px-4 py-16 text-center">
      <h1 className="text-5xl font-extrabold text-teal-700 mb-4">وَصْل</h1>
      <p className="text-lg text-slate-600 mb-2">معلّم مساند ذكي يعمل تحت إشراف المعلم الأساسي</p>
      <p className="text-xl font-bold text-slate-800 mb-12">«قد ينقطع الدوام، لكن لا ينبغي أن ينقطع التعلم»</p>
      <div className="flex flex-col sm:flex-row gap-4 justify-center">
        <button
          onClick={() => navigate('/teacher')}
          className="px-8 py-4 rounded-xl bg-teal-600 text-white text-lg font-bold shadow hover:bg-teal-700 transition"
        >
          دخول كمعلم
        </button>
        <button
          onClick={() => navigate('/student')}
          className="px-8 py-4 rounded-xl bg-white text-teal-700 border-2 border-teal-600 text-lg font-bold shadow hover:bg-teal-50 transition"
        >
          دخول كطالب
        </button>
      </div>
    </div>
  );
}
