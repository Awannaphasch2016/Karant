import "server-only";
import { nfc, foldThaiDigits } from "@/lib/ingest/normalise";

/**
 * Embeddings — Cloudflare Workers AI `@cf/baai/bge-m3`. S3 step 7.
 *
 * ------------------------------------------------------------------------
 * WHY THIS MODEL, AND WHY IT IS NOT NEGOTIABLE ON THIS CORPUS
 * ------------------------------------------------------------------------
 *
 * MIRACL Thai nDCG@10:
 *
 *   BGE-M3                          82.6
 *   OpenAI text-embedding-3-large   65.2
 *
 * A 17-point gap is not a rounding error — it is the difference between a
 * retrieval layer that finds the clause and one that does not. The corpus is
 * Thai; this is the axis that matters.
 *
 * And it is FREE at this volume. Workers AI gives 10,000 Neurons/day at
 * 1,075 Neurons per million tokens = **9.3M tokens/day**, against ~570k tokens
 * for one whole project ingest. S3's promise of "queryable at roughly zero
 * cost" rests on this line.
 *
 * ------------------------------------------------------------------------
 * ONE PROVIDER, DELIBERATELY
 * ------------------------------------------------------------------------
 *
 * PHASE-1 §4: OpenRouter exposes no embeddings endpoint at all, and independent
 * of that, provider routing risks VECTOR-SPACE DRIFT. Two providers serving
 * "the same" model can return subtly different vectors, and mixing them makes
 * every cosine distance in the index meaningless — with no error, ever. The
 * index just quietly gets worse.
 *
 * `chunks.embedding_model` records which space each row belongs to, and a model
 * swap is a batch re-index, not a config change. DeepInfra at $0.01/M is the
 * second source for the same model — one endpoint change, same vector space.
 */

const MODEL = "@cf/baai/bge-m3";

/** `chunks.embedding` is `vector(1024)`. A mismatch is a re-index, not a bug fix. */
export const EMBEDDING_DIMS = 1024;

/** PHASE-1 §7 step 14: "BGE-M3 → vector(1024), batches of 128". */
export const EMBED_BATCH = 128;

/**
 * The budget that actually binds, and it is neither `EMBED_BATCH` nor a sum.
 *
 *   Max context reached 60416 tokens but model supports only 60000
 *
 * That arrived from the real corpus on a 157-chunk XLSX whose 128-chunk first
 * batch held **31,528 characters**. A sum-of-tokens model cannot produce 60,416
 * from 31,528 characters by any ratio a tokeniser uses. Three probes against
 * the live endpoint say what the number actually is:
 *
 *   | batch                  | total chars | reported |
 *   |------------------------|-------------|----------|
 *   | 400 x 5-char           |       2,000 | accepted |
 *   | 200 x 1,160-char Thai  |     232,000 |   60,159 |
 *   | 128 x 246-char average |      31,528 |   60,416 |
 *
 * 400 texts pass while 128 fail, so it is not an item count. 232,000 characters
 * cost LESS than 31,528, so it is not a sum. What fits all three is the shape of
 * the padded tensor the server actually builds:
 *
 *   cost ≈ batch_size × tokens(longest text in the batch)
 *
 * Every text in a batch is padded to the longest one, so ONE long chunk taxes
 * every short chunk beside it. That is why the densest documents — the ones
 * most worth indexing — are exactly the ones that get stranded.
 */
export const EMBED_TOKEN_BUDGET = 60_000;

/**
 * Characters per token, for Thai-and-English mixed text under BGE-M3.
 *
 * Derived from the table above rather than assumed: 200 identical 1,160-char
 * Thai texts reported 60,159, which puts the longest text at ~301 tokens and
 * gives ~3.9 characters per token. The 128-chunk batch implies ~3.4 on its
 * longest member. Taking the LOWER figure makes the estimate pessimistic, which
 * is the direction that costs an extra HTTP call rather than a stranded
 * document.
 *
 * `estimateTokens` keeps 4.0 for METERING, where the question is different: it
 * counts real tokens consumed against a daily budget, not tensor width.
 */
const CHARS_PER_TOKEN = 3.4;

/**
 * Headroom, because every figure above is an estimate.
 *
 * The true count comes from BGE-M3's own tokeniser, which is not available
 * here, and the server adds an output allowance on top ("input and maximum
 * output tokens"). Overshooting strands a document; undershooting costs one
 * more HTTP request. The asymmetry is not close.
 */
const TOKEN_SAFETY = 0.7;

/**
 * Split texts into requests that fit the padded-tensor budget.
 *
 * Greedy and order-preserving: a batch grows while `size × longest` stays under
 * cap, and closes as soon as adding the next text would break it. Sorting by
 * length would pack tighter, but ordinals are how embeddings are written back
 * and order is worth more here than a few saved requests.
 *
 * A single text too long to fit alone still gets its own request rather than
 * being dropped — it may well pass, since this is deliberately pessimistic, and
 * if it does not, the caller gets a real error naming a real document instead
 * of a silent gap in the index.
 */
export function packByTokens(texts: string[]): string[][] {
  const cap = EMBED_TOKEN_BUDGET * TOKEN_SAFETY;
  const tokensOf = (t: string) => Math.ceil(Array.from(t).length / CHARS_PER_TOKEN);

  const batches: string[][] = [];
  let current: string[] = [];
  let longest = 0;

  for (const text of texts) {
    const cost = tokensOf(text);
    const widest = Math.max(longest, cost);

    // The cost of the batch this text WOULD make, not of the text itself.
    if (current.length && ((current.length + 1) * widest > cap || current.length >= EMBED_BATCH)) {
      batches.push(current);
      current = [];
      longest = 0;
    }

    current.push(text);
    longest = Math.max(longest, cost);
  }
  if (current.length) batches.push(current);
  return batches;
}

export type EmbedResult =
  | { ok: true; vectors: number[][]; model: string }
  | { ok: false; error: string; retryable: boolean };

/**
 * What actually gets embedded.
 *
 * NOT `text_seg`. That column exists for Postgres, which has no Thai
 * text-search configuration and needs artificial spaces to find word
 * boundaries. BGE-M3 was trained on natural Thai and those inserted spaces are
 * noise to it — they would push the vector away from the same sentence written
 * normally, which is exactly what a query looks like.
 *
 * Thai numerals ARE folded, on both sides. CLAUDE.md: fold "in indexed and
 * embedded text, on BOTH the document and the query side". Without it
 * `เกิน ๕๐๐ เมตร` and `500 metres` sit in different neighbourhoods for no
 * reason a reader would accept.
 */
export function textForEmbedding(text: string): string {
  return foldThaiDigits(nfc(text));
}

function config(): { accountId: string; token: string } {
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID?.trim();
  const token = process.env.CLOUDFLARE_API_TOKEN?.trim();
  if (!accountId || !token) {
    throw new Error(
      "Workers AI is not configured: CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN must both be set. " +
        "Run `npm run env-check`.",
    );
  }
  return { accountId, token };
}

/**
 * Embed one batch. Never more than `EMBED_BATCH` texts.
 *
 * Returns a result rather than throwing, because the caller has already
 * written good chunks and must be able to leave them `chunked` — useful and
 * lexically searchable — rather than failing the whole document over a
 * transient rate limit.
 */
export async function embedBatch(texts: string[], signal?: AbortSignal): Promise<EmbedResult> {
  if (!texts.length) return { ok: true, vectors: [], model: MODEL };
  if (texts.length > EMBED_BATCH) {
    return { ok: false, error: `Batch of ${texts.length} exceeds the ${EMBED_BATCH} limit.`, retryable: false };
  }

  const { accountId, token } = config();
  const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${MODEL}`;

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ text: texts.map(textForEmbedding) }),
      signal,
      cache: "no-store",
    });
  } catch (err) {
    // A thrown fetch is network, not refusal — always worth retrying.
    return { ok: false, error: `Could not reach Workers AI: ${String(err)}`, retryable: true };
  }

  const body = (await res.json().catch(() => null)) as
    | { success?: boolean; result?: { data?: number[][] }; errors?: { message?: string }[] }
    | null;

  if (!res.ok || body?.success !== true) {
    const detail = body?.errors?.map((e) => e.message).filter(Boolean).join("; ")
      || `HTTP ${res.status}`;
    /*
      429 is the daily Neuron budget. It is NOT a failure of the document — the
      text is fine and will embed tomorrow, or on the next drain after the
      window rolls. Marking it retryable keeps the document at `chunked`, which
      is still lexically searchable, instead of `failed`.
    */
    return {
      ok: false,
      error: `Workers AI refused: ${detail}`,
      retryable: res.status === 429 || res.status >= 500,
    };
  }

  const vectors = body.result?.data;
  if (!Array.isArray(vectors) || vectors.length !== texts.length) {
    return {
      ok: false,
      error: `Workers AI returned ${vectors?.length ?? 0} vectors for ${texts.length} texts.`,
      retryable: false,
    };
  }

  const wrong = vectors.findIndex((v) => !Array.isArray(v) || v.length !== EMBEDDING_DIMS);
  if (wrong !== -1) {
    /*
      Caught here as well as in `write_chunk_embeddings`. The database check is
      the one that cannot be bypassed; this one names the batch and the index,
      which is what someone debugging a model swap actually needs.
    */
    return {
      ok: false,
      error: `Vector ${wrong} has ${vectors[wrong]?.length ?? 0} dimensions, expected ${EMBEDDING_DIMS}. ` +
        `Mixing vector spaces in one index makes every distance meaningless.`,
      retryable: false,
    };
  }

  return { ok: true, vectors, model: "bge-m3" };
}

/**
 * Rough token count, for metering against the daily Neuron budget.
 *
 * Deliberately approximate and deliberately NOT a tokeniser. PHASE-1 measured
 * the same Thai sentence at 71 tokens on `cl100k` and 31 on `o200k`; BGE-M3
 * uses neither, so any exact figure here would be exact about the wrong model.
 * ~4 characters per token is close enough to watch a 9.3M/day budget, and is
 * labelled as an estimate everywhere it surfaces.
 */
export const estimateTokens = (texts: string[]) =>
  Math.ceil(texts.reduce((n, t) => n + Array.from(t).length, 0) / 4);
