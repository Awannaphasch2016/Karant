import { sniff, SNIFF_BYTES, type FileKind } from "./sniff.ts";
import { extractDocx } from "./docx.ts";
import { extractXlsx } from "./xlsx.ts";
import { recordsFromWorkbook } from "./xlsx-records.ts";
import { testCasesFromWorkbook, type TestCaseRow } from "./typed/test-cases.ts";
import { risksFromWorkbook, type RiskRow } from "./typed/risks.ts";
import { correctionsFromWorkbook, type CorrectionRow } from "./typed/corrections.ts";
import { defectsFromWorkbook, type DefectRow } from "./typed/defects.ts";
import { chunkText } from "./chunk.ts";
import { nfc, hasThai, prepareChunkText, codepointLength } from "./normalise.ts";

/**
 * One document in, chunks out — the free extraction path, S3 steps 2–5.
 *
 * Deliberately pure: it takes a Blob and gives back rows. It opens no
 * connection, reads no environment, and knows nothing about R2 or Postgres, so
 * every branch here is reachable from `npm run ingest-checks` without a
 * database.
 *
 * ------------------------------------------------------------------------
 * WHAT IS FREE AND WHAT IS NOT
 * ------------------------------------------------------------------------
 *
 * Everything in this file costs nothing but CPU. DOCX and XLSX are parsed in
 * process and NEVER sent to a vendor — any path that renders DOCX→PDF→OCR
 * reintroduces exactly the glyph corruption in-process parsing exists to
 * escape, and pays for the privilege.
 *
 * Text-layer PDF is free too (470 of 551 measured pages carry one): the `pdf`
 * case below chunks pages that carry a text layer and skips the rest — skipped
 * pages are not extracted badly and not billed; S4 routes them to a vendor
 * behind the cost gate. (This paragraph once said PDF was not handled here
 * yet; that stopped being true when the page-level extractor landed.)
 */

/**
 * A value that survives `JSON.stringify` unchanged.
 *
 * Declared here rather than imported from `database.types.ts` so this module
 * stays pure and runnable by plain `node` — but it is deliberately the same
 * shape, because an anchor goes into a `jsonb` column.
 *
 * Stricter than `Record<string, unknown>` on purpose: `unknown` accepts a
 * `Date` or an `undefined`, and both serialise into something the citation
 * viewer cannot resolve — a Date silently becomes a string, an undefined key
 * silently disappears. An anchor that loses its `cell_range` is a citation
 * that resolves to nothing.
 */
export type JsonValue = string | number | boolean | null | JsonValue[] | { [k: string]: JsonValue };

/** Matches `chunks.anchor_kind`'s check constraint in 0001. */
export type AnchorKind = "pdf_text" | "pdf_ocr" | "ooxml_docx" | "ooxml_pptx" | "xlsx" | "image" | "plain" | "manual";

/** Exactly the shape `write_document_chunks()` expects. */
export type ChunkRow = {
  ordinal: number;
  text: string;
  text_seg: string;
  lang: string;
  anchor_kind: AnchorKind;
  anchor: Record<string, JsonValue>;
  page_index: number | null;
  /** Array.from(text).length. The database asserts this against char_length(). */
  char_length: number;
  citable: boolean;
  quality_flag: string | null;
};

export type ExtractionResult = {
  kind: FileKind;
  chunks: ChunkRow[];
  /** Set when the document yielded no usable text and why. */
  note?: string;
  pageCount?: number | null;
  hasTextLayer?: boolean | null;
  /**
   * Typed rows found alongside the chunks — S4's typed-table extraction.
   *
   * Produced HERE rather than by a second pass, because the alternative is
   * parsing a 4 MB workbook twice for one file. Empty for every kind that has
   * no typed extractor, which is all of them but `xlsx` today.
   *
   * These do NOT come from the chunks. Chunks overlap by 150 characters, so
   * counting rows out of them duplicates records — measured, 1,688 entries for
   * 71 references. Typed rows come from the grid.
   */
  typed?: {
    testCases: TestCaseRow[];
    risks: RiskRow[];
    corrections: CorrectionRow[];
    defects: DefectRow[];
  };
};

export class UnsupportedFile extends Error {}

/**
 * Language tag per CHUNK, never per document — a Thai TOR quotes English
 * standard names, and `chunks.lang` is per row for exactly that reason.
 *
 * `hasThai` is imported rather than re-declared. Two copies of "what counts as
 * Thai" would drift, and the drift would show as text that segments one way in
 * the extractor and another in the query path — which is silent.
 */
const langOf = (s: string) => (hasThai(s) ? "th" : "en");

function toChunkRows(
  text: string,
  anchorKind: AnchorKind,
  anchorFor: (ordinal: number, startChar: number, endChar: number) => Record<string, JsonValue>,
): ChunkRow[] {
  return chunkText(text).map((c) => {
    const prepared = prepareChunkText(c.text);
    return {
      ordinal: c.ordinal,
      text: prepared.text,
      text_seg: prepared.textSeg,
      lang: langOf(prepared.text),
      anchor_kind: anchorKind,
      anchor: anchorFor(c.ordinal, c.startChar, c.endChar),
      page_index: null,
      char_length: prepared.charLength,
      citable: true,
      quality_flag: "clean",
    };
  });
}

/**
 * Extract and chunk one file.
 *
 * @param blob     the object exactly as stored
 * @param filename used only to break sniffing ties; the bytes decide
 */
export async function extractDocument(blob: Blob, filename: string): Promise<ExtractionResult> {
  const head = new Uint8Array(await blob.slice(0, SNIFF_BYTES).arrayBuffer());
  const s = sniff(head, filename, blob.size);

  switch (s.kind) {
    case "docx": {
      const { text, paragraphs, hasTables } = await extractDocx(blob);
      if (!text.trim()) {
        return { kind: s.kind, chunks: [], note: "The document contains no text." };
      }
      return {
        kind: s.kind,
        hasTextLayer: true,
        chunks: toChunkRows(text, "ooxml_docx", (ordinal, startChar, endChar) => ({
          kind: "ooxml_docx",
          char_start: startChar,
          char_end: endChar,
          ordinal,
          paragraphs,
          has_tables: hasTables,
        })),
      };
    }

    case "xlsx": {
      const sheets = await extractXlsx(blob);
      const records = recordsFromWorkbook(sheets);
      if (!records.length) {
        return { kind: s.kind, chunks: [], note: "The workbook contains no table with a header row." };
      }

      /*
        ONE RECORD IS ONE CHUNK. Not run through the character chunker, because
        a record is already the unit a citation must resolve to — PHASE-1 §8:
        "a resolved table fragment, not a cell reference". Splitting a record
        on 900 characters would put the requirement id in one chunk and its
        test result in another, and neither would cite usefully.

        A record longer than the hard maximum is the exception and IS chunked,
        with its anchor repeated, because an un-chunked 6,000-character record
        would dominate any retrieval it appeared in.
      */
      const rows: ChunkRow[] = [];
      for (const rec of records) {
        const anchor = {
          kind: "xlsx",
          sheet_name: rec.sheetName,
          sheet_id: rec.sheetId,
          anchor_cell: rec.anchorCell,
          cell_range: rec.cellRange,
          header_path: rec.headerPath,
          record_label: rec.recordLabel,
        };
        const prepared = prepareChunkText(rec.text);
        if (prepared.charLength <= 1600) {
          rows.push({
            ordinal: rows.length + 1,
            text: prepared.text,
            text_seg: prepared.textSeg,
            lang: langOf(prepared.text),
            anchor_kind: "xlsx",
            anchor,
            page_index: null,
            char_length: prepared.charLength,
            citable: true,
            quality_flag: "clean",
          });
        } else {
          for (const part of chunkText(prepared.text)) {
            const p = prepareChunkText(part.text);
            rows.push({
              ordinal: rows.length + 1,
              text: p.text,
              text_seg: p.textSeg,
              lang: langOf(p.text),
              anchor_kind: "xlsx",
              anchor: { ...anchor, part: part.ordinal },
              page_index: null,
              char_length: p.charLength,
              citable: true,
              quality_flag: "clean",
            });
          }
        }
      }
      /*
        Typed rows come from the SAME parse. `sheets` is already in hand; a
        second `extractXlsx` would re-unzip and re-parse a workbook that can run
        to several megabytes, for a file the drain is already holding.
      */
      return {
        kind: s.kind,
        hasTextLayer: true,
        chunks: rows,
        typed: {
          testCases: testCasesFromWorkbook(sheets),
          risks: risksFromWorkbook(sheets),
          corrections: correctionsFromWorkbook(sheets),
          defects: defectsFromWorkbook(sheets).defects,
        },
      };
    }

    case "text":
    case "email": {
      const raw = nfc(await blob.text());
      if (!raw.trim()) {
        return { kind: s.kind, chunks: [], note: "The file is empty." };
      }
      // A stored offset must address the SAME string the text came from, so the
      // length is taken after NFC, not before.
      const total = codepointLength(raw);
      return {
        kind: s.kind,
        hasTextLayer: true,
        chunks: toChunkRows(raw, "plain", (ordinal, startChar, endChar) => ({
          kind: "plain",
          char_start: startChar,
          char_end: endChar,
          char_total: total,
          ordinal,
        })),
      };
    }

    case "pdf": {
      const { extractPdf, runLooksCorrupt } = await import("./pdf.ts");
      const pdf = await extractPdf(new Uint8Array(await blob.arrayBuffer()));

      /*
        PER PAGE, not per file. PHASE-1 §7 step 6: the two SOWs are wholly
        scan-only, but the delivery doc, cost sheet, project plan and operation
        guide each hide only 1–3 scan-only pages inside an otherwise
        text-bearing file. Gating on the FILE would send ~470 pages that already
        carry exact coordinates to a vendor — the difference between a measured
        $5.51 and a measured $0.78 per project.

        Pages below the threshold are simply not chunked here. They are not
        extracted badly and they are not billed; S4 routes them to Azure DI.
      */
      const rows: ChunkRow[] = [];

      for (const page of pdf.pages) {
        if (!page.hasTextLayer) continue;

        for (const c of chunkText(page.text)) {
          const prepared = prepareChunkText(c.text);

          /*
            Corruption is decided per RUN and applied to whichever chunk the run
            lands in — one PDF embeds up to eight subset fonts with different
            broken CMaps, so clean Thai and garbage sit side by side on one page.

            A corrupt chunk stays RETRIEVABLE and becomes NOT CITABLE: it may
            inform an answer, it may never be quoted. That is the only safe
            direction — quoting mojibake in front of a client is the failure
            this whole detection exists to prevent.
          */
          const overlapping = page.runs.filter(
            (r) => r.charStart < c.endChar && r.charEnd > c.startChar,
          );
          /*
            ALSO JUDGED ON THE RUNS JOINED, not only run by run.

            Mark substitution is a three-character pattern — Thai, intruder,
            Thai — and pdf.js splits a text layer wherever the font, size or
            position changes, which in these files is often mid-word. `หน*า`
            can arrive as `หน`, `*`, `า`, and no single run then contains the
            pattern while their concatenation plainly does.

            Joined from the RAW run text, deliberately, not from
            `prepared.text`: `prepareChunkText` folds Thai numerals to ASCII,
            and `ปี๒นี้` folded to `ปี2นี้` matches a rule that is supposed to
            mean "a Latin digit where a Thai mark belongs".
          */
          const joined = overlapping.map((r) => r.text).join("");
          const corrupt = overlapping.some((r) => r.corrupt) || runLooksCorrupt(joined);

          // The tightest box enclosing the runs this chunk covers, for the
          // viewer's highlight. Empty when the runs carried no geometry.
          const boxed = overlapping.filter((r) => r.width > 0 || r.height > 0);
          const bbox = boxed.length
            ? {
                x: Math.min(...boxed.map((r) => r.x)),
                y: Math.min(...boxed.map((r) => r.y)),
                x2: Math.max(...boxed.map((r) => r.x + r.width)),
                y2: Math.max(...boxed.map((r) => r.y + r.height)),
              }
            : null;

          rows.push({
            ordinal: rows.length + 1,
            text: prepared.text,
            text_seg: prepared.textSeg,
            lang: langOf(prepared.text),
            anchor_kind: "pdf_text",
            anchor: {
              kind: "pdf_text",
              page_index: page.pageIndex,
              char_start: c.startChar,
              char_end: c.endChar,
              page_width_pt: page.widthPt,
              page_height_pt: page.heightPt,
              bbox,
            },
            page_index: page.pageIndex,
            char_length: prepared.charLength,
            citable: !corrupt,
            quality_flag: corrupt ? "glyph_corrupt" : "clean",
          });
        }
      }

      if (!rows.length) {
        return {
          kind: s.kind,
          chunks: [],
          pageCount: pdf.pageCount,
          hasTextLayer: false,
          note:
            `None of the ${pdf.pageCount} page(s) carry a text layer of at least 40 characters. ` +
            "This is a scanned document — it needs OCR, which is metered and lands in S4. " +
            "Nothing was billed.",
        };
      }

      return {
        kind: s.kind,
        chunks: rows,
        pageCount: pdf.pageCount,
        // A document-level boolean over a per-page reality. `documents` has one
        // column; the per-page truth lives in each chunk's `page_index`, and the
        // note below records the split so S4 knows how much is left.
        hasTextLayer: true,
        note:
          pdf.pagesWithoutText > 0
            ? `${pdf.pagesWithText} of ${pdf.pageCount} pages carried a text layer; ` +
              `${pdf.pagesWithoutText} did not and await OCR in S4.`
            : undefined,
      };
    }

    case "pptx":
      throw new UnsupportedFile(
        "PPTX extraction is not built. Zero .pptx files exist in the measured corpus, " +
          "so SPRINTS.md names it the first thing to cut if S3 runs late.",
      );

    case "image":
      throw new UnsupportedFile(
        "Images need vision captioning, which is S4 and metered. This file was not billed for.",
      );

    case "zip":
      throw new UnsupportedFile(
        "Archives are expanded in the browser at upload; this one was stored whole and cannot be read here.",
      );

    default:
      throw new UnsupportedFile(
        s.note ?? `Nothing in this file identifies its format (${s.byMagic}/${s.byExtension}).`,
      );
  }
}
