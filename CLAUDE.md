# Wasl AI (وَصْل) — Hackathon MVP

> **Update 2026-11-28:** the team adopted Master Build Prompt v3 as a HYBRID: the Express + JSON stack below stays;
> v3's features/design/content (fractions + triangles from the team's textbook PDFs) take precedence where they differ.
> One session now owns the whole repo. Read `PROJECT_MEMORY.md` first for current decisions and status.

## 1. Context
Wasl AI is a smart "support teacher" platform for Palestinian public schools. Because of the financial crisis, regular teachers now attend only 3 days/week, causing learning loss. Wasl is an AI support tutor that works UNDER the supervision of the main teacher. It:
- keeps the student's learning context (Shared Learning Memory),
- diagnoses WHY a student makes mistakes (Learning X-Ray),
- gives personalized remedial practice (Adaptive AI Tutor),
- reports back to the main teacher (Teacher Dashboard).

Slogan: «قد ينقطع الدوام، لكن لا ينبغي أن ينقطع التعلم»

This is a hackathon prototype built in ~5 hours. Prioritize ONE complete, reliable, demo-able learning loop over many features. It must NOT look like a generic chatbot: the AI tutor LEADS a structured session.

Scope: Grade 7 Math, lesson "Solving Linear Equations" (حل المعادلات الخطية).

## 2. Tech stack (keep it simple, runs locally on Windows)
- Monorepo:
  - `client/` → React + TypeScript + Vite + Tailwind.
  - `server/` → Node.js + Express (TypeScript via tsx, or plain JS).
  - Root `package.json` with `npm run dev` starting both (use `concurrently`). Vite proxies `/api` → `http://localhost:3001`.
- Storage: a JSON file `server/data/db.json` read/written by a small data module. NO native database modules (no sqlite) to avoid Windows install problems. `server/data/seed.json` holds the seed; "reset demo" copies seed → db.
- AI: Google Gemini REST API, called ONLY from the server:
  `POST https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`
  - `server/.env`: `GEMINI_API_KEY=...`, `GEMINI_MODEL=gemini-2.5-flash` (or newer Flash). Never expose the key to the client. `.env` is in `.gitignore`.
  - Use structured JSON output (`generationConfig.responseMimeType = "application/json"` + `responseSchema`) for every call that returns data.
  - Timeout 8s. On failure, FALL BACK to the rule-based result / a template message so the demo never breaks.
- All UI in Arabic, RTL (`dir="rtl"`), font "Cairo" or "Tajawal". Math expressions render LTR inside RTL text (`<span dir="ltr">`).
- No real auth: landing page with two buttons "دخول كمعلم" and "دخول كطالب" (then pick a student from the class list).
- Privacy: never send student names to Gemini, only the internal student id.

## 3. Working rules for Claude Code
- Two parallel sessions may run: one works ONLY in `client/`, the other ONLY in `server/`. Do not edit files outside the folder you were asked to work in.
- The API contract in section 9 is the agreement between client and server. Do not change it without being explicitly asked.
- Make small steps; after each step, tell me exactly how to test it.
- Keep Gemini system prompts in separate files under `server/prompts/` so teammates can edit them without touching logic.

## 4. Concept map (prerequisites of the lesson)
Nodes:
- C1 جمع وطرح الأعداد الصحيحة (السالبة)
- C2 ضرب وقسمة الأعداد الصحيحة (قاعدة الإشارات)
- C3 العمليات العكسية (الحفاظ على توازن المعادلة)
- C4 تجميع الحدود المتشابهة
- C5 خاصية التوزيع
- C6 حل المعادلة الخطية (target node)
Edges: C1→C6, C2→C6, C3→C6, C4→C6, C5→C6, C1→C2.
Each student has a mastery score 0–100 per concept. Status colors: gray = not tested, red < 40, yellow 40–69, green ≥ 70.

## 5. Diagnostic question bank (seed data)
Each question: text, correct answer, tested concepts, error patterns (wrong final answer → candidate gap concepts + Arabic explanation).
- Q1: `2x + 5 = -3` → x = -4. Tests C3, C1, C2.
  - x = 1 → [C3] (added 5 instead of subtracting)
  - x = -1 → [C1] (-3 - 5 = -2)
  - x = 4 → [C2, C1] AMBIGUOUS (either -8 ÷ 2 = 4, or -3 - 5 = 8) — the AI must read the steps to decide.
- Q2: `x - 7 = -2` → x = 5. Tests C3, C1.
  - x = -9 → [C3]; x = -5 → [C1]
- Q3: `-3x = 12` → x = -4. Tests C2, C3.
  - x = 4 → [C2]; x = 15 or x = 9 → [C3] (added/subtracted instead of dividing)
- Q4: `3x + 2x - 4 = 11` → x = 3. Tests C4, C3.
  - x = 2.5 → [C4] (3x + 2x = 6x); x = 1.4 → [C3] (11 - 4 = 7)
- Q5: `2(x + 3) = 14` → x = 4. Tests C5, C3.
  - x = 5.5 → [C5] (wrote 2x + 3); x = 10 → [C3]

Probe questions (one short check per concept):
- C1: احسب: `-3 - 5` (answer -8)
- C2: احسب: `-8 ÷ 2` (answer -4)
- C3: في المعادلة `x + 4 = 10`، ماذا نفعل بالطرفين لنجد x؟ (اطرح 4 من الطرفين / x = 6)
- C4: بسّط: `3x + 2x` (answer 5x)
- C5: فك الأقواس: `2(x + 3)` (answer 2x + 6)

## 6. Data model (db.json)
- `lesson`: { id, title, grade, objectives[], teacherStyle }
- `concepts`: [{ id, nameAr, description, prerequisites[] }]
- `questions`: [{ id, text, correctAnswer, conceptIds[], errorPatterns: [{ answer, gaps[], explanationAr }], isProbe, probeConceptId }]
- `students`: [{ id, name, className }]
- `mastery`: { [studentId]: { [conceptId]: { score, status, lastEvidence, updatedAt } } }  ← Shared Learning Memory
- `sessions`: [{ id, studentId, startedAt, endedAt, state, messages[], attempts[], summaryAr, gaps[], recommendationsAr, teacherStatus: "pending"|"confirmed"|"rejected" }]
- attempt: { questionId, steps, finalAnswer, isCorrect, ruleCandidates[], aiGapConceptId, aiConfidence, aiErrorStep, evidenceAr }

Seed: class "السابع أ" with 12 fake Arabic-named students. 11 have pre-filled mastery and 1–2 past sessions (realistic mix; ~60% weak in C1) so the class map looks real. One demo student "أحمد" starts with all concepts gray and no sessions.

## 7. Hybrid diagnosis (Learning X-Ray) — the core innovation
When a student submits an answer (steps written one per line in chat):
1. Rule layer (deterministic): extract the final value of x. Correct → done. Wrong → match errorPatterns → candidate gaps (0..n).
2. AI layer (Gemini, prompt `server/prompts/diagnose.md`): send question, correct answer, student steps, rule candidates, concept list. Return JSON:
   `{ isCorrect, errorStepIndex, errorDescriptionAr, gapConceptId, confidence (0–1), evidenceAr, needsProbe }`
   Gemini must find the FIRST wrong step, decide which prerequisite concept caused it, prefer rule candidates unless the steps clearly show otherwise, and be conservative with confidence.
3. Combine: AI agrees with a rule candidate and confidence ≥ 0.7 → gap "likely". Otherwise → probe.
4. Probe: ask the probe question of the suspected concept. Wrong → gap confirmed (score → red). Correct → lower suspicion, try the next candidate.
5. Always phrase it as "فجوة محتملة" with evidence (the exact wrong step). The teacher confirms.

## 8. Adaptive AI Tutor — session state machine (server-side)
States: GREETING → DIAGNOSTIC → (PROBE) → REMEDIATE → REASSESS → BACK_TO_LESSON → END
1. GREETING: read mastery. If previous data exists, open with continuity («آخر مرة توقفنا عند طرح الأعداد السالبة، لنكمل»). This visibly proves the shared memory.
2. DIAGNOSTIC: ask Q1→Q5 one at a time; run hybrid diagnosis after each; update mastery live.
3. REMEDIATE (prompt `server/prompts/tutor.md`): explain the gap concept following `lesson.teacherStyle` (e.g. balance analogy), then one NEW generated remedial exercise with up to 2 progressive hints. NEVER give the final answer directly.
4. REASSESS: a new generated question on the same concept. Correct → score up (green). Wrong → hint + simpler exercise (max 2 loops).
5. BACK_TO_LESSON: one new linear equation that uses the fixed concept.
6. END: save everything and generate the teacher summary (prompt `server/prompts/summarize.md`):
   `{ summaryAr, gaps: [{ conceptId, evidenceAr, statusAfter }], recommendationsAr }`
Free questions: at any time the student may ask «ليش؟» or for another example. Answer ONLY within this lesson and its prerequisites; politely refuse off-topic requests and return to the session.
Persona: friendly, encouraging, short messages (≤ 4 lines), Modern Standard Arabic, Socratic.

## 9. API contract (client ↔ server)
- `GET  /api/lesson` / `PUT /api/lesson` → lesson (objectives, teacherStyle)
- `GET  /api/concepts`
- `GET  /api/students` → list with mastery summary
- `GET  /api/students/:id` → student, mastery, sessions
- `POST /api/sessions` `{ studentId }` → `{ sessionId, messages[], mastery, state }`
- `POST /api/sessions/:id/message` `{ text }` → `{ messages[] (new tutor messages), mastery, xray?: { gapConceptId, confidence, evidenceAr, errorStepIndex, candidates[] }, state }`
- `POST /api/sessions/:id/end` → `{ summaryAr, gaps[], recommendationsAr }`
- `POST /api/sessions/:id/review` `{ status: "confirmed"|"rejected" }`
- `GET  /api/class/map` → per concept: % weak / % mastered, counts
- `POST /api/demo/reset`

## 10. Screens
Student:
- Session page (MAIN demo screen): split layout — chat with the AI tutor on one side; live Knowledge Map on the other (nodes + edges, colored by mastery, smooth color animation when a node changes, evidence on click). Under the map, a "Learning X-Ray" card after each diagnosis: suspected gap, confidence bar, the wrong step highlighted.
- My progress: student's map and what improved.
Teacher:
- Lesson setup: title, objectives (checkbox list prefilled), textarea «تعليمات أسلوب التدريس للمعلم المساند الذكي».
- Class map: same concept map aggregated for the class (each node shows % weak) + student list with colored mastery chips.
- Student detail: individual map + session summaries + gap evidence + «تأكيد الفجوة» / «رفض» buttons.
- Recommendations panel for the next class.

## 11. Build order (stop and test after each step)
1. Scaffold monorepo, RTL layout, routing, role switch, data module + seed, `npm run dev` works.
2. Session state machine + rule layer + chat + live map — working WITHOUT AI (template messages).
3. Gemini `diagnose` + X-Ray card + probe logic.
4. Gemini `tutor`: remediation, hints, reassessment, teacher style.
5. Memory greeting + session saving + `summarize`.
6. Teacher screens: class map, student detail, confirm/reject, recommendations.
7. Polish: animations, demo reset, loading states, error fallbacks.

## 12. Out of scope (pitch only, do not build)
Offline mode, photo upload of handwritten solutions, multiple subjects/grades, real authentication, main-teacher ↔ human support-teacher handoff workflow.
