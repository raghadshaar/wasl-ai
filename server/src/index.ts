import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { readDb } from './data.js';

const app = express();
app.use(cors());
app.use(express.json());

// Skeleton health check — confirms the server runs and the data module can read db.json.
app.get('/api/health', (_req, res) => {
  const db = readDb();
  res.json({
    ok: true,
    lesson: db.lesson.title,
    concepts: db.concepts.length,
    students: db.students.length,
  });
});

const PORT = Number(process.env.PORT) || 3001;
app.listen(PORT, () => {
  console.log(`Wasl server listening on http://localhost:${PORT}`);
});
