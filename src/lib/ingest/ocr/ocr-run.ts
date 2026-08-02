import type { SupabaseClient } from "@supabase/supabase-js";
import { ocrPage, ocrIdempotencyKey, estimateOcrUsd, ILLEGIBLE, VISION_OCR_VERSION } from "./vision-ocr.ts";
import { chunkText } from "../chunk.ts";
import { prepareChunkText, hasThai } from "../normalise.ts";
import type { ChunkRow } from "../extract.ts";

/**
 * Transcribe a scan-only document, page by page, and store the result as
 * NON-CITABLE chunks.
 *
 * Same shape as `captionDocumentImages`: gate before the call, meter after it,
 * and never let a ledger failure abandon the remaining budget. What differs is
 * the output — chunks that enter the index and must never be quoted.
 *
 * ---------------------------------------------------------------------------
 * WHY `citable = false` IS SET HERE AND NOT LEFT TO A CALLER
 * ---------------------------------------------------------------------------
 *
 * A vision model reading Thai produces fluent text that may be NEARLY what the
 * page said. Azure DI reports what it read, with spans; this does not. The
 * difference between "nearly" and "exactly" is the difference between a
 * citation and a fabrication, and it is invisible in the output.
 *
 * So the flag is set in this module, on every row, unconditionally. A caller
 * cannot forget it, and a future caller cannot decide otherwise without editing
 * this file — where the reason is written down.
 */

export type OcrRunResult = {
  pages: number;
  transcribed: number;
  chunks: number;
  /** Passages the model marked unreadable rather than inventing. */
  illegible: number;
  spendRefused: number;
  spendReason?: string;
  failed: number;
  errors: string[];
  usdSpent: number;
  inputTokens: number;
  outputTokens: number;
};

/** Per-token prices, injected so a model change does not mean editing this file. */
export type OcrPrice = { inputPerToken: number; outputPerToken: number };

export async function ocrDocument(args: {
  supabase: SupabaseClient;
  documentId: string;
  orgId: string;
  projectId: string | null;
  /** One image per page. For a scan-only PDF the page IS a single full-page image. */
  pages: { pageIndex: number; bytes: Uint8Array; width: number; height: number; mediaType?: string }[];
  modelId: string;
  price: OcrPrice;
  deps?: Parameters<typeof ocrPage>[2];
}): Promise<{ result: OcrRunResult; chunks: ChunkRow[] }> {
  const { supabase, documentId, orgId, projectId, pages, modelId, price, deps } = args;

  const result: OcrRunResult = {
    pages: pages.length, transcribed: 0, chunks: 0, illegible: 0,
    spendRefused: 0, failed: 0, errors: [], usdSpent: 0, inputTokens: 0, outputTokens: 0,
  };
  const chunks: ChunkRow[] = [];
  if (!pages.length) return { result, chunks };

  for (const page of pages) {
    const estimate = estimateOcrUsd(page.width, page.height, price);

    // BEFORE the call. A gate consulted afterwards is a log entry.
    const { data: gate, error: gateError } = await supabase.rpc("spend_gate", {
      p_org_id: orgId,
      p_kind: "ocr_page",
      p_estimated_usd: estimate,
      p_project_id: projectId ?? undefined,
    });

    if (gateError) {
      // Failing open means spending an unknown amount against an unknown
      // ceiling because Postgres was briefly unavailable.
      result.errors.push(`Spend gate unavailable: ${gateError.message}`);
      result.spendRefused = pages.length - result.transcribed;
      result.spendReason = "gate_unavailable";
      break;
    }

    const verdict = gate?.[0] as { allowed: boolean; reason: string } | undefined;
    if (!verdict?.allowed) {
      result.spendRefused = pages.length - result.transcribed;
      result.spendReason = verdict?.reason ?? "refused";
      break;
    }

    const page_ = await ocrPage(
      { pageIndex: page.pageIndex, bytes: page.bytes, mediaType: page.mediaType ?? "image/jpeg" },
      modelId, deps);

    if (!page_.ok) {
      result.failed++;
      result.errors.push(`page ${page.pageIndex + 1}: ${page_.error}`);
      continue;
    }

    // The money is now spent. Everything below records it; nothing refuses it.
    const usd = page_.inputTokens * price.inputPerToken + page_.outputTokens * price.outputPerToken;
    result.usdSpent += usd;
    result.inputTokens += page_.inputTokens;
    result.outputTokens += page_.outputTokens;
    result.transcribed++;
    result.illegible += page_.illegibleMarkers;

    const { error: ledgerError } = await supabase.rpc("record_usage", {
      p_org_id: orgId,
      p_kind: "ocr_page",
      p_vendor: page_.provider,
      p_model: page_.model,
      p_units: page_.inputTokens + page_.outputTokens,
      p_usd: usd,
      p_idempotency_key: ocrIdempotencyKey(documentId, page.pageIndex),
      p_project_id: projectId ?? undefined,
      p_document_id: documentId,
    });
    if (ledgerError) result.errors.push(`Ledger write failed for page ${page.pageIndex + 1}: ${ledgerError.message}`);

    /*
      A page that transcribed to almost nothing is a blank page, not a failure.
      Storing an empty chunk would put a citable-looking row in the index with
      no content behind it.
    */
    if (page_.text.replace(/\[illegible\]/g, "").trim().length < 40) continue;

    for (const part of chunkText(page_.text)) {
      const prepared = prepareChunkText(part.text);
      chunks.push({
        ordinal: chunks.length + 1,
        text: prepared.text,
        text_seg: prepared.textSeg,
        lang: hasThai(prepared.text) ? "th" : "en",
        /*
          `pdf_ocr`, not `pdf_text`. The anchor kind is how a viewer decides
          whether it can highlight a character range, and OCR output has no
          character positions on the page to highlight.
        */
        anchor_kind: "pdf_ocr",
        anchor: {
          kind: "pdf_ocr",
          page_index: page.pageIndex,
          ordinal: part.ordinal,
          extractor: VISION_OCR_VERSION,
          model: page_.model,
          /*
            Stated in the anchor itself, so anything that renders a citation can
            see it without consulting documentation: there is no bounding box,
            because the model returned none.
          */
          has_bbox: false,
          transcription: true,
          illegible_passages: page_.illegibleMarkers,
        },
        page_index: page.pageIndex,
        char_length: prepared.charLength,
        /*
          NEVER CITABLE. See the module header — this is a transcription that
          may be nearly right, and a paraphrase presented as a quotation is a
          fabricated citation that looks checked.
        */
        citable: false,
        /*
          `low_ocr_confidence`, from 0001's fixed vocabulary — the column is
          `check (quality_flag in ('clean','glyph_corrupt','low_ocr_confidence'))`
          and a free-text value is rejected. Found by the constraint, which is
          where it should be found.

          It is also the honest label. A vision transcription is exactly a
          reading whose confidence cannot be established: the model returns no
          per-span score, and it may be nearly right. The detail — which model,
          how many illegible passages — goes in the anchor, where a citation
          renderer can see it.
        */
        quality_flag: "low_ocr_confidence",
      });
    }
  }

  result.chunks = chunks.length;
  return { result, chunks };
}

export { ILLEGIBLE };
