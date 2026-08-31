import type { SupabaseClient } from "@supabase/supabase-js";
import { usageKey, type UsageKind } from "./key.ts";
import { estimateStationUsd, type ModelPricing } from "../factory/spend-estimate.ts";

/**
 * The reservation half of the spend gate — migration 0074, closing #93.
 *
 * NO `import "server-only"`, unlike `ledger.ts` beside it, and that is a
 * deliberate asymmetry rather than an oversight. `answer.ts`, `ocr-run.ts` and
 * `caption-run.ts` import this module and are all loaded by check suites under
 * plain node, which has no bundler and no `server-only` shim — the marker
 * would turn every one of those suites into ERR_MODULE_NOT_FOUND. Those
 * modules carry no marker for the same reason. What keeps this off the client
 * is that nothing under `src/app` imports it outside a server boundary, and
 * `guards`' one-door rule is what watches that.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS EXISTS WHEN spend_gate() ALREADY DID
 * ---------------------------------------------------------------------------
 *
 * `spend_gate()` answers "may I?" and forgets it was asked. Nothing recorded
 * that the question had been put, so "was this dollar authorised?" was not a
 * question the database could answer, and the ordering was enforced by
 * `scripts/s10-factory-checks.mts` running `indexOf` over one source file —
 * which was stale for ten days while reporting a safeguard that was never
 * missing (ca5dd91).
 *
 * `spend_authorize()` returns the same decision and WRITES a reservation. Two
 * things follow. Concurrent stations of one org can no longer both spend the
 * last dollar, because the arithmetic runs under an advisory lock and counts
 * outstanding reservations as spent. And an unauthorised dollar becomes a row:
 * `usage_ledger where authorization_id is null and usd > 0`.
 *
 * ---------------------------------------------------------------------------
 * THE BRANDED TYPE IS THE POINT, AND IT IS A COMPILE-TIME CONTROL ONLY
 * ---------------------------------------------------------------------------
 *
 * `SpendAuthorization` is a uuid the type system will not let you write down.
 * The only value of that type in `src/` comes back from `spendAuthorize()`
 * below, so `callModel()` requiring one means `tsc --strict` refuses a paid
 * call site that never asked. That is design (e) of the proposal, and it is
 * what replaces the grep: a type cannot go stale because a module moved.
 *
 * It is worth exactly what `one-door` in `npm run guards` is worth — a good
 * deal, and not absolute. Someone who writes their own `fetch` to
 * `api.anthropic.com` is outside it, and Postgres is not in the path to the
 * vendor at all. This governs Karant's belief about its spending, never the
 * money. Only a limit on the vendor account bounds actual spend.
 */
declare const SPEND_AUTHORIZATION: unique symbol;

/**
 * The id of a live reservation in `spend_authorizations`.
 *
 * Structurally a uuid string; nominally unforgeable, because the brand is a
 * declared-but-never-defined symbol. Pass it to `callModel()` and to
 * `recordUsage()`; the second consumes it.
 */
export type SpendAuthorization = string & { readonly [SPEND_AUTHORIZATION]: true };

export type SpendAuthorizeInput = {
  /**
   * The CALLER'S authenticated client, for `ledger.ts`'s reason: a function
   * that builds its own cookie client silently degrades to `anon` in a
   * bearer-token request, and the refusal then arrives from Postgres after the
   * vendor has been paid.
   */
  client: SupabaseClient;
  orgId: string;
  kind: UsageKind;
  /** What this call is expected to cost. An estimate; the ledger records actuals. */
  estimatedUsd: number;
  /**
   * The SAME key the ledger row will carry. Build it with `usageKey()`, or
   * with `requestScopedUsageKey()` where no persisted step exists — read that
   * function's note before choosing it.
   */
  idempotencyKey: string;
  projectId?: string | null;
};

export type SpendAuthorizeResult =
  | { ok: true; authorizationId: SpendAuthorization; reason: string; capUsd: number | null; headroom: number | null }
  /**
   * A REFUSAL IS NOT AN ERROR. `allowed = false` means do not make the call —
   * it is not advisory, and the route that ignores it is the bug (0020). It is
   * kept distinct from `unavailable` because a cap that was reached is a
   * sentence a user can act on, and a database that could not be reached is not.
   */
  | { ok: false; kind: "refused"; reason: string; capUsd: number | null; spentUsd: number | null; headroom: number | null }
  /**
   * The gate could not be asked. FAIL CLOSED. Failing open here means spending
   * an unknown amount against an unknown ceiling because Postgres was briefly
   * unavailable.
   */
  | { ok: false; kind: "unavailable"; reason: string; message: string };

/**
 * Ask for budget and take a reservation. Call this BEFORE the vendor.
 *
 * Safe to call again with the same key: a replay returns the ORIGINAL
 * reservation with reason `already_authorized` and consumes no further
 * headroom. That is why the key must be the ledger row's key and not a fresh
 * one per attempt — otherwise a resumable step eats headroom once per attempt
 * and a flaky network becomes a budget refusal.
 */
export async function spendAuthorize(input: SpendAuthorizeInput): Promise<SpendAuthorizeResult> {
  const { data, error } = await input.client.rpc("spend_authorize", {
    p_org_id: input.orgId,
    p_kind: input.kind,
    p_estimated_usd: input.estimatedUsd,
    p_idempotency_key: input.idempotencyKey,
    p_project_id: input.projectId ?? undefined,
  });

  if (error) {
    return { ok: false, kind: "unavailable", reason: "gate_unavailable", message: error.message };
  }

  /*
    Mapped column by column, never cast. CLAUDE.md: a cast is a promise, not a
    check — and the promise here is about a function whose column list this
    file does not own.
  */
  const row = data?.[0];
  if (!row) {
    return {
      ok: false, kind: "unavailable", reason: "gate_unavailable",
      message: "spend_authorize returned no row — the budget decision cannot be confirmed.",
    };
  }

  const capUsd = row.cap_usd == null ? null : Number(row.cap_usd);
  const headroom = row.headroom == null ? null : Number(row.headroom);

  if (!row.allowed || !row.authorization_id) {
    return {
      ok: false, kind: "refused",
      reason: row.reason ?? "refused",
      capUsd,
      spentUsd: row.spent_usd == null ? null : Number(row.spent_usd),
      headroom,
    };
  }

  return {
    ok: true,
    authorizationId: row.authorization_id as SpendAuthorization,
    reason: row.reason ?? "within_cap",
    capUsd,
    headroom,
  };
}

/**
 * A key for a paid step that has NO persisted row to derive one from.
 *
 * `usageKey()` refuses a random value, and it is right to: for a resumable
 * step, a fresh key per attempt defeats the UNIQUE constraint and the ledger
 * over-counts with no error anywhere. The first symptom is an invoice.
 *
 * The `/ask` path is not such a step. It is one HTTP request that persists
 * nothing before it calls the model; if it crashes, nothing is recorded and
 * the reader asks again — which is a genuinely new purchase, not a retry of an
 * old one. There is no resumption to protect, so there is nothing for a
 * derived key to protect it with, and a CONTENT hash would be worse than
 * random: two readers asking the same question would collide, the second
 * purchase would be recorded as `charged: false`, and spend would be
 * UNDER-counted — the exact direction #93 was filed about.
 *
 * So this is the named exception rather than a quiet abuse of `usageKey()`.
 * What it forfeits is stated: it is stable across the
 * authorize -> call -> record sequence of one request, which is the scope that
 * makes the reservation and the ledger row agree, and across nothing else.
 * Anything that gains a persisted job row should stop using it.
 */
export function requestScopedUsageKey(step: string): string {
  return `req-${crypto.randomUUID()}:${step}`;
}

/**
 * Estimate, authorise, and hand back the key — the three things every paid
 * generation call has to do before it calls, in one place.
 *
 * The estimate is NOT optional and cannot be zero: `estimateStationUsd` throws
 * on a model with no published price, because a zero estimate passes every cap
 * and a gate that never fires is worse than no gate. That refusal is returned
 * as a message rather than thrown, so the caller renders a sentence instead of
 * a crash page.
 *
 * `step` names what is being bought, and becomes the ledger row's step. Pass a
 * persisted job id as `jobId` where one exists; omit it for a one-shot request
 * that persists nothing before it spends, and read `requestScopedUsageKey`
 * above for what that forfeits.
 */
export async function authorizeGeneration(args: {
  client: SupabaseClient;
  orgId: string;
  projectId: string | null;
  promptChars: number;
  maxTokens: number;
  pricing: ModelPricing | undefined;
  step: string;
  jobId?: string;
}): Promise<
  | { ok: true; authorizationId: SpendAuthorization; idempotencyKey: string; estimatedUsd: number }
  | { ok: false; message: string }
> {
  let estimate: number;
  try {
    estimate = estimateStationUsd(args.promptChars, args.maxTokens, args.pricing);
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : String(e) };
  }

  const idempotencyKey = args.jobId
    ? usageKey(args.jobId, args.step)
    : requestScopedUsageKey(args.step);

  const auth = await spendAuthorize({
    client: args.client,
    orgId: args.orgId,
    kind: "generation",
    estimatedUsd: estimate,
    idempotencyKey,
    projectId: args.projectId,
  });

  if (!auth.ok) {
    /*
      FAIL CLOSED on both branches, and say which. An unreachable ceiling is
      not a cleared ceiling — waving the call through because Postgres was
      briefly unavailable spends an unknown amount against an unknown limit.
    */
    return {
      ok: false,
      message: auth.kind === "unavailable"
        ? `The spend ceiling could not be read: ${auth.message}`
        : `Refused by the spend ceiling: ${auth.reason} (estimated $${estimate.toFixed(4)}).`,
    };
  }

  return { ok: true, authorizationId: auth.authorizationId, idempotencyKey, estimatedUsd: estimate };
}
