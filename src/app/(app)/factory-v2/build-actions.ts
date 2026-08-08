"use server";

import { createClient } from "@/lib/supabase/server";
import { downloadUrl } from "@/lib/factory/engine";

/**
 * What a runner reported for one run — read, never asserted.
 *
 * -----------------------------------------------------------------------------
 * THE LOG IS FETCHED ON THE SERVER, AND THE KEY NEVER REACHES THE BROWSER
 * -----------------------------------------------------------------------------
 *
 * `runner_jobs.log_key` is an R2 object key. A key is not a capability — the
 * signed URL is — but handing one to a browser puts a value in a DOM that only
 * the server has any business holding, and every other read path in this
 * product signs on the server for the same reason.
 *
 * RLS decides visibility: `runner_jobs_sel` (0049) is
 * `run.project_id = any(visible_project_ids())`, so this returns nothing for a
 * run the caller cannot see, and there is no second copy of that rule here.
 *
 * -----------------------------------------------------------------------------
 * A MISSING LOG IS A REPORTED FACT, NOT AN EMPTY PANEL
 * -----------------------------------------------------------------------------
 *
 * `logMissing` separates "the runner stored nothing" from "the fetch failed".
 * They look identical on screen and have completely different fixes, and this
 * product's whole discipline is that absence is reported as absence.
 */
export type BuildState = {
  jobId: string;
  state: string;
  runnerLabel: string | null;
  exitCode: number | null;
  phase: string | null;
  lastError: string | null;
  endedAt: string | null;
  /** Null when there is nothing to show; a string when there is. */
  log: string | null;
  /** A key was recorded and the object could not be read. */
  logMissing: boolean;
};

export async function readBuild(runId: string): Promise<BuildState | null> {
  const supabase = await createClient();

  /*
    The newest job for this run. A run can be packed more than once — going back
    a gate repacks — and the panel is about the latest attempt. `.limit(1)` and
    not `.maybeSingle()`: that helper ERRORS on two rows rather than returning
    the newer one, which is the wrong call on any table a stage can write twice.
  */
  const { data: rows } = await supabase
    .from("runner_jobs")
    .select("id, state, summary, log_key, last_error, ended_at, runner_id")
    .eq("run_id", runId)
    .order("created_at", { ascending: false })
    .limit(1);

  const job = rows?.[0];
  if (!job) return null;

  /*
    The runner's LABEL, so the panel can name who executed this. Karant did not,
    and RUNNER.md section 7 requires every claim to name the machine. A separate
    query because `runners` is admin-readable only — a person who can see the
    run may not be able to see the runner, and that is a narrower answer rather
    than an error.
  */
  let runnerLabel: string | null = null;
  if (job.runner_id) {
    const { data: runner } = await supabase
      .from("runners").select("label").eq("id", job.runner_id).limit(1);
    runnerLabel = (runner?.[0]?.label as string) ?? null;
  }

  const summary = (job.summary ?? {}) as {
    exitCode?: number; phase?: string; log?: boolean;
  };

  let log: string | null = null;
  let logMissing = false;
  if (job.log_key) {
    try {
      const res = await fetch(downloadUrl(job.log_key as string, "build.log", "text/plain"));
      if (res.ok) log = await res.text();
      else logMissing = true;
    } catch {
      logMissing = true;
    }
  } else if (summary.log === false) {
    /* The runner told us the upload failed. Different from "no key yet". */
    logMissing = true;
  }

  return {
    jobId: job.id as string,
    state: job.state as string,
    runnerLabel,
    exitCode: typeof summary.exitCode === "number" ? summary.exitCode : null,
    phase: typeof summary.phase === "string" ? summary.phase : null,
    lastError: (job.last_error as string | null) ?? null,
    endedAt: (job.ended_at as string | null) ?? null,
    log,
    logMissing,
  };
}
