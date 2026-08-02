/*
  EXPLICIT `.ts` EXTENSIONS on these three, unlike the `@/lib/...` aliases used
  everywhere else in `src/`.

  It is what makes the ingest modules runnable by plain `node`, with no bundler
  — Node's ESM resolver will not guess an extension. That is not a nicety:
  `npm run ingest-checks` exercises this parser directly against synthetic DOCX
  files, and the traps it guards (the `<w:tab/>` regex inflation, the Thai
  space-less join) are exactly the kind that a bundler-only test setup tends to
  leave untested because standing one up is a chore.

  `allowImportingTsExtensions` is on in tsconfig; `moduleResolution: bundler`
  and `noEmit` make it valid, and webpack resolves an explicit path directly.
*/
import { parseXml } from "./xml.ts";
import { readZipEntries, extractZipEntry } from "./zip.ts";
import { nfc, hasThai } from "./normalise.ts";

/**
 * DOCX → text — S3 step 3, the highest-value parser in the corpus.
 *
 * 22 of the 61 measured files are `.docx`, more than any other type, and every
 * one of them is parsed IN PROCESS. Never sent to a vendor: any path that
 * renders DOCX→PDF→OCR reintroduces exactly the glyph corruption the
 * in-process parser exists to escape, and pays for the privilege.
 *
 * A DOCX is a ZIP whose main part is `word/document.xml`, so this reuses the
 * archive reader built for S2 rather than carrying a second zip implementation.
 *
 * ------------------------------------------------------------------------
 * THE TWO THAI RULES THAT MAKE OR BREAK THIS FILE
 * ------------------------------------------------------------------------
 *
 * 1. **`<w:br/>` inside a run is a SPACE-LESS JOIN, not a paragraph break.**
 *
 *    Word emits `<w:br/>` for a soft line break — the place a line happened to
 *    wrap. Thai has no inter-word spaces, so a Thai word is regularly split
 *    across one. Inserting a space there invents a word boundary that
 *    `Intl.Segmenter` then faithfully honours, cutting one word into two
 *    fragments that match nothing and embed as noise.
 *
 *    English has the opposite need: joining across a break glues two words
 *    together. So the break is resolved by looking at the characters on either
 *    side of it, not by a global rule.
 *
 * 2. **Never the regex.** `/<w:t[^>]*>(.*?)<\/w:t>/` also matches `<w:tab/>`
 *    and inflated one measured extraction 6×. See `xml.ts` for why every
 *    tightened version of it has the same shape.
 */

export type DocxText = {
  text: string;
  /** Paragraph count, used for blank-template and fragment heuristics. */
  paragraphs: number;
  /** True when the document contains a table — XLSX-like content in a DOCX. */
  hasTables: boolean;
};

/**
 * Extract the readable text of a DOCX.
 *
 * @param blob the whole `.docx` file
 */
export async function extractDocx(blob: Blob): Promise<DocxText> {
  const entries = await readZipEntries(blob);
  const main = entries.find((e) => e.path === "word/document.xml");

  if (!main) {
    throw new Error(
      "This .docx has no word/document.xml. It is a zip, but not a Word document — " +
        "check whether it is really an .xlsx or a renamed archive.",
    );
  }

  const xml = await (await extractZipEntry(blob, main)).text();

  const out: string[] = [];
  let paragraphs = 0;
  let hasTables = false;

  /*
    Depth counters rather than a stack of names: the only thing that matters is
    whether we are currently inside a region whose text must be dropped.

      w:instrText   field CODES (MERGEFIELD, PAGEREF …) — instructions, not
                    content. They read like text and are not.
      w:del         tracked-change DELETIONS. The author removed this; treating
                    it as content puts retracted wording into a citable chunk.
      w:proofErr    spellcheck markers, no text of their own.
  */
  let skipDepth = 0;
  let inText = false;
  let preserveSpace = false;
  /** A `<w:br/>` seen but not yet resolved — needs the next character to decide. */
  let pendingBreak = false;

  const lastChar = () => {
    for (let i = out.length - 1; i >= 0; i--) {
      const s = out[i];
      if (s.length) return s[s.length - 1];
    }
    return "";
  };

  const resolveBreak = (next: string) => {
    if (!pendingBreak) return;
    pendingBreak = false;
    const prev = lastChar();
    if (!prev || !next) return;                 // nothing to join
    if (prev === "\n" || prev === "\t") return; // already separated
    // Rule 1: if EITHER side is Thai, join with nothing. A Thai word split
    // across a soft break must come back as one word.
    //
    // `hasThai` is imported rather than re-declared: one definition of what
    // "is Thai" means, shared with the segmenter that will consume this text.
    // Two copies of that character class would drift, and the drift would show
    // up as words that segment differently depending on which file saw them.
    if (hasThai(prev) || hasThai(next[0])) return;
    out.push(" ");
  };

  for (const ev of parseXml(xml)) {
    if (ev.type === "open") {
      switch (ev.name) {
        case "w:instrText":
        case "w:del":
        case "w:proofErr":
          if (!ev.selfClosing) skipDepth++;
          break;
        case "w:tbl":
          hasTables = true;
          break;
        case "w:t":
          if (!skipDepth) {
            inText = true;
            // xml:space="preserve" means the leading/trailing spaces are real.
            // Without honouring it, "ผู้รับจ้าง " + "ต้อง" loses the only
            // separator the segmenter had.
            preserveSpace = ev.attrs["xml:space"] === "preserve";
          }
          break;
        case "w:tab":
          if (!skipDepth) { resolveBreak("\t"); out.push("\t"); }
          break;
        case "w:br":
        case "w:cr":
          if (!skipDepth) pendingBreak = true;
          break;
        case "w:tc":
          // A cell boundary. Tab-separated so a row stays one line and the
          // table does not collapse into an unreadable blob.
          if (!skipDepth && out.length) { resolveBreak("\t"); out.push("\t"); }
          break;
        default:
          break;
      }
      continue;
    }

    if (ev.type === "close") {
      switch (ev.name) {
        case "w:instrText":
        case "w:del":
        case "w:proofErr":
          if (skipDepth) skipDepth--;
          break;
        case "w:t":
          inText = false;
          preserveSpace = false;
          break;
        case "w:p":
        case "w:tr":
          // The REAL semantic break. Unlike <w:br/>, this always separates.
          if (!skipDepth) {
            pendingBreak = false;
            paragraphs++;
            out.push("\n");
          }
          break;
        default:
          break;
      }
      continue;
    }

    // text
    if (!inText || skipDepth || !ev.value) continue;
    const value = preserveSpace ? ev.value : ev.value.replace(/^[\r\n]+|[\r\n]+$/g, "");
    if (!value) continue;
    resolveBreak(value);
    out.push(value);
  }

  /*
    NFC exactly once, here, at the boundary where the document becomes text.
    Never NFKC: U+0E33 has a compatibility decomposition, so NFKC would change
    the length and shift every offset derived from this string.

    Runs of blank lines collapse — Word writes an empty <w:p> for every blank
    line the author pressed enter on, and a chunk of newlines carries no
    meaning while consuming the character budget.
  */
  const text = nfc(out.join(""))
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return { text, paragraphs, hasTables };
}
