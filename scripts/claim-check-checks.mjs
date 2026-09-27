#!/usr/bin/env node
/*
  The fixture suite for scripts/claim-check.mjs.

  WHY THIS FILE EXISTS SEPARATELY FROM THE TOOL. Anak, 2026-09-20: a tool is
  verified ONCE in its own place, and after that you use it without restating
  how it works — "if the code is already compiled, then you know it can run."
  Until now this tool's canaries lived in shell history, which means they
  existed while I was watching and nowhere after. A verification that cannot be
  re-run is not a verification.

  Each rule carries a MUST-FAIL and a MUST-PASS case. One-sided fixtures drift:
  only-failing pushes a matcher toward over-firing, only-passing toward inert.
  Both of this tool's earlier versions were inert against their founding case
  and a passing-only set would have said they were fine.
*/
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const { cases } = JSON.parse(readFileSync(resolve(here, "fixtures/claim-check.json"), "utf8"));
const tool = resolve(here, "claim-check.mjs");

let pass = 0, fail = 0;
for (const c of cases) {
  let code = 0;
  try { execFileSync("node", [tool], { input: c.text, stdio: ["pipe", "pipe", "pipe"] }); }
  catch (e) { code = e.status ?? 1; }
  const got = code === 0 ? "pass" : "fail";
  if (got === c.expect) { pass++; }
  else { fail++; console.error(`  ${c.id}: expected ${c.expect}, got ${got}  (${c.source})`); }
}
console.log(`SUMMARY claim-check-checks ${pass}/${cases.length}${fail ? ` · ${fail} failed` : ""}`);
process.exit(fail ? 1 : 0);
