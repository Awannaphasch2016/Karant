/**
 * Did the OCR model TRANSCRIBE the page, or describe its difficulty with it?
 *
 * ---------------------------------------------------------------------------
 * WHY THIS EXISTS
 * ---------------------------------------------------------------------------
 *
 * Asked to transcribe a near-blank scan, a vision model does not return an empty
 * string. It writes prose:
 *
 *     "I can see this image contains a logo or watermark in the lower right
 *      portion of the page, but the rest of the page appears to be blank or
 *      contains no visible text to transcribe."
 *
 *     "Without being able to read the Thai text clearly, I cannot provide an
 *      accurate transcription as requested. If you could provide a higher
 *      resolution or clear…"
 *
 * Stored as-is, that becomes the document's content: embedded, indexed, and
 * retrievable. Measured on this corpus 2026-08-03 — **55 of 82 `pdf_ocr` chunks
 * across the two SOW files.** The two documents recovered 16 and 97 Thai
 * characters between them, against 16,255 for a TOR that transcribed properly.
 *
 * `citable = false` was already set and was not enough. That means "may inform
 * an answer, never be quoted" — and this must not inform anything. It is one
 * model's guesswork about a page it could not read, and an answer shaped by it
 * would attribute that guesswork to the client's Statement of Work.
 *
 * ---------------------------------------------------------------------------
 * TWO SIGNALS, BOTH REQUIRED
 * ---------------------------------------------------------------------------
 *
 * Either alone is wrong on this corpus:
 *
 *   - META PHRASING alone would condemn a genuine transcription of a page that
 *     happens to discuss images — a UAT report describing a screenshot writes
 *     "the image shows" in earnest
 *   - NO THAI alone would condemn a legitimately English page, and this corpus
 *     has plenty: code listings, English annexes, tables of Latin identifiers
 *
 * A chunk that is BOTH first-person commentary AND contains not one Thai
 * character, in a corpus of Thai government documents, is not a transcription.
 */

/**
 * First-person or descriptive framing a transcription would not contain.
 *
 * Deliberately anchored on the MODEL's voice — "I can see", "I cannot" — and on
 * the specific apologies these refusals use, rather than on generic words like
 * "image" or "blank" which a real document page uses constantly.
 */
const META = [
  /\bI can see\b/i,
  /\bI cannot\b/i,
  /\bI'm unable\b/i,
  /\bI am unable\b/i,
  /\bthe image (appears|shows|contains)\b/i,
  /\bthis (image|page) (appears|shows|contains)\b/i,
  /\bwithout being able to\b/i,
  /\bif you could provide\b/i,
  /\bto transcribe\b/i,
  /\bas requested\b/i,
  /\bhigher resolution\b/i,
  /\bno readable text\b/i,
  /\bappears to be (mostly )?blank\b/i,
];

/*
  Escaped, not written literally. `npm run guards`' `no-thai-in-ui` rule greps
  `src/` for the Thai block and is right to: a literal Thai character here would
  be indistinguishable from a hard-coded interface label. A codepoint range says
  the same thing and reads as what it is.
*/
const THAI = /[\u0E00-\u0E7F]/;

/** The `quality_flag` such a chunk carries. Retrieval excludes it — see 0036. */
export const NO_TRANSCRIPTION = "ocr_no_transcription";

/**
 * True when the text is the model talking about the page rather than the text
 * ON the page.
 *
 * Conservative by construction: it needs both signals, so a genuine
 * transcription that quotes English prose about an image is untouched.
 */
export function looksLikeNonTranscription(text: string): boolean {
  const t = (text ?? "").trim();
  if (!t) return false;
  if (THAI.test(t)) return false;
  return META.some((re) => re.test(t));
}
