import type { SupabaseClient } from "@supabase/supabase-js";
import { spendAuthorize } from "../../usage/authorize.ts";
import { ocrPage, ocrIdempotencyKey, estimateOcrUsd, ILLEGIBLE, VISION_OCR_VERSION,
  type OcrPageResult } from "./vision-ocr.ts";
import { sha256Hex, findArtifact, saveArtifact, type ArtifactStore } from "../artifacts.ts";
import { looksLikeNonTranscription, NO_TRANSCRIPTION } from "./transcription-guard.ts";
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

/** The successful shape of a page result, however it was obtained. */
type Transcribed = Extract<OcrPageResult, { ok: true }>;

export type OcrRunResult = {
  pages: number;
  /** Pages bought from the vendor on this run. */
  transcribed: number;
  /** Pages served from the artifact cache — bought on some earlier run, free here. */
  reused: number;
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
  /**
   * The paid-response cache. Optional, and its absence is a real decision
   * rather than a default: with no store every page is bought again on every
   * run, and `record_usage` will not even record the second purchase because
   * the idempotency key already exists. See `../artifacts.ts`.
   */
  store?: ArtifactStore;
  deps?: Parameters<typeof ocrPage>[3];
}): Promise<{ result: OcrRunResult; chunks: ChunkRow[] }> {
  const { supabase, documentId, orgId, projectId, pages, modelId, price, deps, store } = args;

  const result: OcrRunResult = {
    pages: pages.length, transcribed: 0, reused: 0, chunks: 0, illegible: 0,
    spendRefused: 0, failed: 0, errors: [], usdSpent: 0, inputTokens: 0, outputTokens: 0,
  };
  const chunks: ChunkRow[] = [];
  if (!pages.length) return { result, chunks };

  for (const page of pages) {
    /*
      LOOK BEFORE BUYING.

      Keyed on the sha256 of the PAGE IMAGE, not of the document, so the same
      scanned page appearing in two files is bought once — which is where the
      measured "78 after dedupe" of 81 pages comes from.

      The gate is deliberately BELOW this. A cache hit spends nothing, so asking
      permission to spend nothing would refuse re-chunking whenever a project sat
      near its cap, for pages already paid for.
    */
    let page_: Transcribed | null = null;
    const sha = store ? sha256Hex(page.bytes) : null;

    if (store && sha) {
      const raw = await findArtifact({
        supabase, orgId, sha256: sha, version: VISION_OCR_VERSION, store,
      });
      if (raw) {
        try {
          const c = JSON.parse(raw) as Pick<Transcribed, "text" | "provider" | "model" | "illegibleMarkers">;
          /*
            Token counts are ZERO on a cache hit and that is not an oversight.
            They feed `usdSpent`, and nothing was spent — reporting the original
            call's tokens here would inflate the run's cost by the amount the
            cache just saved, which is the opposite of the truth.
          */
          page_ = {
            ok: true, pageIndex: page.pageIndex, text: c.text,
            inputTokens: 0, outputTokens: 0,
            provider: c.provider, model: c.model,
            illegibleMarkers: c.illegibleMarkers,
          };
          result.reused++;
        } catch {
          // A corrupt payload behaves as a miss and re-buys. Serving half a
          // JSON document as a transcription would put truncated text in the
          // index and report success.
          page_ = null;
        }
      }
    }

    if (!page_) {
      const estimate = estimateOcrUsd(page.width, page.height, price);

      /*
        BEFORE the call. A gate consulted afterwards is a log entry.

        0074: spend_authorize, not spend_gate — same decision, but it leaves a
        reservation against THIS PAGE'S idempotency key, so the page's dollar is
        visibly authorised and a concurrent ingest of the same org cannot spend
        the same headroom. The key is the one the ledger row carries below.
      */
      const pageKey = ocrIdempotencyKey(documentId, page.pageIndex);
      const auth = await spendAuthorize({
        client: supabase,
        orgId,
        kind: "ocr_page",
        estimatedUsd: estimate,
        idempotencyKey: pageKey,
        projectId: projectId ?? undefined,
      });

      if (!auth.ok) {
        // Failing open means spending an unknown amount against an unknown
        // ceiling because Postgres was briefly unavailable.
        if (auth.kind === "unavailable") result.errors.push(`Spend gate unavailable: ${auth.message}`);
        result.spendRefused = pages.length - result.transcribed;
        result.spendReason = auth.reason;
        break;
      }

      const bought = await ocrPage(
        { pageIndex: page.pageIndex, bytes: page.bytes, mediaType: page.mediaType ?? "image/jpeg" },
        modelId, auth.authorizationId, deps);

      if (!bought.ok) {
        result.failed++;
        result.errors.push(`page ${page.pageIndex + 1}: ${bought.error}`);
        continue;
      }

      // The money is now spent. Everything below records it; nothing refuses it.
      const usd = bought.inputTokens * price.inputPerToken + bought.outputTokens * price.outputPerToken;
      result.usdSpent += usd;
      result.inputTokens += bought.inputTokens;
      result.outputTokens += bought.outputTokens;
      result.transcribed++;

      const { error: ledgerError } = await supabase.rpc("record_usage", {
        p_org_id: orgId,
        p_kind: "ocr_page",
        p_vendor: bought.provider,
        p_model: bought.model,
        p_units: bought.inputTokens + bought.outputTokens,
        p_usd: usd,
        p_idempotency_key: pageKey,
        p_authorization_id: auth.authorizationId,
        p_project_id: projectId ?? undefined,
        p_document_id: documentId,
      });
      if (ledgerError) result.errors.push(`Ledger write failed for page ${page.pageIndex + 1}: ${ledgerError.message}`);

      /*
        STORE WHAT WAS BOUGHT, and store it even though the chunks below have
        not been written yet. The point is to survive a parser that throws: if
        this waited until chunking succeeded, the one case the cache exists for
        would be the one case it never captures.

        What is stored is the model's TEXT, not the raw HTTP envelope. The text
        is the entire useful content of an OCR response — there are no spans to
        preserve, which is the whole reason these chunks are `citable = false` —
        and it is what the chunker replays against.
      */
      if (store && sha) {
        const saved = await saveArtifact({
          supabase, orgId, sha256: sha, version: VISION_OCR_VERSION, store,
          raw: JSON.stringify({
            text: bought.text, provider: bought.provider, model: bought.model,
            illegibleMarkers: bought.illegibleMarkers,
          }),
          pageCount: 1,
        });
        if (saved.error) result.errors.push(`page ${page.pageIndex + 1}: ${saved.error}`);
      }

      page_ = bought;
    }

    result.illegible += page_.illegibleMarkers;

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
        /*
          UNLESS THE MODEL DID NOT TRANSCRIBE AT ALL.

          Asked to transcribe a near-blank scan, a vision model does not return
          an empty string — it writes prose about the page ("I can see this
          image contains a logo… no visible text to transcribe"). Stored as
          `low_ocr_confidence`, that becomes retrievable document content, and
          `citable = false` does not stop it: that only forbids QUOTING, while
          this text must not inform an answer either. It is guesswork about a
          page the model could not read, and an answer shaped by it would
          attribute that guesswork to the client's document.

          Measured 2026-08-03: 55 of 82 `pdf_ocr` chunks in this corpus, across
          the two SOW files, which between them recovered 16 and 97 Thai
          characters against 16,255 for a TOR that transcribed properly.

          `search_chunks` excludes this flag (0036); the row survives as the
          record that OCR ran and failed on that page, which is the fact that
          should drive any decision to re-run it.
        */
        quality_flag: looksLikeNonTranscription(prepared.text)
          ? NO_TRANSCRIPTION
          : "low_ocr_confidence",
      });
    }
  }

  result.chunks = chunks.length;
  return { result, chunks };
}

export { ILLEGIBLE };
