/**
 * What IS this file? — S3 step 1, the free half of `classifyDocument()`.
 *
 * ------------------------------------------------------------------------
 * WHY NOT THE EXTENSION
 * ------------------------------------------------------------------------
 *
 * Because it decides what gets parsed, and a wrong answer is expensive in both
 * directions. Routing a renamed scan to the DOCX parser produces an empty
 * extraction that looks like a blank document; routing a DOCX to the PDF path
 * sends it to a vendor and reintroduces exactly the glyph corruption the
 * in-process parser exists to avoid.
 *
 * Extensions in this corpus are not trustworthy. A `.docx` is a ZIP container,
 * so is `.xlsx` and `.pptx` — they are told apart by what is INSIDE the zip,
 * not by the four bytes at the front. And the browser's `File.type` comes from
 * the OS registry, which on a Thai Windows machine is whatever some installer
 * last claimed.
 *
 * So: read the magic bytes, and use the extension only to break ties the bytes
 * genuinely cannot.
 *
 * ------------------------------------------------------------------------
 * WHAT THIS DOES NOT DO
 * ------------------------------------------------------------------------
 *
 * Page counts, Thai corruption ratios, blank-template and fragment detection
 * all need the document PARSED, so they belong to the extractor, not here. This
 * is the part that is free and runs on the first 4 KB.
 */

/** Every kind the S3 free path knows how to route. */
export type FileKind =
  | "pdf"
  | "docx"
  | "xlsx"
  | "pptx"
  | "zip"        // a plain archive, already expanded client-side
  | "text"       // .md, .txt, code, anything UTF-8 and printable
  | "email"      // .eml / RFC 5322
  | "image"
  | "unknown";

export type Sniffed = {
  kind: FileKind;
  /** What the bytes said, before any extension tie-break. */
  byMagic: FileKind;
  /** What the filename claimed. */
  byExtension: FileKind;
  /** True when the two disagree — worth surfacing, never worth guessing past. */
  mismatch: boolean;
  /** Set when the file is too small to be what it claims. */
  note?: string;
};

/** How much of the file the sniffer needs. OOXML's `[Content_Types].xml` and
 *  the first local file header are always inside the first few kilobytes. */
export const SNIFF_BYTES = 4096;

const EXT_MAP: Record<string, FileKind> = {
  pdf: "pdf",
  docx: "docx", docm: "docx", dotx: "docx",
  xlsx: "xlsx", xlsm: "xlsx", xltx: "xlsx",
  pptx: "pptx", pptm: "pptx",
  zip: "zip",
  eml: "email", msg: "email",
  png: "image", jpg: "image", jpeg: "image", gif: "image", webp: "image", tif: "image", tiff: "image",
  md: "text", txt: "text", csv: "text", json: "text", xml: "text", html: "text", htm: "text",
  ts: "text", tsx: "text", js: "text", jsx: "text", mjs: "text", sql: "text",
  py: "text", java: "text", cs: "text", go: "text", rs: "text", sh: "text", yml: "text", yaml: "text",
};

export function extensionKind(filename: string): FileKind {
  const ext = filename.toLowerCase().split(".").pop() ?? "";
  return EXT_MAP[ext] ?? "unknown";
}

const startsWith = (b: Uint8Array, sig: number[], at = 0) =>
  sig.every((v, i) => b[at + i] === v);

/** ASCII substring search over the sniff window — used for OOXML part names. */
function includesAscii(bytes: Uint8Array, needle: string): boolean {
  const n = needle.length;
  outer: for (let i = 0; i + n <= bytes.length; i++) {
    for (let j = 0; j < n; j++) if (bytes[i + j] !== needle.charCodeAt(j)) continue outer;
    return true;
  }
  return false;
}

/**
 * Is this plausibly UTF-8 text rather than binary?
 *
 * A NUL byte in the first block is the strongest single signal of binary —
 * no valid UTF-8 text file in this corpus contains one. Beyond that, a high
 * proportion of C0 control characters (excluding tab, newline, carriage return)
 * means binary too.
 *
 * Deliberately NOT "does it decode as UTF-8": Thai CP874 text decodes as
 * *something* under most single-byte codecs, and a strict UTF-8 check would
 * reject a legitimately CP874-encoded `.txt` that we can still read.
 */
function looksLikeText(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return false;
  let control = 0;
  for (const b of bytes) {
    if (b === 0x00) return false;
    if (b < 0x20 && b !== 0x09 && b !== 0x0a && b !== 0x0d) control++;
  }
  return control / bytes.length < 0.05;
}

/**
 * Identify a file from its leading bytes.
 *
 * @param head  the first `SNIFF_BYTES` of the file — no more is read, so this
 *              is cheap enough to run on every upload
 */
export function sniffMagic(head: Uint8Array): FileKind {
  // %PDF-
  if (startsWith(head, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "pdf";

  // PK\x03\x04 — a ZIP, which is also every OOXML format. Tell them apart by
  // the part names, which appear in the first local file headers.
  if (startsWith(head, [0x50, 0x4b, 0x03, 0x04])) {
    if (includesAscii(head, "word/")) return "docx";
    if (includesAscii(head, "xl/")) return "xlsx";
    if (includesAscii(head, "ppt/")) return "pptx";
    return "zip";
  }

  if (startsWith(head, [0x89, 0x50, 0x4e, 0x47])) return "image";            // PNG
  if (startsWith(head, [0xff, 0xd8, 0xff])) return "image";                  // JPEG
  if (startsWith(head, [0x47, 0x49, 0x46, 0x38])) return "image";            // GIF8
  if (startsWith(head, [0x49, 0x49, 0x2a, 0x00]) ||
      startsWith(head, [0x4d, 0x4d, 0x00, 0x2a])) return "image";            // TIFF
  if (startsWith(head, [0x52, 0x49, 0x46, 0x46]) &&
      startsWith(head, [0x57, 0x45, 0x42, 0x50], 8)) return "image";         // RIFF….WEBP

  // Legacy Office (.doc/.xls/.ppt) — OLE2 compound file. Recognised so it can
  // be REFUSED clearly rather than parsed as a zip and silently yielding
  // nothing. Zero such files exist in the measured corpus.
  if (startsWith(head, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) return "unknown";

  if (looksLikeText(head)) {
    // RFC 5322 opens with headers. Checking a few common ones beats parsing.
    const first = new TextDecoder("utf-8", { fatal: false }).decode(head.subarray(0, 512));
    if (/^(From|Received|Message-ID|Date|Subject|Return-Path|MIME-Version):/im.test(first)) {
      return "email";
    }
    return "text";
  }

  return "unknown";
}

/**
 * Full sniff: bytes first, extension as a tie-break, disagreement reported.
 *
 * The `mismatch` flag is not an error and must not be treated as one. A `.dat`
 * holding a PDF is still a PDF and should be parsed as one — the bytes win.
 * What the flag buys is a note on the document, so that when an extraction
 * later looks wrong there is a recorded reason to look at first.
 */
export function sniff(head: Uint8Array, filename: string, declaredSize?: number): Sniffed {
  const byMagic = sniffMagic(head);
  const byExtension = extensionKind(filename);

  /*
    THE BYTES WIN, with one exception: a zip that carries no OOXML part name
    but is named .docx/.xlsx/.pptx. That happens when the sniff window ends
    before the relevant local header — a large `[Content_Types].xml` can push
    `word/` past 4 KB. Trusting the extension there is strictly better than
    routing a real DOCX to the archive expander.
  */
  let kind = byMagic;
  if (byMagic === "zip" && (byExtension === "docx" || byExtension === "xlsx" || byExtension === "pptx")) {
    kind = byExtension;
  }
  if (byMagic === "unknown" && byExtension !== "unknown") {
    kind = byExtension;
  }

  let note: string | undefined;
  if (declaredSize === 0) {
    note = "The file is empty (0 bytes). Nothing can be extracted from it.";
  } else if (byMagic === "unknown" && byExtension === "unknown") {
    note = "Neither the leading bytes nor the extension identify this file.";
  } else if (byMagic !== "unknown" && byExtension !== "unknown" && byMagic !== byExtension && kind === byMagic) {
    note = `The bytes say ${byMagic} but the name says ${byExtension}. The bytes were used.`;
  }

  return {
    kind,
    byMagic,
    byExtension,
    mismatch: byMagic !== "unknown" && byExtension !== "unknown" && byMagic !== byExtension,
    note,
  };
}
