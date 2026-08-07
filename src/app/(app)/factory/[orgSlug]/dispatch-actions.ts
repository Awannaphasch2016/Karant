"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";
import { presign } from "@/lib/r2/sign";
import { workflowOutputKey } from "@/lib/factory/key";
import { buildZip } from "@/lib/factory/zip";
import { presignedGet } from "@/lib/factory/read";
import { SANDBOX_NOTICE_VERSION } from "@/lib/factory/sandbox-notice";

export type DispatchResult = { ok: true; jobId: string } | { ok: false; message: string };

/**
 * Hand a run's output to a runner.
 *
 * ---------------------------------------------------------------------------
 * IT PACKS ITS OWN ARCHIVE, RATHER THAN WAITING FOR GATE 7
 * ---------------------------------------------------------------------------
 *
 * Gate 7 builds the git-ready folder, and gate 5 is where a verdict is wanted —
 * so dispatching gate 7's archive would mean releasing a document before
 * anything had run against it, which is the ordering gates exist to prevent.
 *
 * This packs the stage-4 artifacts, and only those: the application, not the
 * README, not the spec, not the plan. A runner receives what it must execute
 * and nothing that describes it.
 *
 * ---------------------------------------------------------------------------
 * WHAT DOES NOT CROSS
 * ---------------------------------------------------------------------------
 *
 * The corpus, the requirements, the quotes, the attachments. `prompt/RUNNER.md`
 * §6 makes that the rule that closes the NDA question, and this is the only
 * place it could be broken — so the query below selects `stage = 4` and there
 * is no branch that widens it.
 */
export async function dispatchToRunner(runId: string): Promise<DispatchResult> {
  const t = await getT();
  const supabase = await createClient();

  const { data: run } = await supabase
    .from("runs")
    .select("id, org_id, client_id")
    .eq("id", runId)
    .maybeSingle();
  if (!run) return { ok: false, message: t("factory.error.runUnavailable") };

  /*
    A LIVE runner must exist before a job is queued.

    Queueing into an empty org would leave a run waiting on a machine nobody
    registered, and the interface would show "awaiting a runner" forever — the
    absence of a runner reported as patience. It is said now instead.
  */
  const { count: liveRunners } = await supabase
    .from("runners")
    .select("id", { count: "exact", head: true })
    .eq("org_id", run.org_id)
    .is("revoked_at", null);
  if (!liveRunners) return { ok: false, message: t("factory.error.noRunner") };

  /*
    IS THE CONSENT CURRENT? — the question only the app can ask, because the
    notice text lives in TypeScript and Postgres cannot read it.

    When every live runner is a sandbox, this org's generated code will reach a
    third party, so an acknowledgement of the CURRENT wording is required.
    Changing that wording therefore re-gates the feature rather than riding on
    consent somebody gave to different words.

    `runner_claim_job` refuses an unacknowledged sandbox too (0053). That check
    is version-agnostic and unbypassable; this one is version-aware and says so
    while a person is looking at the screen. Both are wanted.
  */
  const { count: selfHosted } = await supabase
    .from("runners")
    .select("id", { count: "exact", head: true })
    .eq("org_id", run.org_id)
    .eq("transport", "self_hosted")
    .is("revoked_at", null);

  if (!selfHosted) {
    const { data: acked } = await supabase.rpc("runner_sandbox_acknowledged", {
      check_org: run.org_id as string,
      p_version: SANDBOX_NOTICE_VERSION,
    });
    if (!acked) return { ok: false, message: t("factory.error.sandboxStale") };
  }

  const { data: parts } = await supabase
    .from("workflow_artifacts")
    .select("filename, r2_key")
    .eq("run_id", runId)
    .eq("stage", 4)
    .order("filename");
  if (!parts?.length) return { ok: false, message: t("factory.error.nothingToRun") };

  /* Read back from storage, never from a variable: the runner must execute what
     was STORED and what the run page shows, or the two can disagree. */
  const files: { path: string; content: string }[] = [];
  for (const part of parts) {
    const text = await presignedGet(part.r2_key as string);
    if (text === null) return { ok: false, message: t("factory.error.artifactUnreadable") };
    files.push({ path: String(part.filename), content: text });
  }

  const archive = buildZip(files);
  const sourceKey = workflowOutputKey(run.org_id as string, runId, "runner-source.zip");
  const put = await fetch(presign({ method: "PUT", key: sourceKey }), {
    method: "PUT",
    body: archive as BodyInit,
  });
  if (!put.ok) {
    return { ok: false, message: t("factory.error.dispatchFailed", { error: String(put.status) }) };
  }

  const { data: { user } } = await supabase.auth.getUser();
  const { data: job, error } = await supabase
    .from("runner_jobs")
    .insert({
      org_id: run.org_id,
      run_id: runId,
      source_key: sourceKey,
      created_by: user?.id ?? null,
    })
    .select("id")
    .single();
  if (error || !job) {
    return { ok: false, message: t("factory.error.dispatchFailed", { error: error?.message ?? "" }) };
  }

  /*
    Recorded, and CHECKED. A refused write reports success affecting zero rows,
    which is how three writes in this codebase did nothing for weeks.
  */
  const { error: eventError } = await supabase.from("run_events").insert({
    org_id: run.org_id,
    client_id: run.client_id,
    run_id: runId,
    type: "artifact.written",
    payload: { dispatched: String(job.id), files: files.length, sha: createHash("sha256").update(Buffer.from(archive)).digest("hex").slice(0, 12) },
  });
  if (eventError) {
    return { ok: false, message: t("factory.error.eventFailed", { error: eventError.message }) };
  }

  revalidatePath("/factory");
  return { ok: true, jobId: job.id as string };
}
