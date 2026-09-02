#!/usr/bin/env node
// lane — what is in the AGENT lane right now, and what is in the HUMAN lane.
//
//   npm run lane
//   npm run lane -- --agent      # only what an agent can take without a ruling
//
// WHY THIS EXISTS, and it is not a convenience.
//
// Anak set up two lanes: his, which holds judgement, and the agent's, which
// holds everything else — and the agent lane RUNS until it is empty. On
// 2026-08-31 he had to ask why nothing was running, and the honest answer was
// that I had stopped with work left in my lane. Not because I judged it
// finished: because I recalled it as finished.
//
// That is the same defect as the unreported-work audit two hours earlier, which
// scanned for artifacts instead of walking his asks and therefore could only
// find what its author thought to look for. MEMORY IS NOT A QUEUE. A lane you
// hold in your head empties whenever attention moves, and it empties silently,
// which is indistinguishable from the work being done.
//
// So this prints the POPULATION. It deliberately does NOT decide what is
// agent-runnable — that is a judgement and automating it would hide exactly the
// items a tired reader wants hidden. What it removes is the ability to claim an
// empty lane from recall.
//
// THE STOPPING RULE IT SERVES: an agent stopping while this prints a non-empty
// agent lane owes a reason. "I did not remember it" is not one.

import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const GAPS = resolve(REPO, "docs/record/gaps.jsonl");
const READING = resolve(REPO, "docs/record/reading-position.md");
const only = process.argv.includes("--agent") ? "agent" : "both";

/* ── the gap ledger ──────────────────────────────────────────────────────── */

export function gaps() {
  if (!existsSync(GAPS)) return [];
  const rows = [];
  for (const l of readFileSync(GAPS, "utf8").split("\n")) {
    if (!l.trim()) continue;
    try {
      rows.push(JSON.parse(l));
    } catch {
      /* a malformed line is still a line — reported, never dropped */
      rows.push({ id: "?", kind: "?", text: `UNPARSEABLE: ${l.slice(0, 80)}` });
    }
  }
  return rows;
}

/*
  A gap is CLOSED only by a later line that says so and names it. The file is
  append-only, so this is the only way closure can be expressed — and reading it
  here means a closed gap stops appearing without anything being deleted.
*/
/*
  AND A RECORD ABOUT A GAP IS NOT ITSELF A GAP. Found 2026-09-01, by the sweep
  that closed twenty-one of these: every closure written costs one line, and
  that line was counted as a new open gap. Verifying twenty gaps therefore made
  the lane LONGER. A ledger where paying down the queue lengthens it is one
  nobody will pay down.

  The test is DELIBERATELY narrow — the text must OPEN with a record verb and
  name a gap immediately. Two real gaps in this file cite an id in passing
  ("Supersedes g-…" at the end of a sentence that is itself an absence), and a
  rule keyed on "mentions an id anywhere" would swallow both. Anchoring at the
  start distinguishes "this is about that gap" from "this is a gap, and by the
  way it replaces that one".

  Nothing is dropped from the FILE. This is a reading rule for the census only.
*/
const RECORD_ABOUT_A_GAP =
  /^\s*(CLOSES|CLOSED|ANSWERS|SUPERSEDES|Supersedes|PARTIAL|closes|answers|partial)\b[^.]{0,40}?g-\d{8}-[0-9a-f]{6}/;

/*
  AND AN ANCHORING RECORD IS NOT A GAP EITHER. Found 2026-09-02, the day the
  consolidation ran: eight "ANCHORED in Nordize/karant#NN" records — the lines
  that made 146 open gaps tracker-durable — each counted as a NEW open gap,
  lengthening the lane by exactly the act of consolidating it. Same defect as
  the closure records, new verb. Anchoring does NOT close the gaps it names
  (they stay open until closed in the ledger), so ANCHORED must never join the
  closure verb list above openGaps — it is a reading rule only. The pattern is
  anchored at the start and requires the tracker reference, so a real gap that
  merely mentions anchoring mid-sentence stays counted.
*/
const ANCHORING_RECORD = /^\s*ANCHORED\b[^.]{0,60}?Nordize\/karant#\d/;

export function openGaps(rows) {
  const closed = new Set();
  for (const r of rows) {
    const t = String(r.text ?? "");
    if (/\b(ANSWERS|CLOSES|CLOSED|Supersedes|SUPERSEDES)\b/.test(t)) {
      for (const m of t.matchAll(/g-\d{8}-[0-9a-f]{6}/g)) closed.add(m[0]);
    }
  }
  return rows.filter((r) => {
    const t = String(r.text ?? "");
    return !closed.has(r.id) && !RECORD_ABOUT_A_GAP.test(t) && !ANCHORING_RECORD.test(t);
  });
}

/*
  A CHEAP, HONEST SPLIT — and its limits are printed, because a classifier that
  looks authoritative is worse than one that admits it is a filter. `judged`
  means a person found it, which correlates with needing a person, and the
  correlation is far from perfect. Nothing here is a verdict.
*/
export function looksGated(text) {
  return /\b(his word|your word|awaiting|needs? (a )?rulin|sponsor|only he|only you|a person must|human gate|station 8)\b/i.test(
    text,
  );
}

/*
  THE CANARY FOR THE RULE ABOVE — `node scripts/lane.mjs --selftest`.

  The record-about-a-gap rule is now load-bearing for the lane COUNT, and the
  count is the number a stopping decision is made against. A rule that silently
  widened would hide open work; a rule that silently narrowed would resurrect
  closed work as a permanent backlog. Neither failure announces itself, so the
  rule is driven both ways here rather than trusted.

  It lives with the code it protects rather than in a suite, because it tests
  one regular expression and a suite would be a bigger thing than the thing.
*/
function selftest() {
  const cases = [
    // [text, expected: true = a RECORD (filtered out), false = a real gap]
    ["CLOSES g-20260831-abc123 — the suite is green, verified by running it", true],
    ["closes g-20260831-abc123 — lower case, which sat dead for a day", true],
    ["PARTIAL g-20260831-abc123 still open — the engine half is unbuilt", true],
    ["ANSWERS g-20260831-abc123 — kept, and here is why", true],
    ["Supersedes g-20260831-abc123, same defect", true],
    // The two REAL gaps that cite an id in passing. A "mentions an id anywhere"
    // rule would swallow both, and both are absences that must stay counted.
    [
      "the racing register has ALREADY reached DDL and nobody named it — same racing word, two referents. Supersedes g-20260831-1c0bff, which stored the word 'add' as its text",
      false,
    ],
    [
      "nothing in this repo has ever captured a REAL hook payload. Supersedes g-20260831-648621, same 'add' defect",
      false,
    ],
    // Ordinary gaps, no id at all.
    ["the flagship /ask path is still unmetered — zero hits for spend_gate", false],
    ["a performer of a station may not also be accountable for a decision there", false],
    // Anchoring records (2026-09-02): the consolidation line is a record, and a
    // gap that merely mentions being anchored mid-sentence is still a gap.
    [
      "ANCHORED in Nordize/karant#108: spend-gate correctness — gap ids g-20260831-ea614d now tracker-durable; ledger remains source of record",
      true,
    ],
    [
      "ANCHORED by comment in existing issues Nordize/karant#93 #94 — 55 open gaps listed under their existing anchors",
      true,
    ],
    [
      "nothing re-checks that a gap anchored in Nordize/karant#107 is still open when the issue closes",
      false,
    ],
  ];
  let bad = 0;
  for (const [text, expected] of cases) {
    const got = RECORD_ABOUT_A_GAP.test(text) || ANCHORING_RECORD.test(text);
    if (got !== expected) {
      bad++;
      console.error(
        `  FAIL  expected ${expected ? "RECORD" : "GAP"}, got ${got ? "RECORD" : "GAP"}\n        ${text.slice(0, 88)}`,
      );
    }
  }
  if (bad === 0) console.log(`  ok  ${cases.length} cases — records filtered, real gaps kept`);
  console.log(`SUMMARY lane-selftest ${cases.length - bad}/${cases.length}${bad ? ` · ${bad} failed` : ""}`);
  process.exit(bad > 0 ? 1 : 0);
}
if (process.argv.includes("--selftest")) selftest();

/* ── the tracker ─────────────────────────────────────────────────────────── */

function issues() {
  try {
    const out = execFileSync(
      "gh",
      [
        "issue", "list", "--repo", "Nordize/karant", "--state", "open", "--limit", "100",
        "--json", "number,title,labels",
      ],
      { encoding: "utf8", timeout: 45000, stdio: ["ignore", "pipe", "ignore"] },
    );
    return JSON.parse(out);
  } catch {
    return null; // ABSENT, not empty — printed as such below
  }
}

/* ── report ──────────────────────────────────────────────────────────────── */

/* Importable seam (added 2026-09-01): gap-report.mjs renders the SAME split,
   so the page and this tool can never disagree. The report below only runs
   when lane.mjs is the entry script. */
const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split("/").pop());
if (isMain) {
const all = gaps();
const open = openGaps(all);
const gatedGaps = open.filter((g) => looksGated(String(g.text ?? "")));
const agentGaps = open.filter((g) => !looksGated(String(g.text ?? "")));

const iss = issues();
const readyForAgent = iss
  ? iss.filter((i) => i.labels.some((l) => l.name === "ready-for-agent"))
  : null;
const awaitingHim = iss
  ? iss.filter((i) => i.labels.some((l) => l.name === "anak-comment" || l.name === "needs-info"))
  : null;

const line = (s = "") => console.log(s);
const rule = () => line("─".repeat(78));

if (only !== "agent") {
  line();
  line("HUMAN LANE — only he can clear these");
  rule();
  line(`  gaps that read as needing his word     ${String(gatedGaps.length).padStart(3)}`);
  line(
    `  issues awaiting his comment            ${
      awaitingHim === null ? "  ? (tracker unreachable — ABSENT, not zero)" : String(awaitingHim.length).padStart(3)
    }`,
  );
  if (existsSync(READING)) {
    const unread = (readFileSync(READING, "utf8").match(/not opened/g) ?? []).length;
    line(`  published reports not yet opened       ${String(unread).padStart(3)}`);
  }
}

line();
line("AGENT LANE — no ruling needed to start");
rule();
line(`  open gaps that do not read as gated    ${String(agentGaps.length).padStart(3)}`);
line(
  `  issues labelled ready-for-agent        ${
    readyForAgent === null ? "  ? (tracker unreachable — ABSENT, not zero)" : String(readyForAgent.length).padStart(3)
  }`,
);
line();

const n = agentGaps.length + (readyForAgent?.length ?? 0);
if (n === 0) {
  line("  The agent lane is EMPTY. Stopping is correct.");
} else {
  line(`  ${n} item(s). STOPPING NOW OWES A REASON, and "I did not remember it" is not one.`);
  line();
  for (const g of agentGaps.slice(0, 12)) {
    line(`  ${g.id}  ${String(g.text ?? "").slice(0, 96)}`);
  }
  if (agentGaps.length > 12) line(`  … and ${agentGaps.length - 12} more — node scripts/gap.mjs list`);
  for (const i of (readyForAgent ?? []).slice(0, 8)) line(`  #${i.number}  ${i.title.slice(0, 96)}`);
}

line();
line("The split above is a FILTER, not a verdict — it reads the wording of a gap and");
line("is often wrong in both directions. It exists so the population cannot be");
line("claimed empty from memory, which is the failure it was written for.");
line();
}
