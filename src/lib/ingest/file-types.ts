/**
 * The file-type catalogue — what Karant accepts, how each type is read, what it
 * costs, and which types are on hold.
 *
 * Same rule as `src/lib/ai/catalogue.ts`: this is the single source of truth.
 * A MIME type, an extension, or a routing decision that appears anywhere else
 * is a bug.
 *
 * READINESS IS PART OF THE MODEL, NOT A FEATURE FLAG BOLTED ON TOP.
 *
 * Three types are held pending a decision: scanned PDF pages, images that
 * contain text, and images that do not. They are held because they are the only
 * types that reach a paid vendor, and the vendor choice is not settled.
 *
 * Held does not mean unimplemented. A held file still uploads, still gets
 * classified, still gets a row, and still shows in the document list — it stops
 * at the point of spend and says so. That distinction matters: a corpus with 81
 * pages sitting in `awaiting_decision` is honest. A corpus that silently
 * indexed 470 pages and pretended to be complete is the failure this product
 * exists to prevent.
 */

import { NOT_READY_NOTE, type Readiness } from "@/lib/ai/catalogue";

export { NOT_READY_NOTE };

/** How the content is read out of the file. */
export type ExtractionRoute =
  | "none" // typed directly by a human; nothing to extract
  | "in_process" // parsed by our own code, no vendor, no cost
  | "ocr" // needs Azure Document Intelligence
  | "vision" // needs a vision model to caption
  | "archive"; // expanded, then each entry re-enters this table

export interface FileTypeSpec {
  id: string;
  label: string;
  /** Lower-case, dot-prefixed. Empty for types identified by content, not name. */
  extensions: readonly string[];
  route: ExtractionRoute;
  /** The anchor kind a citation from this type carries. Must exist in the
   *  chunks.anchor_kind CHECK constraint in 0001_init.sql. */
  anchorKind: string;
  costNote: string;
  readiness: Readiness;
  holdReason?: string;
}

export const FILE_TYPES: readonly FileTypeSpec[] = [
  {
    id: "manual_note",
    label: "Typed note",
    extensions: [],
    route: "none",
    anchorKind: "manual",
    costNote: "Free. No extraction, no OCR, and the author is the provenance.",
    readiness: "ready",
  },
  {
    id: "markdown",
    label: "Markdown / plain text",
    extensions: [".md", ".markdown", ".txt"],
    route: "in_process",
    anchorKind: "plain",
    costNote: "Free.",
    readiness: "ready",
  },
  {
    id: "html",
    label: "HTML",
    extensions: [".html", ".htm"],
    route: "in_process",
    anchorKind: "plain",
    costNote: "Free. Sanitised, heading tree preserved.",
    readiness: "ready",
  },
  {
    id: "docx",
    label: "Word document",
    extensions: [".docx"],
    route: "in_process",
    anchorKind: "ooxml_docx",
    costNote: "Free. Parsed in process — never sent to a vendor, because any DOCX to PDF to OCR path reintroduces the Thai glyph corruption we are avoiding.",
    readiness: "ready",
  },
  {
    id: "xlsx",
    label: "Spreadsheet",
    extensions: [".xlsx", ".xlsm", ".csv"],
    route: "in_process",
    anchorKind: "xlsx",
    costNote: "Free. Merge-aware: one logical record can span a merged block, so the anchor is a resolved range, never a single cell.",
    readiness: "ready",
  },
  {
    id: "pptx",
    label: "Slide deck",
    extensions: [".pptx"],
    route: "in_process",
    anchorKind: "ooxml_pptx",
    costNote: "Free. One chunk per slide plus speaker notes.",
    readiness: "ready",
  },
  {
    id: "code",
    label: "Source code",
    extensions: [".ts", ".tsx", ".js", ".jsx", ".py", ".php", ".sql", ".java", ".cs", ".go", ".rb", ".sh", ".yml", ".yaml", ".json"],
    route: "in_process",
    anchorKind: "plain",
    costNote: "Free. Chunked on function boundaries.",
    readiness: "ready",
  },
  {
    id: "email",
    label: "Email",
    extensions: [".eml", ".msg"],
    route: "in_process",
    anchorKind: "plain",
    costNote: "Free. Header, body and attachments separated.",
    readiness: "ready",
  },
  {
    id: "pdf_text",
    label: "PDF with a text layer",
    extensions: [".pdf"],
    route: "in_process",
    anchorKind: "pdf_text",
    costNote: "Free — and it already carries exact character coordinates. Measured: 470 of 551 pages.",
    readiness: "ready",
  },
  {
    id: "archive",
    label: "Archive",
    extensions: [".zip", ".tar", ".gz", ".7z"],
    route: "archive",
    anchorKind: "plain",
    costNote: "Cost depends on the contents. Entries are hashed individually, so a duplicate tree beside an archive is skipped rather than ingested twice.",
    readiness: "ready",
  },

  // --- on hold -----------------------------------------------------------
  {
    id: "pdf_scanned",
    label: "Scanned PDF pages",
    extensions: [".pdf"],
    route: "ocr",
    anchorKind: "pdf_ocr",
    costNote: "About $10 per 1,000 pages. Measured at 81 scan-only pages of 551 — roughly $0.78 per project after dedupe.",
    readiness: "not_ready",
    holdReason:
      "Pending a decision on the OCR vendor. Scanned pages are detected and recorded, and wait rather than being sent anywhere.",
  },
  {
    id: "image_with_text",
    label: "Image containing text",
    extensions: [".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp", ".webp"],
    route: "ocr",
    anchorKind: "image",
    costNote: "Same OCR path and price as a scanned page.",
    readiness: "not_ready",
    holdReason:
      "Held with scanned PDF — same vendor decision. Note the real corpus contains zero standalone image files; images arrive embedded inside documents.",
  },
  {
    id: "image_no_text",
    label: "Image without text",
    extensions: [".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp", ".webp"],
    route: "vision",
    anchorKind: "image",
    costNote: "Roughly $0.003 per image after the free filter cascade removes about 78% of them.",
    readiness: "not_ready",
    holdReason:
      "Held with the OCR decision. A caption is an inference, so chunks from this route are stored with citable = false and can never be quoted verbatim.",
  },
] as const;

export const FILE_TYPES_BY_ID: ReadonlyMap<string, FileTypeSpec> = new Map(
  FILE_TYPES.map((t) => [t.id, t]),
);

/**
 * Extensions we will accept at the upload control. Held types are INCLUDED on
 * purpose — a user should be able to upload a scanned contract today and see it
 * sitting in `awaiting_decision`, rather than be told the file is invalid and
 * conclude the product cannot read contracts at all.
 */
export const ACCEPTED_EXTENSIONS: readonly string[] = Array.from(
  new Set(FILE_TYPES.flatMap((t) => t.extensions)),
).sort();

/**
 * Extension alone cannot distinguish `pdf_text` from `pdf_scanned`, nor an
 * image with text from one without. Only `classifyDocument()` can, by looking
 * at the bytes — which is exactly why classification runs before any paid call.
 *
 * This returns every type an extension *could* be, so the upload UI can warn
 * "this may contain scanned pages, which are on hold" without pretending to
 * know more than it does.
 */
export function candidateTypesForExtension(ext: string): FileTypeSpec[] {
  const e = ext.toLowerCase();
  return FILE_TYPES.filter((t) => t.extensions.includes(e));
}

export function isExtensionAccepted(ext: string): boolean {
  return candidateTypesForExtension(ext).length > 0;
}

/** True when every type this extension could resolve to is on hold. */
export function extensionIsFullyHeld(ext: string): boolean {
  const candidates = candidateTypesForExtension(ext);
  return candidates.length > 0 && candidates.every((t) => t.readiness === "not_ready");
}

export const HELD_TYPES: readonly FileTypeSpec[] = FILE_TYPES.filter(
  (t) => t.readiness === "not_ready",
);
