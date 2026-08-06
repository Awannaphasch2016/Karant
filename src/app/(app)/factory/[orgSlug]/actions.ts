"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";
import { resolveModel } from "@/lib/ai/catalogue";
import { isSafeArtifactName } from "@/lib/factory/key";
import { runStage, mediaTypeFor, type Brief } from "@/lib/factory/engine";
import { allPassed } from "@/lib/factory/assert";
import { isFactoryArchive } from "@/lib/factory/formats";
import { GATE_COUNT, isKnownRow } from "@/lib/factory/config";
import { parseInputs } from "@/lib/factory/inputs";
import type { Json } from "@/lib/supabase/database.types";

/**
 * Narrow a value to `Json` by ACTUALLY converting it, not by asserting it.
 *
 * `as unknown as Json` would compile and prove nothing — `retrieve.ts` shipped
 * exactly that shape of promise over rows PostgREST never returned, and `id`
 * was `undefined` on every row for months with nothing to say so. A JSON round
 * trip is a real conversion: anything unserialisable is gone by the time the
 * type applies, so the type is describing what is there.
 */
function toJson(value: unknown): Json {
  return JSON.parse(JSON.stringify(value)) as Json;
}

export type FactoryResult = { ok: true; runId?: string } | { ok: false; message: string };

/**
 * Start a run, and open gate 1 in the same breath.
 *
 * Gate 1 is Draft and it has no work behind it — a run exists the moment it is
 * created. Writing the row anyway means every run has a complete gate log from
 * the beginning, and the brief has somewhere permanent to live: `run_gates.detail`
 * is append-only, so what was asked for cannot be edited after the fact to match
 * what came out.
 */
export async function startRun(input: {
  projectId: string;
  workflowRow: string;
  prompt: string;
  filename: string;
  inputs: string;
}): Promise<FactoryResult> {
  const t = await getT();
  const supabase = await createClient();

  const prompt = input.prompt.trim();
  if (prompt.length < 8) return { ok: false, message: t("factory.error.promptTooShort") };
  if (prompt.length > 4000) return { ok: false, message: t("factory.error.promptTooLong") };

  const filename = input.filename.trim();
  /* A space is the one rejection worth its own sentence: `greeting .html` is
     what a real person typed on 2026-08-06, and "that filename cannot be used"
     does not tell them which character to remove. */
  if (/\s/.test(filename)) return { ok: false, message: t("factory.error.filenameSpace") };
  if (!isSafeArtifactName(filename)) return { ok: false, message: t("factory.error.badFilename") };
  if (!mediaTypeFor(filename)) return { ok: false, message: t("factory.error.unsupportedFormat") };
  if (!isKnownRow(input.workflowRow)) return { ok: false, message: t("factory.error.unknownRow") };

  /* The project decides the org — it is a fact, where the cookie is a
     preference, and `runs`' composite FK (org_id, project_id) would reject a
     disagreement anyway. Same reasoning as the upload routes. */
  const { data: project } = await supabase
    .from("projects")
    .select("id, org_id, client_id")
    .eq("id", input.projectId)
    .maybeSingle();
  if (!project) return { ok: false, message: t("factory.error.projectUnavailable") };

  const { data: run, error } = await supabase
    .from("runs")
    .insert({
      org_id: project.org_id,
      client_id: project.client_id,
      project_id: project.id,
      mode: "run",
      workflow_row: input.workflowRow,
      prompt,
      status: "queued",
    })
    .select("id")
    .single();

  if (error || !run) return { ok: false, message: t("factory.error.startFailed", { error: error?.message ?? "" }) };

  const brief: Brief = { filename, values: parseInputs(input.inputs) };
  const { data: { user } } = await supabase.auth.getUser();

  const { error: gateError } = await supabase.from("run_gates").insert({
    org_id: project.org_id,
    run_id: run.id,
    stage: 1,
    opened_by: user?.id ?? "",
    detail: toJson(brief),
  });
  if (gateError) return { ok: false, message: t("factory.error.gateRefused", { error: gateError.message }) };

  revalidatePath("/factory");
  return { ok: true, runId: run.id as string };
}

/**
 * Open the next gate, and do that gate's work.
 *
 * ---------------------------------------------------------------------------
 * THE GATE ROW GOES IN FIRST, BEFORE ANY MODEL IS CALLED
 * ---------------------------------------------------------------------------
 *
 * `run_gates`' INSERT policy is the authorisation: it refuses an agent
 * unconditionally, refuses below clearance 20, refuses a run the caller cannot
 * see, and refuses while `factory_is_open()` is false. Doing paid work before
 * asking would mean spending money on a request the database was about to
 * decline — and the maintenance stop would arrive one model call too late.
 *
 * ---------------------------------------------------------------------------
 * A SECOND PRESS COSTS NOTHING
 * ---------------------------------------------------------------------------
 *
 * Two mechanisms, because there are two facts to protect.
 *
 *   The LOG is honest: a second press writes a second `run_gates` row. It
 *   happened, and an append-only record that quietly deduplicates is not a
 *   record of what a person did.
 *
 *   The CHARGE is not repeated: an artifact already present for the target
 *   stage is reused and no model is called. `usage_ledger`'s
 *   `{run_id}:stage.{n}` key is the backstop underneath that.
 */
export async function advanceGate(runId: string, target?: number): Promise<FactoryResult> {
  const t = await getT();
  const supabase = await createClient();

  const { data: run } = await supabase
    .from("runs")
    .select("id, org_id, project_id, prompt, status")
    .eq("id", runId)
    .maybeSingle();
  if (!run) return { ok: false, message: t("factory.error.runUnavailable") };

  const { data: gates } = await supabase
    .from("run_gates")
    .select("stage, detail")
    .eq("run_id", runId)
    .order("id", { ascending: false });

  const rows = gates ?? [];
  const current = rows.length ? Number(rows[0].stage) : 1;
  const next = target ?? current + 1;
  if (next < 1 || next > GATE_COUNT) return { ok: false, message: t("factory.error.noNextGate") };

  /* The brief lives on gate 1, which is the earliest row — the LAST of a
     descending list. Reading it from anywhere else would let a later stage
     rewrite what was asked for. */
  const first = rows[rows.length - 1];
  const detail = (first?.detail ?? {}) as Partial<Brief>;
  const brief: Brief = {
    filename: typeof detail.filename === "string" ? detail.filename : "output.txt",
    values: (detail.values as Record<string, string>) ?? {},
  };

  const { data: { user } } = await supabase.auth.getUser();

  // Authorisation first. See the header.
  const { error: gateError } = await supabase.from("run_gates").insert({
    org_id: run.org_id,
    run_id: runId,
    stage: next,
    opened_by: user?.id ?? "",
  });
  if (gateError) return { ok: false, message: t("factory.error.gateRefused", { error: gateError.message }) };

  /*
    Already produced? Then this is a second press, and it is free.

    `.limit(1)` rather than `.maybeSingle()`: a stage can legitimately hold more
    than one artifact once a run revisits a gate, and `maybeSingle` ERRORS on
    two rows rather than returning the newer — turning a repeat press into a
    failure with a PostgREST message nobody can act on.

    And the row has to be what THIS stage produces now. A run finished before
    the archive existed has a stage-7 `README.md`; reusing it would skip the
    packaging and hand back markdown under a button offering a folder — which
    is exactly what happened on 2026-08-06.
  */
  const { data: existingRows } = await supabase
    .from("workflow_artifacts")
    .select("id, filename, media_type, r2_key, stage")
    .eq("run_id", runId)
    .eq("stage", next)
    .order("created_at", { ascending: false })
    .limit(1);
  const prior = existingRows?.[0];
  const existing =
    prior && (next !== 7 || isFactoryArchive(prior.media_type)) ? prior : null;

  const { data: settings } = await supabase
    .from("ai_settings")
    .select("component_id, model_id")
    .in("component_id", ["answer"]);
  const picked = resolveModel("answer", settings?.[0]?.model_id ?? null);
  if (!picked) return { ok: false, message: t("factory.error.noModel") };
  if (picked.readiness === "not_ready") {
    return { ok: false, message: picked.holdReason ?? t("factory.error.noModel") };
  }

  /* The artifact Validate reads back. Gate 4's, never a later stage's README. */
  const { data: built } = await supabase
    .from("workflow_artifacts")
    .select("filename, r2_key, stage")
    .eq("run_id", runId)
    .eq("stage", 4)
    .maybeSingle();

  let latest: { filename: string; text: string; r2Key: string } | null = null;
  let bundle: { filename: string; text: string }[] = [];
  let priorAssertions: unknown[] = [];
  if ((next === 5 || next === 7) && built) {
    /* Read the object BACK rather than trusting what was generated in memory
       one request ago. An assertion run against a variable proves the variable;
       an assertion run against the stored bytes proves the file. */
    const { presignedGet } = await import("@/lib/factory/read");
    const text = await presignedGet(built.r2_key as string);
    if (text === null) return { ok: false, message: t("factory.error.artifactUnreadable") };
    latest = { filename: built.filename as string, text, r2Key: built.r2_key as string };
  }

  /*
    Gate 7 packs a git-ready folder, so it needs the working papers as TEXT and
    the verdicts as recorded — read back from R2 and from the row, never from a
    variable this request happens to hold. The archive is the thing a person
    keeps; it must describe what was actually stored.
  */
  if (next === 7) {
    const { presignedGet } = await import("@/lib/factory/read");
    const { data: papers } = await supabase
      .from("workflow_artifacts")
      .select("filename, r2_key, stage, validation")
      .eq("run_id", runId)
      .in("stage", [2, 3, 4])
      .order("stage");
    for (const row of papers ?? []) {
      if (Number(row.stage) === 4) {
        priorAssertions = Array.isArray(row.validation) ? row.validation : [];
        continue;
      }
      const text = await presignedGet(row.r2_key as string);
      if (text !== null) bundle.push({ filename: row.filename as string, text });
    }
  }

  /*
    EVERY THROW BECOMES A MESSAGE ON THE CARD.

    `runStage` returns for anything a person can act on, but the helpers under
    it throw — a malformed key, a storage refusal. Without this those reach Next
    as an unhandled server-action error and the reader gets a stack trace on a
    crash page instead of a sentence next to the button. Measured 2026-08-06:
    repacking a legacy run threw `Refusing to build a workflow key…` and took
    the whole page with it.

    The gate row is already written at this point, which is correct — a person
    did press, and the log says so whether or not the work behind it succeeded.
  */
  let outcome;
  try {
    outcome = existing
      ? ({ ok: true as const, usd: 0 })
      : await runStage({
          orgId: run.org_id as string,
          projectId: run.project_id as string,
          runId,
          stage: next,
          prompt: run.prompt as string,
          brief,
          modelId: picked.model.id,
          latest,
          bundle,
          assertions: priorAssertions as Parameters<typeof runStage>[0]["assertions"],
        });
  } catch (e) {
    return { ok: false, message: (e as Error).message.slice(0, 300) };
  }

  if (!outcome.ok) return { ok: false, message: outcome.message };

  if ("artifact" in outcome && outcome.artifact) {
    const a = outcome.artifact;
    await supabase.from("workflow_artifacts").insert({
      org_id: run.org_id,
      run_id: runId,
      stage: next,
      filename: a.filename,
      media_type: a.mediaType,
      byte_size: a.bytes ?? Buffer.byteLength(a.text, "utf8"),
      sha256: a.sha256,
      r2_key: a.r2Key,
      created_by: user?.id ?? null,
    });
  }

  if ("assertions" in outcome && outcome.assertions && built) {
    /* Only these two columns are grantable — 0047 gives `authenticated` a
       column-level UPDATE so an artifact's sha256 and key cannot be rewritten
       after it has been validated. */
    await supabase
      .from("workflow_artifacts")
      .update({
        validation: toJson(outcome.assertions),
        validated_ok: allPassed(outcome.assertions),
      })
      .eq("run_id", runId)
      .eq("stage", 4);
  }

  await supabase.from("run_events").insert({
    org_id: run.org_id,
    client_id: run.org_id,
    run_id: runId,
    type: "gate.opened",
    payload: { stage: next },
  });

  await supabase
    .from("runs")
    .update({
      status: next >= GATE_COUNT ? "done" : "running",
      last_event_at: new Date().toISOString(),
      ...(next >= GATE_COUNT ? { ended_at: new Date().toISOString() } : {}),
    })
    .eq("id", runId);

  revalidatePath("/factory");
  return { ok: true };
}

/**
 * Send a run back to Prebuild.
 *
 * Gate 5 failing is a FORK, not a wall (`prompt/FACTORY.md` §5). A junior who
 * meets a red screen with no next action files a ticket; one who meets two
 * buttons learns the system. `run_gates` has no unique key on (run_id, stage)
 * precisely so a gate can be opened a second time.
 */
export async function sendBack(runId: string): Promise<FactoryResult> {
  return advanceGate(runId, 3);
}
