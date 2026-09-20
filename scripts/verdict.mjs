#!/usr/bin/env node
/*
  verdict — a checker's finding goes to the RECORD, and the desk surfaces it.
  The implementer is not in the path.

  Anak, 2026-09-21 03:50: "if the verifier already warned you about it, why
  is it still implemented? And if it warned you, it can also warn ME."

  He is right and it is the producer-lift failure moved up a layer. I
  separated the BODY that checks — and then re-merged its finding into my own
  judgement about what to tell him. A check whose only output channel is the
  thing being checked is a suggestion, not a check.

  So a verdict is written here, by the checker, and read by the desk. No
  agent decides what survives the trip.

  WHY NOT JEV, YET: the routing rule is deterministic — FALSE on anything a
  person touches reaches them; UNVERIFIABLE on a load-bearing claim reaches
  them; CONFIRMED does not. That is a table. What IS semantic is "is this
  claim user-facing and load-bearing", a Choice over reach_now/hold/drop, and
  that is the refinement once this path exists. Reaching for a model to solve
  a routing problem that has no route is the wrong order.

    node scripts/verdict.mjs <CONFIRMED|FALSE|UNVERIFIABLE> "<claim>" \
        [--evidence "<what was observed>"] [--by <checker>] [--facing user|internal]
    node scripts/verdict.mjs open        # what is unresolved and reaches a person
*/
import { execFileSync } from "node:child_process";

const LEVELS = ["CONFIRMED", "FALSE", "UNVERIFIABLE"];
const [cmd, ...rest] = process.argv.slice(2);
const flag = (n, d = null) => { const i = rest.indexOf(`--${n}`); return i >= 0 ? rest[i + 1] : d; };

if (cmd === "open") {
  const rows = JSON.parse(execFileSync("node", ["scripts/record.mjs", "read", "--json"],
    { encoding: "utf8", maxBuffer: 64e6 })).rows ?? [];
  const v = rows.filter((r) => String(r.ref ?? "").startsWith("verdict:"));
  const latest = new Map();
  for (const r of v) latest.set(String(r.body).split(" · claim: ")[1] ?? r.seq, r);
  const loud = [...latest.values()].filter((r) => /^VERDICT (FALSE|UNVERIFIABLE)/.test(String(r.body)));
  console.log(`${loud.length} verdict(s) a person should see (of ${v.length} recorded)`);
  for (const r of loud) console.log(`  ${r.seq}  ${String(r.body).slice(0, 120)}`);
  process.exit(0);
}

if (!LEVELS.includes(cmd) || !rest[0]) {
  console.error(`usage: verdict <${LEVELS.join("|")}> "<claim>" [--evidence ...] [--by ...] [--facing user|internal]`);
  process.exit(2);
}
const claim = rest[0];
const facing = flag("facing", "user");
const body = [
  `VERDICT ${cmd}${facing === "user" ? " (user-facing)" : ""}`,
  `claim: ${claim}`,
  flag("evidence") ? `observed: ${flag("evidence")}` : `observed: NOT STATED — a verdict without evidence is an opinion`,
  `by: ${flag("by", "unnamed-checker")}`,
].join(" · ");

const out = execFileSync("node", ["scripts/record.mjs", "append", "--kind", "signal", "--channel", "app",
  "--actor", flag("by", "checker"), "--trust", "system", "--ref", `verdict:${cmd.toLowerCase()}`, "--body", body],
  { encoding: "utf8" });
console.log(out.trim().split("\n")[0]);
