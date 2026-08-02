import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The paid-response cache: look before you buy, store what you bought.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS PREVENTS, AND WHY IT IS NOT AN OPTIMISATION
 * ---------------------------------------------------------------------------
 *
 * Without it, transcribing a document a second time does this:
 *
 *   1. `spend_gate` allows the page — it has headroom, nothing is wrong
 *   2. the vendor is called and **real money is spent**
 *   3. `record_usage` is called with the same `{document_id}:ocr.{page}` key,
 *      hits `on conflict (idempotency_key) do nothing`, and returns
 *      `created = false` — no error, no new ledger line
 *
 * So the money left the account and NOTHING ANYWHERE RECORDS IT. `spend_to_date`
 * under-reports by exactly the amount that was just spent, every later gate
 * computes headroom that does not exist, and the overspend accelerates because
 * the cap appears to be working. `0020`'s header names this failure; the ledger
 * idempotency key stops a double COUNT, and only this stops a double SPEND.
 *
 * Re-running is not an exotic case. It is what happens on every parser fix,
 * every `--force`, and every resumed drain.
 *
 * ---------------------------------------------------------------------------
 * THE RAW RESPONSE IS STORED, NOT THE PARSED CHUNKS
 * ---------------------------------------------------------------------------
 *
 * Chunks are parser OUTPUT. Caching those would make a parser change unreplayable
 * against the bytes that were paid for — call the vendor, parse, store chunks,
 * and a parser that throws loses the response, so the page is bought again to
 * try again. Storing the response first makes the parser replayable for free,
 * which is the argument `0027`'s header makes at length.
 *
 * `extractor_version` is half the key for the other side of that: a parser change
 * must MISS the cache rather than be served stale output.
 */

/** Lower-case hex, which is the form `record_extraction_artifact` validates. */
export function sha256Hex(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

/**
 * Where the raw response lives.
 *
 * The sha256 is of the INPUT bytes — the page image or the embedded image — not
 * of the response. Two documents containing the same scanned page share one
 * entry, which is where the measured "78 after dedupe" of 81 pages comes from.
 */
export function artifactKey(sha256: string, version: string): string {
  return `artifacts/${version}/${sha256}.json`;
}

/**
 * Object storage for raw vendor responses.
 *
 * An interface rather than a client, because `src/` must not carry storage
 * credentials — the same reason the database is reached only through PostgREST
 * as the signed-in user. The scripts supply an R2-backed implementation; tests
 * supply a Map.
 */
export interface ArtifactStore {
  /** The stored response, or null when nothing is stored under that key. */
  get(key: string): Promise<string | null>;
  put(key: string, body: string): Promise<void>;
}

/**
 * Has this exact input already been paid for, and if so what came back?
 *
 * Returns null on a miss, and null on a hit whose payload has gone missing from
 * storage — a dangling row must behave as a miss and re-buy, never as an empty
 * success that silently drops a page from the index.
 */
export async function findArtifact(args: {
  supabase: SupabaseClient;
  orgId: string;
  sha256: string;
  version: string;
  store: ArtifactStore;
}): Promise<string | null> {
  const { supabase, orgId, sha256, version, store } = args;

  const { data, error } = await supabase.rpc("find_extraction_artifact", {
    p_org_id: orgId,
    p_sha256: sha256,
    p_extractor_version: version,
  });

  /*
    A LOOKUP FAILURE MUST NOT BLOCK THE RUN, and must not be mistaken for a miss
    without saying so. Treated as a miss — the page gets bought again, which
    costs money but produces a correct index. The opposite bias (treat an error
    as a hit) would drop pages.
  */
  if (error || !data?.length) return null;

  const key = (data[0] as { r2_key: string }).r2_key;
  if (!key) return null;

  /*
    The same bias applied to storage. A row can outlive its object — a lifecycle
    rule, a bucket migration, a failed write recorded anyway — and a transient
    5xx looks identical from here. Both re-buy: correct index, some money.
    Letting either propagate would abandon the rest of the document over a
    cache miss, which is the one outcome worse than paying twice.
  */
  try {
    return await store.get(key);
  } catch {
    return null;
  }
}

/**
 * Record what was just paid for.
 *
 * Returns whether THIS call created the row. That return value is what separates
 * "I paid and stored it" from "someone already had it", and only the first may
 * write a `usage_ledger` line — `0027`'s header, and the reason the function
 * reports it at all.
 *
 * The payload is written to storage BEFORE the row is recorded. A row pointing
 * at a key that does not exist reads as a hit and returns nothing; the other
 * order merely leaves an unreferenced object, which costs a fraction of a cent
 * and breaks nothing.
 */
export async function saveArtifact(args: {
  supabase: SupabaseClient;
  orgId: string;
  sha256: string;
  version: string;
  store: ArtifactStore;
  raw: string;
  pageCount?: number;
}): Promise<{ stored: boolean; created: boolean; error?: string }> {
  const { supabase, orgId, sha256, version, store, raw, pageCount } = args;
  const key = artifactKey(sha256, version);

  try {
    await store.put(key, raw);
  } catch (e) {
    // Reported, never fatal. The page was transcribed and its chunks are about
    // to be written; failing here costs a future re-buy, not this run.
    return { stored: false, created: false, error: `artifact store failed: ${(e as Error).message}` };
  }

  const { data, error } = await supabase.rpc("record_extraction_artifact", {
    p_org_id: orgId,
    p_sha256: sha256,
    p_extractor_version: version,
    p_r2_key: key,
    p_page_count: pageCount ?? undefined,
    p_bytes: Buffer.byteLength(raw),
  });

  if (error) return { stored: true, created: false, error: `artifact row failed: ${error.message}` };
  return { stored: true, created: data === true };
}
