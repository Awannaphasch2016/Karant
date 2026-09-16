/**
 * The Factory V2 run loop, extracted from `factory-v2/actions.ts` so it can be
 * driven by more than a browser.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS IS A LIB MODULE AND NOT A SERVER ACTION
 * -----------------------------------------------------------------------------
 *
 * The orchestration used to live inside a `"use server"` file, which meant the
 * only thing that could walk a run was a person clicking through /factory-v2 —
 * the functions were bound to cookie auth and `next/cache` at import time. An
 * agent, a script, or an HTTP client had no path to the loop at all.
 *
 * Everything Next-specific now arrives through `V2Ctx`:
 *
 *   supabase    any AUTHENTICATED client — the cookie client in the app, a
 *               bearer-token client in the API. Never service-role: every
 *               query here runs under RLS as the signed-in user, and that is
 *               the security model, not a transport detail.
 *   t           the caller's translator. The app passes the cookie locale;
 *               the API answers in English.
 *   revalidate  Next's revalidatePath inside the app; a no-op elsewhere,
 *               because there is no page cache to invalidate.
 *   getOrgId    the caller's org. Cookie-derived in the app (getCurrentOrg),
 *               queried from org_members in the API.
 *
 * The wrappers in `factory-v2/actions.ts` bind the cookie context and nothing
 * else — behaviour through the UI is unchanged, and the API routes under
 * `app/api/factory-v2/` bind the bearer context to the same functions, so
 * there is exactly one copy of the loop for two transports to drift from.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { Translate } from "@/lib/i18n/dictionary";
import {
  WORKFLOW_TYPES,
  functionNumber,
  FUNCTION_IDS,
  gateForStation,
  stationNoteName,
  STATION_NOTE_PREFIX,
  archivePathForNote,
  stationOfNote,
  STATION_BRIEF,
  STATION_SYSTEM,
  EXECUTE_DOCUMENTS_SYSTEM,
  EXECUTE_ISO_DOCUMENTS_SYSTEM,
  EXECUTE_SYSTEM,
  V2_SOURCE,
  DELIVERABLE_STAGE,
  ARCHIVE_STAGE,
} from "@/lib/factory/v2-model";
import { callModel } from "@/lib/ai/client";
import { resolveModel } from "@/lib/ai/catalogue";
import { estimateStationUsd } from "@/lib/factory/spend-estimate";
import { RUN_BUDGET_USD } from "@/lib/factory/config";
import { recordUsage, usageKey } from "@/lib/usage/ledger";
import { putArtifact, putBytes, downloadUrl } from "@/lib/factory/engine";
import { validateBundle, type ProposedFile } from "@/lib/factory/bundle";
import {
  checkBuildability,
  shouldDispatchBuild,
  blockingOf,
  assessCoverage,
  describeReport,
  type Finding,
  type Coverage,
} from "@/lib/factory/buildability";
/* V2_BUNDLE_SYSTEM is deliberately NOT imported here any more: the line picks
   its own Execute prompt through line-deliverable.ts (#87 F9), and the shared
   constant opening "produces a REPOSITORY" is what shipped a Vite scaffold
   down the documentation line. The dead import outlived the fix. */
import { CLAUDE_MD_INSTRUCTION } from "@/lib/factory/v2-bundle";
import { producesDocuments, requiredDocumentsFor } from "@/lib/factory/line-deliverable";
import { checkDocumentSet } from "@/lib/factory/documents-check";
import { TESTS_SYSTEM, attachTests } from "@/lib/factory/requirements";
import {
  V2_REQUIREMENTS_SYSTEM,
  validateBriefRequirements,
  briefRequirementBlock,
} from "@/lib/factory/v2-requirements";
import { buildZip } from "@/lib/factory/zip";
import { workflowOutputKey, toSafeStem, isSafeFolderName } from "@/lib/factory/key";
import {
  ARCHIVE_MEDIA_TYPE, mediaTypeFor, MEDIA_TYPES, BUILD_LOG_NAME,
} from "@/lib/factory/formats";
import {
  composeRepo, summariseBuildLog, type RepoBuild, type RepoNote,
} from "@/lib/factory/v2-repo";
import { buildLocally, buildFailureItem, type BuildOutcome } from "@/lib/factory/local-build";
import {
  applyLoopTurn,
  MAX_EXECUTE_ITERATIONS,
  canReworkAgain,
  type OpenItem,
} from "@/lib/factory/v2-loop";
import {
  virtualStationNote,
  virtualExecuteText,
  VIRTUAL_BUILD_SKIP_REASON,
  type StationProvider,
} from "@/lib/factory/v2-virtual";
import { createHash } from "node:crypto";

/**
 * Persisting a V2 run.
 *
 * -----------------------------------------------------------------------------
 * A V2 RUN IS A REAL `runs` ROW, NOT A SECOND KIND OF THING
 * -----------------------------------------------------------------------------
 *
 * The eleven stations in `v2-model.ts` are the same eleven `runs.current_function`
 * has carried since `0001` — `check … between 1 and 11` — and the ten production
 * lines are `runs.workflow_row`'s CHECK since `0055`. So a V2 run goes in `runs`,
 * and `/agents` renders it with no work at all: that page already draws
 * `current_function` as an eleven-dot ribbon.
 *
 * The alternative — a `v2_runs` table — would have meant a second floor, a
 * second dashboard, and two answers to "what is running right now".
 *
 * -----------------------------------------------------------------------------
 * WHAT THE DATABASE ALLOWS, AND WHO
 * -----------------------------------------------------------------------------
 *
 * INSERT is `project_id = any(visible_project_ids())` with no clearance floor,
 * so anyone assigned to a project may start a run there.
 *
 * UPDATE additionally requires `karant_clearance(org_id) >= 20`, which is why
 * `advance()` can fail for somebody who was allowed to press start. That is not
 * a bug to route around — 0003 decided that advancing a run is senior work —
 * but it must be REPORTED rather than swallowed, or a junior watches a run sit
 * at station 1 with no explanation.
 *
 * -----------------------------------------------------------------------------
 * EVERY WRITE IS CHECKED
 * -----------------------------------------------------------------------------
 *
 * PostgREST reports an RLS-refused write as a SUCCESS affecting zero rows, so
 * an unchecked `await supabase.from(x).update(...)` reads identically whether
 * the policy allowed everything or nothing. CLAUDE.md records three separate
 * occasions that cost. Hence `.select()` on the mutations and a row count.
 *
 * And a throw inside a server action is a crash page, not a message — so
 * everything a person can act on returns instead.
 */

export type V2Ctx = {
  /** An authenticated PostgREST client — cookie or bearer, never service-role. */
  supabase: SupabaseClient<Database>;
  t: Translate;
  /** Next's revalidatePath where the caller runs inside Next; a no-op elsewhere. */
  revalidate: (path: string) => void;
  /** The caller's org id, or null when they belong to none. */
  getOrgId: () => Promise<string | null>;
  /**
   * The station provider — issue #74's seam. `"live"` (and absent, so every
   * existing caller keeps its behaviour) calls a model at each station and
   * meters the spend; `"virtual"` serves the recorded scenario in
   * `v2-virtual.ts` and meters NOTHING, while the run's spine — rows, events,
   * loop state, archive — stays real; `"virtual_refused"` is what the resolver
   * returns when the flag is set outside development, and `runStation` turns
   * it into a refusal rather than either path. Set from the ENVIRONMENT in
   * `buildCtx`, never from an argument a browser could pass — the
   * `wants_claude_md` reasoning, applied to a whole provider.
   */
  stationProvider?: StationProvider;
};

export type StartResult =
  | { ok: true; runId: string }
  | { ok: false; message: string };

export type StepResult = { ok: true } | { ok: false; message: string };

/** The stations a line uses, in order. Mirrors `stepsFor` in the component. */
function stationsFor(workflowId: string): number[] {
  return WORKFLOW_TYPES.find((w) => w.id === workflowId)?.uses ?? [];
}

export async function startRun(ctx: V2Ctx, input: {
  workflowId: string;
  projectId: string;
  brief: string;
  modelId: string | null;
  /**
   * Produce a `CLAUDE.md` at the root of the generated repository.
   *
   * Written to the run rather than carried in the browser: it is chosen once,
   * at Start, and consumed at station 8 — which may run five times, and may run
   * after the tab that chose it has been closed and the run resumed from
   * `/factory-v2/[runId]`. A resumed run rebuilds itself from `runs` and R2 and
   * from nothing else.
   */
  wantsClaudeMd?: boolean;
  /**
   * What to call the folder the repository comes out under, and the archive.
   *
   * Blank means nobody chose, and pack time falls back to the workflow
   * name. That fallback is NOT written here: a derived value frozen at INSERT
   * cannot afterwards be told apart from one a person actually typed.
   */
  outputName?: string;
}): Promise<StartResult> {
  const { t, supabase } = ctx;

  const workflow = WORKFLOW_TYPES.find((w) => w.id === input.workflowId);
  if (!workflow) return { ok: false, message: t("factoryV2.error.unknownLine") };

  const brief = input.brief.trim();
  if (!brief) return { ok: false, message: t("factoryV2.error.briefRequired") };
  if (!input.projectId) return { ok: false, message: t("factoryV2.error.projectRequired") };

  /*
    VALIDATED, NOT REPAIRED — and validated HERE as well as in the form.

    The form runs the same predicate so somebody is told which character is
    wrong while they are still typing. This runs it again because a form is
    presentation and an action is the boundary; 0058 then runs it a third time
    as a CHECK, which is the only one an attacker cannot skip.

    Repairing it silently would hand somebody a download named something they
    did not ask for, and they would find out from the file rather than the
    field. CLAUDE.md: sanitise what is DERIVED, validate what was TYPED.
  */
  const outputName = (input.outputName ?? "").trim();
  if (outputName && !isSafeFolderName(outputName)) {
    return { ok: false, message: t("factoryV2.error.badFolderName") };
  }

  const orgId = await ctx.getOrgId();
  if (!orgId) return { ok: false, message: t("factoryV2.error.noOrg") };

  /*
    `client_id` is not nullable and `runs` has a composite FK to the project, so
    the project is read back rather than trusted from the form. A client id
    posted by a browser would be a tenant boundary decided by the client.
  */
  const { data: project, error: projectError } = await supabase
    .from("projects")
    .select("id, org_id, client_id")
    .eq("id", input.projectId)
    .maybeSingle();

  if (projectError) return { ok: false, message: t("factoryV2.error.startFailed", { error: projectError.message }) };
  if (!project) return { ok: false, message: t("factoryV2.error.projectGone") };

  const first = stationsFor(input.workflowId)[0] ?? 1;

  /*
    ------------------------------------------------------------------- 0070
    EVERY V2 RUN IS A CHAIN OF ONE, and the chain is created FIRST.

    CHAINS.md §7 always said a chain of one IS a V2 run; §15 makes it literal.
    THE CHAIN GOES FIRST because `runs.chain_id` is write-once (0062's trigger)
    and there is no ordering that lets a run be inserted and then adopted by a
    chain created afterwards without a window where the run is unclaimed. If the
    chain is refused, nothing is written at all — which is the failure mode to
    prefer over a run nobody can find.

    RE-LIFT NOTE (2026-08-28): ported from the pre-one-door action, where
    `created_by` came from a whoami row. The module reads the caller from its
    own authenticated client instead — same user, one fewer table read.
  */
  const { data: auth } = await supabase.auth.getUser();
  if (!auth?.user?.id) return { ok: false, message: t("factoryV2.error.startFailed", { error: "no user" }) };

  const { data: chain, error: chainError } = await supabase
    .from("run_chains")
    .insert({
      org_id: project.org_id,
      client_id: project.client_id,
      project_id: project.id,
      prompt: brief,
      /* `chosenByHand`, NOT a quote — §4.3 refuses a plan line that cannot
         quote the request, a rule about a MODEL proposing lines. This person
         picked one from a dropdown; manufacturing a quote here would fabricate
         the evidence §4.3 exists to demand. */
      plan: [{ line: input.workflowId, chosenByHand: true }],
      plan_lines: [input.workflowId],
      status: "running",
      /* The chain's ceiling is the run's own, so a single run does not silently
         acquire 0065's $25 default in place of its $5 fuse. */
      budget_usd: RUN_BUDGET_USD,
      created_by: auth.user.id,
    })
    .select("id")
    .single();

  if (chainError || !chain) {
    /* REPORTED, NOT SWALLOWED — 0065's INSERT needs clearance 20 while `runs`
       INSERT needs none; this is the exact point a junior is now refused, and
       a refusal must be reported or they watch a run sit with no explanation. */
    return { ok: false, message: t("factoryV2.error.chainRefused", { error: chainError?.message ?? "" }) };
  }

  const { data: run, error } = await supabase
    .from("runs")
    .insert({
      chain_id: chain.id as string,
      org_id: project.org_id,
      client_id: project.client_id,
      project_id: project.id,
      mode: "run",
      /* 0069. The column DEFAULT is 'factory'; this line is what makes a V2
         run a V2 run — omitting it files V2's work under the other machine. */
      engine: "v2",
      workflow_row: input.workflowId,
      prompt: brief,
      status: "running",
      current_function: first,
      wants_claude_md: Boolean(input.wantsClaudeMd),
      output_name: outputName || null,
    })
    .select("id")
    .single();

  if (error || !run) {
    return { ok: false, message: t("factoryV2.error.startFailed", { error: error?.message ?? "" }) };
  }

  ctx.revalidate("/agents");
  return { ok: true, runId: run.id as string };
}

/**
 * Move a run to a station.
 *
 * The station number is the LABEL `runs.current_function` was always described
 * as — `0001` says so in the column comment: "LABEL ONLY. Drives the 11-dot
 * function ribbon in the UI. It authorises nothing." So writing it is safe in a
 * way that writing a gate would not be, and it is what makes the run visibly
 * move on /agents while it is happening.
 */
export async function advance(ctx: V2Ctx, runId: string, station: number): Promise<StepResult> {
  const { t, supabase } = ctx;
  if (station < 1 || station > FUNCTION_IDS.length) {
    return { ok: false, message: t("factoryV2.error.badStation") };
  }

  const { data, error } = await supabase
    .from("runs")
    .update({ current_function: station })
    .eq("id", runId)
    .select("id");

  if (error) return { ok: false, message: t("factoryV2.error.advanceFailed", { error: error.message }) };
  /* Zero rows is the RLS refusal — most likely clearance < 20. It is not an
     error PostgREST reports, so it has to be counted. */
  if (!data?.length) return { ok: false, message: t("factoryV2.error.advanceRefused") };

  ctx.revalidate("/agents");
  return { ok: true };
}

/**
 * Record a decision, and note it on the run.
 *
 * NOT `run_gates`. A row there is the Factory's authority to proceed past a
 * gate, and 0047 gave that table the only agent cage in the schema with no
 * escape clause. V2's decision points map onto gates 2, 3 and 6 conceptually,
 * but writing one from here would mean this page could open a Factory gate —
 * and "a gate is opened by a human, or it is not opened" is the property the
 * whole floor rests on. A demo page does not get to touch it.
 *
 * So the decision is recorded as a run EVENT, which is exactly what
 * `run_events` is for and what 0051 finally made writable.
 */
export async function recordDecision(
  ctx: V2Ctx,
  runId: string,
  decisionId: string,
  station: number,
): Promise<StepResult> {
  const { t, supabase } = ctx;

  /*
    `client_id` is NOT NULL on run_events and is read back off the run rather
    than carried through the browser — the same reason startRun reads the
    project. The column is `payload`, not `detail`; `gate.opened` is in the live
    type CHECK (0046) and the INSERT policy (0051) also demands clearance >= 20,
    which is why a refusal here is reported rather than assumed impossible.
  */
  const { data: run, error: runError } = await supabase
    .from("runs")
    .select("org_id, client_id")
    .eq("id", runId)
    .maybeSingle();
  if (runError || !run) {
    return { ok: false, message: t("factoryV2.error.decisionFailed", { error: runError?.message ?? "" }) };
  }

  const { data, error } = await supabase
    .from("run_events")
    .insert({
      org_id: run.org_id,
      client_id: run.client_id,
      run_id: runId,
      type: "gate.opened",
      function_id: station,
      payload: { source: V2_SOURCE, decision_point: decisionId },
    })
    .select("id");

  if (error) return { ok: false, message: t("factoryV2.error.decisionFailed", { error: error.message }) };
  if (!data?.length) return { ok: false, message: t("factoryV2.error.decisionRefused") };

  return { ok: true };
}

/**
 * =============================================================================
 * CONFIRM SENDS IT BACK
 * =============================================================================
 *
 * The source model calls station 10 "Confirm — accept it, or send it back. This
 * is a person putting their name to it." Only half of that existed: a person
 * could accept, and had no way to refuse. A gate with one button is not a gate.
 *
 * -----------------------------------------------------------------------------
 * THE REASON IS REQUIRED, AND IT IS THE ENTIRE VALUE
 * -----------------------------------------------------------------------------
 *
 * "Do it again" is what the ceiling exists to stop — a loop with no new
 * information runs until the budget is gone producing variations. So the reason
 * is mandatory and becomes an OPEN ITEM, which is the one channel Execute
 * already reads and already has to close. A person's sentence enters the loop
 * on exactly the same footing as a defect the checker found.
 *
 * `0001` says the model may CLOSE an item but may not edit or remove one. A
 * person ADDING one is the other half of that rule and is what this writes.
 *
 * -----------------------------------------------------------------------------
 * `gate.reopened` ALREADY EXISTED
 * -----------------------------------------------------------------------------
 *
 * It is in `run_events`' live type CHECK and nothing had ever written one. This
 * is what it was for: the audit line that says a human refused, when, and why —
 * distinct from `gate.opened`, so a reader counting approvals cannot
 * accidentally count a rejection among them.
 */
/** `rewoundTo` is the station the run was moved back to — normally the line's
 *  Execute. The caller needs it: a surface that moved a run and says nothing is
 *  the silence this whole change exists to end. */
export type SendBackResult =
  | { ok: true; rewoundTo: number }
  | { ok: false; message: string };

export async function sendBack(
  ctx: V2Ctx,
  runId: string,
  station: number,
  reason: string,
): Promise<SendBackResult> {
  const { t, supabase } = ctx;

  const text = reason.trim();
  if (!text) return { ok: false, message: t("factoryV2.error.reasonRequired") };

  const { data: run, error: runError } = await supabase
    .from("runs")
    .select("org_id, client_id, workflow_row, open_items, orgs(rework_laps)")
    .eq("id", runId)
    .maybeSingle();
  if (runError || !run) {
    return { ok: false, message: t("factoryV2.error.sendBackFailed", { error: runError?.message ?? "" }) };
  }

  /*
    THE LAP CEILING, ENFORCED HERE — until 2026-08-21 it was enforced NOWHERE:
    the count lived in one browser tab's useState and RESET ON RELOAD. This is
    a SPEND control (laps + 1 is the paid-station count), so presentation is
    not where it belongs. Counted from run_events (append-only, 0046) and read
    from the ROW'S OWN ORG, never held across a suspend — CHAINS.md §6.4.
  */
  const { data: reopenRows, error: reopenError } = await supabase
    .from("run_events")
    .select("type, payload")
    .eq("run_id", runId)
    .eq("type", "gate.reopened");
  if (reopenError) {
    /* REPORTED. Failing open restores the hole; failing closed silently looks
       like a ceiling nobody set. */
    return { ok: false, message: t("factoryV2.error.sendBackFailed", { error: reopenError.message }) };
  }
  const laps = canReworkAgain(
    reopenRows ?? [],
    (run.orgs as { rework_laps?: number } | null)?.rework_laps ?? null,
  );
  if (!laps.allowed) {
    return { ok: false, message: t("factoryV2.error.reworkSpent", { used: laps.used, ceiling: laps.ceiling }) };
  }

  const existing: OpenItem[] = Array.isArray(run.open_items) ? (run.open_items as OpenItem[]) : [];
  /*
    A human item is marked as one. `h` rather than `i`, so a reader of the list
    can tell an obligation a person added from one a model reported about its
    own work — and so a future rule can decline to let a model close it.
  */
  const next: OpenItem[] = [
    ...existing,
    { id: `h${existing.length + 1}`, text: text.slice(0, 500) },
  ];

  const { data: updated, error: updateError } = await supabase
    .from("runs")
    .update({ open_items: next })
    .eq("id", runId)
    .select("id");
  if (updateError) {
    return { ok: false, message: t("factoryV2.error.sendBackFailed", { error: updateError.message }) };
  }
  /* PostgREST reports an RLS refusal as a success affecting zero rows, and
     advancing a run needs clearance >= 20 (0003) — so a junior who may start a
     run cannot send one back, and that must be a sentence rather than silence. */
  if (!updated?.length) {
    return { ok: false, message: t("factoryV2.error.advanceRefused") };
  }

  /*
    AND THE RUN ACTUALLY GOES BACK — implemented 2026-09-13.

    The button has always said "Send it back TO EXECUTE" and the run never
    moved. It appended an open item and left `current_function` where it was,
    so a person pressed it, watched nothing happen, and had to work out for
    themselves that they were meant to walk the run forward again by hand. The
    open item was the whole mechanism and it was invisible until this page
    learned to render it an hour ago.

    So the pointer now moves to the line's EXECUTE station, which is what the
    label promised. The next advance re-runs Execute with the open item in
    hand — "the next Execute pass has something it did not have before".

    EXECUTE, NOT `station - 1`. A line walks its own `uses` and skips the rest;
    decrementing would park the run on a station the line never visits. A line
    with no Execute at all cannot send back to one, and falls back to the
    previous station it DOES walk rather than refusing — `project_coordination`
    and `requirement_discovery` are real lines with no Execute.
  */
  const uses = WORKFLOW_TYPES.find((w) => w.id === run.workflow_row)?.uses ?? [];
  const execute = functionNumber("execute");
  const at = uses.indexOf(station);
  /*
    THE STATION BEFORE EXECUTE, NOT EXECUTE — off by one in the first version
    of this, 2026-09-13, and caught by a question before anybody ran it.

    `current_function` is the LAST STATION THAT RAN, and `nextStep` picks
    `stations.find(s => s > done)`. Setting it to Execute therefore says
    "Execute has already run" and the next stop becomes VERIFY — the exact
    opposite of sending work back. The run has to land one station EARLIER so
    the walk's next step IS Execute.

    `chain-walk.ts` states the semantics plainly and this read past it: "`done`
    is `runs.current_function` — the LAST station that ran, or 0 for a run that
    has not started."
  */
  const executeAt = uses.indexOf(execute);
  const target = executeAt >= 0
    ? (executeAt > 0 ? uses[executeAt - 1] : 0)
    : (at > 0 ? uses[at - 1] : (at === 0 ? 0 : null));
  if (target === null) {
    /* The station is not in this line. Refused rather than guessed: writing a
       `current_function` the line never walks strands the run somewhere the
       walk cannot resume from. */
    return { ok: false, message: t("factoryV2.error.badStation") };
  }

  const { data: moved, error: moveError } = await supabase
    .from("runs")
    .update({ current_function: target })
    .eq("id", runId)
    .select("id");
  if (moveError) {
    return { ok: false, message: t("factoryV2.error.sendBackFailed", { error: moveError.message }) };
  }
  /* PostgREST reports an RLS refusal as a success affecting zero rows. */
  if (!moved?.length) {
    return { ok: false, message: t("factoryV2.error.advanceRefused") };
  }

  const { error: eventError } = await supabase.from("run_events").insert({
    org_id: run.org_id,
    client_id: run.client_id,
    run_id: runId,
    type: "gate.reopened",
    function_id: station,
    payload: { source: V2_SOURCE, reason: text.slice(0, 2000), rewoundTo: target },
  });
  if (eventError) {
    return { ok: false, message: t("factoryV2.error.sendBackFailed", { error: eventError.message }) };
  }

  ctx.revalidate("/agents");
  return { ok: true, rewoundTo: target };
}

/**
 * =============================================================================
 * A PERSON CORRECTS A STATION, AND EVERYTHING AFTER IT IS REBUILT
 * =============================================================================
 *
 * Confirm could already refuse the whole run. This is the finer instrument: a
 * reader who sees Interpret misread the request should be able to fix THAT,
 * rather than reject eleven stations of work because the third one was wrong.
 *
 * -----------------------------------------------------------------------------
 * THE EDIT REPLACES THE STATION. IT IS NOT ADVICE TO A MODEL
 * -----------------------------------------------------------------------------
 *
 * The corrected text becomes the station's output, stored over its note. The
 * run then rewinds to the station BEFORE it — so on the way forward it passes
 * through the corrected one without calling a model again (a station with
 * output does not re-run) and REBUILDS everything downstream from the
 * correction.
 *
 * That is the difference between this and asking a model to try again: the
 * interpretation is now the person's, verbatim, and Decide, Plan and Execute
 * are re-derived from what they actually meant. Re-running the station would
 * throw their words away and produce a second guess.
 *
 * -----------------------------------------------------------------------------
 * `gate.reopened`, THE SAME EVENT A REFUSAL WRITES
 * -----------------------------------------------------------------------------
 *
 * Because it is the same act at a finer grain: a human rejecting machine output
 * and sending the run backwards. Anybody counting approvals must not find this
 * among them.
 */
/**
 * `rewoundTo` is the station the run was moved back to, or null when the edit
 * only replaced the text. The CALLER needs it: a surface that rewound a run
 * and says nothing has told the reader their edit was free when it was not.
 */
export type CorrectResult =
  | { ok: true; rewoundTo: number | null }
  | { ok: false; message: string };

export async function correctStation(
  ctx: V2Ctx,
  runId: string,
  station: number,
  text: string,
  /*
    WHETHER THE EDIT REBUILDS WHAT CAME AFTER IT — decided 2026-09-13.

    This function's header has always described a rewind, and the code never
    did one. The consequence was worse than a missing feature: `runStation`
    reads only THE LAST TWO stations' notes as prior context, so correcting
    Perceive on a run that had reached Verify stored the text, replaced the
    artifact row, and **nothing downstream ever read it**. The header's whole
    rationale — "Decide, Plan and Execute are re-derived from what they
    actually meant" — did not happen.

    Made a CHOICE rather than the default, because the two are priced
    differently and a person should be told which they are buying:

      false (default)  the text is replaced for the record and for any LATER
                       station that reads it. FREE, and unchanged from every
                       caller that existed before this parameter — which is why
                       it defaults this way rather than to the documented
                       behaviour.
      true             the run rewinds to the station before this one, walks
                       forward through the corrected station without calling a
                       model (a station with output does not re-run), and
                       REBUILDS everything after it. Costs model calls, so it
                       is bounded by the same `orgs.rework_laps` ceiling that
                       bounds `sendBack`.

    THE FREE PATH STAYS FREE. `v2-loop` excludes `corrected: true` from the lap
    count "so a person rewriting a station must never forfeit a paid lap", and
    that rule is preserved exactly — only the rebuilding path is counted,
    because only it spends.
  */
  rebuild = false,
): Promise<CorrectResult> {
  const { t, supabase } = ctx;

  const body = text.trim();
  if (!body) return { ok: false, message: t("factoryV2.error.correctionEmpty") };

  const { data: run, error: runError } = await supabase
    .from("runs")
    .select("org_id, client_id, workflow_row, orgs(rework_laps)")
    .eq("id", runId)
    .maybeSingle();
  if (runError || !run) {
    return { ok: false, message: t("factoryV2.error.correctFailed", { error: runError?.message ?? "" }) };
  }

  /*
    Stored over the station's own note, so a resume reads the CORRECTION rather
    than what the model said. Delete-then-insert for the same reason Execute
    does it: one filename, one row, or the archive carries the station twice.
  */
  try {
    const noteName = stationNoteName(station);
    const put = await putArtifact(run.org_id as string, runId, noteName, body);
    const { error: clearError } = await supabase
      .from("workflow_artifacts")
      .delete().eq("run_id", runId).eq("filename", noteName);
    if (clearError) {
      return { ok: false, message: t("factoryV2.error.correctFailed", { error: clearError.message }) };
    }
    const { error: rowError } = await supabase.from("workflow_artifacts").insert({
      org_id: run.org_id,
      run_id: runId,
      stage: gateForStation(station),
      filename: noteName,
      media_type: mediaTypeFor(noteName) ?? MEDIA_TYPES[".md"],
      byte_size: put.bytes,
      sha256: put.sha256,
      r2_key: put.r2Key,
    });
    if (rowError) {
      return { ok: false, message: t("factoryV2.error.correctFailed", { error: rowError.message }) };
    }
  } catch (err) {
    return {
      ok: false,
      message: t("factoryV2.error.correctFailed", {
        error: err instanceof Error ? err.message : String(err),
      }),
    };
  }

  /*
    THE REWIND, when it was asked for.

    Written AFTER the note is stored, so a failure here leaves the correction
    saved rather than losing a person's words to a bookkeeping error.
  */
  let rewoundTo: number | null = null;
  if (rebuild) {
    /* Bounded by the SAME ceiling as `sendBack`, because it spends the same
       way: stations after the correction are re-run. Counted from
       `run_events`, read from the ROW'S OWN org — CHAINS.md §6.4. */
    const { data: reopenRows, error: reopenError } = await supabase
      .from("run_events")
      .select("type, payload")
      .eq("run_id", runId)
      .eq("type", "gate.reopened");
    if (reopenError) {
      return { ok: false, message: t("factoryV2.error.correctFailed", { error: reopenError.message }) };
    }
    const laps = canReworkAgain(
      reopenRows ?? [],
      (run.orgs as { rework_laps?: number } | null)?.rework_laps ?? null,
    );
    if (!laps.allowed) {
      return { ok: false, message: t("factoryV2.error.reworkSpent", { used: laps.used, ceiling: laps.ceiling }) };
    }

    /*
      THE STATION BEFORE THIS ONE **IN THIS LINE**, not `station - 1`.

      A line walks its own `uses` array and skips the rest — `code_review` is
      [1,4,5,8,9,10,11], so the station before 8 is 5 and not 7. Decrementing
      the number would park the run on a station the line never walks.

      Correcting the FIRST station in a line rewinds to itself, which behaves
      identically: it has output, so it does not re-run, and everything after
      it is rebuilt just the same.
    */
    const uses = WORKFLOW_TYPES.find((w) => w.id === run.workflow_row)?.uses ?? [];
    const at = uses.indexOf(station);
    /* One EARLIER than the corrected station, for the same reason sendBack
       lands before Execute: `current_function` is the last station that RAN,
       so landing ON the corrected station would skip straight past it. */
    rewoundTo = at > 0 ? uses[at - 1] : (at === 0 ? 0 : null);
    if (rewoundTo === null) {
      /* The station is not in this line at all. Refused rather than guessed —
         writing a `current_function` the line never walks would strand the run
         somewhere the walk cannot resume from. */
      return { ok: false, message: t("factoryV2.error.badStation") };
    }

    const { data: moved, error: moveError } = await supabase
      .from("runs")
      .update({ current_function: rewoundTo })
      .eq("id", runId)
      .select("id");
    if (moveError) {
      return { ok: false, message: t("factoryV2.error.correctFailed", { error: moveError.message }) };
    }
    /* PostgREST reports an RLS refusal as a success affecting zero rows. */
    if (!moved?.length) {
      return { ok: false, message: t("factoryV2.error.advanceRefused") };
    }
  }

  const { error: eventError } = await supabase.from("run_events").insert({
    org_id: run.org_id,
    client_id: run.client_id,
    run_id: runId,
    type: "gate.reopened",
    function_id: station,
    /* `rebuilt` distinguishes the two in the log. `corrected: true` is what
       `v2-loop` excludes from the lap count, and an edit-only correction must
       keep that exemption — so the flag that COSTS is a separate one. */
    payload: { source: V2_SOURCE, corrected: true, rebuilt: rebuild, chars: body.length },
  });
  if (eventError) {
    return { ok: false, message: t("factoryV2.error.correctFailed", { error: eventError.message }) };
  }

  ctx.revalidate("/agents");
  return { ok: true, rewoundTo };
}

/** Close the run. `done` is one of `runs.status`'s six values from 0001. */
export async function finishRun(ctx: V2Ctx, runId: string): Promise<StepResult> {
  const { t, supabase } = ctx;

  const { data, error } = await supabase
    .from("runs")
    .update({ status: "done", current_function: functionNumber("continue"), ended_at: new Date().toISOString() })
    .eq("id", runId)
    .select("id");

  if (error) return { ok: false, message: t("factoryV2.error.finishFailed", { error: error.message }) };
  if (!data?.length) return { ok: false, message: t("factoryV2.error.advanceRefused") };

  ctx.revalidate("/agents");
  return { ok: true };
}

/**
 * =============================================================================
 * RUNNING ONE STATION — the only place in V2 that spends money
 * =============================================================================
 *
 * -----------------------------------------------------------------------------
 * WHAT IT PRODUCES IS A DRAFT, AND THE SYSTEM PROMPT SAYS SO TO THE MODEL
 * -----------------------------------------------------------------------------
 *
 * Vercel has no filesystem and no subprocess, so nothing here is cloned, built,
 * installed or run. That rule is not a disclaimer bolted onto the UI — it is in
 * the SYSTEM PROMPT, because a model told to "implement" will describe having
 * tested its work, and that sentence is the one a client acts on.
 *
 * -----------------------------------------------------------------------------
 * METERED BEFORE IT IS SHOWN, AND BUDGETED BEFORE IT IS CALLED
 * -----------------------------------------------------------------------------
 *
 * `recordUsage` is the only way `usage_ledger` is written. The key is built from
 * the RUN ID and the station — both persisted — so re-running station 6 bills
 * once. `usageKey` throws on anything derived from a clock or a random value,
 * which is what stops a resumed run double-charging.
 *
 * The budget is read from the run and checked BEFORE the call. A budget checked
 * afterwards records an overspend; it does not prevent one.
 */

/* Named rather than written: this file is edited by scripts often enough that
   an escaped newline inside a string literal is a real hazard. */
const NEWLINE = String.fromCharCode(10);

/*
  The station prompts used to live here. They are in `v2-model.ts` now, beside
  the workflow definitions they drive, so ONE file answers "what is this line
  and what does each of its stations do". See the header there for the design
  question that move deliberately left open.
*/

export type StationResult =
  | {
      ok: true;
      text: string;
      usd: number;
      charged: boolean;
      files?: string[];
      /** Execute only. False means call this station again. */
      done?: boolean;
      iteration?: number;
      openItems?: string[];
      /** Set when the loop gave up and a person now owns it. */
      askRaised?: boolean;
      /**
       * Blocking defects found by READING the files — never by running them.
       *
       * Execute reports what it just wrote; Verify reports what is in storage.
       * A non-zero count at Verify is what sends the run back to Execute.
       */
      blocking?: number;
      /**
       * Whether the checker understood this project AT ALL.
       *
       * False means every rule it has is for a stack this is not, so an empty
       * finding list says nothing whatever. Undefined means no check ran here.
       */
      checked?: boolean;
      /** Extensions present that no rule reads, e.g. `.py`. */
      uncheckedKinds?: string[];
      /**
       * What a compiler said, when one ran.
       *
       * `skipped` is a THIRD state and not a quiet success: on Vercel nothing
       * can be built, and `buildReason` carries why so the interface can say it
       * rather than showing an empty panel.
       */
      buildState?: "ok" | "failed" | "skipped";
      buildPhase?: "install" | "lint" | "build" | "none";
      buildExit?: number;
      buildReason?: string;
    }
  | { ok: false; message: string };

export async function runStation(ctx: V2Ctx, input: {
  runId: string;
  workflowId: string;
  station: number;
  brief: string;
  modelId: string | null;
  /** Extended thinking, Claude models only — chosen fresh per press; ignored
      by callModel on a non-Claude model rather than erroring. */
  effort?: "high" | "max" | null;
  /** OPTIONAL and absent for the standalone walk. `api/chains/walk` sets it
      when this station opens a new line — the previous line's own last two
      notes, prepended ahead of this run's own. */
  prior: { station: number; text: string; fromLine?: string }[];
}): Promise<StationResult> {
  const { t, supabase } = ctx;

  const stationId = FUNCTION_IDS[input.station - 1];
  const instruction = stationId ? STATION_BRIEF[stationId] : undefined;
  if (!instruction && stationId !== "execute") {
    return { ok: false, message: t("factoryV2.error.badStation") };
  }

  /*
    THE PROVIDER SEAM — #74. Absent means live, so every caller built before
    the member existed keeps its behaviour. `virtual_refused` is the resolver's
    verdict on the flag OUTSIDE development, and it must be a refusal rather
    than a fallback in either direction: falling back to live would spend real
    money a demo flag promised not to, and falling back to virtual would put
    recorded content behind a production surface.
  */
  const isVirtual = (ctx.stationProvider ?? "live") === "virtual";
  if (ctx.stationProvider === "virtual_refused") {
    return { ok: false, message: t("factoryV2.error.virtualRefused") };
  }

  const { data: run, error: runError } = await supabase
    .from("runs")
    .select("id, org_id, client_id, project_id, spend_usd, budget_usd, open_items, no_progress_iterations, segment_no, wants_claude_md")
    .eq("id", input.runId)
    .maybeSingle();
  if (runError || !run) {
    return { ok: false, message: t("factoryV2.error.stationFailed", { error: runError?.message ?? "" }) };
  }

  if (Number(run.spend_usd) >= Number(run.budget_usd)) {
    return { ok: false, message: t("factoryV2.error.budgetSpent") };
  }

  /* Under the virtual provider no model is chosen at all — a resolved model's
     only uses are pricing and a wire name, and neither exists here. */
  let resolved: ReturnType<typeof resolveModel> = null;
  if (!isVirtual) {
    const { data: aiRows } = await supabase
      .from("ai_settings")
      .select("component_id, model_id")
      .in("component_id", [V2_SOURCE]);

    /*
      The per-run override wins over the org default, and BOTH go through
      `resolveModel`, which only ever returns a model from the catalogue. A model
      id posted by a browser is therefore never used as a wire name.
    */
    resolved = resolveModel(V2_SOURCE, input.modelId ?? aiRows?.[0]?.model_id ?? null);
    if (!resolved) return { ok: false, message: t("factoryV2.error.noModel") };
    if (resolved.readiness === "not_ready") {
      return { ok: false, message: t("factoryV2.error.modelHeld", { reason: resolved.holdReason ?? "" }) };
    }
  }

  /* The last two stations only. The whole transcript would grow the bill
     quadratically across an eleven-station line for context nobody reads. */
  /*
    TWO SEPARATE WINDOWS, NOT ONE SLICE. A single .slice(-2) was correct while
    `prior` held one run's entries; chained calls prepend up to two more from
    the line before, and slicing the combined tail would silently drop the
    cross-line pair — the exact gap this exists to close. Bounded per group.
  */
  const crossLineContext = input.prior
    .filter((p) => p.fromLine)
    .slice(-2)
    .map((p) =>
      `--- what the previous line (${p.fromLine}) concluded, station ${p.station} ---\n` +
      p.text.slice(0, 4000))
    .join("\n\n");
  const sameRunContext = input.prior
    .filter((p) => !p.fromLine)
    .slice(-2)
    .map((p) => "--- what station " + p.station + " produced ---\n" + p.text.slice(0, 4000))
    .join("\n\n");
  const context = [crossLineContext, sameRunContext].filter(Boolean).join("\n\n");

  const isExecute = stationId === "execute";
  /*
    THE LOOP'S VERDICT, CARRIED TO THE CALLER — AND IT NEVER WAS. StationResult
    declared done/iteration/openItems since it was written; none was returned,
    so the client's whole Execute loop gated on `r.done !== undefined` never
    ran. UNDEFINED on any non-Execute station — absent, not `true`.
  */
  let loopDone: boolean | undefined;
  let loopOpen: string[] | undefined;

  const openItems: OpenItem[] = Array.isArray(run.open_items) ? (run.open_items as OpenItem[]) : [];
  const iteration = Number(run.segment_no ?? 1);

  if (isExecute && iteration > MAX_EXECUTE_ITERATIONS) {
    return { ok: false, message: t("factoryV2.error.loopCapped", { n: String(MAX_EXECUTE_ITERATIONS) }) };
  }

  /*
    THE PREFERENCE IS READ OFF THE ROW, NOT TAKEN AS AN ARGUMENT.

    `runStation` is called by a browser, and a browser that could pass this
    would be a browser that could set it on any run — including one somebody
    else started, and on every pass regardless of what was chosen at Start.
    The column is written once, by `startRun`, under the same RLS as the row.

    Every pass gets the instruction, not just the first: Execute returns the
    COMPLETE file set each turn and files it does not mention are dropped, so a
    CLAUDE.md asked for on pass 1 and not mentioned on pass 2 would vanish.
  */
  const wantsClaudeMd = Boolean(run.wants_claude_md);

  const openBlock = openItems.length
    ? "\n\nOpen items, by id — close what you finish:\n" +
      openItems.map((o) => `  ${o.id}  ${o.text}`).join("\n")
    : "";

  /*
    ===========================================================================
    VERIFY READS WHAT IS IN STORAGE, NOT WHAT EXECUTE SAID IT WROTE
    ===========================================================================

    Station 9's whole job is to check the artifact against the request, and the
    artifact is whatever R2 holds. Handing it Execute's own account of its work
    would make it a second opinion on a summary — which is how a run ends up
    confidently verifying a repository that was never stored.

    So the files are fetched back and READ. What the checker finds goes into the
    prompt as fact, so this station cannot report a clean bill over a project
    with an unresolvable import in it, and it goes back to the caller so the run
    can decide whether to return to Execute.
  */
  /* Set by Execute from the bundle it just wrote, and by Verify from what is
     actually in storage. Empty at every other station. */
  let findings: Finding[] = [];
  /*
    WHAT THE CHECKER ACTUALLY READ. Null where it never ran.

    Kept beside the findings because an empty list means two completely
    different things depending on it: nothing found in a project the module
    understands, or nothing found because it understands none of it.
  */
  let coverage: Coverage | null = null;
  /* What a compiler said, when one ran. Null at every station but Verify. */
  let build: BuildOutcome | null = null;
  let verifyBlock = "";
  const isVerifyStation = stationId === "verify";

  /*
    ===========================================================================
    WHAT THE PERSON ATTACHED IS PART OF THE REQUEST
    ===========================================================================

    A sentence cannot carry a schema, a layout sketch or a sample of the data.
    `run_attachments` (0050) holds those, run-scoped, never chunked, never
    embedded and never retrievable — an attachment reaches a model as part of
    the brief and nowhere else.

    NOT AT VERIFY. That station reads what is in STORAGE and compares it to the
    request; handing it the attachment as well would let it verify the artifact
    against the source material rather than against what was asked, which is a
    different question and a more flattering one.

    A file that yielded no text is still LISTED, with its note. "This
    attachment contributed nothing" is a fact the person who attached it needs,
    and omitting the row would leave them believing it was read.
  */
  let attachmentBlock = "";
  let attachedText = "";
  if (!isVerifyStation) {
    const { data: att } = await supabase
      .from("run_attachments")
      .select("filename, extracted_text, extract_note")
      .eq("run_id", input.runId)
      .order("created_at");

    if (att?.length) {
      const parts: string[] = ["", "", "Attached to the request:"];
      for (const a of att) {
        const text = (a.extracted_text as string | null) ?? "";
        parts.push("", "--- " + String(a.filename) + " ---");
        if (text.trim()) {
          parts.push(text);
          attachedText += (attachedText ? NEWLINE : "") + text;
        } else {
          parts.push("(no text could be read from this file, so it adds nothing)");
        }
        if (a.extract_note) parts.push("(" + String(a.extract_note) + ")");
      }
      attachmentBlock = parts.join(NEWLINE);
    }
  }
  if (isVerifyStation) {
    const { data: storedRows } = await supabase
      .from("workflow_artifacts")
      .select("filename, r2_key")
      .eq("run_id", input.runId)
      .eq("stage", DELIVERABLE_STAGE)
      .order("filename");

    const stored: { path: string; content: string }[] = [];
    for (const row of storedRows ?? []) {
      const name = row.filename as string;
      if (name.startsWith(STATION_NOTE_PREFIX)) continue;
      const res = await fetch(downloadUrl(row.r2_key as string, name, "text/plain"));
      if (res.ok) stored.push({ path: name, content: await res.text() });
    }

    if (stored.length > 0) {
      findings = checkBuildability(stored);
      coverage = assessCoverage(stored);
      /*
        A DOCUMENTS LINE IS CHECKED AGAINST WHAT ITS LINE OWES — #87 F9.
        `checkBuildability` reads code and has nothing to say about prose, so a
        set short by one would pass it silently. Since 2026-09-14 the set comes
        from the LINE: `iso_documents` owes all nine ISO documents, and
        `documentation` owes no fixed set — it is still checked for returning
        code instead of documents.
      */
      if (producesDocuments(input.workflowId)) {
        findings = [...findings, ...checkDocumentSet(stored, requiredDocumentsFor(input.workflowId))];
      }


      /*
        =====================================================================
        AND THEN IT IS ACTUALLY BUILT
        =====================================================================

        `checkBuildability` reads the files and can say "this is wrong". It can
        never say "this builds" — only a compiler can, and now one does, on the
        machine hosting Karant. On Vercel `buildLocally` refuses and says why;
        the refusal is REPORTED, because a build that did not happen must not
        look like a build that found nothing.

        Before the model call on purpose: Verify's whole job is to check the
        artifact, and it should be reading `next build`'s own output rather
        than forming an opinion about source it cannot run.
      */
      /* THE CASCADE — deliberately does NOT gate a FREE build: suppressing the
         compiler on a reading would remove the only evidence able to refute it
         (the first shadcn matcher proved this). Called rather than assumed, so
         free and future-paid paths ask the SAME function. */
      /* #74: the virtual provider never builds, and says so — "skipped" with a
         reason, never a log claiming exit 0. No build.log is written, so the
         archive's banner chooser correctly picks the not-built banner. */
      const dispatch = isVirtual
        ? { dispatch: false as const, reason: VIRTUAL_BUILD_SKIP_REASON }
        : shouldDispatchBuild(findings, "free");
      build = dispatch.dispatch
        ? await buildLocally(stored)
        : { state: "skipped" as const, phase: "none" as const, exitCode: null, log: "", reason: dispatch.reason };
      const buildSays =
        build.state === "skipped"
          ? "No build was run. " + (build.reason ?? "")
          : "`npm " + (build.phase === "install" ? "install" : "run " + build.phase) +
            "` exited " + String(build.exitCode) + " — " +
            (build.state === "ok"
              ? "the commands returned zero. That is what those commands reported; it is not a statement that the code is correct."
              : "it FAILED. The end of its output:") +
            (build.state === "failed"
              ? NEWLINE + build.log.split(NEWLINE).filter((l) => l.trim()).slice(-25).join(NEWLINE)
              : "");

      verifyBlock =
        NEWLINE + NEWLINE +
        "What ACTUALLY happened when this was built on a real machine. Not a model's " +
        "opinion — a compiler's exit code:" + NEWLINE + buildSays +
        NEWLINE + NEWLINE +
        "What reading the stored files found. This was produced by static analysis, " +
        "not by a model, so treat it as fact:" + NEWLINE +
        describeReport(findings, coverage).join(NEWLINE) +
        NEWLINE + NEWLINE + "The files actually in storage:" + NEWLINE +
        stored.map((f) => "  " + f.path).join(NEWLINE);
    }
  }

  /* THE PROMPT IS BUILT BEFORE THE CALL — only so the spend gate can measure
     it. Same two strings that used to be inline arguments. */
  /*
    WHICH EXECUTE PROMPT — #87 F9. Until 2026-09-11 there was only one, and it
    opened "a workflow that produces a REPOSITORY" whatever line was running.
    On the documentation line that is false, and trail 1 shows the consequence:
    a Vite scaffold and a `WorkspaceHeader.tsx` handed over by a line whose
    deliverable was prose. The line now chooses.

    `CLAUDE_MD_INSTRUCTION` is appended ONLY to the repository prompt. A
    CLAUDE.md tells an agent how to work in a codebase; a documents handover
    has no codebase for it to describe, so asking for one would produce a file
    about nothing.
  */
  /* `iso_documents` is a documents line with a FIXED set, so it gets the prompt
     that names the nine and forbids a tenth; `documentation` gets the one that
     produces whatever the request asks for. */
  const system = isExecute
    ? producesDocuments(input.workflowId)
      ? requiredDocumentsFor(input.workflowId).length > 0
        ? EXECUTE_ISO_DOCUMENTS_SYSTEM
        : EXECUTE_DOCUMENTS_SYSTEM
      : EXECUTE_SYSTEM + (wantsClaudeMd ? CLAUDE_MD_INSTRUCTION : "")
    : STATION_SYSTEM;
  /*
    1200 predates models that think by default. Sonnet 5 runs ADAPTIVE
    thinking when the request says nothing about thinking, and thinking
    spends the same max_tokens budget as the answer — run 1adafad8's Verify
    came back `blocks: thinking; stop_reason: max_tokens; output_tokens:
    1200`: the whole cap gone on reasoning, zero text, twice in a row. A
    verification station SHOULD think, so the fix is room for both halves,
    not disabling thought. The cap is a ceiling, not a spend — short answers
    still bill what they produce.
  */
  const maxTokens = isExecute ? 16000 : 6000;
  const userContent = isExecute
    ? "The request:\n" + input.brief + attachmentBlock + "\n\n" + (context ? context + "\n\n" : "") + openBlock
    : "The request:\n" + input.brief + attachmentBlock + "\n\n" +
      (context ? context + "\n\n" : "") +
      "Your station is " + input.station + " — " + stationId + ".\n" + instruction +
      verifyBlock;

  /*
    THE SPEND GATE. BEFORE THE CALL — a gate consulted afterwards is a log
    entry. `runs.budget_usd` is a PER-RUN fuse and says nothing about the org;
    0020 built the org ceiling (`spend_gate`) and until this call `generation`
    was the one expensive kind not gated. Each refusal RETURNS a message —
    a throw in a server action is a crash page. FAILING OPEN IS NOT AN OPTION.
  */
  /* What one station turn produced, whoever produced it. The virtual provider
     fills the same shape the live path narrows callModel's success into, so
     everything downstream — parsing, storage, events, returns — is one path. */
  type StationTurn = {
    text: string;
    model: string;
    provider: string;
    inputTokens: number;
    outputTokens: number;
    vendorCostUsd: number | null;
  };
  let call: StationTurn;
  let charged = false;

  if (isVirtual) {
    /*
      #74 — THE RECORDED SCENARIO, AND NO METERING.

      No spend gate, no model call, and deliberately NO `recordUsage`: zero
      spend under the virtual provider is a fact, and a $0 ledger row would be
      a claim standing in for it — the acceptance check counts usage_ledger
      rows for the run and expects NONE. The zero token counts below are
      likewise true, not placeholders.
    */
    call = {
      text: isExecute
        ? virtualExecuteText({
            brief: input.brief,
            iteration,
            openItemIds: openItems.map((o) => o.id),
          })
        : virtualStationNote(input.workflowId, stationId ?? String(input.station)),
      model: "virtual",
      provider: "virtual",
      inputTokens: 0,
      outputTokens: 0,
      vendorCostUsd: 0,
    };
  } else {
    /* Narrow for TypeScript: on the live path `resolved` was assigned above or
       the function already returned. */
    if (!resolved) return { ok: false, message: t("factoryV2.error.noModel") };

    let estimate: number;
    try {
      estimate = estimateStationUsd(system.length + userContent.length, maxTokens, resolved.model.pricing);
    } catch (e) {
      return {
        ok: false,
        message: t("factoryV2.error.spendNotEstimable", {
          model: resolved.model.id,
          error: e instanceof Error ? e.message : String(e),
        }),
      };
    }
    const { data: gate, error: gateError } = await supabase.rpc("spend_gate", {
      p_org_id: run.org_id as string,
      p_kind: "generation",
      p_estimated_usd: estimate,
      p_project_id: (run.project_id as string | null) ?? undefined,
    });
    if (gateError) {
      return { ok: false, message: t("factoryV2.error.spendGateUnavailable", { error: gateError.message }) };
    }
    const verdict = gate?.[0];
    if (!verdict?.allowed) {
      return {
        ok: false,
        message: t("factoryV2.error.spendRefused", {
          reason: verdict?.reason ?? "refused",
          estimated: estimate.toFixed(4),
          headroom: Number(verdict?.headroom ?? 0).toFixed(4),
        }),
      };
    }

    /* karant:measure -- temporary, see the block below the call. */
    const measureStartedAt = Date.now();
    const modelCall = await callModel({
      modelId: resolved.model.id,
      system,
      maxTokens,
      effort: input.effort ?? undefined,
      messages: [{ role: "user", content: userContent }],
    });

    if (!modelCall.ok) {
      return { ok: false, message: t("factoryV2.error.stationFailed", { error: modelCall.error }) };
    }
    /*
      TEMPORARY MEASUREMENT INSTRUMENT -- CHAINS.md section 10, row 1. Added
      2026-08-22; REMOVE once recorded. Find it: grep -rn "karant:measure" src/
      `usage_ledger.units` is a SUM and `runs.tokens_out` is a column nothing
      writes — the in/out split exists only here, so it is printed, not guessed.
    */
    console.log(
      "[karant:measure] " + "station=" + input.station + " run=" + input.runId + " line=" + input.workflowId +
      " model=" + modelCall.model +
      " in=" + modelCall.inputTokens +
      " out=" + modelCall.outputTokens +
      " usd=" + (modelCall.vendorCostUsd ?? 0) +
      " ms=" + (Date.now() - measureStartedAt),
    );

    /*
      Metered even where the vendor reports no price. A row with `usd: 0` and the
      real token counts is true; omitting the row would make the run look free,
      and `spend_usd` is exactly what the budget check above reads.
    */
    const usage = await recordUsage({
      client: supabase,
      orgId: run.org_id as string,
      /* 0066 — WHICH station spent it; without this the interface can say a RUN
         cost $2.05 and never which of its eleven stations did. */
      functionId: input.station,
      kind: "generation",
      vendor: modelCall.provider,
      units: modelCall.inputTokens + modelCall.outputTokens,
      usd: modelCall.vendorCostUsd ?? 0,
      /* The ITERATION is in the key, or turn 2 of Execute would reuse turn 1's
         row and bill nothing while spending real money. */
      idempotencyKey: usageKey(
        input.runId,
        isExecute ? "station_" + input.station + "_iter_" + iteration : "station_" + input.station,
      ),
      projectId: run.project_id as string,
      runId: input.runId,
      model: modelCall.model,
    });

    if (!usage.ok) {
      return { ok: false, message: t("factoryV2.error.meterFailed", { error: usage.message }) };
    }
    charged = usage.charged;
    call = {
      text: modelCall.text,
      model: modelCall.model,
      provider: modelCall.provider,
      inputTokens: modelCall.inputTokens,
      outputTokens: modelCall.outputTokens,
      vendorCostUsd: modelCall.vendorCostUsd ?? null,
    };
  }

  /*
    ===========================================================================
    PLAN WRITES THE ACCEPTANCE TESTS
    ===========================================================================

    RUNNER.md section 1: the sentence that wins an acceptance review is "clause
    4.2.1 is satisfied — here is the test derived from it". That chain holds
    only if every test has a requirement above it and every requirement has a
    quote above that, which is why `run_tests.requirement_id` is NOT NULL in
    0048 and why this is two calls rather than one.

    It also closes a gap the runner already had: `runner_post_result` matches
    `TC-nn` verdicts against `run_tests`, and V2 wrote none — so a runner could
    report all day with nothing for its verdicts to attach to.

    NOT FATAL. The plan itself is written and paid for; failing to derive tests
    from it costs the run its matrix and nothing else, so the reason goes in the
    note and the station still returns.
  */
  let testNote: string[] = [];
  /* #74: the virtual provider derives no matrix — its plan fixture says so in
     its own text. Two more model calls have no recorded stand-in, and a
     fabricated requirements matrix would certify nothing. `resolved` is in the
     guard for TypeScript; on the live path it is always set by here. */
  if (stationId === "plan" && !isVirtual && resolved) {
    try {
      const reqCall = await callModel({
        modelId: resolved.model.id,
        system: V2_REQUIREMENTS_SYSTEM,
        maxTokens: 2000,
        effort: input.effort ?? undefined,
        messages: [{
          role: "user",
          content: "The request, word for word:" + NEWLINE + input.brief + attachmentBlock +
            NEWLINE + NEWLINE + "The plan proposed for it:" + NEWLINE + call.text.slice(0, 6000),
        }],
      });
      /* A refusal here is not the plan failing — the plan is written. It costs
         the matrix, and the reason is put in the note below. */
      if (!reqCall.ok) throw new Error(reqCall.error);
      await recordUsage({
        client: supabase,
        orgId: run.org_id as string, kind: "generation", vendor: reqCall.provider,
        units: reqCall.inputTokens + reqCall.outputTokens, usd: reqCall.vendorCostUsd ?? 0,
        idempotencyKey: usageKey(input.runId, "station_" + input.station + "_requirements"),
        projectId: run.project_id as string, runId: input.runId, model: reqCall.model,
        functionId: input.station,
      });

      const reqParsed = JSON.parse(
        reqCall.text.slice(reqCall.text.indexOf("{"), reqCall.text.lastIndexOf("}") + 1),
      ) as { requirements?: { quote?: string; title?: string; area?: string }[] };

      /* VERBATIM OR NOT AT ALL. A model asked for obligations will produce "the
         system must be secure" from a request that says nothing of the kind,
         and a test derived from an invented obligation passes while certifying
         something nobody asked for. */
      /*
        THE HAYSTACK IS THE BRIEF PLUS WHAT WAS ATTACHED TO IT.

        Otherwise an obligation quoted from an attached specification is
        refused as "not in the request" — and the person who attached the
        specification would watch every requirement in it be thrown away. The
        request IS the sentence plus the files handed over with it; the rule
        that the quote must be VERBATIM from something the person supplied is
        unchanged, which is the part that matters.
      */
      const traced = validateBriefRequirements(
        reqParsed.requirements ?? [],
        attachedText ? input.brief + NEWLINE + attachedText : input.brief,
      );

      if (traced.requirements.length > 0) {
        const testCall = await callModel({
          modelId: resolved.model.id,
          system: TESTS_SYSTEM,
          maxTokens: 3000,
          effort: input.effort ?? undefined,
          messages: [{
            role: "user",
            content: "The requirements:" + NEWLINE + briefRequirementBlock(traced.requirements),
          }],
        });
        if (!testCall.ok) throw new Error(testCall.error);
        await recordUsage({
          client: supabase,
          orgId: run.org_id as string, kind: "generation", vendor: testCall.provider,
          units: testCall.inputTokens + testCall.outputTokens, usd: testCall.vendorCostUsd ?? 0,
          idempotencyKey: usageKey(input.runId, "station_" + input.station + "_tests"),
          projectId: run.project_id as string, runId: input.runId, model: testCall.model,
          functionId: input.station,
        });

        const tParsed = JSON.parse(
          testCall.text.slice(testCall.text.indexOf("{"), testCall.text.lastIndexOf("}") + 1),
        ) as { tests?: { forRef?: string; title?: string; steps?: string; expected?: string }[] };

        const generated = attachTests({
          proposed: tParsed.tests ?? [],
          requirements: traced.requirements,
        });

        /* Replaced, not appended: Plan may run again, and two matrices for one
           run is two answers to "what has to be true here". */
        await supabase.from("run_tests").delete().eq("run_id", input.runId);
        await supabase.from("run_requirements").delete().eq("run_id", input.runId);

        const { data: written, error: reqError } = await supabase
          .from("run_requirements")
          .insert(traced.requirements.map((r) => ({
            org_id: run.org_id,
            run_id: input.runId,
            ref: r.ref,
            title: r.title,
            quote: r.quote,
            area: r.area || null,
            /* EMPTY, and visibly so. There is no document and no clause behind a
               typed request, and a fabricated citation would be the worst thing
               this block could write. */
            tor_clauses: [],
            citations: [],
          })))
          .select("id, ref");
        if (reqError) throw new Error(reqError.message);

        const idByRef = new Map((written ?? []).map((w) => [w.ref as string, w.id as number]));
        const rows = generated.tests.flatMap((tc) => {
          const requirement_id = idByRef.get(tc.requirementRef);
          if (typeof requirement_id !== "number") return [];
          return [{
            org_id: run.org_id as string,
            run_id: input.runId,
            requirement_id,
            ref: tc.ref,
            title: tc.title,
            steps: tc.steps || null,
            expected: tc.expected,
          }];
        });
        if (rows.length) {
          const { error: testError } = await supabase.from("run_tests").insert(rows);
          if (testError) throw new Error(testError.message);
        }

        testNote = [
          "",
          "---",
          "",
          "## Acceptance tests derived from the request",
          "",
          traced.requirements.length + " obligation(s) quoted from the request, " +
            rows.length + " test(s) attached.",
          "",
          ...generated.tests.map((tc) =>
            "- " + tc.ref + " (" + tc.requirementRef + ") " + tc.title +
            (tc.untestable ? "  — UNTESTABLE" : "")),
          ...(generated.uncovered.length
            ? ["", "No test was written for: " + generated.uncovered.join(", ") +
                ". An obligation with nothing proposed to demonstrate it is the most " +
                "important row on this list."]
            : []),
          ...(traced.dropped.length
            ? ["", traced.dropped.length + " proposed obligation(s) were refused because " +
                "their wording is not in the request. An obligation nobody wrote down, " +
                "certified by a test that passes, is worse than no test."]
            : []),
          "",
          "Every verdict is `not run`. Nothing here has been executed by anybody.",
        ];
      } else {
        testNote = [
          "", "---", "",
          "## Acceptance tests derived from the request",
          "",
          "None. Nothing in the request could be quoted as a testable obligation" +
            (traced.dropped.length
              ? ", and " + traced.dropped.length +
                " proposal(s) were refused because their wording is not in it."
              : "."),
        ];
      }
    } catch (err) {
      /* The plan is written and billed. Losing the matrix is a smaller loss
         than discarding it, and saying so beats a silently missing section. */
      testNote = [
        "", "---", "",
        "## Acceptance tests derived from the request",
        "",
        "Not written: " + (err instanceof Error ? err.message : String(err)),
      ];
    }
  }

  /*
    ---------------------------------------------------------------------------
    THE STATION'S TEXT IS STORED, AND IT IS NOT OPTIONAL
    ---------------------------------------------------------------------------

    It used to live only in the browser tab that started the run, which made a
    run unresumable: navigate away and `status` stays `running` for ever, with
    no way to reach the work again and no way to finish it. One was found stuck
    at station 8 with money spent against it.

    `run_events.payload` cannot hold it — 0001 caps it at 8 KB and Execute alone
    produced 8,303 characters. So it goes to R2 as an ordinary artifact, at the
    GATE its station belongs to, which is what `workflow_artifacts.stage` means.

    A failure to store is NOT fatal. The station ran and was billed; losing the
    note costs the archive a file and costs a resume its context, and neither is
    worth discarding work already paid for. It is logged, and the resume path
    treats a missing note as a station whose text is simply unknown.
  */
  /*
    THE NOTE CARRIES THE FINDINGS, BELOW WHAT THE MODEL WROTE.

    Appended rather than merged: the model's text is its own, and a reader has
    to be able to tell which half was produced by reading the files and which
    was produced by a model. The heading says so.
  */
  /*
    THE LOG IS AN ARTIFACT, so it survives a refresh and rides in the archive.
    Replaced rather than appended: a run builds more than once when the loop
    sends it back, and two logs for one run is two answers to "did it build".
  */
  if (build && build.log) {
    try {
      const logName = BUILD_LOG_NAME;
      const put = await putArtifact(run.org_id as string, input.runId, logName, build.log);
      await supabase.from("workflow_artifacts")
        .delete().eq("run_id", input.runId).eq("filename", logName);
      await supabase.from("workflow_artifacts").insert({
        org_id: run.org_id,
        run_id: input.runId,
        stage: gateForStation(input.station),
        filename: logName,
        media_type: mediaTypeFor(logName) ?? MEDIA_TYPES[".txt"],
        byte_size: put.bytes,
        sha256: put.sha256,
        r2_key: put.r2Key,
      });
    } catch (err) {
      console.error("factory_v2: build log not stored", err instanceof Error ? err.message : err);
    }
  }

  /*
    A FAILED BUILD IS WORK, and it goes in the channel Execute already reads.

    The compiler's own words, verbatim and from the END of the log — that is
    where the error is. Pattern-matching for something error-shaped would find
    nothing on a webpack failure and report silence, which reads as success.
  */
  if (build && build.state === "failed") {
    const existing: OpenItem[] = Array.isArray(run.open_items) ? (run.open_items as OpenItem[]) : [];
    const text = buildFailureItem(build);
    /* Deduplicated by phase, so the same failing build across two laps does not
       stack two near-identical walls of log on the list. */
    const already = existing.some((o) => o.text.startsWith("`npm run " + build!.phase + "`")
      || o.text.startsWith("`npm install`"));
    if (!already) {
      const { error: openError } = await supabase
        .from("runs")
        .update({ open_items: [...existing, { id: `b${existing.length + 1}`, text }] })
        .eq("id", input.runId)
        .select("id");
      if (openError) {
        console.error("factory_v2: build failure not recorded as an open item", openError.message);
      }
    }
  }

  const planBlock = testNote.length ? NEWLINE + testNote.join(NEWLINE) + NEWLINE : "";

  const noteText = coverage === null
    ? call.text + planBlock
    : call.text + planBlock + NEWLINE + NEWLINE +
      "---" + NEWLINE + NEWLINE +
      "## What reading the files found" + NEWLINE + NEWLINE +
      describeReport(findings, coverage).join(NEWLINE) + NEWLINE;

  try {
    const noteName = stationNoteName(input.station);
    const note = await putArtifact(run.org_id as string, input.runId, noteName, noteText);
    /* Same reason as the bundle: Execute writes its note once per pass. */
    await supabase.from("workflow_artifacts")
      .delete().eq("run_id", input.runId).eq("filename", noteName);
    await supabase.from("workflow_artifacts").insert({
      org_id: run.org_id,
      run_id: input.runId,
      stage: gateForStation(input.station),
      filename: noteName,
      media_type: mediaTypeFor(noteName) ?? MEDIA_TYPES[".md"],
      byte_size: note.bytes,
      sha256: note.sha256,
      r2_key: note.r2Key,
    });
  } catch (err) {
    console.error("factory_v2: station note not stored", err instanceof Error ? err.message : err);
  }

  /*
    The EVENT records that the station ran, on which model, and how much it
    produced — the audit line, not the content.
  */
  const { error: eventError } = await supabase.from("run_events").insert({
    org_id: run.org_id,
    client_id: run.client_id,
    run_id: input.runId,
    type: "segment.done",
    function_id: input.station,
    payload: {
      source: V2_SOURCE,
      chars: call.text.length,
      model: call.model,
      /*
        #170: Verify's verdict was React state in ONE BROWSER TAB — reload it
        and the acceptance card silently dropped its Verify line, showing the
        person with the LEAST context the least evidence. Persisted here, in
        the station's own audit event, because this is where the check ran;
        the page re-reads run_events already, so no second implementation of
        the judgement exists anywhere. Absent stays absent: no key is written
        for any other station, and `checked` distinguishes zero-because-clean
        from zero-because-unread.
      */
      ...(isVerifyStation && coverage !== null
        ? {
            blocking: blockingOf(findings).length + (build?.state === "failed" ? 1 : 0),
            checked: !coverage.blind,
          }
        : {}),
    },
  });
  /* Not fatal: the station DID run and was billed. Losing the audit line is
     worth reporting, never worth discarding work already paid for. */
  if (eventError) console.error("factory_v2: segment.done not recorded", eventError.message);

  /*
    ---------------------------------------------------------------------------
    EXECUTE'S OUTPUT IS A REPOSITORY, AND IT GOES TO R2
    ---------------------------------------------------------------------------

    One object per file under the run's own prefix. `workflowOutputKey` refuses
    anything that could climb out of that prefix and `isSafeBundlePath` has
    already refused it once inside `validateBundle` — belt and braces, because
    R2 has no RLS and a key is the only boundary there is.

    Stored at `stage: 4`. `workflow_artifacts.stage` is the Factory's GATE, and
    V2's Execute station sits inside gate 4 Build — so the row means the same
    thing it would if the Factory had produced it, and /factory reads it without
    knowing which page made the run.

    A file that fails to store STOPS the run. Half a repository that reports
    success is worse than a failure: somebody downloads it, finds it does not
    build, and looks for the bug in the generated code.
  */
  let files: { path: string; content: string }[] = [];
  if (isExecute) {
    let proposed: ProposedFile[] = [];
    let namedEntry = "";
    let closedIds: string[] = [];
    let newOpen: string[] = [];
    try {
      const start = call.text.indexOf("{");
      const end = call.text.lastIndexOf("}");
      const parsed = JSON.parse(call.text.slice(start, end + 1)) as {
        entry?: string;
        files?: ProposedFile[];
        closed?: string[];
        open?: string[];
      };
      proposed = parsed.files ?? [];
      namedEntry = parsed.entry ?? "";
      closedIds = Array.isArray(parsed.closed) ? parsed.closed : [];
      newOpen = Array.isArray(parsed.open) ? parsed.open.filter((s) => typeof s === "string") : [];
    } catch {
      /* Truncation and malformed output need different sentences: one says "ask
         for less", the other says "the model cannot follow the format". */
      return {
        ok: false,
        message: call.outputTokens >= 16000 - 64
          ? t("factoryV2.error.bundleTruncated", { tokens: String(call.outputTokens) })
          : t("factoryV2.error.bundleUnusable"),
      };
    }

    const bundle = validateBundle({ proposed, entry: namedEntry });
    if (!bundle.files.length) {
      return { ok: false, message: t("factoryV2.error.bundleEmpty") };
    }

    for (const file of bundle.files) {
      try {
        const put = await putArtifact(run.org_id as string, input.runId, file.path, file.content);
        /*
          REPLACE, DO NOT PILE UP.

          Execute returns the COMPLETE file set every pass, so pass 4 rewrites
          the same R2 objects — one key per filename, by construction. The rows
          were being inserted regardless, so a four-pass run ended with four
          rows for index.html all pointing at the same object. The archive then
          contained the file four times and /agents rendered duplicate React
          keys, which is how this was noticed.

          The delete is not checked for a row count on purpose: zero rows is the
          correct and common answer on the first pass. What matters is that an
          ERROR stops the insert rather than being written over.
        */
        const { error: clearError } = await supabase
          .from("workflow_artifacts")
          .delete()
          .eq("run_id", input.runId)
          .eq("filename", file.path);
        if (clearError) {
          return { ok: false, message: t("factoryV2.error.artifactRow", { error: clearError.message }) };
        }
        const { error: rowError } = await supabase.from("workflow_artifacts").insert({
          org_id: run.org_id,
          run_id: input.runId,
          stage: DELIVERABLE_STAGE,
          filename: file.path,
          /*
            MEDIA_TYPES knows three extensions — .txt, .md, .html — because the
            Factory produces documents. A repository is mostly things it has
            never heard of: .tsx, .json, .css, .gitignore, Dockerfile. An
            unrecognised extension here is NORMAL, not an error, and the column
            is NOT NULL, so it falls back to plain text rather than failing the
            insert on a file that stored perfectly well.
          */
          media_type: mediaTypeFor(file.path) ?? "text/plain; charset=utf-8",
          byte_size: put.bytes,
          sha256: put.sha256,
          r2_key: put.r2Key,
        });
        if (rowError) {
          return { ok: false, message: t("factoryV2.error.artifactRow", { error: rowError.message }) };
        }
      } catch (err) {
        return {
          ok: false,
          message: t("factoryV2.error.storeFailed", {
            file: file.path,
            error: err instanceof Error ? err.message : String(err),
          }),
        };
      }
    }
    files = bundle.files.map((f) => ({ path: f.path, content: f.content }));

    /*
      ---------------------------------------------------------------------
      APPLY THE TURN TO THE LIST
      ---------------------------------------------------------------------

      Closing is a set difference over IDS, so an id the model invented closes
      nothing and an item it silently omitted survives. Both failures are
      therefore inert rather than destructive.
    */
    /*
      ---------------------------------------------------------------------
      READ WHAT WAS JUST WRITTEN, AND FEED THE DEFECTS BACK IN
      ---------------------------------------------------------------------

      Run 7450ad44 was three lines away from building — `@/` imports and a
      tsconfig with no `paths` — and the loop could not have found that on its
      own, because a model asked "is there anything left to do?" answers from
      what it INTENDED, not from what it emitted. `checkBuildability` reads the
      files instead, so the defect arrives as an open item on the next pass in
      the same channel as everything else the loop closes.

      Only BLOCKING findings go in. Advisory ones are for a person to read; an
      open item is an instruction to spend a pass, and spending one on a
      judgement call is how a loop rewrites working code.
    */
    findings = checkBuildability(bundle.files);

    /*
      A DOCUMENTS LINE IS CHECKED AGAINST WHAT ITS LINE OWES — #87 F9.
      `checkBuildability` reads code and has nothing to say about prose, so a
      set short by one would pass it silently. Since 2026-09-14 the set comes
      from the LINE: `iso_documents` owes all nine ISO documents, and
      `documentation` owes no fixed set — it is still checked for returning
      code instead of documents.
    */
    if (producesDocuments(input.workflowId)) {
      findings = [...findings, ...checkDocumentSet(bundle.files, requiredDocumentsFor(input.workflowId))];
    }

    coverage = assessCoverage(bundle.files);
    const blocking = blockingOf(findings);

    /* One copy of the stopping condition, in v2-loop.ts, where it can be driven
       through the stall and the ceiling without paying a vendor to reach them. */
    const decision = applyLoopTurn({
      openItems,
      closedIds,
      /* Deduplicated against the existing list by text inside applyLoopTurn, so
         a finding that persists across passes does not accumulate. */
      /* #74: under the virtual provider the pass-1 defect is PLANTED for
         Verify's real check to find — feeding it back here would repair it
         before station 9 and erase the demo's incident. The scenario's own
         open/closed lists still flow through the same arithmetic. */
      newOpen: [...newOpen, ...(isVirtual ? [] : blocking.map((f) => f.message))],
      iteration,
      noProgress: Number(run.no_progress_iterations ?? 0),
    });
    const { nextOpen, noProgress, stalled } = decision;
    /*
      A RUN WITH A DEFECT IN IT IS NOT FINISHED, WHATEVER THE MODEL SAID.

      `decision.finished` means the model reported nothing left. That is a
      claim about its own intent and it was wrong on the run this was built
      for — the open-item list came back empty while `app/page.tsx` imported
      through an alias nothing declared. The files are the evidence, so they
      get the last word here.

      It is still bounded: the ceiling stops Execute at MAX_EXECUTE_ITERATIONS
      whatever this says, and the stall detector still fires if two passes in a
      row close nothing.
    */
    const finished = isVirtual
      ? /* #74: the fixture's verdict is part of the recorded scenario — pass 1
           finishes WITH the planted defect in storage so Verify's real check
           gets to find it. The real narrowing below is exactly what would
           repair it too early. */
        decision.finished
      : decision.finished && blocking.length === 0;
    /*
      `decision.done` is computed INSIDE applyLoopTurn from its own `finished`,
      so narrowing `finished` out here does not reach it. Recomputed rather than
      reused: the stall and the ceiling still end the loop — a run that cannot
      make progress must stop even with a defect outstanding, and it stops with
      that defect on the open list where a person can see it.
    */
    const done = finished || decision.stalled || decision.capped;
    loopDone = done;
    /* TEXTS, not the {id,text} records: the client renders each entry
       directly; the ids stay server-side where applyLoopTurn matches them. */
    loopOpen = nextOpen.map((o) => o.text);

    const { data: updated, error: updateError } = await supabase
      .from("runs")
      .update({
        open_items: nextOpen,
        no_progress_iterations: noProgress,
        segment_no: iteration + 1,
      })
      .eq("id", input.runId)
      .select("id");
    if (updateError) {
      return { ok: false, message: t("factoryV2.error.loopStateFailed", { error: updateError.message }) };
    }
    if (!updated?.length) {
      return { ok: false, message: t("factoryV2.error.advanceRefused") };
    }

    /*
      A STALLED LOOP ASKS A PERSON. It does not fail and it does not carry on.
      `reason = 'loop'` is one of the seven values 0001 defined, and nothing has
      ever written it — this is what it was for.
    */
    let askRaised = false;
    if (stalled) {
      /*
        THROUGH A FUNCTION, BECAUSE A BROWSER MAY NOT WRITE AN ASK.

        This inserted directly and was refused: `permission denied for table
        asks`. `authenticated` has SELECT and UPDATE and no INSERT, and 0001
        says why above the column — every field on an ask is computed from an
        observable property of the run, never asserted by whoever is asking.
        Granting the insert would have made the refusal disappear and the
        guarantee with it.

        `karant_raise_loop_ask` (0056) derives org, client, project, reason and
        headline FROM THE RUN, verifies the stall against
        `no_progress_iterations` rather than trusting this code, and is
        idempotent — a run already handed over returns the ask it already has.
        The only thing travelling from here is which run.
      */
      const { error: askError } = await supabase.rpc("karant_raise_loop_ask", {
        p_run_id: input.runId,
      });
      if (askError) {
        return { ok: false, message: t("factoryV2.error.askFailed", { error: askError.message }) };
      }
      askRaised = true;
    }

    return {
      ok: true,
      text: noteText,
      usd: call.vendorCostUsd ?? 0,
      charged,
      files: files.map((f) => f.path),
      done,
      iteration,
      openItems: nextOpen.map((o) => o.text),
      askRaised,
      blocking: blocking.length,
      checked: coverage ? !coverage.blind : undefined,
      uncheckedKinds: coverage?.unchecked ?? undefined,
    };
  }

  return {
    ok: true,
    text: noteText,
    /*
      UNDEFINED where nothing was checked — NOT zero.

      Every station returns through here, and reporting 0 from Interpret or
      Confirm is a claim that a check ran and found nothing. It clobbered the
      real count: the run ended with a defect outstanding and the completion
      card said nothing, because station 10 reported "0 problems" after station
      9 had reported one. Absent and clean are different facts.
    */
    /*
      A FAILED BUILD COUNTS AS BLOCKING, alongside anything the reader found.
      It is the strongest signal available: a compiler refused it.
    */
    blocking: isVerifyStation
      ? blockingOf(findings).length + (build?.state === "failed" ? 1 : 0)
      : undefined,
    buildState: build?.state,
    buildPhase: build?.phase,
    buildExit: build?.exitCode ?? undefined,
    buildReason: build?.reason ?? undefined,
    /*
      FALSE means nothing was READ, not that nothing was WRONG.

      Without it the interface has only a count, and zero-because-clean is
      indistinguishable from zero-because-unreadable — the exact confusion this
      change exists to remove.
    */
    checked: coverage ? !coverage.blind : undefined,
    uncheckedKinds: coverage?.unchecked ?? undefined,
    usd: call.vendorCostUsd ?? 0,
    charged,
    /* THE THREE THE TYPE ALWAYS PROMISED. `iteration` is the pass that just
       RAN, not the next one — the client adds one itself and clamps. */
    done: loopDone,
    iteration: isExecute ? iteration : undefined,
    openItems: loopOpen,
    files: files.length ? files.map((f) => f.path) : undefined,
  };
}

/**
 * =============================================================================
 * PACKAGE THE RUN — the git-ready folder
 * =============================================================================
 *
 * The same shape gate 7 of the Factory produces, because it is the same
 * deliverable and two layouts would mean two answers to "what does a run
 * output":
 *
 *   README.md              the brief, what is inside, and what was NOT checked
 *   .gitignore             so the first commit is not full of editor droppings
 *   output/                the deliverable, keeping the tree the model chose
 *   docs/                  what each station produced, in order
 *
 * `git init && git add . && git commit` should be the whole workflow at the
 * other end.
 *
 * The station outputs come from the BROWSER because they were never persisted —
 * `run_events.payload` is capped at 8 KB by 0001. That is the honest constraint
 * and it is why this action exists at the end of a run rather than being
 * reconstructable from the database afterwards.
 */
export type PackageResult =
  | {
      ok: true;
      filename: string;
      url: string;
      bytes: number;
    }
  | { ok: false; message: string };

export async function packageRun(ctx: V2Ctx, input: {
  runId: string;
  workflowId: string;
  brief: string;
}): Promise<PackageResult> {
  const { t, supabase } = ctx;

  const { data: run, error: runError } = await supabase
    .from("runs")
    .select("id, org_id, workflow_row, prompt, output_name")
    .eq("id", input.runId)
    .maybeSingle();
  if (runError || !run) {
    return { ok: false, message: t("factoryV2.error.packageFailed", { error: runError?.message ?? "" }) };
  }

  /*
    EVERYTHING FROM R2, NOTHING FROM THE BROWSER.

    This used to take the station notes as an argument, which meant a run packed
    after a refresh produced an archive with the deliverables and an empty
    docs/. Now both halves are read back from storage, so the archive is the
    same whoever packs it and whenever.
  */
  const { data: allFiles } = await supabase
    .from("workflow_artifacts")
    .select("filename, r2_key, stage")
    .eq("run_id", input.runId)
    .neq("stage", ARCHIVE_STAGE)
    .order("filename");

  const stored = (allFiles ?? []).filter((f) => !(f.filename as string).startsWith(STATION_NOTE_PREFIX));
  const notes = (allFiles ?? []).filter((f) => (f.filename as string).startsWith(STATION_NOTE_PREFIX));

  /*
    -------------------------------------------------------------------------
    WHAT THE ARCHIVE HAS TO SAY ABOUT ITSELF, READ BACK FROM THE RUN'S HISTORY
    -------------------------------------------------------------------------

    Two facts the composed README and the station notes cannot get right on
    their own, and both were wrong in shipped archives:

    · WHETHER A BUILD RAN. `local-build.ts` executes here, so the archive of
      run `14cf1399` carried `build.log` at its root — `next build`, exit 0 —
      beside a README stating nothing had been built by anybody. The banner and
      the evidence were in the same folder.
    · WHICH STATIONS A PERSON WROTE. Since `correctStation`, a note may be
      somebody's own words, and heading it "AI draft" misattributes a human
      decision to a model.

    The correction comes from `run_events` — the run's own record rather than
    anything a model said about itself, the principle `asks.reason` states. The
    BUILD is read out of `build.log` further down instead, and deliberately:
    the log IS the artifact, its last line is written by `local-build.ts`, and
    a second source would be a second thing to keep in step. It also means a
    run packed before any of this existed still describes itself correctly,
    because its log is right there in the archive.
  */
  const { data: history } = await supabase
    .from("run_events")
    .select("function_id, payload, ts")
    .eq("run_id", input.runId)
    .eq("type", "gate.reopened")
    .order("ts");

  const correctedAt = new Map<number, string>();
  for (const e of history ?? []) {
    const payload = (e.payload ?? {}) as Record<string, unknown>;
    if (payload.corrected === true && e.function_id != null) {
      correctedAt.set(Number(e.function_id), String(e.ts).slice(0, 10));
    }
  }

  /*
    What the person typed, or the line's name. `toSafeStem` is only reached by
    the FALLBACK, which is derived and therefore sanitised; a stored
    `output_name` was validated on the way in by the action and by 0058's
    CHECK, so it is already a legal path segment and repairing it here would
    be the silent rename those two exist to prevent.
  */
  const chosen = (run.output_name as string | null) ?? "";
  const stem = chosen || toSafeStem(input.workflowId || "workflow");

  /* Fetched from R2 rather than held in memory: the run may have produced more
     than fits comfortably in one action's arguments, and the bytes in storage
     are the ones the archive should contain. */
  const deliverables: { path: string; content: string }[] = [];
  const docs: RepoNote[] = [];
  for (const f of [...stored, ...notes]) {
    const res = await fetch(downloadUrl(f.r2_key as string, f.filename as string, "text/plain"));
    if (!res.ok) {
      return { ok: false, message: t("factoryV2.error.packageFailed", { error: `${f.filename}: ${res.status}` }) };
    }
    const content = await res.text();
    const name = f.filename as string;
    if (name.startsWith(STATION_NOTE_PREFIX)) {
      docs.push({
        path: archivePathForNote(name),
        content,
        correctedAt: correctedAt.get(stationOfNote(name)) ?? null,
      });
    } else {
      deliverables.push({ path: name, content });
    }
  }

  /*
    WHETHER KARANT EXECUTED ANYTHING, READ OUT OF THE LOG IT WROTE.

    `local-build.ts` ends its log with `[karant] build exited N`, or with the
    reason it stopped earlier. Parsing that is reading a FILE rather than
    trusting a claim, and it is the same file the reader will open — so the
    README cannot describe a build the log contradicts.
  */
  const buildLog = deliverables.find((f) => f.path === BUILD_LOG_NAME) ?? null;
  const build: RepoBuild | null = buildLog ? summariseBuildLog(buildLog.content) : null;

  /*
    THE DELIVERABLES ARE THE ROOT.

    They used to sit under `output/`, which is a sensible layout for a document
    and the wrong one for a repository: `output/package.json` is not a Node
    project, `npm install` at the root finds nothing, and the first job of
    whoever receives it is to move every file up one level.

    README.md and .gitignore are composed rather than copied, because at the
    root they can now collide with files the model wrote — and both sides are
    kept. See v2-repo.ts for what happens to each.
  */
  const { files } = composeRepo({
    stem,
    brief: input.brief,
    line: (run.workflow_row as string) ?? "",
    runId: input.runId,
    deliverables,
    notes: docs,
    build,
  });

  const archiveName = `${stem}.zip`;
  const archive = buildZip(files);
  const r2Key = workflowOutputKey(run.org_id as string, input.runId, archiveName);

  try {
    await putBytes(r2Key, archive);
  } catch (err) {
    return {
      ok: false,
      message: t("factoryV2.error.packageFailed", { error: err instanceof Error ? err.message : String(err) }),
    };
  }

  const { error: rowError } = await supabase.from("workflow_artifacts").insert({
    org_id: run.org_id,
    run_id: input.runId,
    stage: ARCHIVE_STAGE,
    filename: archiveName,
    media_type: ARCHIVE_MEDIA_TYPE,
    byte_size: archive.byteLength,
    sha256: createHash("sha256").update(Buffer.from(archive)).digest("hex"),
    r2_key: r2Key,
  });
  if (rowError) {
    return { ok: false, message: t("factoryV2.error.artifactRow", { error: rowError.message }) };
  }

  ctx.revalidate("/factory-v2");
  return {
    ok: true,
    filename: archiveName,
    url: downloadUrl(r2Key, archiveName, ARCHIVE_MEDIA_TYPE),
    bytes: archive.byteLength,
  };
}
