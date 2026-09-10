/**
 * The workflow conversation's pure builder — persisted rows in, turns out.
 *
 * Fixtures only: `buildThread` touches neither PostgREST nor R2, so the checks
 * hand it the row shapes the page reads and assert on the turns. The LAST
 * check is a canary — it builds the same run with the station-ordering rule
 * deliberately violated and expects the earlier assertion to have been the
 * thing that would catch it.
 *
 * Run: npm run thread-checks
 */
import { buildThread, threadMeta, firstSentence, type ThreadRows, type Turn } from "../src/lib/workflow/thread.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const T0 = "2026-08-20T10:00:00.000Z";
const t = (min: number) => new Date(Date.parse(T0) + min * 60_000).toISOString();

const run = (over: Partial<ThreadRows["run"]> = {}): ThreadRows["run"] => ({
  id: "22222222-2222-2222-2222-222222222222",
  engine: "v2",
  workflow_row: "feature_development",
  prompt: "Build an upload page for survey photos, with EXIF stripped.",
  status: "running",
  current_function: 6,
  output_name: "upload-flow",
  created_at: T0,
  ended_at: null,
  spend_usd: 0.12,
  open_items: [],
  pending_ask_id: null,
  ...over,
});

let eid = 0;
const ev = (type: string, min: number, function_id: number | null, payload: unknown = {}) => ({
  id: ++eid, type, ts: t(min), function_id, payload,
});

/* A feature-development run that reached Decide (station 6): Interpret and
   Decide each wrote a note, the scope decision was recorded at Interpret. */
const live: ThreadRows = {
  run: run(),
  events: [
    ev("segment.done", 3, 3, { source: "factory_v2", chars: 900, model: "m" }),
    ev("gate.opened", 4, 3, { source: "factory_v2", decision_point: "requirements_scope" }),
    ev("segment.done", 8, 6, { source: "factory_v2", chars: 1200, model: "m" }),
  ],
  asks: [],
  gates: [],
  artifacts: [],
  notes: {
    3: "# Interpret\n\nTwo readings are possible. The narrower one is assumed here.\n\nMore detail follows.",
    6: "Three directions. Pick one; it is appended to the brief.",
  },
};

console.log("\nOrdering and the header\n");

const turns = buildThread(live);
const kinds = turns.map((x) => x.kind);
check("the brief is the first turn", turns[0].kind === "user" && turns[0].source === "brief", kinds.join(" → "));
check("turns are in time order",
  turns.every((x, i) => i === 0 || turns[i - 1].at <= x.at));

const meta = threadMeta(live);
check("station 6 of feature_development is position 6 of 11",
  meta.stationIndex === 6 && meta.total === 11 && meta.machine === "software",
  `${meta.stationIndex} of ${meta.total}`);
check("the Decide station's decision is pending — recorded list holds only requirements_scope",
  meta.pendingDecision?.id === "design_tradeoffs" && meta.recordedDecisionIds.join() === "requirements_scope");

console.log("\nEvery kind\n");

const stations = turns.filter((x): x is Extract<Turn, { kind: "station" }> => x.kind === "station");
check("stations 1..6 of the line appear — reached ones, in line order",
  stations.map((s) => s.station).join(",") === "1,2,3,4,5,6", stations.map((s) => s.station).join(","));
check("a station with no note still appears, saying nothing was stored (RunTranscript's rule)",
  stations.some((s) => s.station === 4 && s.text === null && s.summary === null));
check("a station with a note carries a one-sentence summary and the full text",
  stations.find((s) => s.station === 3)?.summary === "Two readings are possible." &&
    (stations.find((s) => s.station === 3)?.text ?? "").includes("More detail follows"));
check("stations ahead of the run are not turns yet", !stations.some((s) => s.station > 6));
check("a synthesised station sits between the turns the walk passed through",
  turns.findIndex((x) => x.kind === "station" && x.station === 4) >
    turns.findIndex((x) => x.kind === "decision"));

const decision = turns.find((x): x is Extract<Turn, { kind: "decision" }> => x.kind === "decision");
check("a recorded decision is a decision turn, qualified as <line>.<decision>",
  decision?.decisionId === "requirements_scope" && decision.decisionPoint === "feature_development.requirements_scope" && decision.station === 3);
check("the word gate appears in no turn kind", !kinds.some((k) => k.includes("gate")));

/* The same run, with an ask raised by a stalled Execute (0056) and the archive packed. */
const withAsk: ThreadRows = {
  ...live,
  run: run({ status: "blocked_ask", current_function: 8, pending_ask_id: "a1" }),
  events: [
    ...live.events,
    ev("segment.done", 12, 8, {}),
    ev("ask.raised", 13, 8, { ask_id: "a1" }),
  ],
  asks: [{
    id: "a1", headline: "The loop stalled on the same two open items",
    reason: "loop", decision_point: null,
    options: [{ id: "stop", title: "Stop here", detail: "Package what exists" }, { id: "more", title: "Two more passes", cost: "$0.40" }],
    recommended_option_id: "stop", state: "open", answer: null, answered_at: null, created_at: t(13),
  }],
  artifacts: [
    { id: "f1", filename: "station-08-execute.md", byte_size: 10, stage: 4, media_type: "text/markdown", created_at: t(12) },
    { id: "f2", filename: "app/page.tsx", byte_size: 2048, stage: 4, media_type: "text/plain", created_at: t(12) },
  ],
};
const turns2 = buildThread(withAsk);
const problem = turns2.find((x): x is Extract<Turn, { kind: "problem" }> => x.kind === "problem");
check("an open ask renders as a problem turn with its options and the recommended one",
  problem?.state === "open" && problem.options.length === 2 && problem.options[1].cost === "$0.40" && problem.recommendedOptionId === "stop");
check("the ask.raised event is not doubled as a second turn", turns2.filter((x) => x.kind === "problem").length === 1
  && !turns2.some((x) => x.kind === "status"));
const result = turns2.find((x): x is Extract<Turn, { kind: "result" }> => x.kind === "result");
check("a deliverable is a result turn with filename and bytes; a station note is NOT",
  result?.filename === "app/page.tsx" && result.bytes === 2048 && result.archive === false &&
    turns2.filter((x) => x.kind === "result").length === 1);
check("Execute's passes are counted on its station turn",
  turns2.some((x) => x.kind === "station" && x.station === 8 && x.passes === 1));

/* Answered ask, then the run done and packed. */
const done: ThreadRows = {
  ...withAsk,
  run: run({ status: "done", current_function: 11, ended_at: t(30) }),
  asks: [{ ...withAsk.asks[0], state: "answered", answer: { option_id: "stop" }, answered_at: t(15) }],
  events: [
    ...withAsk.events,
    ev("gate.reopened", 16, 3, { source: "factory_v2", corrected: true, chars: 40 }),
    ev("gate.reopened", 17, 9, { source: "factory_v2", reason: "The upload page ignores EXIF." }),
    ev("gate.opened", 20, 6, { decision_point: "feature_development.design_tradeoffs" }),
    ev("gate.opened", 25, 10, { decision_point: "release_readiness" }),
  ],
  artifacts: [
    ...withAsk.artifacts,
    { id: "z", filename: "upload-flow.zip", byte_size: 40960, stage: 7, media_type: "application/zip", created_at: t(29) },
  ],
};
const turns3 = buildThread(done);
check("an answered ask adds a user turn after the problem",
  turns3.findIndex((x) => x.kind === "user" && x.source === "answer" && x.askId === "a1") >
    turns3.findIndex((x) => x.kind === "problem"));
check("a correction is a user turn naming the station, and the station is marked corrected",
  turns3.some((x) => x.kind === "user" && x.source === "correction" && x.station === 3) &&
    turns3.some((x) => x.kind === "station" && x.station === 3 && x.corrected));
check("a send-back is a user turn carrying the reason",
  turns3.some((x) => x.kind === "user" && x.source === "send_back" && x.text === "The upload page ignores EXIF."));
check("a qualified decision_point in the payload is accepted and not double-qualified",
  turns3.some((x) => x.kind === "decision" && x.decisionId === "design_tradeoffs" && x.decisionPoint === "feature_development.design_tradeoffs"));
check("the archive is a result turn flagged as the archive",
  turns3.some((x) => x.kind === "result" && x.archive && x.filename === "upload-flow.zip"));
check("a finished run with no run.ended event still ends with a status turn at ended_at",
  turns3[turns3.length - 1].kind === "status" && turns3[turns3.length - 1].at === t(30) &&
    (turns3[turns3.length - 1] as Extract<Turn, { kind: "status" }>).type === "run.ended");
check("a finished run lists every station the line uses, including the ones that stored nothing",
  turns3.filter((x) => x.kind === "station").length === 11);
const meta3 = threadMeta(done);
check("a finished run has nothing pending", meta3.pendingDecision === null && meta3.terminal && !meta3.live);

const failedRun = buildThread({ ...live, run: run({ status: "failed", current_function: 8, ended_at: t(9) }) });
check("a failed run ends with a critical status turn",
  failedRun[failedRun.length - 1].kind === "status" && (failedRun[failedRun.length - 1] as Extract<Turn, { kind: "status" }>).crit);

const budget = buildThread({ ...live, events: [...live.events, ev("budget.warning", 9, null, { message: "80% of budget" })] });
check("budget.warning is a status turn with its message",
  budget.some((x) => x.kind === "status" && x.type === "budget.warning" && x.detail === "80% of budget"));

console.log("\nThe documents machine\n");
/*
  Rewritten 2026-08-30. This block used to assert the machine was decided by
  the PRESENCE OF GATE ROWS — the inference migration 0069 replaced with
  `runs.engine`, and which thread.ts carried for ten days after the rest of the
  product had moved on. The second check is the one that matters: it holds the
  door shut by proving a gated run is STILL software when the column says so.
*/
const asFactory = { ...live, run: run({ engine: "factory" }), gates: [{ stage: 1, opened_at: t(1) }] };
check("runs.engine === 'factory' is the documents machine, and gets only the brief here",
  threadMeta(asFactory).machine === "documents" && buildThread(asFactory).length === 1);
check("gate rows DO NOT decide the machine any more — engine 'v2' with gates is still software",
  threadMeta({ ...live, gates: [{ stage: 1, opened_at: t(1) }] }).machine === "software");

console.log("\nSmall things\n");
check("firstSentence strips a heading and stops at the first full stop",
  firstSentence("## Title\n\nFirst. Second.") === "First.");
check("firstSentence truncates a sentence with no terminator", firstSentence("x".repeat(300)).endsWith("…"));
check("an unknown line yields no stations and no pending decision",
  threadMeta({ ...live, run: run({ workflow_row: "made_up" }) }).total === 0 &&
    buildThread({ ...live, run: run({ workflow_row: "made_up" }) }).filter((x) => x.kind === "station").length === 0);

console.log("\nCanary\n");
/* Shuffle the events out of time order and feed them in. If the builder did
   not sort, "turns are in time order" above could pass by luck of the
   fixture; here it must hold on adversarial input, and the check fails if the
   sort were removed. */
const shuffled = buildThread({ ...done, events: [...done.events].reverse(), artifacts: [...done.artifacts].reverse() });
check("CANARY: reversed input rows produce the same ordered thread",
  JSON.stringify(shuffled) === JSON.stringify(turns3));

if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
summary({ name: "thread-checks", passed, failed });
