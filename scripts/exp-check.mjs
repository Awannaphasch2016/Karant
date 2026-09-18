#!/usr/bin/env node
// exp-check — the experiment format's poka-yoke (routes.md row: "verify a
// capability claim"). An INCOMPLETE declaration REFUSES to stand: every
// required section must exist and carry more than the template's own
// placeholder. Exit 0 only when the declaration is runnable; exit 1 on any
// blank; exit 2 on usage. "A station that verifies nothing is worse than
// one that is absent" — so this refuses loudly rather than advising.
import { readFileSync } from "node:fs";

const file = process.argv[2];
if (!file) { console.error("usage: node scripts/exp-check.mjs <docs/experiments/exp-*.md>"); process.exit(2); }
let text;
try { text = readFileSync(file, "utf8"); } catch (e) { console.error(`REFUSED: cannot read ${file}: ${e.message}`); process.exit(2); }

const REQUIRED = ["Objective","Invariants under test","Loop identification","Context bundle","Determinism statement","Procedure","Oracle","Controls","Verdict"];
const sections = {};
const parts = text.split(/^## /m).slice(1);
for (const p of parts) { const nl = p.indexOf("\n"); sections[p.slice(0, nl).trim()] = p.slice(nl + 1).trim(); }

let failed = 0, passed = 0;
for (const name of REQUIRED) {
  const key = Object.keys(sections).find((k) => k.startsWith(name.split(" ")[0]) && k.toLowerCase().includes(name.toLowerCase().split(" ")[0]));
  const body = sections[name] ?? sections[key ?? ""] ?? "";
  const stripped = body.replace(/\|[-\s|]+\|/g, "").replace(/[#*_\s|]/g, "");
  const ok = stripped.length >= 20;
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : " — section missing or effectively blank"}`);
  ok ? passed++ : failed++;
}
// UNRUN is a legal verdict for a declaration; the check only demands the section EXISTS and says so.
console.log(`SUMMARY exp-check ${passed}/${REQUIRED.length}${failed ? ` · ${failed} failed` : ""}`);
process.exit(failed ? 1 : 0);
