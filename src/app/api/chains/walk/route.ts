/**
 * The walk. Advances one chain by as many stations as a request can afford.
 *
 * prompt/CHAINS.md §9 Phase 3. `0065_run_chains.sql` is the table; this is what
 * moves it.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS IS A REQUEST AND NOT A BACKGROUND JOB
 * -----------------------------------------------------------------------------
 *
 * Phase 3 was blocked for a day on "what does the driver authenticate as", and
 * the answer is that there is no driver. `src/lib/agent/session.ts` records why
 * there could not be one: the agent "does not carry a token of its own, because
 * on this project it cannot" — ES256 is in use, Supabase holds the private half,
 * and the symmetric key that would work is refused because it can mint
 * `service_role`.
 *
 * Two facts made that a non-problem rather than a wall:
 *
 *   · EVERY LINE'S FINAL SEGMENT IS EMPTY. Re-derived across all ten lines from
 *     `modelStations()`: the last decision sits at `confirm` (10), or `decide`
 *     (6) for requirement_discovery, and no model station follows it. So a line
 *     boundary is ALWAYS crossed by a person's request.
 *   · One `runStation` call is ONE Execute pass — `segment_no` is persisted on
 *     the row, not held in a closure — so the unit that must fit inside a
 *     request is a single model call, not a whole line.
 *
 * So the chain advances on the request of the person who opened the gate, in
 * their own authority, and nothing needs a credential that outlives a session.
 * That is `api/ingest/drain`'s doctrine, and it is the reason this route exists
 * rather than a worker.
 *
 * -----------------------------------------------------------------------------
 * IT STOPS AT EVERY DECISION, AND THE DECISION STATION RUNS FIRST
 * -----------------------------------------------------------------------------
 *
 * `modelStations()` INCLUDES the decision stations, and v2-model.ts says why:
 * "a gate with nothing in front of it is a button, not a decision. The person
 * deciding 'Requirements & scope' has to be reading a reading of the brief."
 *
 * So a decision station is RUN — producing the thing to read — and then the walk
 * stops. It does not stop before it.
 *
 * -----------------------------------------------------------------------------
 * MIDDLEWARE MUST NOT EXCLUDE THIS
 * -----------------------------------------------------------------------------
 *
 * `api/inngest` is excluded because Inngest carries a signature and no cookie.
 * This is the opposite: the session cookie IS the authority every RPC below
 * depends on, and excluding it would strip the identity the whole design rests
 * on. The two paths differ by one letter and want opposite things.
 */
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  WORKFLOW_TYPES, modelStations, functionNumber, stationOfNote, STATION_NOTE_PREFIX,
} from "@/lib/factory/v2-model";
import { nextStep } from "@/lib/factory/chain-walk";
import { downloadUrl } from "@/lib/factory/engine";
import { runStation } from "@/app/(app)/factory-v2/actions";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Inside maxDuration, and checked BEFORE a station rather than during one. */
const BUDGET_MS = 240_000;

/** How many prior stations `runStation` actually reads — it slices the last two. */
const PRIOR_DEPTH = 2;

type Outcome =
  | { station: number; state: "ran"; usd: number }
  /* PLURAL. requirement_discovery and customer_support each put two decisions
     on station 6, so one stop can owe a person two answers. A singular field
     here would silently drop one of them. */
  | { station: number; state: "stopped_for_a_person"; decisions: string[] }
  | { station: number; state: "refused"; message: string };

export async function POST(request: NextRequest) {
  try {
    return await walk(request);
  } catch (err) {
    return NextResponse.json(
      {
        error: err instanceof Error ? err.message : String(err),
        where: "chain-walk",
        stack: err instanceof Error ? err.stack?.split("\n").slice(0, 6) : undefined,
      },
      { status: 500 },
    );
  }
}

async function walk(request: NextRequest) {
  const startedAt = Date.now();
  const supabase = await createClient();

  const { data: whoami, error: whoamiError } = await supabase.rpc("karant_whoami");
  if (whoamiError) return NextResponse.json({ error: whoamiError.message }, { status: 401 });
  if (!whoami?.[0]) return NextResponse.json({ error: "No organisation." }, { status: 403 });

  let chainId = "";
  try {
    const body = await request.json();
    if (typeof body?.chainId === "string") chainId = body.chainId.trim();
  } catch { /* handled below */ }
  if (!chainId) return NextResponse.json({ error: "chainId is required." }, { status: 400 });

  /* RLS scopes this to a chain in a project the caller can see. A row the
     caller cannot read is indistinguishable from one that does not exist, and
     that is the correct answer to both. */
  const { data: chain, error: chainError } = await supabase
    .from("run_chains")
    .select("id, org_id, client_id, project_id, prompt, plan, plan_lines, position, status, budget_usd, spend_usd")
    .eq("id", chainId)
    .maybeSingle();
  if (chainError) return NextResponse.json({ error: chainError.message }, { status: 500 });
  if (!chain) return NextResponse.json({ error: "No such chain." }, { status: 404 });

  if (!["running", "blocked", "planning"].includes(chain.status as string)) {
    return NextResponse.json(
      { error: `This chain is ${chain.status} and cannot be advanced.`, status: chain.status },
      { status: 409 },
    );
  }

  const lines = (chain.plan_lines ?? []) as string[];
  if (!lines.length) {
    return NextResponse.json({ error: "This chain has no plan." }, { status: 409 });
  }

  /*
    THE PER-LINE MODEL, READ FROM THE PLAN.

    `runStation` was called with `modelId: null` until 2026-08-22, so every
    station on every line went to `ai_settings` or the catalogue default. A
    per-line choice stored in the plan would have been read by NOTHING -- the
    same shape as `inFactory` and `rework_laps`: a setting that exists just
    enough to look configured. A dropdown wired to it would have been decoration.

    `plan_lines` is the flattened list the CHECK constrains; `plan` is the full
    entry and is where a model can live at all. It is unconstrained jsonb, so
    this needed no migration -- and it is also why every field is re-checked
    here rather than trusted.

    What the plan carries is a REQUEST. `resolveModel` remains the authority:
    an id it does not recognise falls back to the component default, so a bad
    value degrades to the org's setting instead of failing the line.
  */
  const planModels = new Map<string, string>();
  for (const entry of (chain.plan ?? []) as { line?: string; model?: unknown }[]) {
    if (entry && typeof entry.line === "string" && typeof entry.model === "string" && entry.model) {
      planModels.set(entry.line, entry.model);
    }
  }

  const outcomes: Outcome[] = [];
  let budgetExhausted = false;
  let position = Number(chain.position ?? 0);
  let chainSpend = Number(chain.spend_usd ?? 0);

  for (;;) {
    if (Date.now() - startedAt > BUDGET_MS) { budgetExhausted = true; break; }
    if (position >= lines.length) break;                       // the chain is finished

    /*
      THE CHAIN'S OWN CEILING, CHECKED BEFORE EVERY STATION.

      `runStation` already checks `runs.budget_usd` — a per-run fuse — and
      `spend_gate` checks the org. Neither bounds the REQUEST, which is what a
      person authorised. 0065's column exists for this and would be decoration
      if nothing read it.
    */
    if (chainSpend >= Number(chain.budget_usd)) {
      await supabase.from("run_chains").update({ status: "blocked" }).eq("id", chainId);
      return NextResponse.json({
        chainId, stoppedBecause: "chain_budget_spent",
        spendUsd: chainSpend, budgetUsd: Number(chain.budget_usd),
        outcomes, advanced: outcomes.filter((o) => o.state === "ran").length,
      });
    }

    const line = lines[position];
    const workflow = WORKFLOW_TYPES.find((w) => w.id === line);
    if (!workflow) {
      return NextResponse.json(
        { error: `Plan names a line that is not one of the ten: ${line}` }, { status: 500 });
    }

    /* The live run for this position, if one has been started. */
    const { data: runs, error: runsError } = await supabase
      .from("runs")
      .select("id, workflow_row, current_function, status, spend_usd")
      .eq("chain_id", chainId)
      .eq("workflow_row", line)
      .order("created_at", { ascending: false })
      .limit(1);
    if (runsError) return NextResponse.json({ error: runsError.message }, { status: 500 });

    let run = runs?.[0];
    if (!run) {
      /*
        LINE ADVANCE. Creating the run IS how a chain crosses a line boundary,
        and it happens here rather than in a driver because — per the header —
        every line's final segment is empty, so a person is always the one
        asking for the next line.
      */
      const { data: created, error: createError } = await supabase
        .from("runs")
        .insert({
          org_id: chain.org_id, client_id: chain.client_id, project_id: chain.project_id,
          prompt: chain.prompt, workflow_row: line, chain_id: chainId,
          /* 0069. A chained line is walked by Factory V2's station model, so
             it is a `v2` run that also carries `chain_id`. The two columns
             answer different questions and neither implies the other: a V2 run
             may be standalone, and only a V2 run is ever chained. */
          mode: "run", engine: "v2", status: "running",
        })
        .select("id, workflow_row, current_function, status, spend_usd")
        .single();
      if (createError) {
        return NextResponse.json(
          { error: `Could not start line ${line}: ${createError.message}` }, { status: 500 });
      }
      run = created;
    }

    /*
      THE DECISION THAT MUST NOT BE WRONG LIVES IN A PURE FUNCTION.

      `nextStep` is decidable from a workflow and a number, so chain-walk-checks
      drives it across all ten lines and every station without a network call —
      v2-loop.ts's rationale, applied to the same class of problem.
    */
    const step = nextStep(
      {
        stations: modelStations(workflow),
        decisions: workflow.decisions.map((d) => ({ station: functionNumber(d.at), id: d.id })),
      },
      Number(run.current_function ?? 0),
    );

    if (step.kind === "line-complete") {
      /* Every model station on this line has run. Move to the next line. */

      /*
        CLOSE THE RUN. It had been left open since the walk was written.

        Measured 2026-08-20: this route inserted a run with `status: 'running'`
        and thereafter wrote only `current_function`, so a chained run's status
        stayed `running` for the rest of its life — after its line finished,
        after the whole chain reached `done`. Two consequences, and the second
        is the one somebody would have reported as a bug in the wrong place:

          · /agents filters `status in (queued, running, blocked_ask)`, so every
            finished chained run sat on the running-agents dashboard FOREVER.
          · anything asking "did this line finish?" of `runs.status` gets `no`
            on a chain that has finished — which is why `completedLines()` reads
            `run_chains.position` instead, and says so in its header.

        `current_function` is deliberately NOT advanced to `continue` the way
        `finishRun` does for a hand-driven V2 run. 0001 calls that column a
        LABEL derived from what a segment produced, and a chained line never
        reaches station 11 — `nextStep` returns line-complete once the last
        MODEL station has run. Writing 11 would claim two stations ran that did
        not, to make a ribbon look tidy.

        The error is checked. A refused UPDATE comes back as success affecting
        zero rows, which is exactly how this class of bug hides.
      */
      const { data: closed, error: closeError } = await supabase
        .from("runs")
        .update({ status: "done", ended_at: new Date().toISOString() })
        .eq("id", run.id as string)
        .select("id");
      if (closeError) {
        return NextResponse.json({ error: closeError.message }, { status: 500 });
      }
      if (!closed || closed.length === 0) {
        return NextResponse.json(
          { error: "The finished line's run could not be closed.", line, runId: run.id },
          { status: 500 },
        );
      }

      position += 1;
      const finished = position >= lines.length;
      const { error: advError } = await supabase
        .from("run_chains")
        .update({
          position,
          status: finished ? "done" : "running",
          ended_at: finished ? new Date().toISOString() : null,
        })
        .eq("id", chainId);
      if (advError) return NextResponse.json({ error: advError.message }, { status: 500 });
      if (finished) break;
      continue;
    }

    const result = await runStation({
      runId: run.id as string,
      workflowId: line,
      station: step.station,
      brief: chain.prompt as string,
      modelId: planModels.get(line) ?? null,
      prior: await priorFor(supabase, run.id as string),
    });

    if (!result.ok) {
      /*
        A refusal is not a crash. CHAINS.md §8: a failed line becomes a human
        gate rather than a terminal state, so the chain is blocked and the
        message is carried out rather than thrown.
      */
      await supabase.from("run_chains").update({ status: "blocked" }).eq("id", chainId);
      outcomes.push({ station: step.station, state: "refused", message: result.message });
      return NextResponse.json({
        chainId, line, stoppedBecause: "station_refused",
        outcomes, advanced: outcomes.filter((o) => o.state === "ran").length,
      });
    }

    if (result.charged) chainSpend += Number(result.usd ?? 0);
    outcomes.push({ station: step.station, state: "ran", usd: Number(result.usd ?? 0) });

    const { error: markError } = await supabase
      .from("runs").update({ current_function: step.station }).eq("id", run.id as string);
    if (markError) return NextResponse.json({ error: markError.message }, { status: 500 });

    await supabase.from("run_chains").update({ spend_usd: chainSpend }).eq("id", chainId);

    /*
      STOP AFTER A DECISION STATION, NOT BEFORE IT.

      The station has just produced the thing a person reads in order to decide.
      Advancing past it would be the machine taking the decision, which is the
      one property the whole floor rests on.
    */
    if (step.stopAfter) {
      await supabase.from("run_chains").update({ status: "blocked" }).eq("id", chainId);
      outcomes.push({ station: step.station, state: "stopped_for_a_person", decisions: step.decisions });
      return NextResponse.json({
        chainId, line, stoppedBecause: "decision",
        decisions: step.decisions, station: step.station,
        outcomes, advanced: outcomes.filter((o) => o.state === "ran").length,
        spendUsd: chainSpend,
      });
    }
  }

  return NextResponse.json({
    chainId,
    position,
    stoppedBecause: budgetExhausted ? "request_budget" : "line_complete",
    budgetExhausted,
    advanced: outcomes.filter((o) => o.state === "ran").length,
    spendUsd: chainSpend,
    outcomes,
    /*
      No verdict. A station having run means a model returned text and it was
      recorded. It says nothing about whether the text is right, which is what
      the decision stations and their human stops are for.
    */
  });
}

/**
 * The last two station outputs, rebuilt from storage.
 *
 * The browser holds these in React state and hands them to `runStation`. A
 * request that is not the browser has to read them back: the note is an
 * artifact row whose filename encodes the station, and the text is in R2.
 *
 * Only the last two, because `runStation` slices exactly that — "the whole
 * transcript would grow the bill quadratically across an eleven-station line
 * for context nobody reads." Fetching more would be paying to throw it away.
 */
async function priorFor(
  supabase: Awaited<ReturnType<typeof createClient>>,
  runId: string,
): Promise<{ station: number; text: string }[]> {
  const { data: rows } = await supabase
    .from("workflow_artifacts")
    .select("filename, r2_key")
    .eq("run_id", runId)
    .like("filename", `${STATION_NOTE_PREFIX}%`);

  const notes = (rows ?? [])
    .map((r) => ({ station: stationOfNote(r.filename as string), r2_key: r.r2_key as string }))
    .filter((n) => n.station > 0)
    .sort((a, b) => a.station - b.station)
    .slice(-PRIOR_DEPTH);

  const prior: { station: number; text: string }[] = [];
  for (const n of notes) {
    try {
      const res = await fetch(downloadUrl(n.r2_key, "note.md", "text/plain"));
      if (res.ok) prior.push({ station: n.station, text: await res.text() });
    } catch {
      /* A note that cannot be read is context the next station does without.
         Failing the walk here would stop a chain over a stale presigned URL. */
    }
  }
  return prior;
}
