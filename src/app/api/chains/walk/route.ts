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
  FUNCTION_IDS, gateForStation, V2_SOURCE,
} from "@/lib/factory/v2-model";
import { nextStep } from "@/lib/factory/chain-walk";
import { downloadUrl, putArtifact } from "@/lib/factory/engine";
import { lineLogName, lineLogMarkdown, type StationRow } from "@/lib/factory/chain-logs";
import { builtRunIds } from "@/lib/factory/built-runs";
import { runStation } from "@/app/(app)/factory-v2/actions";
import { chainSpendUsd } from "@/lib/chains/spend";
import { askGate } from "@/lib/chains/ask-gate";

export const runtime = "nodejs";
export const maxDuration = 300;

/** Inside maxDuration, and checked BEFORE a station rather than during one. */
const BUDGET_MS = 240_000;

/** How many prior stations `runStation` actually reads — it slices the last two. */
const PRIOR_DEPTH = 2;

/* `passes` and `loopRanOut` are Execute's, and absent elsewhere rather than 1
   and false — the same reason `blocking` is undefined on a station that checked
   nothing. */
type Outcome =
  | { station: number; state: "ran"; usd: number; passes?: number; loopRanOut?: true }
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
    .select("id, org_id, client_id, project_id, prompt, plan, plan_lines, position, status, budget_usd, spend_usd, output_name, obligations")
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
  /*
    Same shape, same reasoning, for extended thinking: unconstrained jsonb
    already carries `model` per line, so `effort` rides along with it rather
    than earning its own migration. `client.ts`'s `Effort` type is the source
    of truth for what values mean anything; an unrecognised one here is just
    never set, same as `resolveModel` degrading a bad model id.
  */
  const planEfforts = new Map<string, "high" | "max">();
  for (const entry of (chain.plan ?? []) as { line?: string; model?: unknown; effort?: unknown }[]) {
    if (entry && typeof entry.line === "string" && typeof entry.model === "string" && entry.model) {
      planModels.set(entry.line, entry.model);
    }
    if (entry && typeof entry.line === "string" && (entry.effort === "high" || entry.effort === "max")) {
      planEfforts.set(entry.line, entry.effort);
    }
  }

  const outcomes: Outcome[] = [];
  let budgetExhausted = false;
  let position = Number(chain.position ?? 0);
  /*
    SEEDED FROM THE LEDGER, NOT FROM `run_chains.spend_usd`. The stored column
    is what a previous walk BELIEVED it spent; #87 F1/F11 measured it at 54% of
    truth, because a station that bills and then refuses returns before the
    accumulator below. Reading the ledger makes the fuse independent of the
    control flow that under-counted it. Throws if the ledger cannot be read —
    see the module header for why a fuse must never read absence as zero.
  */
  let chainSpend = await chainSpendUsd(supabase, chainId);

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
      /* The fuse blew on a ledger-true number — store the number it blew on,
         so the row a person reads agrees with the decision that was made. */
      await supabase
        .from("run_chains")
        .update({ status: "blocked", spend_usd: chainSpend })
        .eq("id", chainId);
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
      .select("id, org_id, client_id, workflow_row, current_function, status, spend_usd")
      .eq("chain_id", chainId)
      .eq("workflow_row", line)
      .order("created_at", { ascending: false })
      .limit(1);
    if (runsError) return NextResponse.json({ error: runsError.message }, { status: 500 });

    /*
      THE LINE BEFORE THIS ONE, IF THERE IS ONE. `priorFor` below reaches back
      into it so a line is not starting from nothing about what the line
      before it just concluded — see that function's header for what this
      fixes and how it was found.
    */
    let previousLineRun: { runId: string; line: string } | null = null;
    if (position > 0) {
      const { data: prevRuns, error: prevError } = await supabase
        .from("runs")
        .select("id")
        .eq("chain_id", chainId)
        .eq("workflow_row", lines[position - 1])
        .order("created_at", { ascending: false })
        .limit(1);
      /* A read failure here must not stop the chain — it costs this one line
         some context, not the walk. */
      if (!prevError && prevRuns?.[0]) {
        previousLineRun = { runId: prevRuns[0].id as string, line: lines[position - 1] };
      }
    }

    /*
      CAPTURED BEFORE `run` IS REASSIGNED. This is the only clean signal for
      "the run this station belongs to did not exist a moment ago" — used
      below to inject the previous line's context ONCE, at this line's first
      station, rather than on every station of it.
    */
    const startingFreshLine = !runs?.[0];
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
        .select("id, org_id, client_id, workflow_row, current_function, status, spend_usd")
        .single();
      if (createError) {
        return NextResponse.json(
          { error: `Could not start line ${line}: ${createError.message}` }, { status: 500 });
      }
      run = created;
    }

    /*
      AN OPEN ASK IS A STOP, NOT A PAUSE — #87 F7.
      -------------------------------------------------------------------------
      MEASURED 2026-08-28 (trail 1): ask `e6c1df17` was OPEN (reason `loop`,
      "Execute stopped making progress with 12 item(s) still open") and its run
      was `blocked_ask`, and this walk ran station 10 anyway. The chain then
      finished `done` while the ask sat open with a deadline in the future —
      "waiting on you" for a question whose run had already ended.

      A decision stop was already a gate. An ask stop was only a pause, because
      nothing on this path ever read the `asks` table. It does now, and it reads
      the TABLE rather than trusting `runs.status`: 0056 lets a stalled loop
      raise its own ask, so the ask is the fact and the run's status is a
      label that can lag it.

      REFUSING IS THE WHOLE POINT. The ask exists because a person's judgement
      was needed; walking past it spends money on work founded on a question
      nobody answered.
    */
    const { data: openAsks, error: openAskError } = await supabase
      .from("asks")
      .select("id, headline, reason, deadline")
      .eq("run_id", run.id as string)
      .eq("state", "open");
    /* The decision itself is pure and lives in ask-gate.ts, with the trail-1
       evidence and the reason F12's "void the ask" half was NOT taken. */
    const gate = askGate(openAsks, openAskError);
    if (gate.stop && gate.kind === "unreadable") {
      return NextResponse.json({ error: gate.message }, { status: 500 });
    }
    if (gate.stop && gate.kind === "ask_open") {
      return NextResponse.json({
        chainId, line,
        stoppedBecause: "ask_open",
        askId: gate.ask.id,
        askHeadline: gate.ask.headline,
        askReason: gate.ask.reason,
        askDeadline: gate.ask.deadline,
        openAsks: gate.openAsks,
        spendUsd: chainSpend,
        outcomes,
        advanced: outcomes.filter((o) => o.state === "ran").length,
      });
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

    /*
      =========================================================================
      A STOP IS NOT PASSED UNTIL SOMEBODY HAS DECIDED
      =========================================================================

      Until 2026-08-24 this route stopped at a decision and then, on the next
      request, simply ran the next station. The stop was a pause, not a gate:
      nothing anywhere asked whether the decision had been made, so a person
      could walk a whole line past every decision point without recording one
      and the chain would report itself as having stopped at all of them.

      That is the shape this codebase keeps finding — the rework ceiling that
      was counted and never enforced, a station that reported itself done and
      verified nothing. A control that changes nothing is worse than an absent
      one, because the reader stops looking.

      WHAT IS OWED: every decision whose station has already RUN. A decision at
      station 6 is owed the moment station 6 has run, and `current_function` is
      how far this run got. Decisions on stations still ahead are not owed yet.

      WHAT COUNTS AS MADE: a `gate.opened` event carrying that `decision_point`
      — the row `recordDecision` writes. Not an ask, not a status: 0062 records
      that `run_gates` is the table V2 refuses to write, and `run_events` is
      what this subsystem actually writes.

      IT REFUSES, IT DOES NOT ADVANCE. The chain stays `blocked` and the reply
      names which decisions are outstanding, so the screen can say what it wants
      rather than leaving somebody pressing a button that quietly does nothing.
    */
    const owed = workflow.decisions
      .filter((d) => functionNumber(d.at) <= Number(run.current_function ?? 0))
      .map((d) => d.id);

    if (owed.length > 0) {
      const { data: opened, error: openedError } = await supabase
        .from("run_events")
        .select("payload")
        .eq("run_id", run.id as string)
        .eq("type", "gate.opened");
      /*
        A READ THAT FAILED IS NOT A DECISION THAT WAS MADE. Treating an error as
        "nothing recorded" would block a chain whose gates were all opened;
        treating it as "all recorded" would walk past every one of them. Neither
        is safe to guess, so it stops and says which happened.
      */
      if (openedError) {
        return NextResponse.json(
          { error: `Could not read this line's decisions: ${openedError.message}` },
          { status: 500 },
        );
      }
      const made = new Set(
        (opened ?? [])
          .map((e) => (e.payload as { decision_point?: string } | null)?.decision_point)
          .filter((x): x is string => Boolean(x)),
      );
      const outstanding = owed.filter((id) => !made.has(id));
      if (outstanding.length > 0) {
        await supabase.from("run_chains").update({ status: "blocked" }).eq("id", chainId);
        return NextResponse.json({
          chainId,
          line,
          runId: run.id,
          stoppedBecause: "decision_not_recorded",
          decisions: outstanding,
          station: Number(run.current_function ?? 0),
          outcomes,
          advanced: outcomes.filter((o) => o.state === "ran").length,
          spendUsd: chainSpend,
        });
      }
    }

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

      /*
        THE LINE'S OWN SUMMARY, INTO THE LINE'S OWN FOLDER.

        Written HERE rather than at pack time, for the reason `packageRun`
        already gives about station notes: a run packed after a refresh must
        produce the same archive as one packed immediately, so the bytes have to
        be in storage rather than in somebody's browser. It is also the only
        moment this fact is true — the line has just finished and has not yet
        been advanced past.

        The filename does NOT carry `station-`, so `packageRun` files it as a
        DELIVERABLE and `v2-repo.ts` puts deliverables at the root. That is the
        placement asked for, obtained by naming rather than by a special case.

        A FAILURE HERE MUST NOT FAIL THE LINE. The line ran, it cost money, and
        its work is recorded in `run_events` and `usage_ledger` either way. A
        summary that could not be stored is a missing summary, not a lost line —
        so this is caught and logged, exactly as the station note is.
      */
      try {
        const usedSet = new Set(workflow.uses);
        const modelSet = new Set(modelStations(workflow));
        const decisionSet = new Set(
          workflow.decisions.map((d) => functionNumber(d.at)),
        );
        const { data: lineUsage } = await supabase
          .from("usage_ledger")
          .select("function_id, model, usd, units")
          .eq("run_id", run.id as string);
        const builtHere = await builtRunIds(supabase, [run.id as string]);
        const reached = Number(run.current_function ?? 0);

        const stationRows: StationRow[] = FUNCTION_IDS.map((id, zero) => {
          const station = zero + 1;
          const u = (lineUsage ?? []).find((x) => Number(x.function_id) === station);
          return {
            station,
            id,
            inLine: usedSet.has(station),
            callsModel: modelSet.has(station),
            ran: usedSet.has(station) && modelSet.has(station) && station <= reached,
            isDecision: decisionSet.has(station),
            /* NULL, never 0. A station that calls no model recorded nothing,
               and `$0.0000` would claim it was free rather than unmetered. */
            model: (u?.model as string | null) ?? null,
            usd: u ? Number(u.usd) : null,
            units: u ? Number(u.units) : null,
          };
        });

        const chainObligations = (chain.obligations ?? []) as {
          ref?: string; title?: string; quote?: string; lines?: string[];
        }[];

        const text = lineLogMarkdown({
          line,
          position: position + 1,
          ofTotal: lines.length,
          stations: stationRows,
          /*
            WHETHER KARANT BUILT FOR THIS RUN, read the one way that is true.

            `built-runs.ts`: "The source is the build.log ARTIFACT ROW, never an
            event." A first draft of this line looked for "build.log" inside
            `usage_ledger.model`, which never contains it — so it would have
            answered FALSE on every run including one that had built, and picked
            the banner asserting Karant "cannot execute code" for an archive
            carrying a build log. That is the exact contradiction the second
            banner was created to end, rebuilt in a new place.
          */
          built: builtHere.has(run.id as string),
          obligations: chainObligations
            .filter((o) => (o.lines ?? []).includes(line))
            .map((o) => ({
              ref: String(o.ref ?? ""),
              title: String(o.title ?? ""),
              quote: String(o.quote ?? ""),
            })),
          stoppedBecause: "line_complete",
        });

        const name = lineLogName(line, chain.output_name as string | null);
        const put = await putArtifact(chain.org_id as string, run.id as string, name, text);
        await supabase.from("workflow_artifacts")
          .delete().eq("run_id", run.id as string).eq("filename", name);
        const { error: artErr } = await supabase.from("workflow_artifacts").insert({
          org_id: chain.org_id,
          run_id: run.id,
          stage: gateForStation(reached || 1),
          filename: name,
          media_type: "text/markdown; charset=utf-8",
          byte_size: put.bytes,
          sha256: put.sha256,
          r2_key: put.r2Key,
        });
        /* CHECKED. A refused INSERT raises, but the error is read rather than
           assumed absent — three cases of exactly this were found in one
           afternoon and every one reported success. */
        if (artErr) console.error("chain: line log row not written", artErr.message);
      } catch (err) {
        console.error(
          "chain: line log not stored",
          err instanceof Error ? err.message : err,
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

    /*
      =========================================================================
      EXECUTE LOOPS. EVERY OTHER STATION RUNS ONCE.
      =========================================================================

      `runStation` already holds the loop: it reads `open_items`, puts them in
      the prompt, and `applyLoopTurn` decides whether another pass is owed. What
      it returns is `done` — "Execute only. False means call this station
      again." Until 2026-08-24 that field was declared and never returned, so
      the chain ran Execute exactly once and moved on, and an item a person
      added with `sendBack` was written to a list nothing read.

      THE LOOP IS NOT RE-IMPLEMENTED HERE. This calls the station again and asks
      again; the stopping condition stays in `v2-loop.ts`, which is the one copy
      that file insists on. The bounds are already real — `runStation` refuses
      above `MAX_EXECUTE_ITERATIONS`, the stall detector raises an ask, and
      `spend_gate` runs per station — so the only thing added here is the time
      budget, because a request that dies mid-loop leaves a paid pass unrecorded
      in the reply even though the ledger has it.
    */
    /*
      BUILT ONCE, AND RECORDED — #87 F8.

      Two things changed here. The context is assembled once for this station
      rather than re-fetched for every Execute pass, and what it contains is
      written to `run_events` so the next trail can be diagnosed instead of
      argued about. Trail 1 could not distinguish "the handoff evaporated" from
      "the notes could not be read", because neither left a trace.

      The event is written only when a cross-line handoff was ATTEMPTED — that
      is, when this walk is starting a fresh line that has a line before it.
      Writing one on every station of every run would bury the case anybody
      wants to look at.
    */
    const priorResult = await priorFor(
      supabase,
      run.id as string,
      startingFreshLine ? (previousLineRun ?? undefined) : undefined,
    );

    if (startingFreshLine && previousLineRun) {
      const carried = priorResult.entries.filter((e) => e.fromLine);
      /*
        IT RECORDS, IT DOES NOT GATE. A failed write here must never stop a
        walk: this row exists to make a diagnosis possible, and losing a
        diagnostic is not a reason to refuse work a person is paying for. The
        error is deliberately ignored rather than surfaced — and that is safe
        ONLY because nothing reads this event to decide anything.
      */
      await supabase.from("run_events").insert({
        org_id: run.org_id,
        client_id: run.client_id,
        run_id: run.id as string,
        type: "context.injected",
        function_id: step.station,
        payload: {
          source: V2_SOURCE,
          from_line: previousLineRun.line,
          from_run: previousLineRun.runId,
          stations_carried: carried.map((e) => e.station),
          chars_carried: carried.reduce((n, e) => n + e.text.length, 0),
          /*
            THE DISAMBIGUATOR. An empty `stations_carried` with an empty
            `unreadable` means the previous line wrote no notes; an empty
            `stations_carried` WITH entries here means they existed and could
            not be fetched. Those are different bugs with one symptom.
          */
          unreadable: priorResult.unreadable,
        },
      });
    }

    let result = await runStation({
      runId: run.id as string,
      workflowId: line,
      station: step.station,
      brief: chain.prompt as string,
      modelId: planModels.get(line) ?? null,
      effort: planEfforts.get(line) ?? null,
      prior: priorResult.entries,
    });

    let passes = 1;
    while (
      result.ok
      && result.done === false
      && Date.now() - startedAt < BUDGET_MS
    ) {
      passes += 1;
      result = await runStation({
        runId: run.id as string,
        workflowId: line,
        station: step.station,
        brief: chain.prompt as string,
        modelId: planModels.get(line) ?? null,
        effort: planEfforts.get(line) ?? null,
        /* The same assembly the first pass used. Re-fetching it per pass
           re-read R2 once per Execute iteration for bytes that cannot have
           changed — the notes it reads are from stations that already
           finished. */
        prior: priorResult.entries,
      });
    }
    /*
      SAID, not inferred from a timestamp. A loop that stopped because the
      request ran out of time is not a loop that finished, and the reply must
      not read as though Execute had nothing left to do.
    */
    const loopRanOut = result.ok && result.done === false;

    if (!result.ok) {
      /*
        A refusal is not a crash. CHAINS.md §8: a failed line becomes a human
        gate rather than a terminal state, so the chain is blocked and the
        message is carried out rather than thrown.
      */
      /*
        A REFUSED STATION MAY ALREADY HAVE COST MONEY. #87 F2: station 8's
        first call billed $0.135, `segment.done` was written and the note
        stored, and the walk still reported the whole station refused. Before
        this, the early return below skipped the accumulator entirely and the
        chain counter never learned about that $0.135. The ledger knows, so
        record what it says before leaving.
      */
      const spentAtRefusal = await chainSpendUsd(supabase, chainId);
      await supabase
        .from("run_chains")
        .update({ status: "blocked", spend_usd: spentAtRefusal })
        .eq("id", chainId);
      outcomes.push({ station: step.station, state: "refused", message: result.message });
      return NextResponse.json({
        chainId, line, stoppedBecause: "station_refused",
        spendUsd: spentAtRefusal,
        outcomes, advanced: outcomes.filter((o) => o.state === "ran").length,
      });
    }

    /*
      RE-READ, NOT ACCUMULATED. `result.usd` is what this station reported; the
      ledger is what was billed, including calls made by a pass that later
      failed. They differ exactly when it matters most.
    */
    chainSpend = await chainSpendUsd(supabase, chainId);
    /*
      `passes` is 1 everywhere but Execute. Reported rather than hidden, because
      a station that ran five times and one that ran once cost very different
      amounts and the reply is what a caller sees before the ledger.
    */
    outcomes.push({
      station: step.station,
      state: "ran",
      usd: Number(result.usd ?? 0),
      ...(passes > 1 ? { passes } : {}),
      ...(loopRanOut ? { loopRanOut: true } : {}),
    });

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
 * The last two station outputs, rebuilt from storage — and, at a LINE
 * BOUNDARY, the last two of the line before this one too.
 *
 * The browser holds these in React state and hands them to `runStation`. A
 * request that is not the browser has to read them back: the note is an
 * artifact row whose filename encodes the station, and the text is in R2.
 *
 * Only the last two from any one run, because `runStation` slices exactly
 * that — "the whole transcript would grow the bill quadratically across an
 * eleven-station line for context nobody reads." Fetching more would be
 * paying to throw it away.
 *
 * -----------------------------------------------------------------------------
 * MEASURED 2026-08-24: A CHAIN'S SECOND LINE COULD NOT SEE ITS FIRST
 * -----------------------------------------------------------------------------
 *
 * A chain's whole premise is "one request, walked across several production
 * lines, IN ORDER" — the `/chains` page says exactly that. But every call site
 * passed only `run.id`, and a new line is a NEW `runs` row, so `.eq("run_id",
 * runId)` could only ever see that line's OWN stations. Requirement Discovery's
 * entire conclusion — what the request means, what was decided to build —
 * vanished the moment Feature Development's first station ran. Feature
 * Development read the same raw request from nothing, as though Requirement
 * Discovery had never happened. A person watching this reported it directly:
 * "the data from the first line doesn't send to the second at all."
 *
 * `previousLine`, when given, pulls the SAME two-note window from the run
 * immediately before this one in the chain's plan — not the whole line, not
 * every station, the same bounded slice a station within one line already
 * gets. Each entry carries `fromLine` so `runStation`'s rendering can label it
 * as another line's conclusion rather than this run's own recent history —
 * conflating the two would blur two different decisions under one heading.
 */
export type PriorEntry = { station: number; text: string; fromLine?: string };
export type UnreadableNote = { station: number; fromLine?: string; reason: string };
export type PriorResult = { entries: PriorEntry[]; unreadable: UnreadableNote[] };

/**
 * What the station about to run is handed, and what could not be handed to it.
 *
 * RETURNS BOTH HALVES SINCE #87 F8. It used to return only the entries, so a
 * note that failed to fetch was indistinguishable from a station that produced
 * nothing — and that ambiguity is precisely why trail 1's cross-line finding
 * could not be diagnosed. The walk still never fails over an unreadable note;
 * it just says so now.
 */
async function priorFor(
  supabase: Awaited<ReturnType<typeof createClient>>,
  runId: string,
  previousLine?: { runId: string; line: string },
): Promise<PriorResult> {
  const unreadable: UnreadableNote[] = [];
  async function tail(
    forRunId: string,
  ): Promise<{ station: number; r2_key: string }[]> {
    const { data: rows } = await supabase
      .from("workflow_artifacts")
      .select("filename, r2_key")
      .eq("run_id", forRunId)
      .like("filename", `${STATION_NOTE_PREFIX}%`);
    return (rows ?? [])
      .map((r) => ({ station: stationOfNote(r.filename as string), r2_key: r.r2_key as string }))
      .filter((n) => n.station > 0)
      .sort((a, b) => a.station - b.station)
      .slice(-PRIOR_DEPTH);
  }

  async function readAll(
    notes: { station: number; r2_key: string }[],
    fromLine?: string,
  ): Promise<PriorEntry[]> {
    const out: PriorEntry[] = [];
    for (const n of notes) {
      try {
        const res = await fetch(downloadUrl(n.r2_key, "note.md", "text/plain"));
        if (res.ok) {
          out.push({ station: n.station, text: await res.text(), ...(fromLine ? { fromLine } : {}) });
        } else {
          /* A presigned GET that answers 403 or 404 does not throw. This branch
             was the quieter half of the same blindness: the note simply never
             appeared in `prior`, and the walk carried on as though the station
             had produced nothing. */
          unreadable.push({
            station: n.station,
            ...(fromLine ? { fromLine } : {}),
            reason: `HTTP ${res.status}`,
          });
        }
      } catch (e) {
        /* A note that cannot be read is context the next station does
           without. Failing the walk here would stop a chain over a stale
           presigned URL — so it still does not throw.

           IT IS NO LONGER SILENT, though, and that is #87 F8. An unreadable
           note and a note that carried nothing produced the same downstream
           symptom (a line with no trace of the line before it) and could not
           be told apart afterwards, because nothing recorded which had
           happened. The reason is collected here and written to
           `context.injected` at the call site. */
        unreadable.push({
          station: n.station,
          ...(fromLine ? { fromLine } : {}),
          reason: e instanceof Error ? e.message : String(e),
        });
      }
    }
    return out;
  }

  const prior = await readAll(await tail(runId));
  if (!previousLine) return { entries: prior, unreadable };

  /*
    PREPENDED, not appended: the prior LINE's conclusion is older than
    anything this run has produced, and `runStation` renders `prior` in the
    order given. Putting it after this run's own notes would present a
    finished line's decision as more recent than work this run just did.
  */
  const crossLine = await readAll(await tail(previousLine.runId), previousLine.line);
  return { entries: [...crossLine, ...prior], unreadable };
}
