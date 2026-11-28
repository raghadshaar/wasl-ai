// Text-only textbook extraction (NO AI). Requires poppler's `pdftotext` on PATH (bundled with Git for Windows).
// Usage: node scripts/extract-textbook.mjs <file.pdf> <bookId> "<title>" <grade>
// Output: server/data/textbooks/<bookId>.json (git-ignored: copyrighted material, regenerate locally).
//
// What it keeps: only lines that extract cleanly (titles, definitions, rules). Scrambled lines (overlapping text boxes,
// stacked fractions) are dropped and the page is flagged, so the app never shows garbled text as if it were the book.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const [pdf, bookId, title = bookId, grade = ''] = process.argv.slice(2);
if (!pdf || !bookId || !/^[a-z0-9-]+$/.test(bookId)) {
  console.error('Usage: node scripts/extract-textbook.mjs <file.pdf> <bookId: a-z0-9-> "<title>" <grade>');
  process.exit(1);
}

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'wasl-pdf-'));
const tmp = path.join(work, 'out.txt');
const pdfCopy = path.join(work, 'in.pdf'); // pdftotext on Windows cannot open non-ASCII (e.g. Arabic) file names
fs.copyFileSync(pdf, pdfCopy);
execFileSync('pdftotext', ['-enc', 'UTF-8', pdfCopy, tmp]); // text layer only; scanned pages come out empty
const raw = fs.readFileSync(tmp, 'utf-8').split('\f');

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const toInt = (s) => parseInt(String(s).replace(/[٠-٩]/g, (d) => AR_DIGITS.indexOf(d)), 10);

/** Undo common pdftotext artifacts of Arabic presentation forms + strip direction marks and the download watermark. */
function normalize(s) {
  return s
    .replace(/[‎‏‪-‮﻿]/g, '')
    .replace(/\S*wSwIGwN\S*|\S*wepal\.net\S*|RESOURCE\s*#\d+|TRACK\s+\w+|https?:\/\/\S+/g, '')
    .replace(/ال\s?�\s?أ|ال\s?أ\s?�/g, 'الأ')
    .replace(/ال\s?�\s?إ|ال\s?إ\s?�/g, 'الإ')
    .replace(/أا|اأ/g, 'أ')
    .replace(/اإ|إا/g, 'إ')
    .replace(/�/g, '')
    .replace(/\(\)\s*([٠-٩\d]+)/g, '($1)') // "الدرس()4" -> "الدرس(4)"
    .replace(/[ \t]+/g, ' ')
    .trim();
}

const DIACRITICS = /[ً-ْـ]/g;
/** Heuristic: a line is clean when its Arabic words have plausible lengths and it is not a pile of single letters. */
function isClean(line) {
  const toks = line.split(' ').filter(Boolean);
  if (!toks.length) return false;
  const words = toks.map((t) => t.replace(DIACRITICS, '')).filter((t) => /[؀-ۿ]/.test(t));
  if (!words.length) return toks.length <= 3 && toks.every((t) => /^[\d٠-٩.,:×÷=+\-()/ ]+$/.test(t)); // short math-only lines
  if (words.some((w) => w.replace(/[^؀-ۿ]/g, '').length > 11)) return false; // merged text boxes
  if (toks.some((t) => /[A-Za-z]/.test(t) && /[؀-ۿ]/.test(t))) return false; // watermark interleaved
  const single = words.filter((w) => w.replace(/[^؀-ۿ]/g, '').length <= 1).length;
  if (words.length >= 3 && single / words.length > 0.3) return false; // scattered letters
  return true;
}

const pages = raw.map((p, i) => {
  const lines = p.split('\n').map(normalize).filter((l) => l && l !== '.' && !/^[.|\s]+$/.test(l));
  const clean = lines.filter(isClean);
  // Printed page number = last short numeric line on the page (e.g. "١٩").
  const num = [...lines].reverse().find((l) => /^[٠-٩\d]{1,3}$/.test(l));
  const ratio = lines.length ? clean.length / lines.length : 0;
  return {
    pdfPage: i + 1,
    printedPage: num ? toInt(num) : null,
    quality: !lines.length ? 'empty' : ratio >= 0.8 ? 'clean' : ratio >= 0.5 ? 'partial' : 'unreadable',
    cleanLines: clean.filter((l) => !/^[٠-٩\d]{1,3}$/.test(l)),
    droppedLines: lines.length - clean.length,
  };
}).filter((p) => p.quality !== 'empty');

const units = [];
const lessons = [];
const bare = (s) => s.replace(DIACRITICS, '').replace(/\s+/g, ' ').trim();

// Strategy A: parse the contents page ("المحتويات"): each line = [unit title] الدرس <ordinal> :<title> ...
const toc = pages.find((p) => p.cleanLines.some((l) => l.includes('المحتويات')));
if (toc) {
  for (const line of toc.cleanLines) {
    if (!line.includes('الدرس')) continue;
    const [prefix, ...chunks] = line.split(/الدرس\s+/);
    if (prefix.trim() && !/^(الصفحة|المحتويات)/.test(prefix.trim())) units.push({ number: units.length + 1, titleAr: prefix.trim(), pdfPage: null, printedPage: null });
    for (const c of chunks) {
      const m = c.match(/^(\S+)\s*:\s*(.+?)\s*$/);
      if (m) lessons.push({ unit: units.length || null, number: (lessons.filter((l) => l.unit === (units.length || null)).length + 1), titleAr: m[2], startPdfPage: null, startPrintedPage: null });
    }
  }
  // Locate each lesson's first page: the first page after the previous lesson whose top line IS the lesson title.
  const isReview = (l) => /^(مراجعة|اختبار)/.test(bare(l.titleAr));
  let from = toc.pdfPage + 1;
  for (const l of lessons.filter((x) => !isReview(x))) {
    const t = bare(l.titleAr);
    const hit = pages.find((p) => p.pdfPage >= from && p.cleanLines.slice(0, 2).some((x) => bare(x).startsWith(t)));
    if (hit) {
      l.startPdfPage = hit.pdfPage;
      l.startPrintedPage = hit.printedPage;
      from = hit.pdfPage + 1;
    }
  }
  // Review lessons: first "مراجعة" page after the unit's last located lesson and before the next unit's first lesson.
  for (const l of lessons.filter(isReview)) {
    const prev = lessons.filter((x) => x.unit === l.unit && x.startPdfPage).pop();
    const next = lessons.find((x) => (x.unit ?? 0) > (l.unit ?? 0) && x.startPdfPage);
    if (!prev) continue;
    const hit = pages.find((p) => p.pdfPage > prev.startPdfPage && (!next || p.pdfPage < next.startPdfPage) && p.cleanLines.slice(0, 2).some((x) => bare(x).startsWith(bare(l.titleAr))));
    if (hit) {
      l.startPdfPage = hit.pdfPage;
      l.startPrintedPage = hit.printedPage;
    }
  }
  for (const u of units) {
    const first = lessons.find((l) => l.unit === u.number && l.startPdfPage);
    const cover = pages.find((p) => p.cleanLines.slice(0, 2).some((x) => x.startsWith('الوحدة') && bare(x).includes(bare(u.titleAr))));
    u.pdfPage = cover?.pdfPage ?? first?.startPdfPage ?? null;
    u.printedPage = cover?.printedPage ?? first?.startPrintedPage ?? null;
  }
  for (let i = lessons.length - 1; i >= 0; i--) if (!lessons[i].startPdfPage) lessons.splice(i, 1); // could not be located
}

// Strategy B (fallback): page headers "الوحدة٢ ضرب الكسور ..." / "<title>\nالدرس(4)".
if (!lessons.length) for (const p of pages) {
  const head = p.cleanLines.slice(0, 4).join(' ');
  const u = head.match(/الوحدة\s*([٠-٩\d]+)\s*:?\s*([^()]{3,60}?)(?=\s*\(|$|\s*ه?ذه الوحدة)/);
  if (u && !units.some((x) => x.number === toInt(u[1]))) units.push({ number: toInt(u[1]), titleAr: u[2].trim(), pdfPage: p.pdfPage, printedPage: p.printedPage });
  const idx = p.cleanLines.slice(0, 4).findIndex((l) => /^الدرس\s*\(?[٠-٩\d]+\)?$/.test(l.replace(/\s/g, '')) || /^الدرس\s*\([٠-٩\d]+\)$/.test(l));
  if (idx > 0) {
    const n = toInt(p.cleanLines[idx].match(/[٠-٩\d]+/)[0]);
    lessons.push({ unit: units.length ? units[units.length - 1].number : null, number: n, titleAr: p.cleanLines[idx - 1], startPdfPage: p.pdfPage, startPrintedPage: p.printedPage });
  }
}
// Lesson page ranges: until the next lesson/unit start.
const starts = [...lessons.map((l) => l.startPdfPage), ...units.map((u) => u.pdfPage)].sort((a, b) => a - b);
for (const l of lessons) {
  const next = starts.find((s) => s > l.startPdfPage) ?? pages[pages.length - 1].pdfPage + 1;
  l.pdfPages = pages.filter((p) => p.pdfPage >= l.startPdfPage && p.pdfPage < next).map((p) => p.pdfPage);
}

const out = {
  id: bookId,
  titleAr: title,
  grade: grade ? Number(grade) : null,
  extractedAt: new Date().toISOString(),
  method: 'pdftotext (text layer only, no AI). Scrambled lines dropped; pages flagged by quality.',
  sourceNote: 'مادة مقدَّمة من المعلم لأغراض تعليمية. لا يُعرض الكتاب كاملاً، بل مقتطفات من الدرس المختار مع رقم الصفحة.',
  stats: {
    pages: pages.length,
    clean: pages.filter((p) => p.quality === 'clean').length,
    partial: pages.filter((p) => p.quality === 'partial').length,
    unreadable: pages.filter((p) => p.quality === 'unreadable').length,
  },
  units,
  lessons,
  pages,
};
const dir = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..', 'data', 'textbooks');
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, `${bookId}.json`), JSON.stringify(out, null, 2));
console.log(`Wrote data/textbooks/${bookId}.json`);
console.log(`Pages: ${out.stats.pages} (clean ${out.stats.clean}, partial ${out.stats.partial}, unreadable ${out.stats.unreadable})`);
console.log('Units:', units.map((u) => `${u.number}: ${u.titleAr} (ص ${u.printedPage ?? '?'})`).join(' | '));
console.log('Lessons:', lessons.map((l) => `U${l.unit}L${l.number} ${l.titleAr} [pdf ${l.pdfPages.join(',')}]`).join('\n  '));
