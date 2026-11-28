# Wasl AI (وَصْل) — AI supporting teacher

«قد ينقطع الدوام، لكن لا ينبغي أن ينقطع التعلّم» — hackathon prototype (grade 6, adding/subtracting fractions). All students are fictional.

## Run (Windows, Node LTS)
```
npm run install:all
copy server\.env.example server\.env   # then put your Gemini key (Google AI Studio) in server\.env
npm run ai:test                          # lists models your key can use + checks a live call
npm run dev                              # client http://localhost:5173, server http://localhost:3001
```
No key / quota exceeded → the app keeps working on local rules (badge «قواعد محلية»).

## Tests
- `npm run test:engine --prefix server` — parsing + full session flow without AI.
- `npm run ai:agents --prefix server` — live Gemini diagnose + tutor.

See `PROJECT_MEMORY.md` for architecture, status, and the demo script. Prompts are editable in `server/prompts/*.md`.

## Deploy (Render, free tier)
The Express server serves the API **and** the built React client from one URL.
1. Push this repo to GitHub (never commit `server/.env`).
2. render.com → **New → Blueprint** → select the repo (uses `render.yaml`).
3. When asked, paste `GEMINI_API_KEY` (from Google AI Studio). `GEMINI_MODEL` defaults to `gemini-3.5-flash-lite`.
4. Wait for the build (`npm run build`), then open the URL. Health check: `/api/health`.

Notes: free instances sleep after ~15 min idle (first visit takes ~1 min) and `server/data/db.json` resets on restart/redeploy (fine for demos; «إعادة ضبط العرض» does the same).
Textbook: only short rule excerpts (`server/data/textbook-excerpts.json`) are committed; the full extraction stays local (`npm run textbook --prefix server -- file.pdf book-id "title" grade`).
Local production test: `npm run build` then `PORT=4100 npm start`.
