// `npx tsx scripts/textbook-grounding-test.ts` — with AI off, remediation quotes the textbook rule with its page.
process.env.AI_DISABLED = '1';
import fs from 'node:fs';
import { handleMessage, startSession } from '../src/engine/session.js';
const db = JSON.parse(fs.readFileSync(new URL('../data/seed.json', import.meta.url), 'utf-8'));
const s = startSession(db, 's01');
const r = await handleMessage(db, s, '2/9'.replace('2/9', '2/6')); // Q1: 2/6 -> likely gap F2 -> remediation
console.log(r.messages.map((m) => m.text).find((t) => t.includes('📖')) ?? 'NO BOOK LINE (textbook not extracted on this machine?)');
