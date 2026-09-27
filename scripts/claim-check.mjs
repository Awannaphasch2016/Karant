#!/usr/bin/env node
/*
  CLAIM-CHECK — the span rule, as code instead of a sentence.

  2026-09-18 I wrote "End to end through the real callModel" in a commit. Every
  number in it was measured; the SPAN was not. "End" meant my test boundary
  (callModel -> AWS), not the reader's (route -> callModel -> AWS). Anak
  forwarded it to a third party the same hour and it failed in front of a client.

  The repair I proposed was prose: "a claim names its span and its nearest
  untested link." Anak, 2026-09-20: prose describing determinism is not
  determinism — "you start off with the prose and just stay there and just make
  the prose more complicated by adding prose." He is right. This is the same
  rule with a [[Determinism gradient]] position of `structural` rather than
  `habitual`: a span word with no boundary beside it now fails a command.

  WHAT IT CAN AND CANNOT DO. It reads text for span words that are not
  accompanied by a boundary marker. It cannot tell whether a named boundary is
  the RIGHT one — that is judgment and stays with a person. So this is a
  necessary condition, never sufficient, and the exit code says only that every
  span word carries SOMETHING. Per docs/agents/assumption-types.md row 2.

    node scripts/claim-check.mjs <file...>        # or: git log -1 --format=%B | node scripts/claim-check.mjs
*/
import { readFileSync } from "node:fs";

/* Words that assert a span. Each one silently inherits the writer's boundary. */
const SPAN = /\b(end[- ]to[- ]end|fully (?:tested|verified|working)|proven|verified|confirmed working|it works|all (?:tests? )?pass(?:ing|ed|es)?|works? end to end)\b/gi;

/* A boundary marker: something that pins WHAT was exercised or WHAT evidence exists.
   Deliberately broad — the point is that SOMETHING accompanies the claim, not that
   the accompaniment is correct. A narrow matcher here would produce false failures
   and get switched off, which is how a guard dies. */
const BOUNDARY = /(->|→|\bfrom\b.*\bto\b|\bat\b \S+:\d|\d+\s*(?:ms|\/|of )|\bcommit\b|\bSUMMARY\b|\bexit\s*\d|\buntested\b|\bNOT\b (?:verified|tested|run)|\bmeasured\b|\bper\b \S+\.(?:md|ts|mjs|sql))/i;

/*
  "END TO END" IS ITS OWN CASE, AND VERSION ONE WAS INERT AGAINST IT.
  Run against the commit that motivated this file (a170a2e), v1 PASSED: the
  line read "End to end through the real callModel: haiku-4-5 947ms", and a
  latency satisfied the general boundary test. But the defect was never missing
  evidence — it was the WRONG SPAN named. A number beside a claim does not pin
  its ends. So this phrase requires BOTH ends explicitly (A -> B), never merely
  a nearby measurement. Measured 2026-09-20: with this rule a170a2e fails, which
  is the whole point of writing the check against a real past failure instead of
  an invented one.
*/
const ENDS = /(->|→|\bfrom\b[^.]{0,40}\bto\b)/;
const E2E = /\bend[- ]to[- ]end\b/i;

const files = process.argv.slice(2);
let text = "";
if (files.length) text = files.map((f) => readFileSync(f, "utf8")).join("\n");
else text = readFileSync(0, "utf8");

const lines = text.split("\n");
const findings = [];
lines.forEach((line, i) => {
  const hits = [...line.matchAll(SPAN)];
  if (!hits.length) return;
  /* The boundary may sit on the claim's line or the one after it — a sentence
     often wraps. Two lines is the window; wider and the guard stops biting. */
  const window = [line, lines[i + 1] ?? ""].join(" ");
  for (const h of hits) {
    const strict = E2E.test(h[0]);
    /* A span claim is checked against its OWN line only. With the two-line
       window an unrelated arrow rescued it — "modelsFor(...) 16 -> 20" on the
       next line satisfied a claim about callModel. Measured 2026-09-20: that
       is how v2 also passed a170a2e. A boundary that belongs to another
       sentence is not this claim's boundary. */
    const ok = strict ? ENDS.test(line) : BOUNDARY.test(window);
    if (!ok) findings.push({ n: i + 1, word: h[0], line: line.trim().slice(0, 120),
      why: strict ? "both ends must be named (A -> B)" : "no boundary beside it" });
  }
});

for (const f of findings) {
  console.error(`  line ${f.n}: "${f.word}" — ${f.why}`);
  console.error(`    ${f.line}`);
}
const total = [...text.matchAll(SPAN)].length;
console.log(`SUMMARY claim-check ${total - findings.length}/${total}${findings.length ? ` · ${findings.length} failed` : ""}`);
process.exit(findings.length ? 1 : 0);
