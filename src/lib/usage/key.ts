/**
 * The idempotency key, and the vocabulary it is written against.
 *
 * Split out of `ledger.ts` on 2026-08-31 for one mechanical reason:
 * `ledger.ts` carries `import "server-only"`, and `authorize.ts` — which every
 * paid path now imports, including three that check suites load under plain
 * node — needs `usageKey` and `UsageKind`. Importing them from `ledger.ts`
 * dragged the marker in and turned four suites into ERR_MODULE_NOT_FOUND.
 *
 * The same shape as `src/lib/mcp/ttl.ts`: a value that two sides need lives in
 * a plain module, not in the one with the server boundary on it. `ledger.ts`
 * re-exports both, so nothing that already imported them from there breaks.
 */

/** The closed vocabulary from `usage_ledger.kind` in 0001. */
export type UsageKind = "ocr_page" | "vision_image" | "embedding" | "generation" | "rerank";

/**
 * Mirrors `is_stable_idempotency_key()` in 0010. The database is the authority;
 * this exists so a bad key fails where it was written rather than one network
 * hop away, and so the rule is legible in the language the caller is using.
 */
const STABLE_KEY = /^[A-Za-z0-9][A-Za-z0-9._-]*(:[A-Za-z0-9][A-Za-z0-9._-]*)+$/;
const CLOCK_PREFIX = /^[0-9]{10,13}:/;

/**
 * Compose an idempotency key from state that survives a crash.
 *
 * `jobId` must be something already written down — a run id, a document id, an
 * extraction job row. If you find yourself reaching for `Date.now()`,
 * `crypto.randomUUID()` or a loop counter that is not persisted, the step is
 * not yet resumable and the ledger is not the place to paper over it.
 *
 * @throws if the result is not a stable shape. Throwing beats returning null:
 *         a caller that swallows the null bills twice.
 */
export function usageKey(jobId: string, step: string): string {
  const key = `${jobId}:${step}`;
  if (!STABLE_KEY.test(key) || CLOCK_PREFIX.test(key) || key.length < 5 || key.length > 200) {
    throw new Error(
      `Refusing to build an unstable idempotency key from (${jobId}, ${step}). ` +
        "Use '{job_id}:{step_name}' derived from persisted state — never a timestamp, never a random value.",
    );
  }
  return key;
}

