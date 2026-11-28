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
- **Gemini model:** `gemini-4-hydrogen` (team's choice in `server/.env`). Benchmarked 2026-11-28, 3 runs each:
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

## Feature status
- Phase 0 (repo + Gemini connection): DONE.
- Everything else: NOT STARTED.

## Tests and results
- 2026-11-28 `npm run ai:test`: OK, structured JSON reply, 3.5–8.8 s on gemini-4-hydrogen. 49 generateContent models listed.
- `GET /api/health/ai` → `{"ok":true,"source":"gemini","model":"gemini-4-hydrogen","latencyMs":8824,"status":200}`.
- `tsc --noEmit` (server): passes.

## Env vars (`server/.env`, never committed; template `server/.env.example`)
`GEMINI_API_KEY`, `GEMINI_MODEL`, `PORT` (3001).

## Setup
1. Node LTS + Git. 2. `npm run install:all`. 3. Copy `server/.env.example` → `server/.env`, add a key from Google AI Studio.
4. `npm run ai:test` (lists models available to the key and checks the call). 5. `npm run dev`.

## Known issues
- Gemini latency is close to the 10 s timeout (up to 8.8 s seen). Every caller MUST fall back to local rules on `null`.
- CLAUDE.md still describes linear equations; content switches when the PDFs arrive.

## Next steps
Phase 1: confirm hours left + textbook filenames/grades, then design system (tokens, dark mode, RTL shell, illustrations, motion).

## Demo script
TBD (Phase 10).
