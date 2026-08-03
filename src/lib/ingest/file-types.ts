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
 * NOTHING IS ON HOLD as of 2026-08-02. Three types were — scanned PDF pages,
 * images containing text, and images without — held because they are the only
 * types that reach a paid vendor and the vendor choice was unsettled. It is
 * settled: step 7 and step 10b both run Claude through OpenRouter, and all 92
 * scan-only pages plus 117 captions in this corpus have been paid for and
 * stored. The table went on saying "pending a decision" after the decision was
 * made and the money was spent, which is the failure mode this file exists to
 * prevent, pointed the other way.
 *
 * WHAT REPLACED THE HOLD IS NOT NOTHING, AND `caveat` IS WHERE IT IS STATED.
 * Those three routes produce text carrying no coordinates, so their chunks are
 * stored `citable = false`: retrievable, never quotable. Smaller than a hold,
 * and for captions permanent — a caption is an inference and no vendor choice
 * will ever make it something the document said.
 *
 * Do not delete a caveat when a hold lifts. The honest-corpus argument applies
 * to QUOTABILITY exactly as it applied to coverage: a corpus that indexed 470
 * pages and presented itself as complete is the failure this product exists to
 * prevent, and so is one that quotes a paraphrase back at a client.
 *
 * Held did not mean unimplemented, and ready does not mean unqualified. A file
 * on either footing uploads, gets classified, gets a row, and appears in the
 * document list. What differs is where it stops and what it may be used for.
 */

import { NOT_READY_NOTE, type Readiness } from "@/lib/ai/catalogue";

export { NOT_READY_NOTE };

/** How the content is read out of the file. */
export type ExtractionRoute =
  | "none" // typed directly by a human; nothing to extract
  | "in_process" // parsed by our own code, no vendor, no cost
  | "ocr" // a scanned page: a vision model today, Azure DI when configured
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
  /**
   * A standing limitation on a type that is READY — as distinct from
   * `holdReason`, which explains why one is not.
   *
   * These are not interchangeable and the difference is the point. A hold says
   * "this has not run". A caveat says "this ran, it cost money, and here is what
   * you may not do with the result". Collapsing the second into the first is how
   * a lifted hold quietly takes a real limitation with it.
   */
  caveat?: string;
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

  /*
    --- paid routes ---------------------------------------------------------

    These were "on hold". They are not: both now run and both have been billed.
    What each still carries is a limit on what its output may be USED for, which
    is `caveat`, not `holdReason`.
  */
  {
    id: "pdf_scanned",
    label: "Scanned PDF pages",
    extensions: [".pdf"],
    route: "ocr",
    anchorKind: "pdf_ocr",
    costNote:
      "Measured: 81 scan-only pages of 551. All 92 scan pages in this corpus were transcribed for $0.2585 through OpenRouter (Haiku 4.5). Azure Document Intelligence would be about $10 per 1,000 pages — roughly $0.78 a project after dedupe.",
    readiness: "ready",
    /*
      Phrased against the ROUTE, not against a particular model, because step 7
      is now a choice. Selecting Azure changes this sentence from true to false,
      and the admin table resolves the live selection rather than reprinting
      this string blindly — see `admin/page.tsx`.
    */
    caveat:
      "A vision model returns text without coordinates, so these chunks are stored citable = false: searchable, may inform an answer, may never be quoted. Selecting Azure Document Intelligence on step 7 is what makes a scanned page quotable and lets a citation highlight the exact spot on the page.",
  },
  {
    id: "image_with_text",
    label: "Image containing text",
    extensions: [".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp", ".webp"],
    route: "ocr",
    anchorKind: "image",
    costNote: "Same route and price as a scanned page.",
    readiness: "ready",
    caveat:
      "Same limit as a scanned page, and for the same reason. Worth knowing: the real corpus contains zero standalone image files — images arrive embedded inside documents, which is the captioning route below rather than this one.",
  },
  {
    id: "image_no_text",
    label: "Image without text",
    extensions: [".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp", ".webp"],
    route: "vision",
    anchorKind: "image",
    costNote:
      "Measured: $0.1807 for the 117 captions this corpus produced, after the free filter cascade cut 215 embedded images to 126. Roughly $0.003 an image.",
    readiness: "ready",
    /*
      PERMANENT, unlike the one above. No vendor decision reaches this: it is
      not a limitation of the transcription, it is what a caption IS.
    */
    caveat:
      "A caption is an INFERENCE, not text the document contained, so these chunks are stored citable = false permanently. No vendor choice changes that — quoting a caption would attribute the model's own sentence to your client's contract.",
  },
] as const;

export const FILE_TYPES_BY_ID: ReadonlyMap<string, FileTypeSpec> = new Map(
  FILE_TYPES.map((t) => [t.id, t]),
);

/**
 * Extensions we will accept at the upload control.
 *
 * Every type is included, and that was the point back when three of them were
 * held: a user should be able to upload a scanned contract and watch it sit in
 * `awaiting_decision`, rather than be told the file is invalid and conclude the
 * product cannot read contracts at all. The three are no longer held, so this
 * list is now simply the full set — but the reasoning is kept because it is what
 * decides the answer if a type is ever held again.
 */
export const ACCEPTED_EXTENSIONS: readonly string[] = Array.from(
  new Set(FILE_TYPES.flatMap((t) => t.extensions)),
).sort();

/**
 * Extension alone cannot distinguish `pdf_text` from `pdf_scanned`, nor an
 * image with text from one without. Only `classifyDocument()` can, by looking
 * at the bytes — which is exactly why classification runs before any paid call.
 *
 * This returns every type an extension *could* be, so the upload UI can say
 * "this may contain scanned pages, which are transcribed but not quotable"
 * without pretending to know more than it does.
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

/**
 * Types that run, cost money, and carry a standing limit on the result.
 *
 * KEPT SEPARATE FROM `HELD_TYPES` DELIBERATELY. `HELD_TYPES` is empty today and
 * the temptation was to leave the admin section rendering off an empty array and
 * call the job done — which would have removed the paid routes from the screen
 * entirely at the moment they started spending. The screen must still say what
 * they are and what their output may not be used for.
 */
export const CAVEAT_TYPES: readonly FileTypeSpec[] = FILE_TYPES.filter((t) => t.caveat);
