import type { SpendAuthorization } from "../../usage/authorize.ts";
import { callModel, type CallResult } from "../../ai/client.ts";

/**
 * Vision captioning — PHASE-1 §7 step 10, the second half of "filter first,
 * then caption".
 *
 * The cascade decides WHICH images are worth describing. This describes them,
 * and does two things before it does that: it shrinks the image, and it says
 * what the call will cost so the spend gate can refuse it.
 *
 * ---------------------------------------------------------------------------
 * IMAGE SIZE, NOT IMAGE COUNT, IS THE BILL
 * ---------------------------------------------------------------------------
 *
 * PHASE-1 §7 step 10: *"Downsample every crop to ~1280px on the long edge
 * before sending — Claude bills images at roughly (width × height) / 750
 * tokens, so image size, not image count, is what moves this bill."*
 *
 * The arithmetic is worth writing out, because the instinct is to optimise the
 * count. One full-page scan at 1646x2331 is **5,116 tokens**. The same page at
 * 1280 on the long edge is 904x1280, or **1,543 tokens** — 30%. Across the
 * ~363 images that survive the cascade that is the difference between the
 * $0.94/project the budget assumes and roughly three times it, for captions
 * that describe the same picture.
 *
 * So downsampling is not a nicety applied where convenient. `captionImage`
 * refuses to send an image it could not resize, rather than sending the
 * original.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS DOES NOT DO
 * ---------------------------------------------------------------------------
 *
 * It does not gate its own spend and it does not write the ledger. Both belong
 * to the caller, for the same reason `embedDocument` works that way: the gate
 * has to run BEFORE the call and the ledger AFTER it, and a module that did
 * both would have to hold a database session — which would put a Postgres
 * connection in the same object as an HTTP call to a vendor.
 *
 * `estimateCaptionUsd` exists so the caller can ask the gate the right
 * question first.
 */

/**
 * Half the artifact cache key, alongside the sha256 of the image.
 *
 * Bump this when a prompt or model change would produce a different caption for
 * the same image. A stale caption is worse than a re-bought one: it is a
 * sentence about the picture that this version of the code would not have
 * written, served as though it had.
 *
 * The same reasoning and the same discipline as `VISION_OCR_VERSION` — including
 * its warning not to bump for a change that cannot alter output, since every
 * bump re-buys every image already captioned.
 */
export const CAPTION_VERSION = "caption-v1";

/** PHASE-1: ~1280px on the long edge. */
export const MAX_EDGE_PX = 1280;

/** Claude's image token approximation: (width x height) / 750. */
export const imageTokens = (w: number, h: number) => Math.ceil((w * h) / 750);

/**
 * Per-token prices for the default captioner, in USD.
 *
 * Constants in a source file are not evidence of what was charged — SPRINTS.md
 * asks for measured cost to be reconciled against the invoice precisely because
 * of that. These exist to ask the spend gate a sensible question, not to report
 * a total.
 */
export const HAIKU_USD_PER_INPUT_TOKEN = 1.0 / 1_000_000;
export const HAIKU_USD_PER_OUTPUT_TOKEN = 5.0 / 1_000_000;

/** Captions are short by construction — see `CAPTION_MAX_TOKENS`. */
const CAPTION_MAX_TOKENS = 300;

/**
 * What one image will cost, before it is sent.
 *
 * Computed on the DOWNSAMPLED dimensions, because that is what will actually be
 * transmitted. Estimating on the original would make the gate refuse work that
 * is affordable, which is the failure that gets a gate switched off.
 */
export function estimateCaptionUsd(width: number, height: number): number {
  const { width: w, height: h } = downsampledSize(width, height);
  const input = imageTokens(w, h) + 120;          // + the prompt itself
  return input * HAIKU_USD_PER_INPUT_TOKEN + CAPTION_MAX_TOKENS * HAIKU_USD_PER_OUTPUT_TOKEN;
}

/** The size an image will be sent at. Never enlarges — an upscale costs tokens for no detail. */
export function downsampledSize(width: number, height: number): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= MAX_EDGE_PX) return { width, height };
  const scale = MAX_EDGE_PX / longest;
  return { width: Math.round(width * scale), height: Math.round(height * scale) };
}

export type CaptionInput = {
  /** Stable identity — used by the caller to build the idempotency key. */
  id: string;
  bytes: Uint8Array;
  /** Where it came from, so the caption can say so rather than guess. */
  filename: string;
  pageIndex: number;
};

export type CaptionResult =
  | {
      ok: true;
      id: string;
      caption: string;
      /** After downsampling — what was actually sent. */
      sentWidth: number;
      sentHeight: number;
      inputTokens: number;
      outputTokens: number;
      provider: string;
      model: string;
    }
  | { ok: false; id: string; error: string; retryable: boolean };

/*
  THE PROMPT.

  Three things it does deliberately:

  1. It asks for a DESCRIPTION, not an interpretation. "A bar chart showing
     monthly defect counts, highest in November" is retrievable. "This shows the
     project is behind schedule" is a conclusion the model is not entitled to
     draw from an image, and it would enter the index as though a document said
     it.

  2. It asks for Thai text to be TRANSCRIBED, not translated. The corpus is
     Thai; a caption that translates a button label to English makes the
     screenshot unfindable by the words actually on it. Every other Thai string
     in this system is stored verbatim for exactly this reason.

  3. It permits "no meaningful content". The cascade is a filter, not an oracle,
     and an image that slipped through must be allowed to say so rather than
     have three sentences invented about it.
*/
const SYSTEM_PROMPT = [
  "You describe images extracted from Thai government software project documents",
  "so they can be found by search later.",
  "",
  "Describe only what is visibly present. Do not interpret, conclude, or infer",
  "intent, status or quality from the image.",
  "",
  "Transcribe any Thai text exactly as it appears. Do not translate it.",
  "Keep English labels in English.",
  "",
  "If the image carries no meaningful content — a blank area, a rule, a",
  "decorative fragment — reply with exactly: NO_CONTENT",
  "",
  "Reply with two to four sentences of plain text. No preamble, no markdown.",
].join("\n");

/** The marker the model returns for an image that should not be indexed. */
export const NO_CONTENT = "NO_CONTENT";

/**
 * Caption one image.
 *
 * `resize` is injected so this module is testable without `sharp` and without
 * a network call — the arithmetic, the prompt and the refusals are the parts
 * worth asserting, and none of them needs a real model.
 */
export async function captionImage(
  input: CaptionInput,
  modelId: string,
  /**
   * The reservation `caption-run.ts` took for THIS image before calling. 0074.
   *
   * Threaded through rather than taken here, for the reason in `vision-ocr.ts`:
   * the runner owns the org, the project and the per-image idempotency key.
   * Required, so a new caller cannot reach the vendor without one.
   */
  authorizationId: SpendAuthorization | null,
  deps: {
    resize?: (bytes: Uint8Array, w: number, h: number) => Promise<{ bytes: Uint8Array; mediaType: string }>;
    call?: typeof callModel;
    measure?: (bytes: Uint8Array) => Promise<{ width: number; height: number }>;
  } = {},
): Promise<CaptionResult> {
  const measure = deps.measure ?? defaultMeasure;
  const resize = deps.resize ?? defaultResize;
  const call = deps.call ?? callModel;

  let width: number;
  let height: number;
  try {
    ({ width, height } = await measure(input.bytes));
  } catch (err) {
    return {
      ok: false, id: input.id, retryable: false,
      error: `Could not read the image: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  const target = downsampledSize(width, height);

  let payload: { bytes: Uint8Array; mediaType: string };
  try {
    payload = await resize(input.bytes, target.width, target.height);
  } catch (err) {
    /*
      REFUSED, NOT SENT AT FULL SIZE.

      Falling back to the original would triple the cost of the image the
      caller is least able to predict, silently, and the resulting caption
      would look identical. A failure here is cheap; a silent 3x is not.
    */
    return {
      ok: false, id: input.id, retryable: false,
      error:
        `Could not downsample to ${target.width}x${target.height}: ` +
        `${err instanceof Error ? err.message : String(err)}. Refusing to send the full-size image.`,
    };
  }

  const result: CallResult = await call({
    modelId,
    authorizationId,
    system: SYSTEM_PROMPT,
    maxTokens: CAPTION_MAX_TOKENS,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: payload.mediaType,
              data: Buffer.from(payload.bytes).toString("base64"),
            },
          },
          {
            type: "text",
            // Page and file named so a caption can reference its own location
            // without the model having to guess at it.
            text: `This image is from "${input.filename}", page ${input.pageIndex + 1}.`,
          },
        ],
      },
    ],
  });

  if (!result.ok) {
    return { ok: false, id: input.id, error: result.error, retryable: result.retryable };
  }

  return {
    ok: true,
    id: input.id,
    caption: result.text.trim(),
    sentWidth: target.width,
    sentHeight: target.height,
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens,
    provider: result.provider,
    model: result.model,
  };
}

/** Idempotency key for the ledger: `{document_id}:caption.{image id}`. */
export const captionIdempotencyKey = (documentId: string, imageId: string) =>
  `${documentId}:caption.${imageId}`;

// ---------------------------------------------------------------------------
// Defaults, loaded lazily so a project with no images never pays for `sharp`.
// ---------------------------------------------------------------------------

async function defaultMeasure(bytes: Uint8Array) {
  const sharp = (await import("sharp")).default;
  const meta = await sharp(Buffer.from(bytes), { failOn: "none" }).metadata();
  if (!meta.width || !meta.height) throw new Error("no dimensions");
  return { width: meta.width, height: meta.height };
}

async function defaultResize(bytes: Uint8Array, w: number, h: number) {
  const sharp = (await import("sharp")).default;
  /*
    JPEG at quality 82, not PNG. A screenshot re-encoded as PNG at 1280px is
    routinely several times the size of the JPEG, and the transport is billed
    on pixels rather than bytes — so the only thing the larger file buys is a
    slower request and more memory held per image.
  */
  const out = await sharp(Buffer.from(bytes), { failOn: "none" })
    .resize(w, h, { fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toBuffer();
  return { bytes: new Uint8Array(out), mediaType: "image/jpeg" };
}
