/**
 * The whole-chain summary, as a file.
 *
 * `FINAL_PROCESS_<output_name>_log.md` and `.html` — the last tier of the log
 * set asked for on 2026-08-23, after the per-station notes (`docs/NN-id.md`)
 * and the per-line summary that sits at the root of each line's folder.
 *
 * -----------------------------------------------------------------------------
 * DERIVED ON REQUEST, NOT STORED
 * -----------------------------------------------------------------------------
 *
 * The other two tiers are artifacts because a repository has to contain them:
 * `packageRun` reads bytes back from R2 so a run packed after a refresh gives
 * the same archive as one packed immediately.
 *
 * This one is not part of any repository, and storing it would need a column
 * that does not exist — `workflow_artifacts.run_id` is NOT NULL and there is no
 * `chain_id` — so a chain-level row would mean altering a core table whose RLS
 * policies are keyed on the run.
 *
 * Rewriting those policies to carry a summary is the wrong trade, and the right
 * answer was already in this codebase: `inFactory` was a stored fact about the
 * database that went stale on four lines, and the fix was to DERIVE it. A stored
 * summary is the same shape — a copy of facts that keep moving. Everything below
 * is read from `run_chains`, `runs` and `usage_ledger` at the moment somebody
 * asks, so it cannot disagree with the page it was generated from.
 *
 * The cost of that choice is stated rather than hidden: this file carries no
 * sha256 and is not tamper-evident. The rows it is derived from are.
 *
 * -----------------------------------------------------------------------------
 * NO SERVICE ROLE, SO RLS IS THE BOUNDARY
 * -----------------------------------------------------------------------------
 *
 * Read through the signed-in user's client. A chain they cannot see returns the
 * same 404 as one that does not exist — `slug-scope.ts`'s rule, and the reason
 * this route takes no org: the row's own policy answers the question.
 */

import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  WORKFLOW_TYPES, modelStations, functionNumber, FUNCTION_IDS, STATION_NOTE_PREFIX,
} from "@/lib/factory/v2-model";
import { downloadUrl } from "@/lib/factory/engine";
import { summariseBuildLog } from "@/lib/factory/v2-repo";
import { closingReport, completedLines } from "@/lib/factory/chain-obligations";
import { sumLedger } from "@/lib/chains/spend";
import {
  chainLogStem, chainSummaryMarkdown, chainSummaryHtml,
  type ChainLog, type StationRow, type LineLog,
} from "@/lib/factory/chain-logs";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const chainId = (url.searchParams.get("chainId") ?? "").trim();
  /* `md` unless `html` is asked for. An unknown value is not an error and not a
     guess — it falls to the default, which is the one a person can read raw. */
  const wantsHtml = url.searchParams.get("format") === "html";

  if (!chainId) {
    return NextResponse.json({ error: "chainId is required." }, { status: 400 });
  }

  const supabase = await createClient();

  const { data: chain, error: chainError } = await supabase
    .from("run_chains")
    .select("id, prompt, plan_lines, position, obligations, questions, spend_usd, budget_usd, output_name, proposed_at")
    .eq("id", chainId)
    .maybeSingle();
  if (chainError) {
    return NextResponse.json({ error: chainError.message }, { status: 500 });
  }
  /* Absent and forbidden answer alike, on purpose. */
  if (!chain) return NextResponse.json({ error: "No such chain." }, { status: 404 });

  const planLines = (chain.plan_lines ?? []) as string[];

  const { data: runs } = await supabase
    .from("runs")
    .select("id, workflow_row, current_function, created_at, ended_at, spend_usd")
    .eq("chain_id", chainId);

  const runIds = (runs ?? []).map((r) => r.id as string);

  /*
    EVERYTHING A LINE LEFT BEHIND, so the log can say what happened rather than
    only what it cost. The first version of this summary was a three-row table
    for a chain that made twelve model calls and produced thirty-nine files.
  */
  const { data: artifacts } = runIds.length
    ? await supabase.from("workflow_artifacts")
        .select("run_id, filename, r2_key").in("run_id", runIds)
    : { data: [] as { run_id: string; filename: string; r2_key: string }[] };

  /* CONSENT, beside the cost: which gates a person actually opened. */
  const { data: gateEvents } = runIds.length
    ? await supabase.from("run_events")
        .select("run_id, payload").in("run_id", runIds).eq("type", "gate.opened")
    : { data: [] as { run_id: string; payload: unknown }[] };
  const { data: usage } = runIds.length
    ? await supabase
        .from("usage_ledger")
        .select("run_id, function_id, model, usd, units")
        .in("run_id", runIds)
    : { data: [] as { run_id: string; function_id: number | null; model: string | null; usd: number; units: number }[] };

  const lines: LineLog[] = await Promise.all(planLines.map(async (line, idx) => {
    const workflow = WORKFLOW_TYPES.find((w) => w.id === line);
    const run = (runs ?? []).find((r) => r.workflow_row === line);
    const usedSet = new Set(workflow?.uses ?? []);
    const modelSet = new Set(workflow ? modelStations(workflow) : []);
    const decisionSet = new Set(
      (workflow?.decisions ?? []).map((d) => functionNumber(d.at)),
    );
    const reached = Number(run?.current_function ?? 0);
    const mine = (usage ?? []).filter((u) => u.run_id === run?.id);

    const stations: StationRow[] = FUNCTION_IDS.map((id, zero) => {
      const station = zero + 1;
      /*
        EVERY ROW FOR THIS STATION, NOT THE FIRST. #87 F1/F11: Execute bills
        once per model call and makes several per pass, so `.find()` reported a
        looping station's FIRST call as the station's whole cost — the third of
        the three numbers four surfaces were showing. `model` still names one
        model because a station's calls share it; the COST is the sum.
      */
      const rows = mine.filter((x) => Number(x.function_id) === station);
      const u = rows[0];
      return {
        station,
        id,
        inLine: usedSet.has(station),
        callsModel: modelSet.has(station),
        ran: usedSet.has(station) && modelSet.has(station) && station <= reached,
        isDecision: decisionSet.has(station),
        /* NULL where nothing was recorded. A zero would say "free". */
        model: (u?.model as string | null) ?? null,
        usd: rows.length ? rows.reduce((t, x) => t + Number(x.usd ?? 0), 0) : null,
        units: rows.length ? rows.reduce((t, x) => t + Number(x.units ?? 0), 0) : null,
      };
    });

    const mineArtifacts = (artifacts ?? []).filter((a) => a.run_id === run?.id);
    /*
      DELIVERABLES ONLY. Station notes are the per-station tier and the line log
      is this line's own summary — listing them here would report Karant's own
      bookkeeping as work handed over.
    */
    const files = mineArtifacts
      .map((a) => a.filename as string)
      .filter((f) => !f.startsWith(STATION_NOTE_PREFIX) && !/_FINAL_/.test(f))
      .sort();

    /*
      WHAT A BUILD DID, read from `build.log` — the artifact row, never an event.

      Three states and they are not interchangeable: no row means no build was
      ATTEMPTED, a row that cannot be read means attempted with an unknown
      outcome, and an exit code means the compiler answered. Rendering the first
      two alike would report "no build" for a build whose log merely failed to
      download.
    */
    const buildRow = mineArtifacts.find((a) => a.filename === "build.log");
    let build: { exitCode: number | null; summary: string } | null = null;
    if (buildRow) {
      try {
        const res = await fetch(
          downloadUrl(buildRow.r2_key as string, "build.log", "text/plain"),
        );
        if (res.ok) {
          const parsed = summariseBuildLog(await res.text());
          build = {
            exitCode: parsed.exitCode ?? null,
            summary: `${parsed.state} at ${parsed.phase}`,
          };
        } else {
          build = { exitCode: null, summary: "the log could not be read" };
        }
      } catch {
        build = { exitCode: null, summary: "the log could not be read" };
      }
    }

    return {
      line,
      position: idx + 1,
      ofTotal: planLines.length,
      stations,
      decisions: (gateEvents ?? [])
        .filter((e) => e.run_id === run?.id)
        .map((e) => (e.payload as { decision_point?: string } | null)?.decision_point)
        .filter((x): x is string => Boolean(x)),
      files,
      startedAt: (run?.created_at as string | null) ?? null,
      endedAt: (run?.ended_at as string | null) ?? null,
      /* The chain summary makes no per-run build claim: it carries the
         many-run banner, which asserts nothing about execution in either
         direction. Each line's own file answers for itself. */
      build,
      /* The chain summary carries the many-run banner, which asserts nothing
         about execution in either direction — so no per-run build claim is made
         here. Each line's own file answers for itself. */
      built: false,
      obligations: [],
      stoppedBecause: null,
    };
  }));

  /*
    THE SAME TWO FUNCTIONS THE SCREEN USES.

    `ClosingReport.tsx` computes `completedLines` then `closingReport`. Doing it
    a second way here would let a file and a page disagree about whether an
    obligation was reached, and the file is the one somebody forwards.
  */
  const done = completedLines(planLines, Number(chain.position ?? 0));
  const outcomes = closingReport(
    (chain.obligations ?? []) as never,
    planLines,
    done,
  );

  const log: ChainLog = {
    outputName: (chain.output_name as string | null) ?? null,
    request: (chain.prompt as string) ?? "",
    lines,
    obligations: outcomes.map((o) => ({
      ref: o.ref, title: o.title, quote: o.quote,
      lines: o.lines, completed: o.completed, state: o.state,
    })),
    questions: ((chain.questions ?? []) as {
      ref?: string; question?: string; about?: string; unanchored?: boolean;
    }[]).map((q) => ({
      ref: String(q.ref ?? ""),
      question: String(q.question ?? ""),
      about: String(q.about ?? ""),
      unanchored: Boolean(q.unanchored),
    })),
    /*
      THE LEDGER, NOT THE STORED COLUMN. `run_chains.spend_usd` is what a walk
      believed; #87 F1/F11 measured it at 54% of truth. The fuse in
      /api/chains/walk reads the same helper, so the number a person sees here
      and the number the ceiling is enforced against cannot drift apart.
    */
    spendUsd: Math.max(
      sumLedger(usage ?? []),
      (runs ?? []).reduce((t, r) => t + Number(r.spend_usd ?? 0), 0),
    ),
    budgetUsd: Number(chain.budget_usd ?? 0),
    /* NULL means nobody read the request, and the summary says so in words.
       0068 exists because rendering that the same as "nothing was quotable"
       reports an absent READING as an absent OBLIGATION. */
    proposedAt: (chain.proposed_at as string | null) ?? null,
  };

  const stem = chainLogStem(log.outputName);
  const body = wantsHtml ? chainSummaryHtml(log) : chainSummaryMarkdown(log);

  /*
    NAMED ON THE WAY OUT. An R2 object carries no Content-Type unless one is
    set and a browser opening an untyped `.html` gets a parse error — this is
    not R2, but the same lesson applies to a response: say what it is and what
    it should be called, or the download is "broken" in a way that sends
    everyone to look at the wrong layer.
  */
  return new NextResponse(body, {
    status: 200,
    headers: {
      "content-type": wantsHtml
        ? "text/html; charset=utf-8"
        : "text/markdown; charset=utf-8",
      "content-disposition":
        `attachment; filename="${stem}.${wantsHtml ? "html" : "md"}"`,
      "cache-control": "no-store",
    },
  });
}
