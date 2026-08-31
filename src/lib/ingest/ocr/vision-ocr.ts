import type { SpendAuthorization } from "../../usage/authorize.ts";
import { callModel, type CallResult } from "../../ai/client.ts";
import { nfc } from "../normalise.ts";

/**
 * Reading a scanned page with a vision model, as a stopgap for Azure Document
 * Intelligence.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS BUYS, AND WHAT IT CANNOT BUY
 * ---------------------------------------------------------------------------
 *
 * Three documents in this corpus are wholly scan-only — including the ทุ่นทะเล
 * TOR that several acceptance criteria quote from. They produce 0 chunks and
 * are invisible to every search. That is the problem this solves.
 *
 * It does NOT solve the other half. Azure DI returns text **with polygons and
 * spans**; a vision model returns text and nothing else. So:
 *
 *   - there is no bounding box, and S5's *"clicking a citation on a scanned
 *     page draws a bbox on the rendered image"* cannot be served from this
 *   - a language model reading Thai may produce fluent text that is NEARLY what
 *     the page said. Azure reports what it read; this may paraphrase, and it
 *     will do so confidently
 *
 * Karant's promise is a verbatim Thai quote plus a resolvable anchor. A
 * paraphrase presented as a quotation is a FABRICATED CITATION THAT LOOKS
 * CHECKED — the worst output in the product.
 *
 * ---------------------------------------------------------------------------
 * THEREFORE: citable = false, ALWAYS
 * ---------------------------------------------------------------------------
 *
 * Every chunk produced from this path is stored `citable = false` — the same
 * mechanism glyph-corrupted PDF runs already use, and for the same reason. Such
 * chunks are retrievable and may inform an answer; they may never be quoted.
 *
 * That is not a limitation to be relaxed later by editing a flag. It is what
 * makes the stopgap safe, and it is asserted in `npm run ocr-checks`.
 */

/**
 * Bumped when a prompt or model change would produce different text for the
 * same page.
 *
 * NOT bumped for the 2026-08-02 rewording of the Thai-numeral instruction from
 * "Do not convert ๐-๙ to 0-9" to "Do not convert Thai digits to Arabic digits".
 * That was forced by the `no-thai-in-ui` guard, which scans code and correctly
 * counts a prompt string as code, and the two sentences instruct the model
 * identically. Bumping would mark the 83 chunks already transcribed as stale
 * and re-buy them for no change in output.
 */
export const VISION_OCR_VERSION = "vision-ocr-v1";

/*
  THE PROMPT.

  Four instructions, each guarding a specific way a language model ruins a
  transcription:

  1. TRANSCRIBE, DO NOT READ. A model asked to "read" a page summarises it. The
     output has to be the characters on the page, in order.

  2. DO NOT CORRECT. Thai government documents contain typos — the risk
     register's own heading reads `(Proability)`. A model that silently fixes
     spelling makes the text unfindable by what is actually printed, and makes
     a quotation disagree with the page it cites.

  3. THAI NUMERALS AS PRINTED. Thai digits must stay Thai. Folding to Arabic happens
     at INDEX time and the display text keeps the original — a transcription
     that folds early loses the form the document uses and the citation stops
     matching.

  4. SAY WHEN IT CANNOT BE READ. `[illegible]` is a fact; an invented plausible
     Thai phrase is a fabrication, and on a contract it is an expensive one.
*/
const SYSTEM_PROMPT = [
  "You transcribe scanned pages of Thai government procurement documents.",
  "",
  "Output the text exactly as printed, in reading order. This is a",
  "transcription, not a reading — do not summarise, explain, or comment.",
  "",
  "Do not correct spelling, grammar or terminology, even where it is clearly",
  "wrong. Reproduce the errors as printed.",
  "",
  // Written WITHOUT the glyphs on purpose: `no-thai-in-ui` scans code, and a
  // prompt string is code. Naming the digits is exactly as clear to the model,
  // and it keeps the guard maximally strict rather than adding an exception.
  "Keep Thai numerals as Thai numerals. Do not convert Thai digits to Arabic digits.",
  "Keep Buddhist Era years as printed. Do not convert them.",
  "",
  "Where text is illegible or cut off, write [illegible] in place of it.",
  "Never guess at what it might have said.",
  "",
  "Output plain text only. No markdown, no headings you invented, no preamble.",
].join("\n");

export type OcrPage = {
  pageIndex: number;
  bytes: Uint8Array;
  mediaType?: string;
};

export type OcrPageResult =
  | {
      ok: true;
      pageIndex: number;
      text: string;
      inputTokens: number;
      outputTokens: number;
      provider: string;
      model: string;
      /** Passages the model marked unreadable rather than inventing. */
      illegibleMarkers: number;
    }
  | { ok: false; pageIndex: number; error: string; retryable: boolean };

/** How the model reports a passage it could not read. */
export const ILLEGIBLE = "[illegible]";

/**
 * Transcribe one scanned page.
 *
 * `call` is injected so this is testable without a vendor: the prompt, the
 * refusals and the NFC handling are the parts worth asserting, and none needs
 * a real model.
 */
export async function ocrPage(
  page: OcrPage,
  modelId: string,
  /**
   * The reservation `ocr-run.ts` took for THIS page before calling. 0074.
   *
   * Threaded through rather than taken here, because the decision belongs to
   * the runner: it knows the org, the project and the per-page idempotency key
   * the ledger row will carry, and this function knows none of them. Required,
   * so a new caller of `ocrPage` cannot reach the vendor without one.
   */
  authorizationId: SpendAuthorization | null,
  deps: { call?: typeof callModel } = {},
): Promise<OcrPageResult> {
  const call = deps.call ?? callModel;

  if (!page.bytes?.length) {
    return { ok: false, pageIndex: page.pageIndex, error: "The page image is empty.", retryable: false };
  }

  const result: CallResult = await call({
    modelId,
    authorizationId,
    system: SYSTEM_PROMPT,
    /*
      Generous, because a dense Thai contract page runs long and a truncated
      transcription is worse than none: it looks complete and silently drops
      whatever was at the bottom of the page.
    */
    maxTokens: 8000,
    messages: [
      {
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: page.mediaType ?? "image/png",
              data: Buffer.from(page.bytes).toString("base64"),
            },
          },
          { type: "text", text: `Transcribe page ${page.pageIndex + 1}.` },
        ],
      },
    ],
  });

  if (!result.ok) {
    return { ok: false, pageIndex: page.pageIndex, error: result.error, retryable: result.retryable };
  }

  /*
    NFC once, here, before anything measures or stores this text. CLAUDE.md: NFC
    exactly once, in the ingest worker, before chunking, offsets, hashing,
    embedding or storage. A model's output is not guaranteed normalised, and a
    second pass later would shift every offset after each ำ.
  */
  const text = nfc(result.text).trim();

  return {
    ok: true,
    pageIndex: page.pageIndex,
    text,
    inputTokens: result.inputTokens,
    outputTokens: result.outputTokens,
    provider: result.provider,
    model: result.model,
    illegibleMarkers: (text.match(/\[illegible\]/g) ?? []).length,
  };
}

/** Idempotency key for the ledger: `{document_id}:ocr.{page}`. */
export const ocrIdempotencyKey = (documentId: string, pageIndex: number) =>
  `${documentId}:ocr.${pageIndex}`;

/**
 * Estimated cost of transcribing one page, for the spend gate.
 *
 * A full-page scan at 1646x2331 is ~5,116 image tokens — measured. Output for a
 * dense Thai page runs to a few thousand. Both are estimates and the gate is
 * told so; the invoice is the number that settles it.
 */
export function estimateOcrUsd(
  width: number,
  height: number,
  price: { inputPerToken: number; outputPerToken: number },
): number {
  const imageTokens = Math.ceil((width * height) / 750);
  return (imageTokens + 200) * price.inputPerToken + 3000 * price.outputPerToken;
}
