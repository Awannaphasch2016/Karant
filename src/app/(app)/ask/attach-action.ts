"use server";

import { extractDocx } from "@/lib/ingest/docx";
import { extractXlsx } from "@/lib/ingest/xlsx";
import { extractPdf } from "@/lib/ingest/pdf";
import { nfc } from "@/lib/ingest/normalise";

/**
 * Read a file the reader attached to a question.
 *
 * ---------------------------------------------------------------------------
 * AN ATTACHMENT IS REFERENCE MATERIAL. IT IS NOT PART OF THE CORPUS.
 * ---------------------------------------------------------------------------
 *
 * This is the distinction the whole feature turns on, and getting it wrong would
 * quietly undo the product's central promise.
 *
 * A document in a project has been through ingest: normalised once, chunked on
 * characters, embedded, classified, scanned for another client's material and
 * for secrets, and — most importantly — placed under a row-level security policy
 * that decides who may read it. **None of that is true of a file dragged into a
 * chat box.** It is one person's copy, unreviewed, visible to nobody else, and
 * gone when the tab closes.
 *
 * So attachments:
 *
 *   - inform an answer, and may be quoted, because a reader who supplies a
 *     document is entitled to have it read
 *   - are labelled as attached everywhere they appear, and carry no link to the
 *     document viewer, because there is no indexed document to open
 *   - do NOT satisfy the coverage gate. If the gate refuses because a contract
 *     was never uploaded, attaching a contract to one question does not make it
 *     uploaded — the next person to ask still cannot see it. The refusal names
 *     the file and says to upload it, which is the outcome that helps everyone
 *   - are never written to `documents`, `chunks`, or storage. Nothing here
 *     persists
 *
 * ---------------------------------------------------------------------------
 * WHY THE TEXT IS EXTRACTED SERVER-SIDE
 * ---------------------------------------------------------------------------
 *
 * The same extractors the ingest worker uses, so a `.docx` attached here reads
 * exactly as it would if uploaded — including the `<w:br/>` join and the
 * `<w:tab/>` trap that inflated one measured extraction six-fold. Re-deriving
 * that in the browser would give two different readings of one file.
 */

/** Kept small on purpose: this rides inside a question, not an ingest pipeline. */
const MAX_BYTES = 8 * 1024 * 1024;
/** Roughly the character budget one question can spare for supplied context. */
const MAX_CHARS = 40_000;

export type Attachment = {
  name: string;
  text: string;
  /** Characters kept. Below `chars` when the file was longer than the budget. */
  kept: number;
  chars: number;
  truncated: boolean;
};

export type AttachResult =
  | { ok: true; attachment: Attachment }
  | { ok: false; message: string };

export async function readAttachment(form: FormData): Promise<AttachResult> {
  const file = form.get("file");
  if (!(file instanceof File)) return { ok: false, message: "No file was received." };
  if (file.size > MAX_BYTES) {
    return {
      ok: false,
      message: `${file.name} is ${(file.size / 1024 / 1024).toFixed(1)} MB. Attachments are capped at 8 MB — upload it to the project instead, where there is no limit.`,
    };
  }

  const name = file.name;
  const lower = name.toLowerCase();

  try {
    let text = "";

    if (lower.endsWith(".docx")) {
      const doc = await extractDocx(file);
      text = doc.text;
    } else if (lower.endsWith(".xlsx")) {
      const sheets = await extractXlsx(file);
      /*
        Sheet name before its rows. A cell value with no idea which sheet it came
        from is unquotable in practice — the reader cannot find it again.
      */
      text = sheets
        .map((s) => {
          const lines: string[] = [];
          for (let row = 1; row <= s.maxRow; row++) {
            const cells = s.grid.get(row);
            if (!cells) continue;
            const line: string[] = [];
            for (let col = 1; col <= s.maxCol; col++) line.push(cells.get(col) ?? "");
            /* Trailing empties carry no information and cost tokens. */
            while (line.length && line[line.length - 1] === "") line.pop();
            if (line.length) lines.push(line.join("\t"));
          }
          return `# ${s.name}\n${lines.join("\n")}`;
        })
        .join("\n\n");
    } else if (lower.endsWith(".pdf")) {
      const pdf = await extractPdf(new Uint8Array(await file.arrayBuffer()));
      text = pdf.pages.map((p) => p.text).join("\n\n");
      if (!text.trim()) {
        return {
          ok: false,
          message: `${name} has no text layer — it is a scan. Reading it needs OCR, which costs money and is metered, so it has to be uploaded to the project rather than attached to a question.`,
        };
      }
    } else if (
      lower.endsWith(".txt") || lower.endsWith(".md") || lower.endsWith(".csv") ||
      lower.endsWith(".json") || lower.endsWith(".html") || lower.endsWith(".log")
    ) {
      text = await file.text();
    } else {
      return {
        ok: false,
        message: `${name} is a type this cannot read here. Attach .docx, .xlsx, a text-layer .pdf, or a plain text file — or upload it to the project, where more formats are handled.`,
      };
    }

    /*
      NFC exactly once, matching ingest. NFKC is forbidden: U+0E33 has a
      compatibility decomposition, so an NFKC pass shifts every offset after each
      `ำ` — and a quotation checked against a shifted string silently fails to
      match.
    */
    text = nfc(text).trim();
    if (!text) return { ok: false, message: `${name} produced no readable text.` };

    const chars = [...text].length;
    const truncated = chars > MAX_CHARS;
    /*
      Array.from, not slice: `String.prototype.slice` counts UTF-16 units and
      would cut an astral character in half. Thai is BMP so this rarely bites on
      the corpus, but an attachment is whatever the reader has.
    */
    const kept = truncated ? [...text].slice(0, MAX_CHARS).join("") : text;

    return {
      ok: true,
      attachment: { name, text: kept, kept: [...kept].length, chars, truncated },
    };
  } catch (err) {
    return {
      ok: false,
      message: `${name} could not be read: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}
