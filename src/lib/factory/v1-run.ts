/**
 * The Software Factory (V1) gate loop, lifted out of
 * `app/(app)/factory/[orgSlug]/actions.ts` — docs/adr/0006-one-door.md.
 *
 * Same shape as `v2-run.ts`: everything Next-specific arrives through `Ctx`
 * (`supabase` as the signed-in user, `t`, `revalidate`), so the thin server
 * actions and the bearer routes under `app/api/v1/factory/` call ONE copy of
 * each operation. RLS is the authority in both transports — `run_gates`' INSERT
 * policy is what decides whether a gate opens, not anything here.
 *
 * Every design comment below moved with the code it explains.
 */

import type { Ctx } from "@/lib/api/ctx";
import { resolveModel } from "@/lib/ai/catalogue";
import { isSafeArtifactName } from "@/lib/factory/key";
import { runStage, mediaTypeFor, type Brief } from "@/lib/factory/engine";
import { presignedGet } from "@/lib/factory/read";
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
export type StartRunInput = {
  projectId: string;
  workflowRow: string;
  prompt: string;
  filename: string;
  inputs: string;
};

export type BriefInput = { prompt: string; filename: string; inputs: string };

export async function startRun(ctx: Ctx, input: StartRunInput): Promise<FactoryResult> {
  const { supabase, t } = ctx;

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
      /* 0069. STATED, never left to the default — a default that silently
         applied would rebuild the ambiguity this column exists to remove the
         first time somebody added a third machine. */
      engine: "factory",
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

  ctx.revalidate("/factory");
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
export async function advanceGate(ctx: Ctx, runId: string, target?: number): Promise<FactoryResult> {
  const { supabase, t } = ctx;

  const { data: run } = await supabase
    .from("runs")
    .select("id, org_id, client_id, project_id, prompt, status, workflow_row")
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

  /*
    The brief is the MOST RECENT gate-1 row.

    It was the earliest until 2026-08-07, which was right while a brief could
    not change and wrong the moment one could: editing writes a new gate-1 row —
    append-only, so both survive and the log shows the change — and reading the
    earliest would have kept using the superseded text while the interface
    showed the new one.

    Only gate 1 may carry a brief. A later stage cannot rewrite what was asked
    for, which is the property the original comment was protecting.
  */
  const first = rows.filter((r) => Number(r.stage) === 1)[0] ?? rows[rows.length - 1];
  const detail = (first?.detail ?? {}) as Partial<Brief>;
  const brief: Brief = {
    filename: typeof detail.filename === "string" ? detail.filename : "output.txt",
    values: (detail.values as Record<string, string>) ?? {},
  };

  /* What the person attached. Read for the gates that talk to a model; the
     others do not need it and should not pay to carry it. */
  let attachments: { filename: string; text: string | null; note: string | null }[] | undefined;
  if (next === 2 || next === 4) {
    const { data: att } = await supabase
      .from("run_attachments")
      .select("filename, extracted_text, extract_note")
      .eq("run_id", runId)
      .order("created_at");
    if (att?.length) {
      attachments = att.map((a) => ({
        filename: String(a.filename),
        text: (a.extracted_text as string | null) ?? null,
        note: (a.extract_note as string | null) ?? null,
      }));
    }
  }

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
  /*
    `.limit(1)` rather than `.maybeSingle()`, and the reason is the same one
    that bit the reuse check earlier: `maybeSingle` ERRORS on more than one row.
    A DOCUMENT run writes one stage-4 artifact; an APPLICATION writes one per
    file. So the moment multi-file output shipped, this returned null for every
    application — and gate 5's verdicts had nowhere to be stored, which
    presented as a Validate gate with no checks on it at all.

    `index.html` first, because the entry is what a reader opens and what the
    README points at.
  */
  const { data: builtRows } = await supabase
    .from("workflow_artifacts")
    .select("filename, r2_key, stage")
    .eq("run_id", runId)
    .eq("stage", 4)
    .order("filename")
    .limit(50);
  const built =
    builtRows?.find((r) => r.filename === "index.html") ?? builtRows?.[0] ?? null;

  let latest: { filename: string; text: string; r2Key: string } | null = null;
  let bundle: { filename: string; text: string }[] = [];
  let appFiles: { filename: string; text: string }[] | undefined;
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
    Gate 5 reads the application back out of storage, for the same reason it
    reads a single document back: an assertion against a variable proves the
    variable, and one against the stored bytes proves the FILES a person will
    unzip. The entry is whichever stored file the run recorded as the entry.
  */
  let bundleFiles: { path: string; content: string }[] | undefined;
  let bundleEntry: string | undefined;
  let droppedFiles: { path: string; why: string }[] | undefined;
  if (next === 5) {
    const { data: parts } = await supabase
      .from("workflow_artifacts")
      .select("filename, r2_key, media_type")
      .eq("run_id", runId)
      .eq("stage", 4)
      .order("created_at");
    if ((parts?.length ?? 0) > 1) {
      const { presignedGet } = await import("@/lib/factory/read");
      const loaded: { path: string; content: string }[] = [];
      for (const part of parts ?? []) {
        const text = await presignedGet(part.r2_key as string);
        if (text !== null) loaded.push({ path: String(part.filename), content: text });
      }
      if (loaded.length) {
        bundleFiles = loaded;
        bundleEntry =
          loaded.find((f) => f.path === "index.html")?.path ?? loaded[0].path;
      }
    }
  }

  /*
    Gate 4 builds FROM what gate 3 traced. Read back from the database rather
    than carried in memory: the document must be built from what is stored and
    shown on the matrix, so the two cannot disagree.
  */
  let tracedRows: Parameters<typeof runStage>[0]["tracedRows"];
  if (next === 4 || next === 5) {
    const { data: reqs } = await supabase
      .from("run_requirements")
      .select("id, ref, title, quote, citations")
      .eq("run_id", runId)
      .order("id");
    if (reqs?.length) {
      const { data: tcs } = await supabase
        .from("run_tests")
        .select("requirement_id, ref, title, expected")
        .eq("run_id", runId)
        .order("id");
      tracedRows = reqs.map((r) => ({
        ref: String(r.ref),
        title: String(r.title),
        quote: String(r.quote),
        filename: String(
          (Array.isArray(r.citations) ? (r.citations[0] as { filename?: string } | undefined) : undefined)?.filename ?? "",
        ),
        tests: (tcs ?? [])
          .filter((t) => Number(t.requirement_id) === Number(r.id))
          .map((t) => ({ ref: String(t.ref), title: String(t.title), expected: String(t.expected ?? "") })),
      }));
    }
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

    const built = (papers ?? []).filter((r) => Number(r.stage) === 4);
    for (const row of papers ?? []) {
      if (Number(row.stage) === 4) {
        if (Array.isArray(row.validation) && row.validation.length) {
          priorAssertions = row.validation;
        }
        continue;
      }
      const text = await presignedGet(row.r2_key as string);
      if (text !== null) bundle.push({ filename: row.filename as string, text });
    }

    /*
      AN APPLICATION IS MANY FILES, so gate 7 packs all of them under `output/`.
      With one file this is the document path unchanged; with four it is the
      calculator. `latest` carries the entry, which is what the README points a
      reader at.
    */
    if (built.length > 1) {
      const files: { filename: string; text: string }[] = [];
      for (const row of built) {
        const text = await presignedGet(row.r2_key as string);
        if (text !== null) files.push({ filename: String(row.filename), text });
      }
      appFiles = files;
      const entry = files.find((f) => f.filename === "index.html") ?? files[0];
      if (entry) latest = { filename: entry.filename, text: entry.text, r2Key: "" };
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
  /*
    GATE 5'S BUILD LOG, FETCHED SEPARATELY BECAUSE IT IS NOT A WORKING PAPER —
    stages 2/3/4 are collected above; build.log is written at stage 5 and never
    reached the archive until 2026-08-20 despite a comment saying it travels.
    It belongs at the ROOT, where the README's banner says to look; gate 7
    places it, this only supplies it. (Ported in the re-lift, 2026-08-28.)
  */
  let buildLog: string | null = null;
  {
    const { data: logRow } = await supabase
      .from("workflow_artifacts")
      .select("r2_key")
      .eq("run_id", runId)
      .eq("filename", "build.log")
      .limit(1)
      .maybeSingle();
    if (logRow?.r2_key) buildLog = await presignedGet(logRow.r2_key as string);
  }

  let outcome;
  try {
    outcome = existing
      ? ({ ok: true as const, usd: 0 })
      : await runStage({
          buildLog,
          orgId: run.org_id as string,
          projectId: run.project_id as string,
          runId,
          stage: next,
          prompt: run.prompt as string,
          brief,
          modelId: picked.model.id,
          latest,
          bundle,
          supabase,
          tracedRows,
          attachments,
          workflowRow: run.workflow_row as string | null,
          bundleFiles,
          bundleEntry,
          droppedFiles,
          appFiles,
          assertions: priorAssertions as Parameters<typeof runStage>[0]["assertions"],
        });
  } catch (e) {
    return { ok: false, message: (e as Error).message.slice(0, 300) };
  }

  if (!outcome.ok) return { ok: false, message: outcome.message };


  /*
    THE TRACED REQUIREMENTS AND THEIR TESTS.

    Delete-then-insert, never upsert — the same discipline as
    `write_test_cases()`. A run that revisits gate 3 has re-read the corpus and
    re-derived everything; merging an old requirement into a new sweep would
    leave a row whose quote was validated against passages this pass never saw.

    0048 grants DELETE and INSERT and no table-level UPDATE, so this is the only
    shape the policies permit — which is deliberate, not a coincidence.
  */
  if ("traced" in outcome && outcome.traced) {
    const traced = outcome.traced;
    await supabase.from("run_tests").delete().eq("run_id", runId);
    await supabase.from("run_requirements").delete().eq("run_id", runId);

    if (traced.requirements.length) {
      const { data: written, error: reqError } = await supabase
        .from("run_requirements")
        .insert(traced.requirements.map((r) => ({
          org_id: run.org_id,
          run_id: runId,
          ref: r.ref,
          title: r.title,
          quote: r.quote,
          area: r.area,
          /* The clause is not parsed out of the quote — nothing reliably does
             that across Thai numbering styles. `filename` plus the page is what
             a reader can actually check, and it is what the citation carries. */
          tor_clauses: [],
          citations: toJson([{
            documentId: r.documentId,
            chunkId: r.chunkId,
            filename: r.filename,
            page: r.page,
            citable: r.citable,
          }]),
        })))
        .select("id, ref");

      if (reqError) {
        return { ok: false, message: t("factory.error.tracedFailed", { error: reqError.message }) };
      }

      const idByRef = new Map((written ?? []).map((w) => [w.ref as string, w.id as number]));
      /* `flatMap` rather than map-then-filter: a test whose requirement did not
         land has nothing above it, and dropping it here is also what narrows
         `requirement_id` from `number | undefined` to `number`. 0048 makes the
         column NOT NULL, so this is what stops the insert failing wholesale —
         not what enforces the rule. */
      const rows = traced.tests.flatMap((tc) => {
        const requirement_id = idByRef.get(tc.requirementRef);
        if (typeof requirement_id !== "number") return [];
        return [{
          org_id: run.org_id as string,
          run_id: runId,
          requirement_id,
          ref: tc.ref,
          title: tc.title,
          steps: tc.steps || null,
          expected: tc.expected,
        }];
      });

      if (rows.length) {
        const { error: testError } = await supabase.from("run_tests").insert(rows);
        if (testError) {
          return { ok: false, message: t("factory.error.tracedFailed", { error: testError.message }) };
        }
      }
    }
  }

  /*
    A whole application: one row per file, so the run page can list them and
    gate 7 packs the tree from what was stored. `workflow_artifacts` has no
    unique key on (run_id, stage), which is what makes this legal.
  */
  if ("bundle" in outcome && outcome.bundle) {
    const { createHash } = await import("node:crypto");
    const { workflowOutputKey } = await import("@/lib/factory/key");
    const rows = outcome.bundle.files.map((f) => ({
      org_id: run.org_id as string,
      run_id: runId,
      stage: next,
      filename: f.path,
      media_type: mediaTypeFor(f.path) ?? "text/plain; charset=utf-8",
      byte_size: Buffer.byteLength(f.content, "utf8"),
      sha256: createHash("sha256").update(Buffer.from(f.content, "utf8")).digest("hex"),
      r2_key: workflowOutputKey(run.org_id as string, runId, f.path),
      created_by: user?.id ?? null,
    }));
    const { error: bundleError } = await supabase.from("workflow_artifacts").insert(rows);
    if (bundleError) {
      return { ok: false, message: t("factory.error.tracedFailed", { error: bundleError.message }) };
    }
  }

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

  /*
    CHECKED, because PostgREST reports a write RLS refused as a success
    affecting zero rows. This insert failed silently from 0046 until 0051 —
    `client_id` was being handed `org_id`, and there was no INSERT policy at all
    — and the only symptom was an empty audit trail nobody looked at.
  */
  const { error: eventError } = await supabase.from("run_events").insert({
    org_id: run.org_id,
    client_id: run.client_id,
    run_id: runId,
    type: "gate.opened",
    payload: { stage: next },
  });
  if (eventError) {
    return { ok: false, message: t("factory.error.eventFailed", { error: eventError.message }) };
  }

  await supabase
    .from("runs")
    .update({
      status: next >= GATE_COUNT ? "done" : "running",
      last_event_at: new Date().toISOString(),
      ...(next >= GATE_COUNT ? { ended_at: new Date().toISOString() } : {}),
    })
    .eq("id", runId);

  ctx.revalidate("/factory");
  return { ok: true };
}

/**
 * Send a run back to Prebuild.
 *
 * Gate 5 failing is a FORK, not a wall (`docs/spec/FACTORY.md` §5). A junior who
 * meets a red screen with no next action files a ticket; one who meets two
 * buttons learns the system. `run_gates` has no unique key on (run_id, stage)
 * precisely so a gate can be opened a second time.
 */
export async function sendBack(ctx: Ctx, runId: string): Promise<FactoryResult> {
  return advanceGate(ctx, runId, 3);
}


/**
 * Go back to a gate you have already opened.
 *
 * ---------------------------------------------------------------------------
 * GOING BACK INVALIDATES WHAT CAME AFTER, AND SAYS SO
 * ---------------------------------------------------------------------------
 *
 * A document built from a brief you have since changed is not a document about
 * anything. So everything produced at or after the target is deleted — and that
 * is the honest behaviour, because the alternative is a Release gate offering a
 * file that answers a question nobody asked any more.
 *
 * The GATE LOG keeps both presses. `run_gates` is append-only and has no unique
 * key on `(run_id, stage)` precisely so a run can revisit a gate, and a
 * `gate.reopened` event marks which of those visits was somebody changing their
 * mind rather than ordinary progress. What was produced is gone; the record
 * that it was produced, and by whom, is not.
 *
 * The database still decides whether it may happen: `run_gates`' INSERT policy
 * refuses an agent, refuses below clearance 20, and refuses while the factory
 * is closed. Going back is not a way around any of that.
 */
export async function goBack(ctx: Ctx, runId: string, target: number): Promise<FactoryResult> {
  const { supabase, t } = ctx;

  if (target < 1 || target >= GATE_COUNT) {
    return { ok: false, message: t("factory.error.noSuchGate") };
  }

  const { data: run } = await supabase
    .from("runs").select("id, org_id, client_id").eq("id", runId).maybeSingle();
  if (!run) return { ok: false, message: t("factory.error.runUnavailable") };

  const { data: { user } } = await supabase.auth.getUser();

  /* Recorded BEFORE anything is destroyed, so a failure halfway leaves a log
     saying what was attempted rather than a silent gap. CHECKED, because a
     refused write reports success. */
  const { error: eventError } = await supabase.from("run_events").insert({
    org_id: run.org_id,
    client_id: run.client_id,
    run_id: runId,
    type: "gate.reopened",
    payload: { stage: target },
  });
  if (eventError) {
    return { ok: false, message: t("factory.error.eventFailed", { error: eventError.message }) };
  }

  /*
    COUNTED, not assumed. Until 0051 `workflow_artifacts` had no DELETE policy
    and no DELETE grant, so this removed nothing and going back left every stale
    artifact in place — while the interface said it had destroyed them.
  */
  const { error: delError } = await supabase
    .from("workflow_artifacts").delete().eq("run_id", runId).gte("stage", target);
  if (delError) {
    return { ok: false, message: t("factory.error.eventFailed", { error: delError.message }) };
  }

  /* Requirements and their tests belong to gate 3. Going back past it means
     they will be re-traced against the corpus as it is now. */
  if (target <= 3) {
    await supabase.from("run_tests").delete().eq("run_id", runId);
    await supabase.from("run_requirements").delete().eq("run_id", runId);
  }

  await supabase
    .from("runs")
    .update({ status: "running", ended_at: null, last_event_at: new Date().toISOString() })
    .eq("id", runId);

  /* Gate 1 has no work behind it: a run exists, and the person is going back to
     change the brief. Anything else re-runs that stage. */
  if (target === 1) {
    const { error } = await supabase.from("run_gates").insert({
      org_id: run.org_id, run_id: runId, stage: 1, opened_by: user?.id ?? "",
    });
    if (error) return { ok: false, message: t("factory.error.gateRefused", { error: error.message }) };
    ctx.revalidate("/factory");
    return { ok: true };
  }

  return advanceGate(ctx, runId, target);
}

/**
 * Change the brief, and start again from Draft.
 *
 * The new brief is a NEW gate-1 row rather than an edit of the old one, because
 * `run_gates` is append-only: what a person asked for at 16:23 is a fact, and
 * a record that quietly becomes what they asked for at 16:41 is not a record.
 * `advanceGate` reads the most recent gate-1 detail, so the new text is what
 * every later gate works from.
 */
export async function editBrief(ctx: Ctx, runId: string, input: BriefInput): Promise<FactoryResult> {
  const { supabase, t } = ctx;

  const prompt = input.prompt.trim();
  if (prompt.length < 8) return { ok: false, message: t("factory.error.promptTooShort") };
  if (prompt.length > 4000) return { ok: false, message: t("factory.error.promptTooLong") };

  const filename = input.filename.trim();
  if (/\s/.test(filename)) return { ok: false, message: t("factory.error.filenameSpace") };
  if (!isSafeArtifactName(filename)) return { ok: false, message: t("factory.error.badFilename") };
  if (!mediaTypeFor(filename)) return { ok: false, message: t("factory.error.unsupportedFormat") };

  const { data: run } = await supabase
    .from("runs").select("id, org_id").eq("id", runId).maybeSingle();
  if (!run) return { ok: false, message: t("factory.error.runUnavailable") };

  const back = await goBack(ctx, runId, 1);
  if (!back.ok) return back;

  const { data: { user } } = await supabase.auth.getUser();
  const brief: Brief = { filename, values: parseInputs(input.inputs) };

  const { error } = await supabase.from("run_gates").insert({
    org_id: run.org_id, run_id: runId, stage: 1,
    opened_by: user?.id ?? "", detail: toJson(brief),
  });
  if (error) return { ok: false, message: t("factory.error.gateRefused", { error: error.message }) };

  await supabase.from("runs").update({ prompt }).eq("id", runId);
  ctx.revalidate("/factory");
  return { ok: true };
}
