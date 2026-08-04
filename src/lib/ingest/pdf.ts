import { nfc } from "./normalise.ts";

/**
 * Text-layer PDF → per-page text — S3 step 2, the biggest free win in the corpus.
 *
 * ------------------------------------------------------------------------
 * MEASURED, AND WHY THE ROUTING IS PER PAGE
 * ------------------------------------------------------------------------
 *
 * `scripts/s0-text-layer.py`, pypdf 6.14.2, over the three real corpora:
 *
 *   551 pages total
 *   470 carry a text layer (85.3%)
 *    81 do not (14.7%), 78 after dedupe
 *
 * PHASE-1 §7 step 6 is emphatic that this decision is PER PAGE, not per file:
 * "the two SOWs are wholly scan-only, but the delivery doc, cost sheet, project
 * plan and operation guide each hide only 1–3 scan-only pages inside an
 * otherwise text-bearing file."
 *
 * Gating on the file would send ~470 pages that already carry exact coordinates
 * to a vendor, and then discard those coordinates. **That one rule is the
 * difference between a measured $5.51 and a measured $0.78 per project.**
 *
 * A page yielding **≥40 characters** is parsed here, free. Everything below
 * that threshold is left for S4 — it is not extracted badly, and it is not
 * billed for now.
 *
 * ------------------------------------------------------------------------
 * WHY pdf.js AND NOT A HAND-ROLLED PARSER
 * ------------------------------------------------------------------------
 *
 * The hard part of PDF text is not the object graph — it is the ToUnicode
 * CMap. A subset-embedded font maps glyph ids to codepoints through a table
 * that is routinely absent, partial or wrong, and getting that wrong is
 * precisely how Thai turns to mojibake. pdf.js has years of that handling in
 * it; a fresh implementation would be reproducing the exact bug class this
 * module exists to detect.
 *
 * PHASE-1 §7 already names `pdfjs-dist` for the client-side viewer, so this is
 * the same dependency doing the same job on the other side.
 */

/** PHASE-1 §7 step 6: a page below this is treated as having no text layer. */
export const TEXT_LAYER_MIN_CHARS = 40;

export type PdfRun = {
  text: string;
  /** Codepoint offset of this run within the page's text. */
  charStart: number;
  charEnd: number;
  /** PDF user-space origin of the run, y measured from the bottom. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Set when this RUN looks like a broken CMap, independent of its neighbours. */
  corrupt: boolean;
};

export type PdfPage = {
  /** 0-based, matching `chunks.page_index`. */
  pageIndex: number;
  text: string;
  charCount: number;
  /** ≥ TEXT_LAYER_MIN_CHARS. False means S4 territory, not "extract harder". */
  hasTextLayer: boolean;
  widthPt: number;
  heightPt: number;
  runs: PdfRun[];
  corruptRuns: number;
};

export type PdfDocument = {
  pageCount: number;
  pages: PdfPage[];
  pagesWithText: number;
  pagesWithoutText: number;
  /** True when ANY run on ANY page looks corrupt — `documents.thai_glyph_corrupt`. */
  glyphCorrupt: boolean;
};

/*
  ---------------------------------------------------------------------------
  GLYPH CORRUPTION, DETECTED PER RUN
  ---------------------------------------------------------------------------

  CLAUDE.md: "Glyph corruption is per text run, not per file. One PDF embeds up
  to eight subset fonts with different broken CMaps."

  So one page can hold clean Thai and garbage side by side, and a per-file flag
  would either discard good text or quote bad text. Three independent signals,
  each a heuristic and labelled as one:

    1. PRIVATE USE AREA. A subset font with no usable ToUnicode maps glyphs into
       U+E000–U+F8FF. Nothing legitimate in a Thai government document lives
       there. Strongest signal, and effectively conclusive.

    2. REPLACEMENT CHARACTERS. U+FFFD means a decode already failed.

    3. THE THAI MARK RATIO. CLAUDE.md names "the per-run consonant-to-combining-
       mark ratio". Thai combining marks attach ABOVE or BELOW a base consonant
       and each consonant carries at most two, so a run with more marks than
       consonants cannot be well-formed Thai. A broken CMap produces exactly
       that — orphaned marks with no bases.

  Deliberately NOT flagged: unusual-but-valid text. The consequence of a false
  positive is a chunk that informs an answer but cannot be quoted, which is
  recoverable. A false negative puts mojibake inside quotation marks in front of
  a client.
*/
/** Private Use Area: where a subset font with no usable ToUnicode lands. */
const PUA = /[\uE000-\uF8FF]/;
/** U+FFFD — a decode that already failed upstream. */
const REPLACEMENT = /\uFFFD/;

/** Thai base consonants \u0E01 KO KAI .. \u0E2E HO NOKHUK. */
const THAI_CONSONANT = /[\u0E01-\u0E2E]/g;

/**
 * Thai marks that attach to a base consonant and never stand alone:
 * \u0E31 MAI HAN AKAT, \u0E34-\u0E3A vowels above/below, \u0E47-\u0E4E tone marks.
 */
const THAI_COMBINING = /[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/g;

/**
 * A single non-Thai character standing WHERE A MARK BELONGS \u2014 between two Thai
 * characters, with no space.
 *
 * ---------------------------------------------------------------------------
 * THE BLIND SPOT THIS CLOSES, MEASURED
 * ---------------------------------------------------------------------------
 *
 * The mark-ratio rule below catches marks with no base \u2014 a CMap that emits
 * ORPHANED marks. The opposite failure is just as common and was invisible: a
 * CMap that maps the mark's glyph to the wrong codepoint entirely, so the mark
 * is REPLACED rather than duplicated. `\u0E2B\u0E19\u0E49\u0E32` arrives as `\u0E2B\u0E19*\u0E32`, `\u0E04\u0E48\u0E32\u0E43\u0E0A\u0E49\u0E08\u0E48\u0E32\u0E22` as
 * `\u0E047\u0E32\u0E43\u0E0A:\u0E087\u0E32\u0E22`, `\u0E04\u0E2D\u0E21\u0E1E\u0E34\u0E27\u0E40\u0E15\u0E2D\u0E23\u0E4C\u0E41\u0E21\u0E48\u0E02\u0E48\u0E32\u0E22` as `\u0E04\u0E2D\u0E21\u0E1E\u0E34\u0E27\u0E40\u0E15\u0E2D\u0E23N\u0E41\u0E21i\u0E02i\u0E32\u0E22`.
 *
 * That text has FEWER marks than well-formed Thai, not more, so `marks >
 * consonants` never fires; there is no PUA and no U+FFFD. It was stored
 * `quality_flag = 'clean'`, `citable = true`.
 *
 * Measured on the corpus 2026-08-03, before this rule existed: **368 of 2,027
 * chunks (18.2%) across 13 documents, 7,303 substitutions, every one of them
 * quotable.** A product whose promise is a verbatim quote from a government
 * document was able to quote `\u0E047\u0E32\u0E43\u0E0A:\u0E087\u0E32\u0E22`.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS CHARACTER CLASS
 * ---------------------------------------------------------------------------
 *
 * Latin letters are INCLUDED, and safely, precisely because both neighbours
 * must be Thai. A genuine English word inside Thai prose \u2014 `\u0E23\u0E30\u0E1A\u0E1A GIT Omni
 * Channel` \u2014 has its letters adjacent to other letters, so no position within
 * it can match. Only a lone letter standing where a tone mark belongs does.
 *
 * `. , / - ( ) % ' ! ? _` are EXCLUDED, because Thai uses every one of them
 * next to letters legitimately: `\u0E1E.\u0E23.\u0E1A.`, `\u0E23\u0E31\u0E1A-\u0E2A\u0E48\u0E07`, `\u0E1B\u0E34\u0E14/\u0E40\u0E19\u0E37\u0E49\u0E2D\u0E2B\u0E32`,
 * `\u0E0A\u0E37\u0E48\u0E2D\u0E42\u0E04\u0E23\u0E07\u0E01\u0E32\u0E23_\u0E2B\u0E31\u0E27\u0E02\u0E49\u0E2D`. Including them flagged those as corrupt in a first
 * attempt, which would have condemned most of the corpus.
 *
 * Thai numerals are excluded by the range: `\u0E01-\u0E4F` stops before
 * `\u0E50` (\u0E50), so `\u0E1B\u0E35\u0E52\u0E55\u0E56\u0E57` cannot match. This must be run on the RAW text for
 * that to hold \u2014 `prepareChunkText` folds Thai numerals to ASCII, and `\u0E1B\u0E35\u0E52\u0E19\u0E35\u0E49`
 * folded to `\u0E1B\u0E352\u0E19\u0E35\u0E49` WOULD match.
 */
const MARK_SUBSTITUTION = /[\u0E01-\u0E4F][0-9A-Za-z*<>=~|@#$^&+{}[\]\\`";:][\u0E01-\u0E4F]/;

export function runLooksCorrupt(text: string): boolean {
  if (!text.trim()) return false;
  if (PUA.test(text)) return true;
  if (REPLACEMENT.test(text)) return true;
  if (MARK_SUBSTITUTION.test(text)) return true;

  const marks = (text.match(THAI_COMBINING) ?? []).length;
  if (marks === 0) return false;                    // no Thai marks, nothing to judge
  const consonants = (text.match(THAI_CONSONANT) ?? []).length;

  // More marks than bases is impossible in well-formed Thai.
  return marks > consonants;
}

/**
 * Extract every page's text layer.
 *
 * @param bytes the PDF exactly as stored
 */
export async function extractPdf(bytes: Uint8Array): Promise<PdfDocument> {
  /*
    The `legacy` build is the one that runs without a DOM. Imported lazily so
    that a project containing no PDFs never pays to load it — pdfjs is large,
    and a Vercel function's cold start is charged to the user waiting.
  */
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

  const loadingTask = pdfjs.getDocument({
    data: bytes,
    /*
      No DOM, no network fetch for system fonts. Text extraction needs neither,
      and each is a way for a hostile PDF to reach further than it should.

      `isEvalSupported: false` used to belong here and is GONE in pdfjs-dist 6 —
      the option was removed because pdf.js no longer evaluates generated code
      at all. Passing it now is a type error, which is the good outcome: the
      protection became unconditional rather than silently lapsing.
    */
    useSystemFonts: false,
    // pdf.js warns once per document that `standardFontDataUrl` is unset. That
    // parameter only matters for RENDERING a standard font; extraction reads
    // the ToUnicode map, which is embedded. Silenced rather than pointed at a
    // path that would break the moment the bundler moves the package.
    verbosity: 0,
  });
  const doc = await loadingTask.promise;

  const pages: PdfPage[] = [];

  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const viewport = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();

    const runs: PdfRun[] = [];
    let text = "";
    let corruptRuns = 0;

    for (const item of content.items) {
      // `getTextContent` yields both text items and marked-content markers; only
      // the former carry `str`.
      if (!("str" in item)) continue;
      const raw = item.str;
      if (!raw) continue;

      /*
        NFC once, per run, before offsets are taken. Doing it later would mean
        every stored charStart addresses a different string than the one that
        ends up in the chunk.
      */
      const normalised = nfc(raw);
      const charStart = Array.from(text).length;
      text += normalised;
      const charEnd = Array.from(text).length;

      const corrupt = runLooksCorrupt(normalised);
      if (corrupt) corruptRuns++;

      // transform is [a, b, c, d, e, f]; e and f are the translation.
      const tr = item.transform ?? [1, 0, 0, 1, 0, 0];
      runs.push({
        text: normalised,
        charStart,
        charEnd,
        x: tr[4] ?? 0,
        y: tr[5] ?? 0,
        width: item.width ?? 0,
        height: item.height ?? 0,
        corrupt,
      });

      // pdf.js marks the end of a visual line. Without this the whole page is
      // one run-on string and the clause boundaries the chunker looks for are
      // gone.
      if ("hasEOL" in item && item.hasEOL) text += "\n";
    }

    const cleaned = text.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
    const charCount = Array.from(cleaned).length;

    pages.push({
      pageIndex: i - 1,
      text: cleaned,
      charCount,
      hasTextLayer: charCount >= TEXT_LAYER_MIN_CHARS,
      widthPt: viewport.width,
      heightPt: viewport.height,
      runs,
      corruptRuns,
    });

    // pdf.js caches per-page operator lists; a 141-page manual would otherwise
    // hold all of them at once.
    page.cleanup();
  }

  // destroy() is on the LOADING TASK, not the proxy — it tears down the worker
  // as well as the document. Skipping it leaks a worker per PDF.
  await loadingTask.destroy();

  const pagesWithText = pages.filter((p) => p.hasTextLayer).length;
  return {
    pageCount: pages.length,
    pages,
    pagesWithText,
    pagesWithoutText: pages.length - pagesWithText,
    glyphCorrupt: pages.some((p) => p.corruptRuns > 0),
  };
}
