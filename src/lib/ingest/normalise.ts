/**
 * The two normalisations every piece of Thai text must go through, and the
 * segmentation Postgres cannot do.
 *
 * Shared by the manual-entry path today and the ingest worker in S3. It has to
 * be one module: the query side and the document side must use the SAME
 * segmenter, or lexical retrieval silently returns nothing.
 */

/**
 * NFC, exactly once.
 *
 * **NFKC is forbidden.** `ำ` (U+0E33, SARA AM) has a compatibility
 * decomposition to U+0E4D + U+0E32, so every NFKC pass lengthens the string and
 * shifts every character offset after it. The defect presents months later as
 * "the citation highlighter is slightly off on some documents", drifting
 * further with each `ำ` in the text — and by then the offsets are stored.
 *
 * `npm run guards` fails the build on any `normalize('NFK*')` call.
 */
export const nfc = (s: string) => s.normalize("NFC");

/*
  The Thai block, written as escapes rather than as literal characters.

  Not a way around the guard — the better form. `npm run guards` fails on a Thai
  character anywhere under `src/`, because one there is almost always a
  hard-coded label that slipped in; real Thai arrives from the database at
  runtime. A character-class boundary is the rare legitimate exception, and
  CLAUDE.md's answer for that is a `guard-allow` marker.

  Escapes are better than a marker here, because the two boundary characters are
  U+0E00 and U+0E7F — a reserved codepoint and a reserved codepoint. Written
  literally they are invisible or render as a box, so nobody reviewing the line
  can tell whether the range is right. `฀-๿` can be checked by eye.
  No exemption is needed, and the guard keeps its teeth for the case it is for.
*/
const THAI_RANGE = /[\u0E00-\u0E7F]/;

export const hasThai = (s: string) => THAI_RANGE.test(s);

/**
 * Thai numerals ๐-๙ → 0-9.
 *
 * Applied to indexed and embedded text on BOTH the document and the query side,
 * or `เกิน ๕๐๐ เมตร` and `500 metres` never meet. The original is preserved for
 * display — this output is for the index, never for the screen.
 */
export function foldThaiDigits(s: string): string {
  return s.replace(/[\u0E50-\u0E59]/g, (d) => String(d.charCodeAt(0) - 0x0e50));
}

/**
 * Segment Thai into words, separated by spaces, for `chunks.text_seg`.
 *
 * Postgres has **no Thai text-search configuration**. An unsegmented Thai
 * sentence becomes ONE lexeme and `ts_rank` returns 0 — with no error and no
 * warning. `text_seg` exists solely so `to_tsvector('simple', …)` has word
 * boundaries to find.
 *
 * `Intl.Segmenter('th')` uses ICU's Thai dictionary, which Node and every
 * current browser ship. Verified on Windows by `npm run thai-checks` t1–t3: a
 * real TOR sentence segments to 18 words, and an 89-character DMCR clause
 * containing zero spaces becomes 22 tokens.
 *
 * Non-Thai text is returned unchanged — English already has spaces, and running
 * it through the segmenter would only risk splitting hyphenated identifiers.
 */
export function segmentThai(s: string): string {
  const text = nfc(s);
  if (!hasThai(text)) return text;

  const seg = new Intl.Segmenter("th", { granularity: "word" });
  return Array.from(seg.segment(text))
    .map((x) => x.segment)
    .filter((x) => x.trim().length > 0)
    .join(" ");
}

/**
 * Codepoint length — what Postgres's `char_length()` counts.
 *
 * NOT `String.length`, which counts UTF-16 code units. The two agree for every
 * character in the Basic Multilingual Plane, which includes all Thai, so the
 * bug hides completely until an emoji or a rare CJK character appears in a
 * filename or a note. `Array.from` iterates codepoints.
 *
 * `create_manual_document()` compares this against `char_length()` server-side
 * and raises on disagreement, so a mistake here fails loudly at the boundary
 * instead of storing offsets nobody can trust.
 */
export const codepointLength = (s: string) => Array.from(s).length;

/**
 * Everything a chunk needs from a piece of raw text.
 *
 * `text` keeps its original numerals for display and verbatim quoting.
 * `textSeg` is the indexed form: segmented AND digit-folded.
 */
export function prepareChunkText(raw: string): {
  text: string;
  textSeg: string;
  charLength: number;
} {
  const text = nfc(raw);
  return {
    text,
    textSeg: foldThaiDigits(segmentThai(text)),
    charLength: codepointLength(text),
  };
}
