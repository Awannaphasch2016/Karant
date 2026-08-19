"use server";

import { createClient } from "@/lib/supabase/server";
import { downloadUrl } from "@/lib/factory/engine";
import { buildAvailability } from "@/lib/factory/local-build";
import { BUILD_LOG_NAME } from "@/lib/factory/formats";

/**
 * The build log for one run, read back from storage.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS IS NOT A RUNNER JOB ANY MORE
 * -----------------------------------------------------------------------------
 *
 * It used to read `runner_jobs` and report `queued` — a state that stayed
 * `queued` for ever unless somebody registered a runner and left a daemon
 * running. Nobody ever did, so every finished run carried a panel explaining at
 * length that nothing had happened and nothing would.
 *
 * The build now runs at station 9, in the Karant process itself, wherever that
 * process has a filesystem. So there is no queue, no claim, no daemon, and no
 * credential — just a log, or an honest sentence about why there is none.
 *
 * -----------------------------------------------------------------------------
 * THREE ANSWERS, NEVER TWO
 * -----------------------------------------------------------------------------
 *
 *   a log        something was built and this is what it said
 *   a reason     nothing was built, and this is why — on Vercel, always
 *   nothing      no build has been attempted yet on this run
 *
 * The middle one is the one that matters. An empty panel and "this deployment
 * cannot build anything" look identical if the second is not written down.
 */
export type BuildLog = {
  /** The captured output, or null when no build has produced any. */
  log: string | null;
  /** Why no build ran here. Null when one did. */
  unavailable: string | null;
};

export async function readBuild(runId: string): Promise<BuildLog | null> {
  const supabase = await createClient();

  const { data: rows } = await supabase
    .from("workflow_artifacts")
    .select("r2_key")
    .eq("run_id", runId)
    .eq("filename", BUILD_LOG_NAME)
    .limit(1);

  const availability = buildAvailability();
  const unavailable = availability.available ? null : availability.reason;

  const key = rows?.[0]?.r2_key as string | undefined;
  if (!key) {
    /* No log yet. On a machine that cannot build, say so — otherwise the panel
       is blank and blankness reads as "fine". */
    return unavailable ? { log: null, unavailable } : null;
  }

  try {
    const res = await fetch(downloadUrl(key, BUILD_LOG_NAME, "text/plain"));
    if (!res.ok) return { log: null, unavailable };
    return { log: await res.text(), unavailable };
  } catch {
    return { log: null, unavailable };
  }
}
