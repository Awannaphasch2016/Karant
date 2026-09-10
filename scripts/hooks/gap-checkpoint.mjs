#!/usr/bin/env node
// gap-checkpoint — a checkpoint that asks, at the moments an undecided thing
// gets quietly rounded off into "done", whether anything was rounded off.
//
// THREE MOMENTS, ONE FILE. Registered on three events (README has the snippet):
//
//   Stop          a turn ends            — work claims to be done
//   SubagentStop  a subagent hands back  — a finding it judged minor, a check
//                                          it skipped; the parent never sees it
//   PreCompact    the context is about   — the last instant anything noticed
//                 to be thrown away        this lap can still be written down
//
// WHY A CADENCE AT ALL. Gap capture (scripts/gap.mjs, /gap) costs one line, and
// it still only happens when someone remembers. CONTEXT.md's Cadence entry says
// a cadence's SILENCE is a stop by construction: put an unbounded question on a
// tick and the tick either produces a signal or produces nothing, and nothing is
// the resting state.
//
// THE LOAD-BEARING RULE: SILENCE MUST BE FREE. A checkpoint that speaks on
// every tick is a nag, and a nag gets disabled — at which point the cadence has
// produced less than no capture at all. So this file stays silent unless
// something actually moved, and it stays silent a SECOND time on the same
// unmoved state (Cadence's `backoff` discipline).
//
// TWO BACKOFF LANES, and the split is the point. `stop` is shared by Stop and
// SubagentStop, because a handback immediately followed by a parent stop with
// no further work is ONE moment and deserves ONE question. `precompact` is its
// own lane, because being pre-empted by a Stop that already fired is exactly
// the failure it exists against: compaction destroys the memory the question is
// about, so it must not inherit another event's silence.
//
// THE DRIFT LINE — the repeat edge, made visible rather than automated. Nothing
// re-runs `/work-graph sequence` when a gap is filed (gaps.jsonl
// g-20260831-4d1248). The sponsor's accepted BOOTSTRAP CUT is that he runs it
// by hand. This hook does NOT run it. It reports when the census has drifted
// far enough to be worth a hand-run: a JUDGED gap filed since the last recorded
// run (only a human finds those, and one is enough), or KARANT_GAP_DRIFT_N
// captures of any kind. A derived gap alone does not qualify.
//
// IT NEVER BLOCKS. No `decision: "block"`, no exit 2, no throw that escapes.
// Every internal failure exits 0 with no output. A broken checkpoint must not
// become a broken session — the whole point is a question, and an unanswered
// question is not an error.
//
// Node built-ins only. No dependency, no network, no database.
//
//   KARANT_GAP_CHECKPOINT=0   turns it off entirely.
//   KARANT_GAP_DRIFT_N=<n>    captures-since-last-run threshold (default 5).
//
// Install: see scripts/hooks/README.md. It carries the settings.json snippet
// and is NOT applied for you — a person's harness config is theirs to change.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, readdirSync, mkdirSync, appendFileSync } from "node:fs";
import { homedir } from "node:os";
import { createHash } from "node:crypto";
import { join } from "node:path";

const GAPS = "docs/record/gaps.jsonl";
const LEDGER = "docs/record/sequence-runs.md";
const RUN_DIR = "docs/record/sequence";

// Every path below is inside try/catch at the call site; main() itself is
// wrapped. There is exactly one exit, and it is 0.
function main() {
  if (process.env.KARANT_GAP_CHECKPOINT === "0") return;

  const input = readStdin();

  // The harness sets this when a Stop hook already fired and Claude is
  // continuing. Speaking again would double the prompt for one stop. Absent on
  // the other two events, and `undefined === true` is false, so the guard costs
  // nothing there.
  if (input && input.stop_hook_active === true) return;

  const event = eventOf(input);

  // PreCompact carries `cwd` in the common field set but the sponsor's own
  // PreCompact hook (cockpit/scripts/pre-compact.sh) reads only `trigger` and
  // `transcript_path`, so cwd is not relied on: process.cwd() is the fallback
  // on every event, and git resolves the root from wherever we land.
  const cwd = (input && typeof input.cwd === "string" && input.cwd) || process.cwd();
  const root = git(cwd, ["rev-parse", "--show-toplevel"]);
  if (!root) return; // not a git repo — nothing to compare against, so nothing to say

  // THE CONTROL PANE'S AUTOMATIC WRITER. The observed Stop payload carries
  // background_tasks (docs/record/hook-payloads.md) — every lane alive as the
  // turn ends. Appending it here is what makes the agent ledger honest without
  // anyone remembering: the launcher's rows say what SHOULD run; these say
  // what WAS running. A lane in a snapshot with no launcher row is a finding.
  // Wrapped whole and off under KARANT_AGENT_LEDGER=0 — the recorder is never
  // allowed to matter.
  try {
    if (process.env.KARANT_AGENT_LEDGER !== "0") {
      const tasks = (input?.background_tasks ?? []).filter((t) => t && t.type !== "monitor");
      if (tasks.length > 0) {
        appendFileSync(
          join(root, "docs/record/agent-runs.jsonl"),
          JSON.stringify({
            type: "snapshot",
            at: new Date().toISOString(),
            session: input?.session_id?.slice(0, 8),
            tasks: tasks.map((t) => ({ id: t.id, type: t.type, status: t.status, description: t.description })),
          }) + "\n",
          "utf8",
        );
      }
    }
  } catch {
    /* never fatal */
  }

  // --porcelain covers tracked modifications AND untracked files; a new file
  // nobody staged is exactly the kind of work that claims to be done.
  const porcelain = git(root, ["status", "--porcelain", "--untracked-files=all"]);
  if (porcelain === null) return;

  const entries = parsePorcelain(porcelain);
  const drift = census(root);

  // ── THE SILENCE RULE. Nothing moved in the tree AND the census has not
  // drifted past the threshold: nothing is said, on any of the three events.
  if (entries.length === 0 && !drift.fires) return;

  // Backoff: the same state, unchanged since the last time this lane asked,
  // gets asked about once. Ask again only when the work has actually moved on.
  const lane = event === "PreCompact" ? "precompact" : "stop";
  const sig = signature(root, entries, drift);
  const statePath = join(root, ".git", "karant-gap-checkpoint.json");
  const state = readState(statePath);
  if (state[lane] === sig) return;
  state[lane] = sig;
  writeState(statePath, state);

  process.stdout.write(
    JSON.stringify({ systemMessage: message(event, input, entries, drift) }) + "\n",
  );
}

function readStdin() {
  try {
    const raw = readFileSync(0, "utf8");
    recordPayload(raw);
    return raw.trim() ? JSON.parse(raw) : null;
  } catch {
    return null; // no stdin, or not JSON — the hook still works without it
  }
}

// THE OBSERVED SHAPE. Every hook in this repo is written against a field list
// the published docs state only partially, and against payloads we built by
// hand — so the suites prove what the code TOLERATES, never what the harness
// SENDS (gaps.jsonl, 2026-08-31). Nothing was ever going to settle that except
// one real payload, and this hook is already registered, so it can record what
// passes through it on the way past.
//
// One line per event NAME, newest wins, so the file converges on one example of
// each moment instead of growing without bound. It records the payload as
// RECEIVED — no parsing, no filtering — because a recorder that reshapes what
// it saw answers a different question than the one being asked.
//
// It must never affect the hook: wrapped whole, failures swallowed, and off
// entirely under KARANT_HOOK_RECORD=0. A recorder that can break the thing it
// observes is worse than no recorder.
function recordPayload(raw) {
  try {
    if (process.env.KARANT_HOOK_RECORD === "0") return;
    if (!raw || !raw.trim()) return;
    const dir = join(homedir(), ".claude", "hook-payloads");
    mkdirSync(dir, { recursive: true });
    let name = "unknown";
    try {
      const n = JSON.parse(raw).hook_event_name;
      if (typeof n === "string" && /^[A-Za-z]+$/.test(n)) name = n;
    } catch {
      /* not JSON — still worth keeping, under its own name */
      name = "unparseable";
    }
    writeFileSync(join(dir, `${name}.json`), raw, "utf8");
  } catch {
    /* the recorder is never allowed to matter */
  }
}

// `hook_event_name` is in the harness's common field set. If it is absent the
// hook still runs; it just words itself as the Stop case, which is the one that
// asserts least about how it was reached.
function eventOf(input) {
  const n = input && input.hook_event_name;
  return n === "SubagentStop" || n === "PreCompact" ? n : "Stop";
}

function git(cwd, args) {
  try {
    return execFileSync("git", ["-C", cwd, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 5000,
      // Trailing newlines only. A blanket .trim() eats the LEADING space of
      // porcelain's two-character status column (" M a.txt"), and every path
      // then loses its first character. Measured 2026-08-31, in this file.
    }).replace(/\n+$/, "");
  } catch {
    return null;
  }
}

// `XY path`, with `XY orig -> path` for renames and quoted paths when a name
// carries a character git escapes. We want the path a person would recognise,
// so a rename reports its destination.
function parsePorcelain(text) {
  return text
    .split("\n")
    .filter((l) => l.length > 0)
    .map((l) => {
      const code = l.slice(0, 2);
      let path = l.slice(3);
      const arrow = path.indexOf(" -> ");
      if (arrow !== -1) path = path.slice(arrow + 4);
      return { code, path: path.replace(/^"|"$/g, "") };
    });
}

// ── The repeat edge, measured but never acted on ──────────────────────────
//
// WHERE THE "LAST SEQUENCE RUN" FACT LIVES: docs/record/sequence-runs.md, the
// append-only ledger named after its two siblings, docs/record/lens-runs.md and
// docs/record/shelve-runs.md. It does not exist yet, and this hook does not
// create it — creating a record of a run that was never recorded would be the
// fabrication the whole gaps file exists against.
//
// Until it does, the fallback is the dated artifact the founding run actually
// left on disk: docs/record/sequence/gaps-YYYY-MM-DD.json. That is a stopgap and
// is reported as one.
//
// ABSENT IS NOT ZERO (CLAUDE.md). With neither, this returns `known:false` and
// the message says the census has never been recorded as run — it does not
// report "0 new since the epoch", which would read as a measurement.
function census(root) {
  const gaps = readGaps(root);
  const last = lastSequenceRun(root);
  const n = Number(process.env.KARANT_GAP_DRIFT_N);
  const threshold = Number.isInteger(n) && n > 0 ? n : 5;

  if (gaps === null) return { fires: false, known: false, gaps: null };

  if (!last) {
    return {
      fires: gaps.length > 0,
      known: false,
      source: null,
      since: null,
      total: gaps.length,
      judged: gaps.filter((g) => g.kind === "judged").length,
      threshold,
    };
  }

  // A date-only marker compares as that day's midnight, so gaps captured LATER
  // on the day of a run count as new. That errs toward asking, which is the
  // safe direction for a nudge; it is never the direction that hides drift.
  const since = gaps.filter((g) => typeof g.at === "string" && g.at > last.at);
  const judged = since.filter((g) => g.kind === "judged").length;
  return {
    fires: judged > 0 || since.length >= threshold,
    known: true,
    source: last.source,
    since: last.at,
    total: since.length,
    judged,
    threshold,
  };
}

function readGaps(root) {
  try {
    return readFileSync(join(root, GAPS), "utf8")
      .split("\n")
      .filter((l) => l.trim().length > 0)
      .map((l) => {
        try {
          return JSON.parse(l);
        } catch {
          return { kind: "?", at: "" }; // counted, never dropped
        }
      });
  } catch {
    return null; // no capture file — there is no census to drift
  }
}

const ISO = /\b\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?)?/g;

function lastSequenceRun(root) {
  try {
    const found = readFileSync(join(root, LEDGER), "utf8").match(ISO);
    if (found && found.length) return { at: found.sort().at(-1), source: LEDGER };
  } catch {
    /* ledger absent — fall through to the artifact stopgap */
  }
  try {
    const dates = readdirSync(join(root, RUN_DIR))
      .map((f) => (f.match(/^gaps-(\d{4}-\d{2}-\d{2})\.json$/) || [])[1])
      .filter(Boolean)
      .sort();
    if (dates.length) return { at: dates.at(-1), source: `${RUN_DIR}/gaps-${dates.at(-1)}.json` };
  } catch {
    /* no run artifacts either */
  }
  return null;
}

// The signature is the changed set PLUS how much each file changed, so
// "same files, more work" still asks. HEAD is in it because a commit is a
// different moment even when the working tree looks identical. The drift
// counts are in it so a clean tree that has drifted asks exactly once.
function signature(root, entries, drift) {
  const head = git(root, ["rev-parse", "HEAD"]) || "no-head";
  const stat = git(root, ["diff", "--stat", "HEAD"]) || "";
  const set = entries.map((e) => `${e.code} ${e.path}`).sort().join("\n");
  const d = `${drift.fires}/${drift.total}/${drift.judged}/${drift.since}`;
  return createHash("sha256").update(`${head}\n${set}\n${stat}\n${d}`).digest("hex");
}

function readState(path) {
  try {
    const raw = JSON.parse(readFileSync(path, "utf8"));
    // Pre-2026-08-31 format was {signature, at} for the single Stop lane.
    // Unrecognised means "no state", which costs one extra question, once.
    return raw && typeof raw === "object" && !Array.isArray(raw) && !raw.signature ? raw : {};
  } catch {
    return {};
  }
}

// .git/ is not a tracked location, so writing here cannot change what
// `git status` reports. A failure to persist means the next tick asks again —
// annoying, never broken, so it is swallowed.
function writeState(path, state) {
  try {
    writeFileSync(path, JSON.stringify({ ...state, at: new Date().toISOString() }) + "\n");
  } catch {
    /* ignore */
  }
}

// Naming the paths is the point. A generic "did you miss anything?" is
// answered "no" without thinking; "src/lib/answer/cite.ts changed" is a
// question about something.
function message(event, input, entries, drift) {
  const out = [header(event, input, entries.length)];

  if (entries.length > 0) {
    const SHOW = 5;
    const shown = entries.slice(0, SHOW).map((e) => `  ${e.code.trim().padEnd(2)} ${e.path}`);
    const rest = entries.length - shown.length;
    out.push(shown.join("\n") + (rest > 0 ? `\n  … and ${rest} more file${rest === 1 ? "" : "s"}` : ""));
    out.push("");
    out.push(
      "Is anything undecided being rounded off — a choice made because it had to",
      "be made, a question closed without an answer, something that should exist",
      "and does not? Capture it before it evaporates:",
      "",
      '  npm run gap -- judged "<what is missing>"',
      '  npm run gap -- derived "<structural finding>" --source <file:line>',
      "",
      "Nothing to capture is a complete answer.",
    );
  }

  if (drift.fires) {
    out.push("", ...driftLines(drift));
  }

  const lanes = runningLanes(input);
  if (lanes.length > 0) {
    out.push("", ...laneLines(lanes));
  }

  out.push("", "Silence off (this session): KARANT_GAP_CHECKPOINT=0");
  return out.join("\n");
}

// THE LANES STILL RUNNING. `background_tasks` is in the OBSERVED Stop payload
// (docs/record/hook-payloads.md, captured 2026-08-31) and in NO published
// documentation, so this reads it defensively: absent is normal, never an error.
//
// It exists for CLAUDE.md's "never stop without a report" rule — specifically
// its sharpest clause, that a report saying "waiting on you" while
// agent-runnable work sits undone is the failure the rule is against. Until
// this field was observed, nothing could see that condition at the moment it
// happened. It reports; it never blocks.
function runningLanes(input) {
  const tasks = input && input.background_tasks;
  if (!Array.isArray(tasks)) return [];
  return tasks.filter((t) => t && t.status === "running" && t.type !== "monitor");
}

function laneLines(lanes) {
  const n = lanes.length;
  const out = [
    `${n} background lane${n === 1 ? "" : "s"} still running as this turn ends:`,
  ];
  for (const l of lanes.slice(0, 5)) {
    out.push(`  ${String(l.type || "task")}  ${String(l.description || l.id || "").slice(0, 88)}`);
  }
  if (n > 5) out.push(`  … and ${n - 5} more`);
  out.push(
    "",
    "Stopping is fine — they report when they finish. But if this turn handed",
    "back a decision while work it depends on is still in flight, say which.",
  );
  return out;
}

// A header that promises a list and then shows none is the verifies-nothing
// shape in miniature: the reader looks for files and finds an empty block. The
// "Changed here:" clause is therefore appended only when there ARE changes —
// on a clean tree the drift line is the whole message.
function header(event, input, changed) {
  const tail = changed > 0 ? " Changed here:" : "";
  if (event === "SubagentStop") {
    const who = input && typeof input.agent_type === "string" ? ` (${input.agent_type})` : "";
    return `[gap-checkpoint] A subagent${who} just handed back.${tail}`;
  }
  if (event === "PreCompact") {
    const auto = input && input.trigger === "auto";
    return auto
      ? "[gap-checkpoint] Context is about to be compacted — automatically, so nobody\nchose this moment. Anything noticed this lap and not written down goes with it." + tail
      : "[gap-checkpoint] Context is about to be compacted. Anything noticed this lap\nand not written down goes with it." + tail;
  }
  return `[gap-checkpoint] Work is being called done.${tail}`;
}

// This block REPORTS drift. It does not re-run anything, and it says so — the
// bootstrap cut is that the sponsor runs the cadence by hand, and a line that
// implied otherwise would hide the cut instead of making it visible.
function driftLines(drift) {
  if (!drift.known) {
    return [
      `[repeat edge] No sequence run has ever been recorded — ${LEDGER} is absent`,
      `and ${RUN_DIR}/ holds no dated run artifact. Drift cannot be measured against`,
      `anything, so this is ABSENT, not zero. ${drift.total} gap${drift.total === 1 ? "" : "s"} captured in total`,
      `(${drift.judged} judged). Recording a run in ${LEDGER} is what starts the clock.`,
      "",
      "Nothing re-runs the census — you do, by hand: /work-graph sequence",
    ];
  }
  const why =
    drift.judged > 0
      ? `${drift.judged} JUDGED gap${drift.judged === 1 ? "" : "s"} filed since then — only a human finds those,\nand one is enough to move the order`
      : `${drift.total} gaps captured since then, at or over the threshold of ${drift.threshold}`;
  return [
    `[repeat edge] Census drift since the last recorded sequence run (${drift.since},`,
    `from ${drift.source}): ${drift.total} new gap${drift.total === 1 ? "" : "s"}, ${drift.judged} judged.`,
    why + ".",
    "",
    "Nothing re-runs the census — you do, by hand: /work-graph sequence",
    `Then record the run in ${LEDGER} so this line measures from it.`,
  ];
}

try {
  main();
} catch {
  /* a broken checkpoint must not become a broken session */
}
process.exit(0);
