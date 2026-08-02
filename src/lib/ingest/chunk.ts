import { hasThai } from "./normalise.ts";

/**
 * Chunking — S3 step 5, and the module where Thai is most easily destroyed.
 *
 * ------------------------------------------------------------------------
 * CHARACTERS, NEVER TOKENS
 * ------------------------------------------------------------------------
 *
 * The same Thai sentence measures **71 tokens on `cl100k` and 31 on `o200k`**.
 * A token-budgeted chunker therefore produces chunks of wildly different real
 * size depending on which tokeniser it happened to be built against, and the
 * difference is invisible until retrieval quality moves for no traceable
 * reason. Every budget here is in CODEPOINTS, counted with `Array.from`.
 *
 * `String.length` is not used anywhere in this file. It counts UTF-16 code
 * units, which agree with codepoints for all Thai — so the bug would hide
 * completely until a document contained an emoji or a rare CJK character, and
 * would then shift every stored offset after it.
 *
 * ------------------------------------------------------------------------
 * THE SPLITTER THAT MUST NEVER EXIST
 * ------------------------------------------------------------------------
 *
 * CLAUDE.md and PHASE-1 §6.1 both say it: **never a recursive splitter whose
 * separator ladder ends in `''`.** On Thai, an empty final separator slices
 * mid-syllable and separates a consonant from its vowel — `ค่า` becomes `ค` and
 * `่า`, which is not a word, embeds as noise, and if quoted renders as a broken
 * glyph in a citation.
 *
 * The floor here is the GRAPHEME CLUSTER, which is the smallest unit that
 * cannot break a consonant away from its combining marks. Measured by
 * `npm run thai-checks`: `ค่าใช้จ่าย` is 10 codepoints and 7 graphemes.
 */

/** Every budget in codepoints. PHASE-1 §6.1 item 5. */
export const CHUNK = {
  target: 900,
  min: 600,
  max: 1200,
  /** Beyond this a chunk is split at the best boundary available, whatever it is. */
  hardMax: 1600,
  overlap: 150,
  /** Shorter than this and the chunk merges into its predecessor. */
  minStandalone: 120,
} as const;

export type Chunk = {
  text: string;
  /** Codepoint offset of the first character, into the ORIGINAL text. */
  startChar: number;
  /** Codepoint offset one past the last character. */
  endChar: number;
  ordinal: number;
  /** Which boundary rule produced the split that ENDS this chunk. */
  boundary: "clause" | "blank-line" | "word" | "grapheme" | "end";
};

/*
  A clause opener: `4.3.1.2.14`, `๔.๖`, `3.` — at the start of a line.

  Thai and ASCII digits both, because a Thai government TOR numbers its clauses
  in Thai numerals and its annexes in Arabic, often in the same document.
  Written as escapes so `npm run guards` stays meaningful; see normalise.ts.
*/
const CLAUSE_LINE =
  /^[ \t]*[0-9\u0E50-\u0E59]+(?:\.[0-9\u0E50-\u0E59]+)*[.)]?(?:[ \t\u00A0]|$)/;
/*
  \u00A0 is a NON-BREAKING SPACE, and it belongs here — Word writes one after a
  clause number so the number never wraps away from its text, and a Thai TOR
  exported from Word is full of them.

  It first arrived in this character class as a LITERAL, invisibly, which is
  indistinguishable from a stray keystroke. As an escape it is a decision
  anyone reviewing the line can see and check. `npm run guards` would not have
  caught it: U+00A0 is not Thai.

  `|$` allows a clause number alone on its line, which is how deeply nested
  numbering is often laid out before its text begins beneath it.
*/

/** Codepoint index → true when a chunk may begin there. */
type BoundarySet = Set<number>;

function clauseBoundaries(chars: string[]): BoundarySet {
  const set: BoundarySet = new Set();
  let lineStart = 0;
  for (let i = 0; i <= chars.length; i++) {
    if (i === chars.length || chars[i] === "\n") {
      const line = chars.slice(lineStart, i).join("");
      if (CLAUSE_LINE.test(line)) set.add(lineStart);
      lineStart = i + 1;
    }
  }
  return set;
}

function blankLineBoundaries(chars: string[]): BoundarySet {
  const set: BoundarySet = new Set();
  for (let i = 1; i < chars.length; i++) {
    if (chars[i - 1] === "\n" && chars[i] === "\n") {
      // The boundary is AFTER the blank line, at the first character of the
      // next block — a chunk should not open with the newline that ended the
      // previous one.
      let j = i + 1;
      while (j < chars.length && (chars[j] === "\n" || chars[j] === "\r")) j++;
      set.add(j);
    }
  }
  return set;
}

/**
 * Word starts, via `Intl.Segmenter('th')` where the text is Thai.
 *
 * The SAME segmenter that writes `chunks.text_seg` and that the query side
 * uses. Postgres has no Thai segmenter, so if these ever diverge the lexical
 * leg silently returns nothing — no error, no warning.
 */
function wordBoundaries(text: string, chars: string[]): BoundarySet {
  const set: BoundarySet = new Set();
  const locale = hasThai(text) ? "th" : undefined;
  const seg = new Intl.Segmenter(locale, { granularity: "word" });

  /*
    Intl.Segmenter reports offsets in UTF-16 code units; every budget here is
    in codepoints. The map is built once rather than converting per boundary,
    which would be O(n) each time.
  */
  const cuToCp = new Map<number, number>();
  let cu = 0;
  for (let cp = 0; cp < chars.length; cp++) {
    cuToCp.set(cu, cp);
    cu += chars[cp].length;
  }
  cuToCp.set(cu, chars.length);

  for (const s of seg.segment(text)) {
    const cp = cuToCp.get(s.index);
    if (cp !== undefined) set.add(cp);
  }
  return set;
}

/**
 * Grapheme cluster starts — the floor, and the reason Thai survives.
 *
 * A grapheme cluster keeps a consonant with its vowels and tone marks. Split
 * anywhere else and `ค่า` ("cost") can become `ค` + `่า`.
 */
function graphemeBoundaries(text: string, chars: string[]): BoundarySet {
  const set: BoundarySet = new Set();
  const seg = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  const cuToCp = new Map<number, number>();
  let cu = 0;
  for (let cp = 0; cp < chars.length; cp++) {
    cuToCp.set(cu, cp);
    cu += chars[cp].length;
  }
  cuToCp.set(cu, chars.length);

  for (const s of seg.segment(text)) {
    const cp = cuToCp.get(s.index);
    if (cp !== undefined) set.add(cp);
  }
  return set;
}

/** The largest boundary in `[lo, hi]`, or -1. */
function highestIn(set: BoundarySet, lo: number, hi: number): number {
  let best = -1;
  for (const b of set) if (b >= lo && b <= hi && b > best) best = b;
  return best;
}

export type ChunkOptions = {
  /** Overridden only by tests; the defaults are the measured ones. */
  budget?: Partial<typeof CHUNK>;
};

/**
 * Split text into chunks on the highest-priority boundary available.
 *
 * The priority order is the point. Clause boundaries first, because a Thai
 * government document's meaning is organised by clause and a chunk that starts
 * mid-clause cites badly. Blank lines next. Then word boundaries. Grapheme
 * clusters only as the floor, when nothing better exists inside the hard max —
 * which happens on a wall of Thai with no spaces and no numbering.
 */
export function chunkText(text: string, opts: ChunkOptions = {}): Chunk[] {
  const B = { ...CHUNK, ...opts.budget };
  const chars = Array.from(text);
  const n = chars.length;
  if (n === 0) return [];

  if (n <= B.max) {
    return [{ text, startChar: 0, endChar: n, ordinal: 1, boundary: "end" }];
  }

  const clause = clauseBoundaries(chars);
  const blank = blankLineBoundaries(chars);
  const word = wordBoundaries(text, chars);
  const grapheme = graphemeBoundaries(text, chars);

  const chunks: Chunk[] = [];
  let start = 0;

  while (start < n) {
    const remaining = n - start;
    if (remaining <= B.max) {
      chunks.push({
        text: chars.slice(start, n).join(""),
        startChar: start, endChar: n,
        ordinal: chunks.length + 1, boundary: "end",
      });
      break;
    }

    /*
      Look for a split in [start+min, start+max] by priority. If nothing is
      found, widen to the hard max — better an over-long chunk broken at a word
      boundary than a correctly-sized one broken mid-syllable.
    */
    let end = -1;
    let boundary: Chunk["boundary"] = "grapheme";

    const windows: [number, number][] = [
      [start + B.min, start + B.max],
      [start + B.max, start + B.hardMax],
    ];

    for (const [lo, hi] of windows) {
      const cap = Math.min(hi, n);
      for (const [set, name] of [
        [clause, "clause"], [blank, "blank-line"], [word, "word"],
      ] as [BoundarySet, Chunk["boundary"]][]) {
        const at = highestIn(set, lo, cap);
        if (at > start) { end = at; boundary = name; break; }
      }
      if (end !== -1) break;
    }

    if (end === -1) {
      // The floor. A grapheme boundary always exists — every codepoint index
      // that starts a cluster is one — so this cannot fail to make progress.
      const cap = Math.min(start + B.hardMax, n);
      end = highestIn(grapheme, start + B.min, cap);
      boundary = "grapheme";
      if (end <= start) end = cap;         // pathological: one huge cluster
    }

    chunks.push({
      text: chars.slice(start, end).join(""),
      startChar: start, endChar: end,
      ordinal: chunks.length + 1, boundary,
    });

    /*
      Overlap, snapped OUTWARD to a word boundary — outward meaning earlier, so
      the overlap can only grow. Snapping inward would risk starting the next
      chunk mid-word, which is the thing the whole priority ladder exists to
      prevent.
    */
    let next = end - B.overlap;
    if (next > start) {
      let snapped = next;
      while (snapped > start && !word.has(snapped)) snapped--;
      next = snapped > start ? snapped : next;
    }
    // Progress is mandatory: without this an overlap larger than a chunk would
    // loop forever on pathological input.
    start = next > start ? next : end;
  }

  /*
    A trailing scrap shorter than `minStandalone` is merged into its
    predecessor. A 40-character chunk retrieves badly — too little context to
    judge relevance — and cites worse.
  */
  if (chunks.length > 1) {
    const last = chunks[chunks.length - 1];
    if (Array.from(last.text).length < B.minStandalone) {
      const prev = chunks[chunks.length - 2];
      prev.text = chars.slice(prev.startChar, last.endChar).join("");
      prev.endChar = last.endChar;
      prev.boundary = "end";
      chunks.pop();
    }
  }

  return chunks;
}
