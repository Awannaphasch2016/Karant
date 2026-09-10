import "server-only";
import type { Ctx } from "@/lib/api/ctx";

/**
 * Stopping a run — the ONE DOOR module (docs/adr/0006-one-door.md). Lifted
 * from `app/(app)/agents/actions.ts` on 2026-08-21; the thin action there and
 * `app/api/v1/runs/[runId]/stop/route.ts` both call this.
 *
 * -----------------------------------------------------------------------------
 * `abandoned`, NOT A DELETE
 * -----------------------------------------------------------------------------
 *
 * `runs.status` has carried six values since `0001`, and `abandoned` is the one
 * that means "a person stopped this". Deleting the row would take the
 * `usage_ledger` rows, the `run_events` and the `workflow_artifacts` with it —
 * and the money was already spent. A stopped run that leaves no trace is a bill
 * nobody can reconcile.
 *
 * So "clear" means it leaves the live list, not that it leaves the database.
 * `/agents` filters on `LIVE_STATES`, so an abandoned run drops out of "Running"
 * and appears under finished, with everything it produced still downloadable.
 *
 * -----------------------------------------------------------------------------
 * IT CANNOT INTERRUPT WORK ALREADY IN FLIGHT
 * -----------------------------------------------------------------------------
 *
 * This marks the row. A model call already sent to a vendor will still complete
 * and will still be billed — there is no cancel to send. What the mark does is
 * stop the NEXT station: Factory V2 reads the status before each call, so a run
 * stopped at station 6 does not pay for 8.
 *
 * That distinction belongs on screen. "Stop" that silently fails to refund an
 * in-flight call would be read as a cancel button that does not work.
 *
 * -----------------------------------------------------------------------------
 * ONLY A RUN THAT IS LIVE
 * -----------------------------------------------------------------------------
 *
 * The filter names the three live states, so pressing Stop on a run that
 * finished a second ago cannot rewrite `done` to `abandoned` and lose the fact
 * that it succeeded. UPDATE on `runs` also requires clearance >= 20 (0003), and
 * PostgREST reports that refusal as success-affecting-zero-rows — so the row
 * count is what decides, not the absence of an error.
 */
export type StopResult = { ok: true } | { ok: false; message: string };

export async function stopRun(ctx: Ctx, runId: string): Promise<StopResult> {
  const { supabase, t } = ctx;

  const { data, error } = await supabase
    .from("runs")
    .update({ status: "abandoned", ended_at: new Date().toISOString() })
    .eq("id", runId)
    .in("status", ["queued", "running", "blocked_ask"])
    .select("id");

  if (error) return { ok: false, message: t("agents.stop.failed", { error: error.message }) };
  if (!data?.length) return { ok: false, message: t("agents.stop.refused") };

  ctx.revalidate("/agents");
  ctx.revalidate(`/agents/${runId}`);
  return { ok: true };
}
