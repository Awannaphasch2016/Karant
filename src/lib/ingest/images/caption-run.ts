import type { SupabaseClient } from "@supabase/supabase-js";
import { runCascade, type CandidateImage } from "./cascade.ts";
import { spendAuthorize } from "../../usage/authorize.ts";
import { captionImage, estimateCaptionUsd, captionIdempotencyKey, NO_CONTENT,
  CAPTION_VERSION } from "./caption.ts";
import { sha256Hex, findArtifact, saveArtifact, type ArtifactStore } from "../artifacts.ts";

/**
 * Caption one document's images: filter, gate, call, meter.
 *
 * This is the stage that spends money, and it is the only place in the product
 * where all four of those steps meet. Each of the pieces is tested on its own —
 * `cascade-checks`, `caption-checks`, `spend-checks` — and what this file adds
 * is the ORDER, which is where the money is actually lost or saved.
 *
 * ---------------------------------------------------------------------------
 * THE GATE RUNS PER IMAGE, NOT PER BATCH
 * ---------------------------------------------------------------------------
 *
 * A single gate call for the whole document is one round trip instead of N, and
 * it is wrong. `spend_gate` compares an estimate against the headroom that
 * remains, so asking once for 363 images either refuses the entire document
 * because the total does not fit, or approves it and then spends past the cap
 * as the images are actually sent.
 *
 * Asking per image makes the cap bind exactly where it should: images are
 * captioned until the next one would not fit, and then it stops. The cost is N
 * round trips against Postgres, which is nothing beside the model call each one
 * guards.
 *
 * ---------------------------------------------------------------------------
 * THE LEDGER IS WRITTEN AFTER THE CALL, ALWAYS
 * ---------------------------------------------------------------------------
 *
 * 0020's header sets this out: `spend_gate` refuses BEFORE the call and
 * `record_usage` never refuses AFTER it. By the time a caption comes back the
 * money is spent, and failing to record it would leave the ledger below the
 * invoice — so every later gate computes false headroom and the overspend
 * accelerates because the cap "worked".
 *
 * So a ledger failure is reported and the run continues. Losing the record of
 * one caption is bad; abandoning the remaining budget because of it is worse.
 */

export type CaptionRunResult = {
  /** Images that entered the cascade. */
  candidates: number;
  /** Survivors the cascade thought worth describing. */
  survivors: number;
  /** Captions actually obtained. */
  captioned: number;
  /** Survivors served from the artifact cache — bought earlier, free here. */
  reused: number;
  /** Survivors the model said carried nothing worth indexing. */
  emptyContent: number;
  /** Stopped early because the project's cap would have been exceeded. */
  spendRefused: number;
  /** Why the cap refused, in the database's own words. */
  spendReason?: string;
  /** Model or transport failures. Reported, never fatal. */
  failed: number;
  errors: string[];
  /** What was billed, from the calls that actually happened. */
  usdSpent: number;
  captions: { id: string; caption: string; documentId: string; pageIndex: number }[];
};

export async function captionDocumentImages(args: {
  supabase: SupabaseClient;
  documentId: string;
  orgId: string;
  projectId: string | null;
  images: CandidateImage[];
  modelId: string;
  /** Injected in tests so the cascade and the model can both be stubbed. */
  deps?: Parameters<typeof captionImage>[3];
  /**
   * The paid-response cache. Without it, re-captioning a document buys every
   * image again AND `record_usage` declines to record the second purchase,
   * because the idempotency key already exists — so the spend becomes invisible.
   * See `../artifacts.ts`.
   */
  store?: ArtifactStore;
}): Promise<CaptionRunResult> {
  const { supabase, documentId, orgId, projectId, images, modelId, deps, store } = args;

  const result: CaptionRunResult = {
    candidates: images.length, survivors: 0, captioned: 0, reused: 0, emptyContent: 0,
    spendRefused: 0, failed: 0, errors: [], usdSpent: 0, captions: [],
  };
  if (!images.length) return result;

  /*
    FILTER FIRST, THEN CAPTION — and the order is the entire cost argument.
    PHASE-1 §7 step 10 models 1,658 images down to ~363 before a single vendor
    call. Running the cascade after captioning would be a report about money
    already spent.
  */
  const cascade = await runCascade(images);
  const survivors = images.filter((i) => cascade.decisions.find((d) => d.id === i.id)?.keep);
  result.survivors = survivors.length;

  for (const image of survivors) {
    /*
      LOOK BEFORE BUYING.

      Keyed on the sha256 of the IMAGE BYTES, so the same logo appearing in
      forty documents is described once. That is the common case in this corpus,
      not an edge case — the cascade's own measurements show the repeats.

      Above the gate on purpose: a cache hit spends nothing, and asking
      permission to spend nothing would refuse re-runs for a project near its
      cap, for images it had already paid for.
    */
    let text: string | null = null;
    const sha = store ? sha256Hex(image.bytes) : null;

    if (store && sha) {
      const raw = await findArtifact({
        supabase, orgId, sha256: sha, version: CAPTION_VERSION, store,
      });
      if (raw) {
        try {
          text = (JSON.parse(raw) as { caption: string }).caption;
          result.reused++;
        } catch {
          // Corrupt payload behaves as a miss and re-buys, rather than storing
          // a fragment of JSON as a description of the image.
          text = null;
        }
      }
    }

    if (text === null) {
      const facts = cascade.decisions.find((d) => d.id === image.id);
      const estimate = estimateCaptionUsd(facts?.width ?? 1280, facts?.height ?? 1280);

      /*
        BEFORE the call. A gate consulted afterwards is a log entry.

        0074: spend_authorize, not spend_gate — the decision is 0020's, and it
        now leaves a reservation against THIS IMAGE'S idempotency key, the same
        one the ledger row below carries.
      */
      const imageKey = captionIdempotencyKey(documentId, image.id);
      const auth = await spendAuthorize({
        client: supabase,
        orgId,
        kind: "vision_image",
        estimatedUsd: estimate,
        idempotencyKey: imageKey,
        projectId: projectId ?? undefined,
      });

      if (!auth.ok) {
        /*
          A gate that cannot be reached must STOP the run, not wave it through.
          "Fail open" here means spending an unknown amount against an unknown
          ceiling because Postgres was briefly unavailable.
        */
        if (auth.kind === "unavailable") result.errors.push(`Spend gate unavailable: ${auth.message}`);
        result.spendRefused = survivors.length - result.captioned;
        result.spendReason = auth.reason;
        break;
      }

      const caption = await captionImage(
        { id: image.id, bytes: image.bytes, filename: image.id, pageIndex: image.pageIndex },
        modelId,
        auth.authorizationId,
        deps,
      );

      if (!caption.ok) {
        result.failed++;
        result.errors.push(`${image.id}: ${caption.error}`);
        continue;
      }

      /*
        THE MONEY IS NOW SPENT. Everything below records it; nothing below may
        refuse it.
      */
      const usd =
        caption.inputTokens * (1.0 / 1_000_000) + caption.outputTokens * (5.0 / 1_000_000);
      result.usdSpent += usd;

      const { error: ledgerError } = await supabase.rpc("record_usage", {
        p_org_id: orgId,
        p_kind: "vision_image",
        p_vendor: caption.provider,
        p_model: caption.model,
        p_units: caption.inputTokens + caption.outputTokens,
        p_usd: usd,
        // `{job_id}:{step_name}`, derived from persisted state — never a clock.
        p_idempotency_key: imageKey,
        p_authorization_id: auth.authorizationId,
        p_project_id: projectId ?? undefined,
        p_document_id: documentId,
      });
      if (ledgerError) {
        // Reported, never fatal. See the header: the alternative is a ledger that
        // drifts below the invoice.
        result.errors.push(`Ledger write failed for ${image.id}: ${ledgerError.message}`);
      }

      /*
        STORE WHAT WAS BOUGHT — including a NO_CONTENT answer.

        A model saying an image carries nothing worth indexing is a paid result
        like any other, and it is the answer most likely to be asked for twice: the
        cascade keeps letting the same uninformative image through, because the
        cascade is a filter and not an oracle. Declining to cache those would leave
        the cheapest thing to remember as the thing most often re-bought.
      */
      if (store && sha) {
        const saved = await saveArtifact({
          supabase, orgId, sha256: sha, version: CAPTION_VERSION, store,
          raw: JSON.stringify({ caption: caption.caption, model: caption.model, provider: caption.provider }),
        });
        if (saved.error) result.errors.push(`${image.id}: ${saved.error}`);
      }

      text = caption.caption;
    }

    /*
      The model is allowed to say an image carries nothing worth indexing. That
      is not a failure — the cascade is a filter, not an oracle — and storing
      three invented sentences about a blank fragment would be worse than
      storing nothing.
    */
    /*
      STARTS WITH, not equals.

      The prompt asks for exactly `NO_CONTENT` and the model frequently answers
      `NO_CONTENT` and then describes the image anyway. Measured on the corpus,
      one stored caption began `NO_CONTENT` and continued "The image shows a
      stylized blue molecular diagram…" — an equality check let it through, and
      the result was a caption whose first word says it has no content.

      Treated as empty. A model that says the image carries nothing has said so,
      and the paragraph after it is the model arguing with its own instruction.
    */
    if (text.trim().startsWith(NO_CONTENT)) {
      result.emptyContent++;
      continue;
    }

    result.captioned++;
    result.captions.push({
      id: image.id, caption: text,
      documentId, pageIndex: image.pageIndex,
    });
  }

  return result;
}
