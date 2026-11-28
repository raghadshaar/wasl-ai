// Textbook library: serves text extracted by scripts/extract-textbook.mjs (NO AI). Files live in data/textbooks/ (git-ignored).
// Never serves a whole book: only the index, one lesson's clean lines, or short rule excerpts with page numbers.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Express } from 'express';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'data', 'textbooks');

interface Page { pdfPage: number; printedPage: number | null; quality: 'clean' | 'partial' | 'unreadable'; cleanLines: string[]; droppedLines: number }
interface Lesson { unit: number | null; number: number; titleAr: string; startPdfPage: number; startPrintedPage: number | null; pdfPages: number[] }
interface Book { id: string; titleAr: string; grade: number | null; method: string; sourceNote: string; stats: any; units: any[]; lessons: Lesson[]; pages: Page[] }

/** Committed fallback: short rule excerpts only (data/textbook-excerpts.json), used when the full book is not extracted locally. */
const EXCERPTS_PATH = path.resolve(DIR, '..', 'textbook-excerpts.json');
function loadExcerpts(): any | null {
  try { return JSON.parse(fs.readFileSync(EXCERPTS_PATH, 'utf-8')); } catch { return null; }
}

function loadBooks(): Book[] {
  if (!fs.existsSync(DIR)) return [];
  return fs.readdirSync(DIR).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf-8')));
}

// Which textbook lesson grounds each concept of the demo lesson (grade 4 book, unit 4).
const CONCEPT_SOURCES: Record<string, { bookId: string; unit: number; lesson: number }> = {
  F1: { bookId: 'math-g4-term1', unit: 4, lesson: 1 }, // الكسور المتكافئة
  F2: { bookId: 'math-g4-term1', unit: 4, lesson: 2 }, // مقارنة الكسور — توحيد المقامات (نجانس)
  F3: { bookId: 'math-g4-term1', unit: 4, lesson: 3 }, // جمع وطرح الكسور
  F4: { bookId: 'math-g4-term1', unit: 4, lesson: 3 },
  T1: { bookId: 'math-g4-term1', unit: 5, lesson: 2 }, // الزوايا
  T2: { bookId: 'math-g4-term1', unit: 5, lesson: 3 }, // زوايا المثلث
  T3: { bookId: 'math-g4-term1', unit: 5, lesson: 3 },
  T4: { bookId: 'math-g4-term1', unit: 5, lesson: 3 },
};
// Triangle pages have few "أتعلم" boxes: match concept-specific sentences instead.
const CONCEPT_PATTERNS: Record<string, RegExp> = {
  F2: /نوحد|متجانس/,
  F3: /لجمع/,
  F4: /لطرح|نجانس/,
  T1: /وحدة قياس الزوايا|المنقلة/,
  T2: /مجموع زوايا المثلث|زاوية مستقيمة/,
  T3: /مجموع زوايا المثلث|دون استخدام المنقلة/,
  T4: /حسب زواياه/,
};
// Rule-like lines: "أتعلم: ...", "أستنتج: ...", definitions ("يسمى", "يمكن").
const RULE = /^(أتعل|أستنت|أسـتنت)|يسمى|يمكن الحصول|نجانس|نوحد|لجمع|لطرح/;
const pagesOf = (b: Book, l: Lesson) => b.pages.filter((p) => l.pdfPages.includes(p.pdfPage));
const pageLabel = (p: Page) => p.printedPage ?? p.pdfPage;

export function registerTextbooks(app: Express) {
  app.get('/api/textbooks', (_req, res) => {
    res.json(loadBooks().map(({ pages, ...meta }) => meta));
  });

  app.get('/api/textbooks/:id/lessons/:unit/:number', (req, res) => {
    const b = loadBooks().find((x) => x.id === req.params.id);
    const l = b?.lessons.find((x) => x.unit === Number(req.params.unit) && x.number === Number(req.params.number));
    if (!b || !l) return res.status(404).json({ error: 'not found' });
    res.json({
      book: { id: b.id, titleAr: b.titleAr, sourceNote: b.sourceNote, method: b.method },
      lesson: l,
      pages: pagesOf(b, l).map((p) => ({ page: pageLabel(p), quality: p.quality, lines: p.cleanLines.slice(0, 40), droppedLines: p.droppedLines })),
    });
  });

  // Short, page-referenced rule excerpts that ground a concept (used by lesson prep and the tutor's context).
  app.get('/api/concepts/:id/source', (req, res) => {
    const ref = CONCEPT_SOURCES[req.params.id];
    const b = ref && loadBooks().find((x) => x.id === ref.bookId);
    const l = b?.lessons.find((x) => x.unit === ref.unit && x.number === ref.lesson);
    if (!b || !l) {
      const ex = loadExcerpts()?.concepts?.[req.params.id];
      if (ex?.rules?.length) return res.json({ available: true, bookTitleAr: ex.bookTitleAr, lessonTitleAr: ex.lessonTitleAr, pages: ex.pages, rules: ex.rules, excerptOnly: true });
      return res.json({ available: false, messageAr: 'لم يُستخرج الكتاب المدرسي على هذا الجهاز بعد.' });
    }
    res.json({ available: true, bookTitleAr: b.titleAr, lessonTitleAr: l.titleAr, pages: [pageLabel(pagesOf(b, l)[0]), pageLabel(pagesOf(b, l).slice(-1)[0])], rules: conceptRules(req.params.id) });
  });
}

/** Rule excerpts (with printed page numbers) that ground a concept; [] when the book was not extracted on this machine. */
export function conceptRules(conceptId: string): { text: string; page: number | null }[] {
  const ref = CONCEPT_SOURCES[conceptId];
  const b = ref && loadBooks().find((x) => x.id === ref.bookId);
  const l = b?.lessons.find((x) => x.unit === ref.unit && x.number === ref.lesson);
  if (!b || !l) return loadExcerpts()?.concepts?.[conceptId]?.rules ?? [];
  const isTriangle = conceptId.startsWith('T');
  return pagesOf(b, l)
    .flatMap((p) => p.cleanLines
      // Triangle pages: strip the exercise number and anything merged after "= ١٨٠" (next exercise).
      .map((x) => (isTriangle ? x.replace(/^[\d٠-٩]+\s*/, '').replace(/(١٨٠|180)\s*°?\s+[\d٠-٩]+\S.*$/, '$1') : x))
      .filter((x) => x.length > 15 && !/^[\d٠-٩]/.test(x) && (isTriangle || RULE.test(x)))
      .map((text) => ({ text, page: pageLabel(p) })))
    .filter((r) => {
      const pat = CONCEPT_PATTERNS[conceptId];
      return !pat || pat.test(r.text.replace(/[ً-ْـ]/g, ''));
    })
    .slice(0, 3);
}

/** Book + lesson title and page range for a concept (for the committed excerpt file). */
export function conceptSourceMeta(conceptId: string) {
  const ref = CONCEPT_SOURCES[conceptId];
  const b = ref && loadBooks().find((x) => x.id === ref.bookId);
  const l = b?.lessons.find((x) => x.unit === ref.unit && x.number === ref.lesson);
  if (!b || !l) return { bookTitleAr: null, lessonTitleAr: null, pages: null };
  const ps = pagesOf(b, l);
  return { bookTitleAr: b.titleAr, lessonTitleAr: l.titleAr, pages: [pageLabel(ps[0]), pageLabel(ps[ps.length - 1])] };
}
