#!/usr/bin/env node
/* Fixtures for the standing queue. Cases drawn from the real queue on
   2026-09-20, including the blocker that went obsolete while being asked for. */
import { parseQueue, tocOrder, aged } from "./lib/queue.mjs";

let pass = 0, fail = 0;
const check = (n, ok, d) => { console.log(`  ${ok ? "PASS" : "FAIL"}  ${n}${d ? ` — ${d}` : ""}`); ok ? pass++ : fail++; };
const row = (seq, at, body) => ({ seq, at, body });
const NOW = Date.parse("2026-09-20T22:00:00Z");
const ago = (h) => new Date(NOW - h * 3600e3).toISOString();

/* The real shape: a credential blocked two recons, which blocked the scouting. */
const rows = [
  row(1, ago(9), "QUEUED model-cred · blocks=recon-calibration,recon-naming · a model credential for off-box units"),
  row(2, ago(8), "QUEUED recon-calibration · needs=model-cred · close the TypeSafe calibration gaps"),
  row(3, ago(7), "QUEUED recon-naming · needs=model-cred · stable naming across transpositions"),
  row(4, ago(2), "QUEUED refetch-transcripts · 19 videos unscouted, transcripts lost to a recycle"),
];
const q = parseQueue(rows);
check("parses every queued row", q.length === 4);
check("parses needs and blocks", q[0].blocks.length === 2 && q[1].needs[0] === "model-cred");

const order = tocOrder(q);
check("TOC puts the constraint first", order[0].id === "model-cred",
  `weight ${order[0].weight} — two recons behind it`);
check("weight counts what is blocked behind", order[0].weight === 2);
check("an unblocking item ranks below the constraint", order[0].weight > order[order.length - 1].weight);

/* Ties break on age, oldest first. */
const ties = parseQueue([
  row(1, ago(5), "QUEUED newer · nothing behind it"),
  row(2, ago(9), "QUEUED older · nothing behind it"),
]);
check("equal weight breaks on age, oldest first", tocOrder(ties)[0].id === "older");

/* A resolution removes it — the point of the whole thing. */
const resolved = parseQueue([...rows, row(5, ago(1), "RESOLVED model-cred · Bedrock; the credential was never needed")]);
check("a resolved item leaves the queue", !tocOrder(resolved).some((i) => i.id === "model-cred"),
  "the blocker that went obsolete while being asked for, five times");
check("resolution text is kept", resolved.find((i) => i.id === "model-cred").resolution.includes("never needed"));

/* Ageing is what replaces a person remembering. */
check("aged() finds only what is old enough", aged(q, 6, NOW).length === 3, "3 of 4 older than 6h");
check("aged() returns them in TOC order", aged(q, 6, NOW)[0].id === "model-cred");

/* A cycle must not hang the walk. */
const cyc = parseQueue([
  row(1, ago(3), "QUEUED a · blocks=b"),
  row(2, ago(3), "QUEUED b · blocks=a"),
]);
check("a dependency cycle terminates", tocOrder(cyc).length === 2, "counted once, not forever");

console.log(`SUMMARY queue-checks ${pass}/${pass + fail}${fail ? ` · ${fail} failed` : ""}`);
process.exit(fail ? 1 : 0);
