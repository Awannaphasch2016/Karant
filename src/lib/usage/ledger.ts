import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SpendAuthorization } from "./authorize.ts";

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

/* The key rule and the kind vocabulary live in `key.ts`, which carries no
   `server-only` marker — see that file's header. Re-exported here so every
   existing `from "@/lib/usage/ledger"` import keeps working. */
export { usageKey, type UsageKind } from "./key.ts";
import type { UsageKind } from "./key.ts";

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
  /**
   * The reservation `spendAuthorize()` took before the vendor was called. 0074.
   *
   * REQUIRED, and required is the whole point (#93). Optional would have left
   * every existing call site compiling untouched, and the paths that were
   * spending without asking are exactly the paths nobody was looking at. Making
   * it required turned each of them into a compile error that had to be read.
   *
   * `null` is a legal value and means "this dollar was spent without asking".
   * The database RECORDS such a row and never refuses it — 0020 lines 10-29 —
   * and it is then visible as `usage_ledger where authorization_id is null and
   * usd > 0`, which `spend-authorize-checks` asserts is empty. Writing `null`
   * here is therefore a declaration, not a shortcut: it will show up.
   */
  authorizationId: SpendAuthorization | null;
  projectId?: string | null;
  runId?: string | null;
  documentId?: string | null;
  model?: string | null;
};

export type RecordUsageResult =
  | { ok: true; ledgerId: number; charged: boolean }
  | { ok: false; message: string };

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
    /* 0074. A foreign or unknown id is dropped to NULL by record_usage rather
       than raised on — the money is already spent and the row must land. */
    p_authorization_id: input.authorizationId ?? undefined,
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
