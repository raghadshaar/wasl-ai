# PROJECT_MEMORY — Wasl AI (وَصْل)

Read this first each session instead of re-reading code. Keep it compact.

## Overview
AI supporting teacher for Palestinian public schools (AUF "AI in learning" 2026 hackathon). "AI-First, Teacher-Approved."
Spec = Master Build Prompt v3 (pasted 2026-11-28), applied as a HYBRID on top of CLAUDE.md (see Decisions).

## Decisions and answers (2026-11-28)
- **Hybrid stack:** keep the committed Express + JSON-file scaffold (`server/`, `client/`, root `npm run dev`). Adopt v3's features,
  design (Olive Night palette), Gemini safety net, AI badges, and AI declaration page. No Vercel/Supabase for now.
- **Content:** follow v3 (fractions + triangles). Team will add the textbook PDFs under `seed/textbooks/` (+ `wasl-ai-source.zip` if found).
  Until then, the seed still holds the old linear-equations lesson.
- **Ownership:** this session builds the whole repo (client + server); no parallel session.
- **Gemini model (UPDATED 2026-11-28, new key):** `gemini-3.5-flash` — 1.6–2.5 s per call; hydrogen 17.6 s then 429, flash-latest/3.8-flash timed out. Earlier: `gemini-4-hydrogen` (team's choice in `server/.env`). Benchmarked 2026-11-28, 3 runs each:
  gemini-4-hydrogen OK 3.9 / 8.5 / 5.2 s; gemini-3.8-flash timed out 3/3; gemini-2.5-flash HTTP 404 (listed but not served for this key).

## Architecture and folder map
- `server/src/index.ts` — Express app (port 3001). `server/src/data.ts` — JSON db (`data/db.json`, seed `data/seed.json`).
- `server/src/ai/gemini.ts` — provider: `callGemini(system, user, schema)` → parsed JSON or `null`; 10 s timeout; 2 retries with
  backoff on 429/5xx; errors sanitized (key never logged); `listGeminiModels`, `suggestFlashModel`, `pingGemini`, `getLastGeminiCall`.
- `server/scripts/ai-test.ts` — `npm run ai:test`.
- `server/prompts/` — editable prompt files (to come).
- `client/` — Vite + React + TS + Tailwind; pages Landing / StudentHome / TeacherHome (scaffold only).

## API contract (implemented so far)
- `GET /api/health` → `{ ok, lesson, concepts, students }`
- `GET /api/health/ai` → `{ ok, source: "gemini"|"local-rules", model, latencyMs, status, error? }` (live probe call)

## Feature status (2026-11-28, 1.5h sprint)
DONE (works end to end on shared db.json):
- Fractions seed (F1 equivalent, F2 LCM, F3 add, F4 subtract), 5 diagnostic Qs + probes + remedial bank, 12 fictional students (s01 أحمد = empty demo student, s02 ليان = strong prerequisites). Regenerate: `npm run seed --prefix server`.
- Layer 1 engine: GREETING→DIAGNOSTIC→PROBE→REMEDIATE→REASSESS→BACK_TO_LESSON→END, Arabic-digit/fraction parsing, arithmetic verification, deterministic mastery (`engine/mastery.ts` only), free questions, distress reply, session resume.
- Layer 2 Gemini: diagnose, tutor (exercise numbers validated + answers computed server-side), freeQuestion, summarize, class recommendations; per-turn AI budget 14 s; every output carries a source badge.
- UI: Olive Night tokens + dark mode, landing, student picker, session screen (chat + live knowledge map + teacher-only X-Ray toggle + end summary), teacher heatmap + class map + recommendations + teaching-style editor, student detail with confirm/reject, AI declaration page, Gemini on/off demo toggle, demo reset.
- Judge Mode page (/judge): 7 timed steps, one click each (reset, open session, Gemini off/on, declaration).
- Live Gemini verified in browser: X-Ray shows Gemini badge, 90% confidence, wrong step 0 highlighted; tutor explanation follows teacher style.
- Phase 8 (partial): Fraction bars interactive tool — /student/:id/activity and teacher preview /activity/preview (writes nothing). Guided inquiry predict→explore→observe→conclude→no-hint checkpoint (2/3 on 6 parts = 4/6). Spec v3 hint text; stripes+✓ (not color alone); keyboard buttons. POST /api/activities/fraction-bars-equivalent/result {studentId, hintsUsed, completed, firstShaded} — server verifies the first attempt, applies mastery F1 (correct / likelyGap), stores db.activities; teacher student detail lists activity, hints, first-attempt result. Predefined component (not AI-generated); Gemini template generation NOT built. Browser-verified 2026-11-28.
- Student A vs B (/compare): POST /api/tutor/ask {studentId, question}. Deterministic decision from mastery (weak prereq → review_prerequisite; untested → ask_diagnostic; strong → hint + new application); Gemini only words the reply (prompt intervention.md), template fallback; "لماذا فعل المعلم الذكي هذا؟" = evidence-based rationale; asking never changes mastery. Demo pair: عمر s07 vs ليان s02.
- Monday Brief (/teacher/brief): GET /api/teacher/brief — re-teach priority, most common error, students needing support, pending reviews, activity results; Gemini headline (brief.md, cached) + template fallback.
- Catch-up (/student/:id/catchup): db.timeline (teacher-published days) → POST /api/students/:id/catchup {dates} → summary + exercise per missed concept (skips mastered); POST /api/students/:id/practice verifies by arithmetic and applies mastery.
- 3-step lesson prep (/teacher/prep): library pick → coverage covered/partial/not_covered per concept → method (book/profile/custom) + notes (typed or Web Speech dictation) → POST /api/lesson/notes (Gemini notes.md, raw fallback) → POST /api/lesson/publish (version++, coverage, style, notes; returns materials from the approved bank). Verified: published in 23 s.
- gemini.ts: hard overall deadline per call (retries never exceed timeout).
- Textbooks (text-only, NO AI): `npm run textbook --prefix server -- <pdf> <bookId> "<title>" <grade>` (scripts/extract-textbook.mjs, poppler pdftotext; copies the PDF to an ASCII temp name). Output server/data/textbooks/<id>.json is GIT-IGNORED (copyrighted, watermarked) — regenerate on each machine. Keeps only clean lines; pages flagged clean/partial/unreadable. Index from the contents page (strategy A) or "الدرس(N)" headers (B).
  - math-g4-term1 = D:/Downloads/كتاب الرياضيات للصف الرابع الفصل الأول الطبعة الرابعة 2022.pdf — unit 4 fractions indexed exactly (المتكافئة p68–72, مقارنة p73–75, جمع وطرح p76–79 printed); unit 5 has زوايا المثلث (pdf 108–111). Units 1–3 mostly not indexed (scrambled headings).
  - math-g5-part1 = D:/Downloads/6ae54746370aa0.94373212-secured.pdf — no add/subtract fractions; LCM lesson pdf 23–27.
  - src/textbooks.ts: GET /api/textbooks, /api/textbooks/:id/lessons/:unit/:n, /api/concepts/:id/source; conceptRules() feeds the tutor (textbookRules → tutor.md) and the local fallback adds «📖 من كتابك (ص N)». Lesson prep step 1 = real library with page quality.
  - Demo lesson relabelled to grade 4 (class الرابع أ) to match the book.
- Triangles lesson L-TRI-1 «زوايا المثلث» (grade 4 book unit 5, pp.97–107): concepts T0 جمع/طرح، T1 أنواع الزوايا، T2 مجموع الزوايا ١٨٠، T3 الزاوية المجهولة، T4 تصنيف المثلث; 5 questions (numeric + word answers via choiceSet angleType/triType/yesNo), probes, remedial bank, timeline, class mastery. Multi-lesson: db.extraLessons + scope(db, id); every API takes ?lesson= (client api() appends it; header switcher; localStorage wasl-lesson). engine/answers.ts reads numbers or words («لا أعرف» ≠ «لا»). Triangle lab activity (/student/:id/activity when lesson=L-TRI-1): predict → explore (sliders, angles laid on a straight line) → observe → conclude (book p.105) → checkpoint 55°+75° → 50°, server-verified, skill T2. Knowledge map auto-layout from prerequisites. Test: npx tsx scripts/engine-triangles-test.ts.
- UI redesign (2026-11-28) after the Lovable prototype (layout only; Olive Night colours and same features kept, per user): components/Shell.tsx = fixed right sidebar (brand, role-aware icon nav via lucide-react, continuity note, avatar) + sticky topbar (title, date, lesson switcher, Gemini toggle, dark mode, role dialog); role follows the URL (/student/* = student). New pages: TeacherDashboard (/teacher: banner, real stat cards, students needing follow-up, recommendations, shortcuts), StudentDashboard (/student/:id «رحلتي»: banner, progress stats, concept cards with عرض التلخيص / شرح مبسط / اسأل المعلم الذكي / تدرّب على المفهوم, knowledge map, activity card), Landing welcome hero. Heatmap moved to /teacher/xray. Server: GET /api/concepts/:id/material.
- Teacher activity builder (2026-11-28): /teacher/activities (list + «إنشاء وسيلة تفاعلية»: objective + skill + method) → POST /api/custom-activities/draft (Gemini prompts/activity.md recommends template + reason + spec; server validates template/fields/math, 1 repair attempt, number-consistency guard replaces step texts quoting foreign numbers; else deterministic template draft) → editor /teacher/activities/:id (edit title/method/numbers/steps/hints/checkpoint, «إعادة توليد هذه الخطوة», save draft, «معاينة كطالب» = same player, writes nothing, «نشر للصف» only when valid) → students see «وسائل نشرها معلمك» on /student/:id and play /student/:id/activity/:actId; first checkpoint answer verified server-side → mastery. Templates: fractionBars (base n/d, parts multiple of d) and triangleAngles (a, b; third = 180−a−b). Specs in db.customActivities (cleared by demo reset). Test: npx tsx scripts/activity-builder-test.ts; live: scripts/ai-activity-test.ts.
- Gemini: new key (2026-11-28) in server/.env; model gemini-3.5-flash-lite (~2 s; gemini-3.5-flash hit its daily quota on the previous key).
- Deploy (2026-11-28): Express serves client/dist (SPA fallback, unknown /api → JSON 404). Root `npm run build` (installs incl. dev deps, builds client) + `npm start`. render.yaml blueprint (free, Frankfurt, health /api/health, GEMINI_API_KEY sync:false). tsx moved to server dependencies. server/data/textbook-excerpts.json (short rules only) is committed and used when the full book is absent; regenerate with npx tsx server/scripts/export-excerpts.ts. Verified from a fresh clone (no .env, no book) on port 4100.
NOT BUILT (cut for time): PDF upload from the UI (extraction is a CLI script), coverage NOT yet enforced by the tutor engine, triangles, AI-generated activity drafts, Monday Brief, catch-up flow, Supabase/Vercel, offline, Student A vs B split view.
CONTENT IS HAND-WRITTEN (labeled in UI), not from the textbook PDFs.

## Tests and results (2026-11-28)
- `npm run test:engine --prefix server`: PASS (parsing + full Student A flow, AI off).
- `npm run ai:agents --prefix server`: diagnose OK once (4.2 s, step 0, F1, conf 0.9); later runs hit 503 (model overloaded) and 429 (free-tier quota exhausted) — fallbacks returned local rules correctly.
- Browser: session flow, X-Ray card, teacher heatmap, confirm gap verified in the built-in browser.

## Env vars (`server/.env`, never committed; template `server/.env.example`)
`GEMINI_API_KEY`, `GEMINI_MODEL`, `PORT` (3001).

## Setup
1. Node LTS + Git. 2. `npm run install:all`. 3. Copy `server/.env.example` → `server/.env`, add a key from Google AI Studio.
4. `npm run ai:test` (lists models available to the key and checks the call). 5. `npm run dev`.

## Known issues
- Old key hit its free-tier quota (429); replaced with a new key on 2026-11-28 (in server/.env only). Rotate the key after the hackathon (it was pasted in chat).
- Fixed: Chrome returns a Promise from scrollIntoView → never return it from useEffect.
- Gemini latency is close to the 10 s timeout (up to 8.8 s seen). Every caller MUST fall back to local rules on `null`.
- CLAUDE.md still describes linear equations; content switches when the PDFs arrive.

## Next steps
Phase 1: confirm hours left + textbook filenames/grades, then design system (tokens, dark mode, RTL shell, illustrations, motion).

## Demo script (5 min)
1. Landing → slogan. 2. Student → أحمد → answer Q1 with steps `1/2 = 1/4` / `1/4 + 1/4 = 2/4` → probe → answer `1` → F1 turns red; tick "عرض لوحة المعلم" to show the X-Ray (wrong step highlighted). 3. Answer exercises (hint on wrong) → F1 green → back to the original Q → `3/4`. 4. إنهاء الجلسة → student summary → "ماذا يرى المعلم؟". 5. Teacher heatmap + recommendations → confirm gap. 6. Toggle Gemini off in header → badges show «قواعد محلية», flow still works. 6b. Fraction bars (Judge Mode step 3:45): shade 1/4 → hint → 2/4 → 1/2 = 2/4 → checkpoint 4/6. 7. AI declaration page, dark mode toggle. Reset with «↺ إعادة العرض».
