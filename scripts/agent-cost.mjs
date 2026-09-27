#!/usr/bin/env node
/*
  agent-cost — what a dispatch actually cost, and what that implies for routing.

  Anak, 2026-09-21 04:45, on the dispatch log: "is in this cost analysis...
  type decision routing models."

  The log alone is accountability. It becomes useful at the next two layers:
  COST ANALYSIS (what does a task class cost) and ROUTING (send a class to
  the model that fits it). Tonight every agent ran `model: inherit`, which
  resolves to claude-opus-5 — including a miner that streamed 118,640 records
  doing grep-and-extract, which is mechanical work a far cheaper model does
  identically. Without this the question cannot even be asked.

  WHY A SCRIPT AND NOT A HOOK: the SubagentStop payload carries no token
  count. Usage arrives in the task-notification to the PARENT session. So the
  hook can only time a run; the parent has to record what it cost. That split
  is a real limit of the harness and is stated rather than papered over — a
  cost row written by a hook that cannot see cost would be a fabrication.

    node scripts/agent-cost.mjs record <type> --tokens N --tools N --ms N [--task "..."]
    node scripts/agent-cost.mjs report
*/
import { execFileSync } from "node:child_process";

const [cmd, ...rest] = process.argv.slice(2);
const flag = (n, d = null) => { const i = rest.indexOf(`--${n}`); return i >= 0 ? rest[i + 1] : d; };

if (cmd === "report") {
  const rows = JSON.parse(execFileSync("node", ["scripts/record.mjs", "read", "--json"],
    { encoding: "utf8", maxBuffer: 64e6 })).rows ?? [];
  const cost = rows.filter((r) => String(r.ref ?? "").startsWith("agent:cost:"));
  if (!cost.length) {
    console.log("no cost rows yet — UNKNOWN, not zero.");
    console.log("Until dispatches carry tokens, routing would be a guess, and routing on a guess");
    console.log("puts a cheap model on an adversarial verification.");
    process.exit(0);
  }
  const by = {};
  for (const r of cost) {
    const t = String(r.ref).split(":")[2];
    const m = String(r.body).match(/tokens=(\d+).*tools=(\d+).*ms=(\d+)/);
    if (!m) continue;
    by[t] ??= { n: 0, tok: 0, tools: 0, ms: 0 };
    by[t].n++; by[t].tok += +m[1]; by[t].tools += +m[2]; by[t].ms += +m[3];
  }
  console.log(`${cost.length} dispatch(es) with recorded cost\n`);
  console.log("agent          runs   avg tokens   avg tools   avg min");
  for (const [t, v] of Object.entries(by).sort((a, b) => b[1].tok / b[1].n - a[1].tok / a[1].n))
    console.log(`${t.padEnd(14)} ${String(v.n).padStart(4)}   ${String(Math.round(v.tok / v.n)).padStart(10)}   ${String(Math.round(v.tools / v.n)).padStart(9)}   ${(v.ms / v.n / 60000).toFixed(1).padStart(7)}`);
  console.log("\nRouting is the NEXT layer and is not implied by this table: cost says what a");
  console.log("class costs, never whether a cheaper model would have been correct. That needs");
  console.log("an eval per class — evals/ — not an average.");
  process.exit(0);
}

if (cmd !== "record" || !rest[0]) {
  console.error('usage: agent-cost record <type> --tokens N --tools N --ms N [--task "..."]');
  console.error("       agent-cost report");
  process.exit(2);
}
const type = rest[0];
const body = `COST ${type} · tokens=${flag("tokens", 0)} · tools=${flag("tools", 0)} · ms=${flag("ms", 0)} · ${flag("task", "")}`;
console.log(execFileSync("node", ["scripts/record.mjs", "append", "--kind", "signal", "--channel", "app",
  "--actor", `agent@${type}`, "--trust", "system", "--ref", `agent:cost:${type}`, "--body", body],
  { encoding: "utf8" }).trim().split("\n")[0]);
