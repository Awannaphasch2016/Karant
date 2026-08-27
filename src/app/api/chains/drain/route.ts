/**
 * The chain drain. Sends what the outbox trigger recorded.
 *
 * prompt/CHAINS.md §2 and §9 Phase 2. `supabase/migrations/0062_chain_outbox.sql`
 * is the schema this calls, and its header is the reasoning.
 *
 * -----------------------------------------------------------------------------
 * IDENTITY — A PERSON'S REQUEST, NOT A BACKGROUND JOB
 * -----------------------------------------------------------------------------
 *
 * This runs as the SIGNED-IN USER. Every function it calls requires a non-null
 * `auth.uid()`, refuses `is_agent()`, and is scoped by `visible_project_ids()`
 * and clearance. There is no worker principal and no service-role key — the same
 * doctrine `api/ingest/drain` states: "a standalone reaper would have no
 * principal to act as."
 *
 * That fits chains better than a cron would, and the reason is not a compromise.
 * A gate opens BECAUSE A PERSON CLICKED, so a signed-in user is present at the
 * exact moment an enqueue needs sending. The drain is a post-commit step on the
 * request that opened the gate. Chains still advance unattended BETWEEN gates —
 * Inngest does that, and this route is not involved.
 *
 * -----------------------------------------------------------------------------
 * THIS ROUTE IS **NOT** EXCLUDED FROM MIDDLEWARE, AND api/inngest IS
 * -----------------------------------------------------------------------------
 *
 * The two adjacent routes want opposite things and it is worth being explicit,
 * because they differ by one letter and a reader will assume they match.
 *
 *   api/inngest  — Inngest calls US. No session cookie; a signature instead.
 *                  EXCLUDED from the matcher, or middleware answers every call
 *                  with a redirect to /login and the sync silently never happens.
 *   api/chains/* — WE call Postgres as the person. The session cookie is the
 *                  whole point. NOT excluded, and adding it would strip the
 *                  identity every RPC below depends on.
 *
 * -----------------------------------------------------------------------------
 * WHAT IT DOES NOT DO
 * -----------------------------------------------------------------------------
 *
 * The event it sends, `karant/chain.advance`, has no consumer yet. The function
 * that walks a chain's stations is Phase 3. Until then this route delivers
 * pointers to an event nothing handles — which is inert, and is the honest state
 * rather than a bug. Stated here so the first person to run it is not surprised
 * by a green result that moves nothing.
 */
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { inngest } from "@/lib/inngest/client";

export const runtime = "nodejs";

/**
 * Stated, not inherited — the same reasoning as `api/inngest/route.ts`. Every
 * other route in this repository takes whatever the platform default currently
 * is, which is a number nobody chose.
 */
export const maxDuration = 300;

/** Comfortably inside maxDuration, and inside the 5-minute outbox lease. */
const BUDGET_MS = 240_000;

/**
 * How many pointers to lease at once.
 *
 * `chain_outbox_claim` refuses anything above 50, and the ceiling is not
 * arbitrary: a claim must be RESOLVABLE inside the lease. Each row costs one
 * HTTP call to Inngest plus a round trip to mark it, so a batch sized past the
 * lease guarantees that late marks fail and messages that already arrived are
 * sent twice.
 */
const CLAIM_BATCH = 20;

type Outcome =
  | { id: number; runId: string; state: "sent" }
  | { id: number; runId: string; state: "send_failed"; error: string }
  | { id: number; runId: string; state: "mark_lost"; note: string };

export async function POST(request: NextRequest) {
  try {
    return await drain(request);
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : String(err),
        where: "chain-drain",
        stack: err instanceof Error ? err.stack?.split("\n").slice(0, 6) : undefined,
      },
      { status: 500 },
    );
  }
}

async function drain(request: NextRequest) {
  const startedAt = Date.now();
  const supabase = await createClient();

  const { data: whoami, error: whoamiError } = await supabase.rpc("karant_whoami");
  if (whoamiError) return NextResponse.json({ error: whoamiError.message }, { status: 401 });
  if (!whoami?.[0]) return NextResponse.json({ error: "No organisation." }, { status: 403 });

  let limit = Number.POSITIVE_INFINITY;
  try {
    const body = await request.json();
    if (Number.isFinite(body?.limit) && body.limit > 0) limit = Math.floor(body.limit);
  } catch {
    /* an empty body means "send everything I can see" */
  }

  /*
    ---------------------------------------------------------------------------
    THE LEASE REAPER FIRST. THE ORPHAN REAPER LAST. THAT ORDER IS DELIBERATE.
    ---------------------------------------------------------------------------

    `reap_stale_chain_outbox` RETURNS work — it takes back pointers whose lease
    expired, so this pass can pick them up. Running it first is free capacity.

    `reap_orphaned_chains` CREATES work — it writes a fresh pointer for a run
    where a person opened a gate and no pointer followed. Running that first
    would spend budget enlarging a queue this pass cannot finish, and 0062's
    header already warns that an unbounded reaper against this table is a
    stampede with positive feedback into the attempts ceiling. It runs at the
    END, so what it finds is waiting for the NEXT call rather than competing
    with the work already in hand.
  */
  const { data: reaped, error: reapError } = await supabase.rpc("reap_stale_chain_outbox", {
    p_limit: 100,
  });
  if (reapError) {
    return NextResponse.json({ error: `Could not reap stale pointers: ${reapError.message}` }, { status: 500 });
  }

  const outcomes: Outcome[] = [];
  let budgetExhausted = false;

  for (;;) {
    if (Date.now() - startedAt > BUDGET_MS || outcomes.length >= limit) {
      budgetExhausted = true;
      break;
    }

    const remaining = Math.min(CLAIM_BATCH, Number.isFinite(limit) ? limit - outcomes.length : CLAIM_BATCH);
    const { data: claimed, error: claimError } = await supabase.rpc("chain_outbox_claim", {
      p_limit: Math.max(1, remaining),
    });
    if (claimError) {
      return NextResponse.json({ error: `Could not claim pointers: ${claimError.message}` }, { status: 500 });
    }
    if (!claimed?.length) break;

    for (const row of claimed) {
      const id = row.out_id as unknown as number;
      const runId = row.out_run_id as unknown as string;

      try {
        /*
          THE MESSAGE IS A POINTER. CHAINS.md §1.1.

          `{ run_id }` and nothing else — no station number, no counters, no
          token, no prior output. The handler re-reads the runs row and derives
          everything, which is what makes a duplicate delivery harmless BETWEEN
          stations and keeps every vendor limit irrelevant.
        */
        await inngest.send({ name: "karant/chain.advance", data: { run_id: runId } });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        /*
          Report the failure to the database, which clears the claim and — at the
          attempt ceiling — retires the pointer so it stops holding the
          one-pending-per-run slot. The return value is checked because
          `mark_error` refuses a claim this caller does not hold.
        */
        const { error: markErr } = await supabase.rpc("chain_outbox_mark_error", {
          p_id: id,
          p_error: message,
        });
        outcomes.push({
          id, runId, state: "send_failed",
          error: markErr ? `${message} (and the failure could not be recorded: ${markErr.message})` : message,
        });
        continue;
      }

      /*
        SEND SUCCEEDED. NOW RECORD IT — AND THE ORDER CANNOT BE REVERSED.

        A crash between these two lines leaves a pointer that was delivered and
        not marked. The lease reaper returns it and it is sent again: at-least-
        once, which §1.1 says is harmless between stations because the handler
        re-reads the row.

        The reverse order would mark a pointer sent that was never delivered —
        and NOTHING would notice, because a sent row leaves both the claim
        predicate and the lease reaper's. Only `reap_orphaned_chains` could
        recover it, a whole idle window later.
      */
      const { data: marked, error: markError } = await supabase.rpc("chain_outbox_mark_sent", { p_id: id });
      if (markError) {
        return NextResponse.json(
          { error: `Sent, but could not record it: ${markError.message}`, runId },
          { status: 500 },
        );
      }
      if (marked === false) {
        /*
          The RPC returning false is not an error. It means the row did not match
          — the lease expired mid-batch, or another drain took it. The event IS
          delivered; the pointer will be re-sent, and the handler's re-read makes
          that safe. Reported distinctly because a silent `false` here is how a
          duplicate send becomes invisible.
        */
        outcomes.push({
          id, runId, state: "mark_lost",
          note: "Delivered, but the claim was no longer live — this pointer will be sent again.",
        });
        continue;
      }

      outcomes.push({ id, runId, state: "sent" });
    }
  }

  /* Creates work for the next call. See the note above the lease reaper. */
  const { data: orphans, error: orphanError } = await supabase.rpc("reap_orphaned_chains", {
    p_idle: "15 minutes",
    p_limit: 100,
  });
  if (orphanError) {
    return NextResponse.json({ error: `Could not reap orphaned chains: ${orphanError.message}` }, { status: 500 });
  }

  return NextResponse.json({
    sent: outcomes.filter((o) => o.state === "sent").length,
    failed: outcomes.filter((o) => o.state === "send_failed").length,
    markLost: outcomes.filter((o) => o.state === "mark_lost").length,
    leasesReclaimed: reaped ?? 0,
    orphansEnqueued: orphans ?? 0,
    budgetExhausted,
    outcomes,
    /*
      No verdict. This says what happened. A `sent` count means events reached
      Inngest — NOT that any function ran: a wrong signing key and Vercel
      Deployment Protection both make send() resolve while nothing executes,
      which is why `reap_orphaned_chains` exists at all.
    */
  });
}
