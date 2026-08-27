/**
 * Station 0. What happens before a chain is allowed to start.
 *
 * prompt/CHAINS.md §4. It is the station with the highest return in the whole
 * design, because it is the only one that can stop a chain spending everything
 * on a request that was never answerable.
 *
 * -----------------------------------------------------------------------------
 * FIVE THINGS, ONE HUMAN STOP
 * -----------------------------------------------------------------------------
 *
 *   1. THE COVERAGE GATE, first. §4.1.
 *   2. The plan, validated — a line that cannot quote the request is dropped.
 *   3. The stops, counted exactly.
 *   4. The cost, bounded — never predicted.
 *   5. `spend_gate`, pre-flighted against the org ceiling.
 *
 * Then a person confirms or edits, and only then does anything run.
 *
 * -----------------------------------------------------------------------------
 * THE COVERAGE GATE RUNS FIRST, AND THAT ORDER IS THE PRODUCT
 * -----------------------------------------------------------------------------
 *
 * `CLAUDE.md`: "The coverage gate runs BEFORE retrieval. A system that searches
 * first and checks second will always find a reason to answer." A chain that
 * plans first and checks second will always find a reason to build.
 *
 * The worked example in §4 is the whole argument: *"You can have this ABC app
 * for the reference"* — is that uploaded? If not, the honest answer is ABSENT,
 * and it names the file. Spending eleven human stops building against a
 * reference document nobody supplied is the chain-scale version of reporting
 * absence of a clause as absence of an obligation, which `CLAUDE.md` calls the
 * worst output this product can produce.
 *
 * -----------------------------------------------------------------------------
 * THIS ROUTE PROPOSES NOTHING BY ITSELF
 * -----------------------------------------------------------------------------
 *
 * Choosing which lines to run is a model call, and it is not made here. The
 * caller supplies a plan — from a template, from a person's checkboxes, or from
 * an agent that read the request — and this route says whether it is coherent,
 * what it will cost, and how often it will interrupt somebody.
 *
 * Keeping the proposal out means this endpoint is FREE and can be called on
 * every keystroke of a plan editor. §13.3 is explicit that the stops half must
 * not sit behind a paid call.
 */
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { WORKFLOW_TYPES, modelStations, functionNumber } from "@/lib/factory/v2-model";
import { stopsFor, decisionCount, type LineShape } from "@/lib/factory/chain-walk";
import {
  validatePlan, planStops, planCostBound, planNotes, type PlannedLine,
} from "@/lib/factory/chain-plan";
import { estimateStationUsd } from "@/lib/factory/spend-estimate";
import { resolveModel } from "@/lib/ai/catalogue";
import { MAX_EXECUTE_ITERATIONS, MAX_REWORK_LAPS } from "@/lib/factory/v2-loop";

export const runtime = "nodejs";
export const maxDuration = 60;

/** A representative station prompt, for the per-call ceiling. Input is the
 *  smaller term by far — the header of `spend-estimate.ts` says why. */
const TYPICAL_PROMPT_CHARS = 4000;
/** Execute's ceiling, which is what `runStation` passes for the paid station. */
const EXECUTE_MAX_TOKENS = 16000;

const EXECUTE_STATION = functionNumber("execute");

export async function POST(request: NextRequest) {
  try {
    return await plan(request);
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : String(err),
        where: "chain-plan",
        stack: err instanceof Error ? err.stack?.split("\n").slice(0, 6) : undefined,
      },
      { status: 500 },
    );
  }
}

async function plan(request: NextRequest) {
  const supabase = await createClient();

  const { data: whoami, error: whoamiError } = await supabase.rpc("karant_whoami");
  if (whoamiError) return NextResponse.json({ error: whoamiError.message }, { status: 401 });
  const me = whoami?.[0];
  if (!me) return NextResponse.json({ error: "No organisation." }, { status: 403 });

  let projectId = "";
  let proposed: { line: string; quote?: string | null }[] = [];
  let modelId: string | null = null;
  /*
    ADVISORY ONLY, and named so nobody mistakes it for enforcement.

    This route is FREE and runs before a chain row need exist, so the only
    request it can see is the one the browser sent -- and checking a caller's
    quote against a caller's request proves nothing about either. It is here so
    a person finds out at Calculate rather than at Start.

    `startChain` reads the prompt from the ROW and is where the rule bites.
    Not named `request`: that identifier is already the Request object.
  */
  let requestText: string | null = null;
  try {
    const body = await request.json();
    if (typeof body?.projectId === "string") projectId = body.projectId.trim();
    if (Array.isArray(body?.plan)) proposed = body.plan;
    if (typeof body?.modelId === "string") modelId = body.modelId;
    if (typeof body?.request === "string") requestText = body.request;
  } catch { /* handled below */ }
  if (!projectId) return NextResponse.json({ error: "projectId is required." }, { status: 400 });

  /* ------------------------------------------------------------------ §4.1 */
  /*
    THE COVERAGE GATE, BEFORE ANYTHING ELSE.

    `check_coverage` is 0002's, and it is the same one `/ask` runs before
    retrieval. It answers with a REASON and the names of what is missing, which
    is what makes "Absent" actionable rather than a refusal.
  */
  const { data: coverageRows, error: coverageError } = await supabase
    .rpc("check_coverage", { p_project_id: projectId });
  if (coverageError) {
    return NextResponse.json(
      { error: `The coverage gate could not be read: ${coverageError.message}` }, { status: 500 });
  }
  const coverage = coverageRows?.[0];

  /* ------------------------------------------------------------------ §4.3 */
  const known = WORKFLOW_TYPES.map((w) => w.id);
  const problems = validatePlan(proposed, known, requestText);

  /*
    NOTES ARE NOT PROBLEMS, and they are returned separately so a caller cannot
    render them alike. §4.3 asked for an adjacency rule; a strict one would have
    refused §4's own worked plan, so this remarks on a step that goes backwards
    and leaves the decision at the human stop that follows.
  */
  const notes = planNotes(proposed.map((p) => p.line));

  /*
    A plan that does not survive validation is still PRICED, so a person editing
    it sees the consequence of each change rather than a wall. Only the lines
    that are real are counted.
  */
  const lines: PlannedLine[] = proposed
    .map((p) => WORKFLOW_TYPES.find((w) => w.id === p.line))
    .filter((w): w is (typeof WORKFLOW_TYPES)[number] => Boolean(w))
    .map((w) => {
      const shape: LineShape = {
        stations: modelStations(w),
        decisions: w.decisions.map((d) => ({ station: functionNumber(d.at), id: d.id })),
      };
      return {
        id: w.id,
        stops: stopsFor(shape).length,
        decisions: decisionCount(shape),
        modelCalls: shape.stations.length,
        loops: shape.stations.includes(EXECUTE_STATION),
      };
    });

  const stops = planStops(lines);

  /* ------------------------------------------------------------------ §4.5 */
  const resolved = resolveModel("factory_v2", modelId);
  let cost: ReturnType<typeof planCostBound> | null = null;
  let costUnavailable: string | null = null;

  if (!resolved) {
    costUnavailable = "No model is configured for the factory, so nothing can be priced.";
  } else if (!resolved.model.pricing) {
    /* spend-estimate.ts refuses to estimate an unpriced model rather than
       returning 0 — a zero passes every cap, which is a gate that never fires. */
    costUnavailable = `${resolved.model.id} has no published price, so this plan cannot be bounded.`;
  } else {
    const perCall = estimateStationUsd(
      TYPICAL_PROMPT_CHARS, EXECUTE_MAX_TOKENS, resolved.model.pricing);
    cost = planCostBound(lines, perCall, MAX_EXECUTE_ITERATIONS, MAX_REWORK_LAPS);
  }

  /*
    PRE-FLIGHT THE ORG CEILING WITH THE PLAN'S OWN UPPER BOUND.

    `runStation` gates each station as it goes, which refuses at the point money
    would be spent. This refuses BEFORE a person commits to eleven stops — and
    a chain that dies at line 3 of 4 on an org cap is worse than one that never
    started.
  */
  let spend: { allowed: boolean; reason: string; headroom: number } | null = null;
  if (cost) {
    const { data: gate, error: gateError } = await supabase.rpc("spend_gate", {
      p_org_id: me.org_id as string,
      p_kind: "generation",
      p_estimated_usd: cost.ceilingUsd,
      p_project_id: projectId,
    });
    if (gateError) {
      return NextResponse.json(
        { error: `The spend ceiling could not be read: ${gateError.message}` }, { status: 500 });
    }
    const v = gate?.[0];
    if (v) spend = { allowed: v.allowed, reason: v.reason, headroom: Number(v.headroom ?? 0) };
  }

  /* NOTES DO NOT AFFECT `ready`. A plan somebody meant is still ready; the note
     travels to the person confirming it, which is the only place that can tell
     an unusual order from a typo. */
  const ready =
    problems.length === 0 &&
    Boolean(coverage?.ready) &&
    Boolean(cost) &&
    (spend?.allowed ?? false);

  return NextResponse.json({
    ready,
    /*
      READY IS NOT A RECOMMENDATION. It means nothing here refuses — the
      documents are indexed, the plan is coherent, and the ceiling has room. It
      says nothing about whether the plan is the right plan, which is what the
      human stop after this is for.
    */
    coverage: coverage
      ? {
          ready: coverage.ready, reason: coverage.reason,
          missingFiles: coverage.missing_files ?? [],
          docsEmbedded: coverage.docs_embedded, docsTotal: coverage.docs_total,
        }
      : null,
    problems,
    notes,
    lines,
    stops: stops.stops,
    decisions: stops.decisions,
    /* Two numbers of different kinds, kept apart in the payload so a caller
       cannot render them alike. §13.3. */
    cost: cost ? { floorUsd: cost.floorUsd, ceilingUsd: cost.ceilingUsd, measured: false } : null,
    costUnavailable,
    spend,
    model: resolved?.model.id ?? null,
  });
}
