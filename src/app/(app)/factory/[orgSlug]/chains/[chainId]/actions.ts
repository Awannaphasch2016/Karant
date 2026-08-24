"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";

/**
 * Stopping a chain.
 *
 * The same shape as `agents/actions.ts`' `stopRun` — `abandoned`, not a
 * delete, for the same reason: `usage_ledger` rows point at the runs this
 * chain drove, and the money was already spent. This marks two rows, not
 * one, because a chain and its current line's run are two records of the
 * same request (0070_chains_of_one): leaving the run live would let someone
 * open it directly at `/factory-v2/[runId]` and keep advancing the exact
 * thing this button just stopped.
 *
 * Same limits as `stopRun`: it cannot interrupt a model call already in
 * flight, only stop the next one, and only a live chain
 * (`planning`/`running`/`blocked`) can be stopped — `run_chains`' UPDATE
 * policy also requires clearance >= 20 (0065), so a refusal on a live chain
 * means clearance, not status.
 */
export type StopResult = { ok: true } | { ok: false; message: string };

export async function stopChain(chainId: string): Promise<StopResult> {
  const t = await getT();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("run_chains")
    .update({ status: "abandoned", ended_at: new Date().toISOString() })
    .eq("id", chainId)
    .in("status", ["planning", "running", "blocked"])
    .select("id");

  if (error) return { ok: false, message: t("chains.stop.failed", { error: error.message }) };
  if (!data?.length) return { ok: false, message: t("chains.stop.refused") };

  /*
    Best-effort: the chain is already stopped regardless of whether this
    finds a live run to go with it (a chain can be sitting between lines
    with nothing currently running).
  */
  await supabase
    .from("runs")
    .update({ status: "abandoned", ended_at: new Date().toISOString() })
    .eq("chain_id", chainId)
    .in("status", ["queued", "running", "blocked_ask"]);

  revalidatePath("/chains");
  return { ok: true };
}
