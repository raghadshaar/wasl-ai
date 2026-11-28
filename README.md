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
