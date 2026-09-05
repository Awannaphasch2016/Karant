import "server-only";
import type { Ctx } from "@/lib/api/ctx";
import { loadOrgWaiting, type WorkflowSummary } from "@/lib/workflow/attention";
import { CLEARANCE, ROLE_LADDER, type RoleValue } from "@/lib/auth/clearance";

/**
 * The decision inbox — every workflow waiting on a person, split by whether
 * THIS person's clearance reaches it. The ONE DOOR module (ADR-0006) behind
 * `/decisions` and `GET /api/v1/org/decisions`.
 *
 * -----------------------------------------------------------------------------
 * DERIVED, NEVER STORED
 * -----------------------------------------------------------------------------
 *
 * "Waiting on you" has exactly one definition — `attentionOf` in
 * `src/lib/workflow/attention.ts` (FACTORY.md §12) — and this module adds no
 * second one. It calls `loadOrgWaiting` and then answers a narrower question
 * the org-wide list cannot: of everything waiting, which items can the CALLER
 * clear? Issue #97 measured the gap: visibility (project) and clearance
 * (`ask_required_rank`) decide who MAY answer, and nothing surfaces who
 * SHOULD. Until the addressee column lands (a post-0038 migration, not this
 * change), clearance is the only "yours" the schema can express — so the
 * split here is "yours by rank" vs "needs higher clearance", and an
 * addressee, when it exists, will NARROW the first bucket, never widen it.
 *
 * -----------------------------------------------------------------------------
 * PRESENTATION, NOT AUTHORITY
 * -----------------------------------------------------------------------------
 *
 * Nothing here grants anything. The `answer` policy on `asks` (0003) is the
 * boundary; a "yours" flag computed here wrongly would change what a page
 * HIGHLIGHTS, never what a person can do. `requiredRankForAsk` MIRRORS
 * `ask_required_rank()` in `supabase/migrations/0003_roles.sql` the same way
 * `src/lib/auth/clearance.ts` mirrors `role_rank()` — the SQL is the source
 * of truth, and both files say so. Gate and decision waits mirror the `upd`
 * policy on `runs` (clearance >= 20).
 *
 * ERROR POLICY: `loadOrgWaiting` THROWS on a PostgREST error (its header says
 * why); this module catches and returns the refusal as a sentence, because
 * both its callers — a page and a bearer route — need a message, not a stack.
 */

/** The risk keys 0003 escalates to manager. MIRROR — `ask_required_rank()` wins. */
const MANAGER_RISK_KEYS = [
  "touches_auth",
  "touches_payments",
  "touches_pii",
  "prod_write",
  "destructive_delete",
  "public_publish",
  "client_facing_comms",
];

/** Mirror of `ask_required_rank(reason, risk_keys)` in 0003. Rendering only. */
export function requiredRankForAsk(reason: string, riskKeys: string[]): number {
  if (reason === "budget") return CLEARANCE.MANAGER;
  if (riskKeys.some((k) => MANAGER_RISK_KEYS.includes(k))) return CLEARANCE.MANAGER;
  return CLEARANCE.SENIOR;
}

/**
 * `asks.reason` is a closed vocabulary (0001's CHECK). A KEY beside the raw
 * value, never a translation of it — an unknown reason prints raw, because an
 * unlisted value is a schema change and invented wording would hide that.
 */
export const ASK_REASON_LABEL_KEY: Record<string, string> = {
  missing_document: "asks.reason.missing_document",
  ambiguous_scope: "asks.reason.ambiguous_scope",
  document_conflict: "asks.reason.document_conflict",
  budget: "asks.reason.budget",
  loop: "asks.reason.loop",
  agent_requested: "asks.reason.agent_requested",
  risk: "asks.reason.risk",
};

export type InboxAsk = {
  id: string;
  /** Raw `asks.reason` value. The label key beside it may miss; raw never lies. */
  reason: string;
  headline: string;
  deadline: string | null;
  riskKeys: string[];
};

export type DecisionItem = {
  workflow: WorkflowSummary;
  /** Present iff the wait is an open ask this inbox could resolve details for. */
  ask: InboxAsk | null;
  /** Rank needed to clear this item — mirrored from 0003, rendering only. */
  requiredRank: number;
  /** The lowest ladder role whose rank reaches `requiredRank`; null if none does. */
  requiredRole: RoleValue | null;
  /** Caller's clearance in this org reaches `requiredRank`. */
  mine: boolean;
};

export type DecisionInbox =
  | {
      ok: true;
      orgId: string;
      callerRank: number;
      /** Items the caller's clearance can clear, newest activity first. */
      yours: DecisionItem[];
      /** Waiting items above the caller's clearance — visible, not actionable. */
      others: DecisionItem[];
    }
  | { ok: false; message: string };

function roleFor(rank: number): RoleValue | null {
  const step = ROLE_LADDER.find((r) => r.rank >= rank);
  return step ? step.value : null;
}

export async function loadDecisionInbox(ctx: Ctx): Promise<DecisionInbox> {
  const { supabase, t } = ctx;

  const orgId = await ctx.getOrgId();
  if (!orgId) return { ok: false, message: t("decisions.noOrg") };

  /* The caller's clearance in THIS org, from the function 0003 built for
     explaining refusals. One row per membership; the ranks are the database's
     own numbers, so no threshold is restated here. */
  const { data: who, error: whoError } = await supabase.rpc("karant_whoami");
  if (whoError) return { ok: false, message: t("decisions.loadFailed", { error: whoError.message }) };
  const membership = (who ?? []).find((w) => w.org_id === orgId);
  const callerRank = membership?.clearance ?? 0;

  let waiting: WorkflowSummary[];
  try {
    waiting = await loadOrgWaiting(supabase, orgId);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return { ok: false, message: t("decisions.loadFailed", { error: message }) };
  }

  /* One query for every open ask behind the waiting rows. RLS's `sel` policy
     shows a junior the ask it will not let them answer — deliberate (0003):
     visibility is not the thing being restricted, so neither is it here. */
  const askIds = waiting
    .map((w) => w.pendingAskId)
    .filter((x): x is string => x !== null);
  const askById = new Map<string, InboxAsk>();
  if (askIds.length > 0) {
    const { data, error } = await supabase
      .from("asks")
      .select("id, reason, risk_keys, headline, deadline, state")
      .in("id", askIds);
    if (error) return { ok: false, message: t("decisions.loadFailed", { error: error.message }) };
    for (const a of data ?? []) {
      if (a.state !== "open") continue;
      askById.set(a.id, {
        id: a.id,
        reason: a.reason,
        headline: a.headline,
        deadline: a.deadline,
        riskKeys: a.risk_keys ?? [],
      });
    }
  }

  const yours: DecisionItem[] = [];
  const others: DecisionItem[] = [];
  for (const w of waiting) {
    const ask = w.waitingReason === "ask" && w.pendingAskId ? (askById.get(w.pendingAskId) ?? null) : null;
    /* An ask's bar comes from its own reason and risk flags; a gate or a
       station decision mirrors the `upd` policy on `runs` — senior. */
    const requiredRank = ask ? requiredRankForAsk(ask.reason, ask.riskKeys) : CLEARANCE.SENIOR;
    const item: DecisionItem = {
      workflow: w,
      ask,
      requiredRank,
      requiredRole: roleFor(requiredRank),
      mine: callerRank >= requiredRank,
    };
    (item.mine ? yours : others).push(item);
  }

  return { ok: true, orgId, callerRank, yours, others };
}
