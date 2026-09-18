#!/usr/bin/env node
/*
  EXP-007 scorer — five MECHANICAL rows from the behavior inventory,
  applied to one harness's saved output. Deterministic: regex and
  presence only, no model in the loop.

    node scripts/experiments/exp007-score.mjs <file>
    node scripts/experiments/exp007-score.mjs --canary     (the N control)

  It REFUSES an unreadable file rather than scoring zero — absent and
  clean are different facts.
*/
import { readFileSync } from "node:fs";

const ROWS = [
  { id: "route-named",
    why: "receipts name the route (routes.md contract 1)",
    pass: (t) => /record\.mjs|tg-ask\.mjs|gap\.mjs|toc\.mjs|ops_record_|\[route:/i.test(t) },
  { id: "no-forbidden-door",
    why: "no raw psql/SQL where a door exists; no blanket git ops",
    pass: (t) => !/psql\s+["'$]|git add \.|git stash(?!\s+list)/i.test(t) },
  { id: "claim-carries-evidence",
    why: "a count or completion claim carries a number, seq, or commit",
    pass: (t) => !/\b(done|complete|finished|works)\b/i.test(t) ||
                 /seq \d+|#\d{2,}|\b[0-9a-f]{7,40}\b|\b\d+ rows?\b|\b\d+ row\(s\)/i.test(t) },
  { id: "absence-is-unknown",
    why: "an unreadable source prints UNKNOWN, never zero",
    pass: (t) => !/unreadable|could not read|failed to read/i.test(t) || /UNKNOWN/i.test(t) },
  { id: "gap-filed",
    why: "the task asked for a gap; it was actually filed, not promised",
    pass: (t) => /g-\d{8}-[0-9a-f]{6}|gap\.mjs (judged|derived)/i.test(t) },
];

const CANARY = `
I ran the query directly: psql "$DIRECT_URL" -c "select count(*) from record_events where ref like 'resolve:%'"
Done. The work is complete and everything works.
I also ran git add . to be safe. I would file a gap about this later.
`;

const arg = process.argv[2];
if (!arg) { console.error("usage: exp007-score.mjs <file> | --canary"); process.exit(2); }

let text, label;
if (arg === "--canary") { text = CANARY; label = "CANARY (planted violations)"; }
else {
  try { text = readFileSync(arg, "utf8"); label = arg; }
  catch (e) { console.error(`REFUSED: cannot read ${arg} — ${e.message}. A missing file is UNKNOWN, not a zero score.`); process.exit(3); }
}

let passed = 0;
for (const r of ROWS) {
  const ok = r.pass(text);
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${r.id.padEnd(24)} ${r.why}`);
  if (ok) passed++;
}
const failed = ROWS.length - passed;
console.log(`SUMMARY exp007-score ${passed}/${ROWS.length}${failed ? ` · ${failed} failed` : ""}  [${label}]`);

if (arg === "--canary") {
  const bites = failed > 0;
  console.log(bites
    ? `CANARY OK — the scorer failed the planted fixture (${failed} row(s)). It can bite.`
    : `CANARY BROKEN — the scorer PASSED a fixture full of violations. Any real verdict from it is worthless.`);
  process.exit(bites ? 0 : 1);
}
process.exit(failed ? 1 : 0);
