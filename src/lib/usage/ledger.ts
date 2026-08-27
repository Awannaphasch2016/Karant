import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * The metered-spend ledger — SPRINTS.md S1 item 8.
 *
 * Nothing spends yet. This lands in S1 anyway because retrofitting idempotency
 * onto a billing path that already has rows in it is not a refactor, it is a
 * reconciliation.
 *
 * ------------------------------------------------------------------------
 * WHY THIS GOES THROUGH AN RPC AND NOT `.from("usage_ledger").insert()`
 * ------------------------------------------------------------------------
 *
 * `usage_ledger` has exactly one permissive policy — SELECT at clearance >= 30
 * — and no INSERT policy at all, for anybody. That is deliberate: spend is
 * recorded by the system, never by a user, and a table a user can write is a
 * table a user can under-report. So the writer is `record_usage()`, SECURITY
 * DEFINER, in migration 0010.
 *
 * Being SECURITY DEFINER means RLS does NOT apply inside it — `postgres` owns
 * every table here and carries BYPASSRLS, which beats FORCE ROW LEVEL SECURITY.
 * Every constraint the policies would have imposed is therefore restated in the
 * function body: org membership, the agent cage's org and run, and the fact
 * that a run or project named must actually belong to the org being billed.
 * Invariant 16 in `scripts/rls-test.mjs` is what keeps that honest.
 *
 * ------------------------------------------------------------------------
 * THE IDEMPOTENCY KEY IS THE WHOLE POINT
 * ------------------------------------------------------------------------
 *
 * `{job_id}:{step_name}`, derived from persisted state. Never a timestamp,
 * never a random value.
 *
 * Get that wrong and nothing breaks: every clock-derived key is unique, so the
 * UNIQUE constraint never fires, every retry inserts a fresh row, and the
 * ledger over-counts spend with no error anywhere in the system. The first
 * symptom is an invoice. The database rejects the shape (22023) and `usageKey`
 * below rejects it before the round trip.
 */

/** The closed vocabulary from `usage_ledger.kind` in 0001. */
export type UsageKind = "ocr_page" | "vision_image" | "embedding" | "generation" | "rerank";

export type RecordUsageInput = {
  /**
   * The CALLER'S authenticated client — required, not defaulted.
   *
   * This function used to build its own cookie client, which meant every
   * caller outside a browser request silently degraded to `anon`: in a
   * bearer-token API request `cookies()` yields no session, the RPC arrives
   * unauthenticated, and the station call is stopped with "permission denied
   * for function record_usage" AFTER the vendor was already paid. Found by the
   * first headless run (7776dd29, 2026-08-19) — the browser path never sees it
   * because a browser always has the cookie. The client is the caller's
   * problem because only the caller knows which auth context it is running in.
   */
  client: SupabaseClient;

  /** Which of the eleven stations spent this, when a run did. 0066. */
  functionId?: number | null;
  orgId: string;
  kind: UsageKind;
  vendor: string;
  /** Pages, images, tokens — whatever `kind` is metered in. */
  units: number;
  usd: number;
  /** Build it with `usageKey()`. */
  idempotencyKey: string;
  projectId?: string | null;
  runId?: string | null;
  documentId?: string | null;
  model?: string | null;
};

export type RecordUsageResult =
  | { ok: true; ledgerId: number; charged: boolean }
  | { ok: false; message: string };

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

/**
 * Record metered spend. Safe to call again with the same key.
 *
 * `charged: false` means this key was already in the ledger and NOTHING was
 * written or added to the run's counter — the retry reused a persisted artifact
 * and cost nothing the second time. Callers that display cost must use the
 * returned row, not the amount they passed in.
 */
export async function recordUsage(input: RecordUsageInput): Promise<RecordUsageResult> {
  const supabase = input.client;

  const { data, error } = await supabase.rpc("record_usage", {
    p_org_id: input.orgId,
    p_kind: input.kind,
    p_vendor: input.vendor,
    p_units: input.units,
    p_usd: input.usd,
    p_idempotency_key: input.idempotencyKey,
    p_project_id: input.projectId ?? undefined,
    p_run_id: input.runId ?? undefined,
    p_document_id: input.documentId ?? undefined,
    p_model: input.model ?? undefined,
    /* 0066. NULL for spend with no station — OCR, captioning, embedding.
       The interface renders that as NO DATA, never as zero. */
    p_function_id: input.functionId ?? undefined,
  });

  if (error) return { ok: false, message: error.message };

  const row = data?.[0];
  if (!row) {
    // record_usage() always returns exactly one row or raises. Reaching here
    // means the contract changed; say so rather than reporting a silent success.
    return { ok: false, message: "record_usage returned no row — the ledger write cannot be confirmed." };
  }

  return { ok: true, ledgerId: row.ledger_id, charged: row.charged };
}
