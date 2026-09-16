/**
 * Attention — which workflows are waiting on a person, and why.
 *
 * One `runs` row is one workflow. Two machines share the ten `workflow_row`
 * ids (FACTORY.md §17): the DOCUMENTS machine (the Factory — eight gates,
 * `run_gates`) and the SOFTWARE machine (Factory V2 — eleven stations,
 * `run_events`). A run belongs to the documents machine iff it has at least one
 * `run_gates` row; otherwise it is a software run.
 *
 * `attentionOf` is pure and imports only the model, so `npm run
 * attention-checks` can ask it directly. The loaders below are the only place
 * this module touches PostgREST, and they go through the caller's signed-in
 * client — RLS decides what is visible, never this file.
 *
 * ERROR POLICY (decided here, 2026-08-21): the loaders THROW on any PostgREST
 * error. CLAUDE.md records that an unchecked error reads the same as success;
 * for a read, an empty list is the dangerous shape — "nothing is waiting on
 * you" about an org that has twelve open asks is the same class of lie as
 * reporting absence of a clause as absence of an obligation. A page that
 * catches the throw can say "could not load"; a page handed `[]` cannot.
 *
 * DECISION-POINT FORMS. `asks.decision_point` (0060) is `<line>.<decision>`,
 * and so is the contract. The live `gate.opened` payload, however, carries the
 * BARE decision id — `FactoryV2.tsx` maps `d.id` and `v2-run.ts` writes it
 * verbatim. Measured 2026-08-21, not changed here. `attentionOf` therefore
 * accepts EITHER form as "recorded", so a run decided through the existing
 * page is not reported as still waiting. `decisionPoint` in the result is
 * always the qualified form.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../supabase/database.types";
import { WORKFLOW_TYPES, functionNumber } from "../factory/v2-model.ts";
import { currentGate, GATE_COUNT } from "../factory/config.ts";

export type AttentionState = "waiting" | "in_progress" | "completed" | "stopped";
export type Machine = "documents" | "software";
export type WaitingReason = "ask" | "gate" | "decision";

export type WorkflowSummary = {
  runId: string;
  projectId: string;
  orgId: string;
  workflowRow: string;
  outputName: string | null;
  machine: Machine;
  status: string;
  state: AttentionState;
  waitingReason: WaitingReason | null;
  decisionPoint: string | null;
  pendingAskId: string | null;
  station: number | null;
  stage: number | null;
  lastEvent: { type: string; at: string } | null;
  startedAt: string;
  updatedAt: string;
  href: string;
  /** The chain this run belongs to, or null. Every V2 run has one since 0070. */
  chainId: string | null;
  /**
   * How many lines that chain plans. ONE means this run is the whole job — the
   * chain-of-one CLAUDE.md says to draw as a workflow. More than one means the
   * run is a part, and a card that does not say so is hiding the rest.
   */
  chainLines: number;
};

export const STATE_LABEL_KEY: Record<AttentionState, string> = {
  waiting: "workflow.state.waiting",
  in_progress: "workflow.state.in_progress",
  completed: "workflow.state.completed",
  stopped: "workflow.state.stopped",
};

export const REASON_LABEL_KEY: Record<WaitingReason, string> = {
  ask: "workflow.reason.ask",
  gate: "workflow.reason.gate",
  decision: "workflow.reason.decision",
};

/** `runs.status` CHECK in 0001: queued · running · blocked_ask · done · failed · abandoned. */
const LIVE = new Set(["queued", "running", "blocked_ask"]);

export type AttentionInput = {
  status: string;
  pendingAskOpen: boolean;
  machine: Machine;
  workflowRow: string;
  station: number | null;
  /** `run_events` type 'gate.opened' → payload.decision_point (software machine). */
  recordedDecisionPoints: string[];
  /** Latest `run_gates.stage` (documents machine); null when none. */
  latestGateStage: number | null;
};

export type Attention = {
  state: AttentionState;
  waitingReason: WaitingReason | null;
  decisionPoint: string | null;
};

/**
 * The decision the software machine expects at `station` on `workflowRow`, as
 * `<line>.<decision>`, or null when the station carries none (or the line is
 * unknown — an unknown line is a schema change, and inventing a decision for
 * it would hide that).
 */
export function decisionAt(workflowRow: string, station: number | null): string | null {
  if (station === null) return null;
  const line = WORKFLOW_TYPES.find((w) => w.id === workflowRow);
  if (!line) return null;
  const d = line.decisions.find((x) => functionNumber(x.at) === station);
  return d ? `${line.id}.${d.id}` : null;
}

export function attentionOf(i: AttentionInput): Attention {
  if (i.status === "done") return { state: "completed", waitingReason: null, decisionPoint: null };
  if (!LIVE.has(i.status)) return { state: "stopped", waitingReason: null, decisionPoint: null };

  // Any open ask wins: it is the one thing only a person can clear.
  if (i.pendingAskOpen) return { state: "waiting", waitingReason: "ask", decisionPoint: null };

  if (i.machine === "documents") {
    const stage = i.latestGateStage ?? currentGate([]);
    if (stage < GATE_COUNT) return { state: "waiting", waitingReason: "gate", decisionPoint: null };
    return { state: "in_progress", waitingReason: null, decisionPoint: null };
  }

  // Software machine: waiting iff this station's decision has not been recorded.
  const expected = decisionAt(i.workflowRow, i.station);
  if (expected) {
    const bare = expected.slice(i.workflowRow.length + 1);
    const recorded = i.recordedDecisionPoints.some((p) => p === expected || p === bare);
    if (!recorded) return { state: "waiting", waitingReason: "decision", decisionPoint: expected };
  }
  return { state: "in_progress", waitingReason: null, decisionPoint: null };
}

export function groupByState(list: WorkflowSummary[]): Record<AttentionState, WorkflowSummary[]> {
  const out: Record<AttentionState, WorkflowSummary[]> = { waiting: [], in_progress: [], completed: [], stopped: [] };
  for (const w of list) out[w.state].push(w);
  const desc = (a: WorkflowSummary, b: WorkflowSummary) => b.updatedAt.localeCompare(a.updatedAt);
  for (const k of Object.keys(out) as AttentionState[]) out[k].sort(desc);
  return out;
}

/* ------------------------------------------------------------------------- */
/* Loaders — PostgREST as the signed-in user, few round trips, every error     */
/* checked. Four queries regardless of how many runs: runs, run_gates,        */
/* run_events, asks.                                                           */
/* ------------------------------------------------------------------------- */

type Client = SupabaseClient<Database>;

const RUN_COLUMNS =
  "id, project_id, org_id, workflow_row, output_name, status, pending_ask_id, current_function, created_at, last_event_at, chain_id, orgs(slug)";

type RunRow = {
  id: string; project_id: string; org_id: string; workflow_row: string | null;
  output_name: string | null; status: string; pending_ask_id: string | null;
  current_function: number | null; created_at: string; last_event_at: string;
  chain_id: string | null; orgs?: { slug: string | null } | null;
};

function fail(where: string, error: { message: string }): never {
  throw new Error(`attention: ${where}: ${error.message}`);
}

async function summarise(supabase: Client, runs: RunRow[]): Promise<WorkflowSummary[]> {
  if (runs.length === 0) return [];
  const ids = runs.map((r) => r.id);
  const askIds = runs.map((r) => r.pending_ask_id).filter((x): x is string => x !== null);

  const [gates, events, asks] = await Promise.all([
    supabase.from("run_gates").select("run_id, stage, opened_at").in("run_id", ids).order("opened_at", { ascending: false }),
    supabase.from("run_events").select("run_id, type, ts, payload").in("run_id", ids).order("ts", { ascending: false }),
    askIds.length
      ? supabase.from("asks").select("id, state").in("id", askIds)
      : Promise.resolve({ data: [] as { id: string; state: string }[], error: null }),
  ]);
  if (gates.error) fail("run_gates", gates.error);
  /*
    HOW MANY LINES EACH CHAIN PLANS. One query for the whole page rather than
    one per run — and `plan_lines` is the authority rather than counting the
    runs that exist, because the later lines of a chain have no run row until
    they start. Counting rows would call a four-line chain a one-line chain
    until its second line began, which is exactly the moment the distinction
    matters most.
  */
  const chainIds = [...new Set(runs.map((r) => r.chain_id).filter((x): x is string => Boolean(x)))];
  const chainLines = new Map<string, number>();
  if (chainIds.length) {
    const { data: chainRows } = await supabase
      .from("run_chains").select("id, plan_lines").in("id", chainIds as string[]);
    for (const c of chainRows ?? []) {
      chainLines.set(c.id as string, ((c.plan_lines as string[] | null) ?? []).length || 1);
    }
  }


  if (events.error) fail("run_events", events.error);
  if (asks.error) fail("asks", asks.error);

  // Latest gate per run — rows arrive newest first, so the first seen wins.
  const latestStage = new Map<string, number>();
  for (const g of gates.data ?? []) if (!latestStage.has(g.run_id)) latestStage.set(g.run_id, g.stage);

  const lastEvent = new Map<string, { type: string; at: string }>();
  const decided = new Map<string, string[]>();
  for (const e of events.data ?? []) {
    if (!lastEvent.has(e.run_id)) lastEvent.set(e.run_id, { type: e.type, at: e.ts });
    if (e.type === "gate.opened") {
      const p = e.payload as { decision_point?: unknown } | null;
      if (p && typeof p.decision_point === "string") {
        const list = decided.get(e.run_id) ?? [];
        list.push(p.decision_point);
        decided.set(e.run_id, list);
      }
    }
  }

  const openAsk = new Set((asks.data ?? []).filter((a) => a.state === "open").map((a) => a.id));

  return runs.map((r) => {
    const machine: Machine = latestStage.has(r.id) ? "documents" : "software";
    const workflowRow = r.workflow_row ?? "";
    const stage = latestStage.get(r.id) ?? null;
    const a = attentionOf({
      status: r.status,
      pendingAskOpen: r.pending_ask_id !== null && openAsk.has(r.pending_ask_id),
      machine,
      workflowRow,
      station: r.current_function,
      recordedDecisionPoints: decided.get(r.id) ?? [],
      latestGateStage: stage,
    });
    return {
      runId: r.id,
      projectId: r.project_id,
      orgId: r.org_id,
      workflowRow,
      outputName: r.output_name,
      machine,
      status: r.status,
      state: a.state,
      waitingReason: a.waitingReason,
      decisionPoint: a.decisionPoint,
      pendingAskId: r.pending_ask_id,
      station: r.current_function,
      stage,
      lastEvent: lastEvent.get(r.id) ?? null,
      startedAt: r.created_at,
      updatedAt: r.last_event_at,
      chainId: r.chain_id,
      chainLines: r.chain_id ? (chainLines.get(r.chain_id) ?? 1) : 1,
      /*
        WHERE THIS CARD GOES — and it is not always the workflow page.

        It was always `/projects/<id>/workflows/<runId>`, whatever the run
        belonged to. Reported 2026-09-16: opening a card showed line 1 of a
        FOUR-line chain as though it were the whole job — no sign the other
        three lines existed, and no sign the chain itself was `blocked` while
        the run read `running`.

        `runHref` already encoded the right rule and this function simply did
        not use it. A run inside a MULTI-LINE chain belongs on the chain page,
        where the other lines and the chain's own status are visible. A run in
        a chain of ONE stays here: CLAUDE.md records that such a run is drawn
        as a workflow and never as a chain, and one line is the whole job.

        No slug means no chain URL can be built, so the workflow page is the
        honest fallback rather than a link that 404s.
      */
      href: r.chain_id && (chainLines.get(r.chain_id) ?? 1) > 1 && r.orgs?.slug
        ? `/factory/${r.orgs.slug}/chains/${r.chain_id}/${r.id}`
        : `/projects/${r.project_id}/workflows/${r.id}`,
    };
  });
}

export async function loadProjectWorkflows(supabase: Client, projectId: string): Promise<WorkflowSummary[]> {
  const { data, error } = await supabase
    .from("runs").select(RUN_COLUMNS).eq("project_id", projectId)
    .order("last_event_at", { ascending: false });
  if (error) fail("runs", error);
  return summarise(supabase, (data ?? []) as RunRow[]);
}

/**
 * Every workflow in the org, newest activity first — the coordination pane's
 * feed. Unlike `loadOrgWaiting` it keeps ALL states: the pane groups them with
 * `groupByState` rather than filtering, because "what is running" and "what
 * just finished" are the pane's subject, not only "what is stuck".
 *
 * `limit` caps the per-poll cost the same way /agents' RUN_FETCH_LIMIT does;
 * it truncates OLDEST-activity first, so a run waiting on a person is only
 * ever pushed out by newer activity, never hidden by the cap's ordering.
 */
export async function loadOrgWorkflows(supabase: Client, orgId: string, limit = 60): Promise<WorkflowSummary[]> {
  const { data, error } = await supabase
    .from("runs").select(RUN_COLUMNS).eq("org_id", orgId)
    .order("last_event_at", { ascending: false }).limit(limit);
  if (error) fail("runs", error);
  return summarise(supabase, (data ?? []) as RunRow[]);
}

/** Only LIVE runs can be waiting, so the query is narrowed before any join. */
export async function loadOrgWaiting(supabase: Client, orgId: string): Promise<WorkflowSummary[]> {
  const { data, error } = await supabase
    .from("runs").select(RUN_COLUMNS).eq("org_id", orgId).in("status", [...LIVE])
    .order("last_event_at", { ascending: false });
  if (error) fail("runs", error);
  const all = await summarise(supabase, (data ?? []) as RunRow[]);
  return all.filter((w) => w.state === "waiting");
}

export async function countWaiting(supabase: Client, orgId: string): Promise<number> {
  return (await loadOrgWaiting(supabase, orgId)).length;
}
