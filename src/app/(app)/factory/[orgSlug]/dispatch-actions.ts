"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";
import { BUILD_LOG_NAME, MEDIA_TYPES } from "@/lib/factory/formats";
import { putArtifact } from "@/lib/factory/engine";
import { presignedGet } from "@/lib/factory/read";
import { buildLocally, buildAvailability } from "@/lib/factory/local-build";

/**
 * Gate 5 builds the artifact, here.
 *
 * =============================================================================
 * THIS REPLACED A DISPATCH TO A RUNNER THAT NOBODY EVER REGISTERED
 * =============================================================================
 *
 * `dispatchToRunner` zipped the stage-4 files, uploaded them, and queued a row
 * in `runner_jobs` for a daemon to claim. It was correct, it was tested, and it
 * never ran once — registering a runner meant creating an ordinary account for
 * the machine, adding it to the org as a `junior` with no projects, issuing a
 * `krnr_v1` token and leaving a process running. Nobody did that, so gate 5
 * offered a button whose honest outcome was "awaiting a runner", for ever.
 *
 * The isolation that ceremony bought was real and was not being paid for by
 * anybody. So the build happens in Karant's own process now, the same way
 * Factory V2 does it, and the two share `local-build.ts` — because two ways of
 * answering "did it build" is two answers.
 *
 * -----------------------------------------------------------------------------
 * WHAT IS GIVEN UP, SAID PLAINLY
 * -----------------------------------------------------------------------------
 *
 * There is no container. `npm install` runs `postinstall` scripts from the
 * registry and the generated code runs, both with the privileges of whatever
 * started Karant. `--ignore-scripts` is the one protection available without a
 * container and `local-build.ts` applies it.
 *
 * On Vercel this refuses outright and says why — read-only filesystem, no npm,
 * seconds of runtime. `prompt/RUNNER.md` keeps the isolated design for anybody
 * who needs generated code that cannot reach their filesystem.
 */

export type DispatchResult = { ok: true } | { ok: false; message: string };

export async function buildAtGateFive(runId: string): Promise<DispatchResult> {
  const t = await getT();
  const supabase = await createClient();

  /*
    ASKED BEFORE ANYTHING IS READ. On Vercel there is no point fetching a
    megabyte of source to discover we cannot compile it, and the reason a
    person needs is the same either way.
  */
  const availability = buildAvailability();
  if (!availability.available) {
    return { ok: false, message: availability.reason };
  }

  const { data: run } = await supabase
    .from("runs")
    .select("id, org_id")
    .eq("id", runId)
    .maybeSingle();
  if (!run) return { ok: false, message: t("factory.error.runUnavailable") };

  const { data: parts } = await supabase
    .from("workflow_artifacts")
    .select("filename, r2_key")
    .eq("run_id", runId)
    .eq("stage", 4)
    .order("filename");
  if (!parts?.length) return { ok: false, message: t("factory.error.nothingToRun") };

  /* Read back from STORAGE, never from a variable: what is compiled must be
     what the run page shows, or the two can disagree about the same run. */
  const files: { path: string; content: string }[] = [];
  for (const part of parts) {
    const text = await presignedGet(part.r2_key as string);
    if (text === null) return { ok: false, message: t("factory.error.artifactUnreadable") };
    files.push({ path: String(part.filename), content: text });
  }

  const outcome = await buildLocally(files);

  /*
    The log is an artifact, so it survives a refresh and travels in the archive.
    Replaced rather than appended — a gate can be built more than once, and two
    logs for one run is two answers to the same question.

    IT DID NOT TRAVEL IN THE ARCHIVE UNTIL 2026-08-20, and this comment is why
    nobody checked. It is written at `stage: 5` below, and gate 7 assembled its
    bundle from stages 2, 3 and 4 — so the log was dropped from every archive
    this factory ever produced, while a comment two lines from the insert said
    otherwise. `actions.ts` now fetches it by filename and gate 7 packs it at
    the root, which is where the README's banner tells the reader to look.
  */
  if (outcome.log) {
    try {
      const put = await putArtifact(run.org_id as string, runId, BUILD_LOG_NAME, outcome.log);
      await supabase.from("workflow_artifacts")
        .delete().eq("run_id", runId).eq("filename", BUILD_LOG_NAME);
      await supabase.from("workflow_artifacts").insert({
        org_id: run.org_id,
        run_id: runId,
        stage: 5,
        filename: BUILD_LOG_NAME,
        media_type: MEDIA_TYPES[".log"],
        byte_size: put.bytes,
        sha256: put.sha256,
        r2_key: put.r2Key,
      });
    } catch (err) {
      console.error("factory: build log not stored", err instanceof Error ? err.message : err);
    }
  }

  /*
    An EVENT, so the run's history records that a build was attempted and what
    it returned. `artifact.written` is one of `run_events`' existing types and
    is what a stored log is.
  */
  const { data: client } = await supabase
    .from("runs").select("client_id").eq("id", runId).maybeSingle();
  /* NOT NULL on run_events, so a missing client is a reason not to write the
     event rather than something to paper over with an empty string. */
  if (client?.client_id) await supabase.from("run_events").insert({
    org_id: run.org_id,
    client_id: client.client_id,
    run_id: runId,
    type: "artifact.written",
    function_id: 9,
    payload: {
      source: "factory_build",
      state: outcome.state,
      phase: outcome.phase,
      exitCode: outcome.exitCode,
      sha256: outcome.log ? createHash("sha256").update(outcome.log).digest("hex").slice(0, 16) : null,
    },
  });

  revalidatePath(`/factory`);

  if (outcome.state === "skipped") {
    return { ok: false, message: outcome.reason ?? t("factory.error.nothingToRun") };
  }
  /* A FAILED BUILD IS NOT A FAILED ACTION. The commands ran and reported; the
     log is stored and on screen. Returning an error here would put a red banner
     over a result the panel is already showing correctly. */
  return { ok: true };
}
