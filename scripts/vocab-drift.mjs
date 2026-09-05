#!/usr/bin/env node
// vocab-drift — the coinage detector semantic-alignment's threshold section
// names. Sweeps recent gap-ledger entries and report bodies for candidate
// vocabulary absent from CONTEXT.md and the analogy register, and prints the
// queue for the skill's normal walk.
//
// A WORDING HEURISTIC, never a verdict (the lane.mjs pattern): it exists so
// the coinage population cannot be claimed empty from the coiner's memory —
// which was measured impossible on 2026-09-01, four un-gated coinages in one
// day, found only by the sponsor asking. Expect noise in both directions.
//
//   node scripts/vocab-drift.mjs [--days 7]

import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const REPO = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const days = Number(process.argv[process.argv.indexOf("--days") + 1]) || 7;
const since = Date.now() - days * 86400e3;

const known = (
  (existsSync(resolve(REPO, "CONTEXT.md")) ? readFileSync(resolve(REPO, "CONTEXT.md"), "utf8") : "") +
  (existsSync(resolve(REPO, "docs/record/analogy-register.md"))
    ? readFileSync(resolve(REPO, "docs/record/analogy-register.md"), "utf8")
    : "")
).toLowerCase();

// Candidate shapes: ALL-CAPS multiword phrases, and Capitalized Multi Word
// runs. File paths, ids, and a stoplist of ordinary emphasis are dropped.
const STOP = new Set([
  "the", "and", "not", "never", "only", "with", "this", "that", "read", "todo",
  "note", "warning", "partial", "closes", "closed", "answers", "supersedes",
  "summary", "check", "fail", "pass", "run", "yes", "no", "his", "her", "its",
]);
const seen = new Map(); // phrase -> {n, where:Set}

function harvest(text, where) {
  for (const m of text.matchAll(/\b([A-Z][A-Z-]{2,}(?:[ ][A-Z][A-Z-]{2,}){1,3})\b/g)) {
    consider(m[1], where);
  }
  for (const m of text.matchAll(/[“"']([a-z][a-z- ]{2,30})[”"']/g)) {
    consider(m[1], where);
  }
}
function consider(raw, where) {
  const phrase = raw.trim().toLowerCase();
  if (phrase.split(/\s+/).every((w) => STOP.has(w))) return;
  if (/[/\\.]|g-\d{8}|http|\d{4}-\d{2}/.test(phrase)) return;
  if (known.includes(phrase)) return;
  const cur = seen.get(phrase) ?? { n: 0, where: new Set() };
  cur.n += 1;
  cur.where.add(where);
  seen.set(phrase, cur);
}

// sources: gap ledger lines within the window
const gapsFile = resolve(REPO, "docs/record/gaps.jsonl");
if (existsSync(gapsFile)) {
  for (const line of readFileSync(gapsFile, "utf8").split("\n")) {
    if (!line.trim()) continue;
    try {
      const r = JSON.parse(line);
      if (new Date(r.at).getTime() >= since) harvest(String(r.text ?? ""), "gaps.jsonl");
    } catch {}
  }
}
// sources: report bodies modified within the window
const repDir = resolve(REPO, "docs/reports");
if (existsSync(repDir)) {
  for (const f of readdirSync(repDir).filter((f) => f.endsWith("-body.html"))) {
    const p = resolve(repDir, f);
    if (statSync(p).mtimeMs >= since) harvest(readFileSync(p, "utf8").replace(/<[^>]+>/g, " "), f);
  }
}

const queue = [...seen.entries()].filter(([, v]) => v.n >= 2).sort((a, b) => b[1].n - a[1].n);
console.log(`vocab-drift · window ${days}d · ${queue.length} candidate(s) recurring (≥2 uses), ${seen.size} single-use dropped`);
for (const [phrase, v] of queue.slice(0, 30)) {
  console.log(`  ${String(v.n).padStart(3)}×  ${phrase}  [${[...v.where].slice(0, 3).join(", ")}]`);
}
console.log(
  "\nA candidate here is a QUEUE ITEM for /semantic-alignment's walk, not a verdict — the filter is wrong in both directions by design.",
);
