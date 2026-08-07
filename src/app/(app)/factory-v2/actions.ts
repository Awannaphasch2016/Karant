"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentOrg } from "@/lib/org/current";
import { getT } from "@/lib/i18n/dictionary";
import { WORKFLOW_TYPES, functionNumber, FUNCTION_IDS } from "@/lib/factory/v2-model";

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

export type StartResult =
  | { ok: true; runId: string }
  | { ok: false; message: string };

export type StepResult = { ok: true } | { ok: false; message: string };

/** The stations a line uses, in order. Mirrors `stepsFor` in the component. */
function stationsFor(workflowId: string): number[] {
  return WORKFLOW_TYPES.find((w) => w.id === workflowId)?.uses ?? [];
}

export async function startRun(input: {
  workflowId: string;
  projectId: string;
  brief: string;
  modelId: string | null;
}): Promise<StartResult> {
  const t = await getT();
  const supabase = await createClient();

  const workflow = WORKFLOW_TYPES.find((w) => w.id === input.workflowId);
  if (!workflow) return { ok: false, message: t("factoryV2.error.unknownLine") };

  const brief = input.brief.trim();
  if (!brief) return { ok: false, message: t("factoryV2.error.briefRequired") };
  if (!input.projectId) return { ok: false, message: t("factoryV2.error.projectRequired") };

  const { current: me } = await getCurrentOrg();
  if (!me?.org_id) return { ok: false, message: t("factoryV2.error.noOrg") };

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

  const { data: run, error } = await supabase
    .from("runs")
    .insert({
      org_id: project.org_id,
      client_id: project.client_id,
      project_id: project.id,
      mode: "run",
      workflow_row: input.workflowId,
      prompt: brief,
      status: "running",
      current_function: first,
    })
    .select("id")
    .single();

  if (error || !run) {
    return { ok: false, message: t("factoryV2.error.startFailed", { error: error?.message ?? "" }) };
  }

  revalidatePath("/agents");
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
export async function advance(runId: string, station: number): Promise<StepResult> {
  const t = await getT();
  if (station < 1 || station > FUNCTION_IDS.length) {
    return { ok: false, message: t("factoryV2.error.badStation") };
  }
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("runs")
    .update({ current_function: station })
    .eq("id", runId)
    .select("id");

  if (error) return { ok: false, message: t("factoryV2.error.advanceFailed", { error: error.message }) };
  /* Zero rows is the RLS refusal — most likely clearance < 20. It is not an
     error PostgREST reports, so it has to be counted. */
  if (!data?.length) return { ok: false, message: t("factoryV2.error.advanceRefused") };

  revalidatePath("/agents");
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
  runId: string,
  decisionId: string,
  station: number,
): Promise<StepResult> {
  const t = await getT();
  const supabase = await createClient();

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
      payload: { source: "factory_v2", decision_point: decisionId },
    })
    .select("id");

  if (error) return { ok: false, message: t("factoryV2.error.decisionFailed", { error: error.message }) };
  if (!data?.length) return { ok: false, message: t("factoryV2.error.decisionRefused") };

  return { ok: true };
}

/** Close the run. `done` is one of `runs.status`'s six values from 0001. */
export async function finishRun(runId: string): Promise<StepResult> {
  const t = await getT();
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("runs")
    .update({ status: "done", current_function: functionNumber("continue") })
    .eq("id", runId)
    .select("id");

  if (error) return { ok: false, message: t("factoryV2.error.finishFailed", { error: error.message }) };
  if (!data?.length) return { ok: false, message: t("factoryV2.error.advanceRefused") };

  revalidatePath("/agents");
  return { ok: true };
}
