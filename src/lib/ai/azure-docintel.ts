/**
 * Azure Document Intelligence — submit, then poll.
 *
 * S4 step 1: *"Azure DI on text-layer-absent pages only. Submit then poll —
 * there is no webhook. Store the operation id in the same transaction that
 * marks submit done."*
 *
 * ---------------------------------------------------------------------------
 * THE COST GATE IS A REQUIRED ARGUMENT, NOT A CALLER'S GOOD INTENTION
 * ---------------------------------------------------------------------------
 *
 * This is the only paid extraction path in the product, and the gap between
 * using it well and using it carelessly is measured: **$0.78 per project when
 * only text-layer-absent pages are submitted, $5.51 when the whole document
 * is** — roughly seven times, on the same corpus, for the same answers.
 *
 * Azure's `pages` parameter is optional and defaults to "all". So a caller that
 * simply forgets it does not get an error; it gets a correct result and a bill
 * seven times larger, and nothing anywhere reports that anything happened. That
 * is exactly the shape of failure this codebase is built to refuse.
 *
 * Therefore `pages` is a REQUIRED argument here, it must be non-empty, and
 * `submitAnalysis` throws rather than defaulting. The gate lives in the type
 * signature, where it cannot be forgotten.
 *
 * ---------------------------------------------------------------------------
 * WHY `output=figures`
 * ---------------------------------------------------------------------------
 *
 * PHASE-1 §7 step 9: figures come from Azure DI itself, on the Analyze call
 * already being made. Lifting the one-image-per-page XObject instead is
 * forbidden — on the ทุ่นทะเล TOR that image sits at y-offset 502.4 under a clip
 * path, so an XObject-derived bounding box is wrong by more than half a page,
 * and a caption anchored to the wrong half of a page is worse than none.
 *
 * The crops are only retrievable inside the result window, so whatever consumes
 * them must copy them to R2 during that window rather than storing a URL.
 *
 * ---------------------------------------------------------------------------
 * STATUS: WRITTEN, NEVER RUN
 * ---------------------------------------------------------------------------
 *
 * `AZURE_DOCINTEL_ENDPOINT` and `AZURE_DOCINTEL_KEY` are deliberately blank.
 * Every function here is unexercised against the live service — the request
 * shapes come from the API documentation, not from a response anyone has seen.
 * Treat the first real call as a test, not as a deployment.
 */

/** S0 tier. F0 caps the response at the first two pages per request. */
const API_VERSION = "2024-11-30";
const MODEL_ID = "prebuilt-layout";

/**
 * Bumped whenever a change would produce different output for identical input.
 *
 * This is half the key of `extraction_artifacts (sha256, extractor_version)`.
 * Leaving it unchanged after a parser change silently serves stale output from
 * the cache; bumping it needlessly re-pays for every document in the corpus.
 */
export const AZURE_EXTRACTOR_VERSION = `azure-${MODEL_ID}-${API_VERSION}`;

export type AzureSubmission =
  | {
      ok: true;
      /**
       * The `Operation-Location` header. There is NO WEBHOOK — this URL is the
       * only handle on the work, so it must be persisted in the same
       * transaction that records the submission. Lost, it becomes a page that
       * was paid for and can never be collected.
       */
      operationUrl: string;
      pagesSubmitted: number;
    }
  | { ok: false; error: string; retryable: boolean };

export type AzurePoll =
  | { status: "running" }
  | { status: "succeeded"; raw: unknown }
  | { status: "failed"; error: string };

function credentials(): { endpoint: string; key: string } | null {
  const endpoint = process.env.AZURE_DOCINTEL_ENDPOINT?.trim().replace(/\/+$/, "");
  const key = process.env.AZURE_DOCINTEL_KEY?.trim();
  if (!endpoint || !key) return null;
  return { endpoint, key };
}

export function azureConfigured(): boolean {
  return credentials() !== null;
}

/**
 * Azure's `pages` syntax: `1,3,5-7`, 1-BASED.
 *
 * `chunks.page_index` and `PdfPage.pageIndex` are 0-based throughout this
 * codebase. Converting here, once, at the boundary — rather than at each call
 * site — is the difference between paying for the right pages and paying for a
 * set shifted by one, which would look entirely normal on the invoice.
 */
export function pagesParam(zeroBasedPages: readonly number[]): string {
  const oneBased = [...new Set(zeroBasedPages)].map((p) => p + 1).sort((a, b) => a - b);
  const parts: string[] = [];
  let start = oneBased[0];
  let prev = oneBased[0];
  for (let i = 1; i <= oneBased.length; i++) {
    const cur = oneBased[i];
    if (cur === prev + 1) { prev = cur; continue; }
    parts.push(start === prev ? `${start}` : `${start}-${prev}`);
    start = cur; prev = cur;
  }
  return parts.join(",");
}

/**
 * Submit one document for analysis.
 *
 * @param pageIndexes 0-based pages, TEXT-LAYER-ABSENT ONLY. Required and
 *                    non-empty — see the header. Passing every page of a
 *                    551-page corpus costs seven times what it should and
 *                    returns a perfectly good result.
 */
export async function submitAnalysis(
  bytes: Uint8Array,
  pageIndexes: readonly number[],
  signal?: AbortSignal,
): Promise<AzureSubmission> {
  const creds = credentials();
  if (!creds) {
    return {
      ok: false, retryable: false,
      error: "AZURE_DOCINTEL_ENDPOINT and AZURE_DOCINTEL_KEY must both be set.",
    };
  }

  /*
    Not a returned error — a throw. An empty page list means the caller has a
    logic bug (it decided nothing needed OCR yet asked for OCR), and returning
    a soft failure would let a drain loop swallow it and move on.
  */
  if (!pageIndexes.length) {
    throw new Error(
      "submitAnalysis requires an explicit, non-empty page list. Azure defaults `pages` to ALL, " +
        "which costs $5.51 per project against $0.78 for the text-layer-absent pages alone.",
    );
  }

  const url =
    `${creds.endpoint}/documentintelligence/documentModels/${MODEL_ID}:analyze` +
    `?api-version=${API_VERSION}` +
    `&pages=${encodeURIComponent(pagesParam(pageIndexes))}` +
    // The figures the vision cascade consumes. Retrievable only inside the
    // result window, so the consumer must copy them to R2 while it is open.
    `&output=figures`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": creds.key,
        "Content-Type": "application/pdf",
      },
      body: bytes as unknown as BodyInit,
      signal,
      cache: "no-store",
    });
  } catch (err) {
    return {
      ok: false, retryable: true,
      error: `Could not reach Azure Document Intelligence: ${err instanceof Error ? err.message : String(err)}`,
    };
  }

  if (res.status !== 202) {
    return {
      ok: false,
      retryable: res.status === 429 || res.status >= 500,
      error: `Azure returned ${res.status}: ${(await res.text()).slice(0, 400)}`,
    };
  }

  const operationUrl = res.headers.get("operation-location");
  if (!operationUrl) {
    /*
      Accepted, therefore BILLABLE, with no handle on the result. Reported as
      the money-losing event it is rather than as a generic failure, because a
      retry pays a second time for work already running.
    */
    return {
      ok: false, retryable: false,
      error:
        "Azure accepted the document (202) but returned no Operation-Location header. " +
        "The analysis is running and billable, and there is no way to collect it. Do not retry blindly.",
    };
  }

  return { ok: true, operationUrl, pagesSubmitted: new Set(pageIndexes).size };
}

/**
 * Poll one submission.
 *
 * Deliberately a single poll rather than a wait-loop. A loop inside a Vercel
 * function bills for wall-clock spent sleeping and dies at the function's
 * timeout with the operation still running — while the drain already has a
 * queue, a claim and a reaper that model exactly this.
 */
export async function pollAnalysis(operationUrl: string, signal?: AbortSignal): Promise<AzurePoll> {
  const creds = credentials();
  if (!creds) return { status: "failed", error: "Azure credentials are not configured." };

  let res: Response;
  try {
    res = await fetch(operationUrl, {
      headers: { "Ocp-Apim-Subscription-Key": creds.key },
      signal, cache: "no-store",
    });
  } catch (err) {
    // A network blip is not a failed analysis. The work continues at Azure and
    // the next drain polls again; failing here would abandon a paid result.
    return { status: "running" };
  }

  if (!res.ok) {
    return { status: "failed", error: `Azure poll returned ${res.status}: ${(await res.text()).slice(0, 300)}` };
  }

  const body = (await res.json()) as { status?: string; error?: { message?: string } };
  switch (body.status) {
    case "succeeded":
      return { status: "succeeded", raw: body };
    case "failed":
      return { status: "failed", error: body.error?.message ?? "Azure reported the analysis failed." };
    default:
      return { status: "running" };
  }
}

/**
 * Per-page list price, for the spend gate's estimate.
 *
 * An ESTIMATE, and the gate is told so. The invoice is the number that matters;
 * SPRINTS.md asks for the measured cost to be reconciled against it precisely
 * because a constant in a source file is not evidence of what was charged.
 */
export const AZURE_USD_PER_PAGE = 0.01;

export const estimateAzureUsd = (pageCount: number) => pageCount * AZURE_USD_PER_PAGE;
