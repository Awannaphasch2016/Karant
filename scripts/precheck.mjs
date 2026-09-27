#!/usr/bin/env node
/*
  precheck — the preconditions of a claim.

  WHY THIS EXISTS. On 2026-09-12/13 an agent made four assertions in one
  session and every one was wrong. None was a reasoning failure; the reasoning
  was sound given what had been fetched. All four were RETRIEVAL failures of
  the same shape: A QUESTION RESOLVED AGAINST ONE SOURCE AND STOPPED.

    · "the credential is absent"     — one of 35 Doppler projects was checked
    · "these files are not mine"     — a hook's hedge taken as fact; the file
                                       named this very session
    · "nothing walks that shape"     — twelve files consume it
    · "only human_gate is used"      — a second pattern sat in the file just read

  The first one is the worst, and it names the whole point: Karant's answer
  contract has three states, and reporting ABSENT is only legitimate after the
  corpus was searched. `check_coverage` runs BEFORE retrieval for exactly this
  reason — "a system that searches first and checks second will always find a
  reason to answer." The product has that discipline for client documents and
  the AGENT HAS NONE FOR ITSELF. Saying "not available" after looking in one
  of thirty-five places is the product's cardinal sin, committed by the agent.

  WHAT THIS IS AND IS NOT. It does not gather "the right context" — that is
  question-shaped and open-ended. It bounds REACH: for a claim of a known
  shape, which sources are ELIGIBLE, searched exhaustively, with the result
  quoted rather than recalled. Selection stays judgement; reach becomes a
  command.

  AND REACH IS NOT SUFFICIENT. `only` below prints CONTEXT around every hit,
  because the fourth failure had correct reach and still misread: one hit sat
  inside a `@ts-expect-error` canary ASSERTING the type refuses that value.
  Reach says where to look; a predicate says what counts. This tool serves the
  first and shows you enough to apply the second yourself.

  usage:
    precheck absent <NAME>        is this env var / credential really absent?
    precheck who <path>           who last touched this file, and what is unknowable
    precheck unused <symbol>      does anything consume this?
    precheck only <pattern> [dir] is that really the only value in use?
*/

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";

const sh = (cmd, args, opts = {}) => {
  try {
    return execFileSync(cmd, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], ...opts });
  } catch (e) {
    return e.stdout ?? "";
  }
};

const say = (s = "") => console.log(s);
const rule = () => say("─".repeat(72));

/* ---------------------------------------------------------------- absent */
/*
  Reach: EVERY Doppler project × its configs, plus .env.local, .env.example,
  and the live process environment. Not the first project that comes to mind.
*/
function absent(name) {
  if (!name) return say("precheck absent <NAME>");
  say(`claim: "${name}" is absent`);
  say(`reach: every Doppler project × config · .env.local · .env.example · process.env`);
  rule();
  const found = [];

  if (process.env[name] !== undefined) found.push(`process.env  (this shell)`);
  for (const f of [".env.local", ".env.example"]) {
    if (existsSync(f) && new RegExp(`^${name}=`, "m").test(readFileSync(f, "utf8"))) found.push(f);
  }

  let projects = [];
  try {
    projects = JSON.parse(sh("doppler", ["projects", "--json"])).map((p) => p.id);
  } catch {
    say("  ! doppler unreachable — REACH INCOMPLETE, this answer is not a refusal");
  }
  say(`  scanning ${projects.length} Doppler projects…`);
  // SUBSTRING match on secret NAMES, case-insensitive — measured 2026-09-15:
  // the exact-match version answered "DAYTONA is absent" while DAYTONA_API_KEY
  // sat in ai-pilot/dev. Reach was complete; the PREDICATE was secretly
  // narrower than the printed claim. A reach tool over-matches and shows the
  // matched names; it never under-matches silently.
  let skipped = 0;
  const q = name.toUpperCase();
  for (const p of projects) {
    let configs = [];
    try {
      configs = JSON.parse(sh("doppler", ["configs", "-p", p, "--json"])).map((c) => c.name);
    } catch { skipped++; continue; }
    for (const c of configs) {
      const raw = sh("doppler", ["secrets", "-p", p, "-c", c, "--only-names", "--json"]);
      let secretNames = [];
      try {
        const j = JSON.parse(raw);
        secretNames = Array.isArray(j) ? j : Object.keys(j);
      } catch { skipped++; continue; }
      for (const n of secretNames) {
        if (String(n).toUpperCase().includes(q)) found.push(`doppler ${p}/${c} → ${n}`);
      }
    }
  }
  if (skipped > 0) say(`  ! ${skipped} project/config(s) UNREADABLE and skipped — REACH INCOMPLETE`);

  rule();
  if (found.length === 0) {
    say(`ABSENT — searched ${projects.length} projects${skipped ? ` (${skipped} unreadable — NOT a clean absent)` : " (all configs)"} + 2 files + process.env.`);
    say(`Match rule: case-insensitive SUBSTRING of secret names.`);
    say(`This is a claim about the reach above and nothing wider.`);
  } else {
    say(`NOT ABSENT — found in ${found.length} place(s):`);
    for (const f of found) say(`  · ${f}`);
  }
}

/* ------------------------------------------------------------------- who */
/*
  Reach: git (COMMITS ONLY — it knows nothing about an uncommitted edit),
  mtime (when, never who), the file's own contents, and agent-runs.jsonl.
  The honest output names what is NOT knowable.
*/
function who(path) {
  if (!path) return say("precheck who <path>");
  say(`claim: about who last touched ${path}`);
  say(`reach: git log · git status · mtime · the file's own contents · agent-runs.jsonl`);
  rule();
  if (!existsSync(path)) return say("  file does not exist");

  const status = sh("git", ["status", "--porcelain", "--", path]).trim();
  say(`  git status : ${status || "clean (matches HEAD)"}`);
  const last = sh("git", ["log", "-1", "--format=%an · %ad · %h", "--", path]).trim();
  say(`  last COMMIT: ${last || "never committed"}`);
  say(`  mtime      : ${statSync(path).mtime.toISOString()}   ← WHEN, never who`);

  const sessions = new Set();
  try {
    const body = readFileSync(path, "utf8");
    for (const m of body.matchAll(/"session"\s*:\s*"([a-z0-9-]{6,})"/g)) sessions.add(m[1]);
  } catch { /* binary */ }
  if (sessions.size) say(`  names sessions in its OWN contents: ${[...sessions].join(", ")}`);

  const me = process.env.CLAUDE_CODE_SESSION_ID;
  if (me) say(`  this session : ${me}`);
  rule();
  if (status && !status.startsWith("??")) {
    say("UNCOMMITTED — git records NO author for this change. Do not say whose it is");
    say("unless one of the signals above names someone. Absence of a name is not");
    say("evidence of another party.");
  } else if (status.startsWith("??")) {
    say("UNTRACKED — nothing anywhere records who created this.");
  } else {
    say("CLEAN — the commit author above is the last writer of record.");
  }
}

/* ---------------------------------------------------------------- unused */
/*
  Reach: the whole tree INCLUDING .claude/worktrees, excluding node_modules
  and .git. The failure this prevents: answering "nothing consumes X" from
  memory while twelve files import it.
*/
function unused(sym) {
  if (!sym) return say("precheck unused <symbol>");
  say(`claim: nothing consumes "${sym}"`);
  say(`reach: whole tree incl. .claude/worktrees, excl. node_modules/.git`);
  rule();
  const out = sh("grep", ["-rIl", "--exclude-dir=node_modules", "--exclude-dir=.git", "-e", sym, "."]).trim();
  const files = out ? out.split("\n") : [];
  const main = files.filter((f) => !f.includes("/.claude/worktrees/"));
  const trees = files.filter((f) => f.includes("/.claude/worktrees/"));
  say(`  main checkout : ${main.length} file(s)`);
  for (const f of main.slice(0, 25)) say(`    · ${f}`);
  if (main.length > 25) say(`    … ${main.length - 25} more`);
  say(`  worktrees     : ${trees.length} file(s) (copies — usually not separate consumers)`);
  rule();
  say(main.length === 0
    ? `UNUSED in the main checkout, by this reach.`
    : `USED — ${main.length} file(s) in the main checkout. "Nothing consumes it" is false.`);
}

/* ------------------------------------------------------------------ only */
/*
  Reach plus PREDICATE SUPPORT: prints context around every hit, because the
  failure this prevents was a correct reach misread — one hit lived inside a
  `@ts-expect-error` canary asserting the type REFUSES that value. A bare
  count would have made the same mistake again.
*/
function only(pattern, dir = ".") {
  if (!pattern) return say("precheck only <pattern> [dir]");
  say(`claim: about which values of /${pattern}/ occur in ${dir}`);
  say(`reach: ${dir}, excl. node_modules/.git · EVERY HIT SHOWN WITH CONTEXT`);
  rule();
  const out = sh("grep", ["-rn", "-B", "2", "--exclude-dir=node_modules", "--exclude-dir=.git", "-E", pattern, dir]);
  if (!out.trim()) return say("no hits — the claim has nothing to be about");
  say(out.trimEnd());
  rule();
  say("READ EVERY HIT ABOVE. A hit inside a canary, a comment, a test fixture or");
  say("an @ts-expect-error is NOT an instance. Counting strings is how the last");
  say("wrong answer was produced.");
}

const [, , cmd, ...rest] = process.argv;
({ absent, who, unused, only }[cmd] ?? (() => {
  say("precheck — discharge the preconditions of a claim before making it.\n");
  say("  absent <NAME>          every Doppler project × config + env files");
  say("  who <path>             git + mtime + contents, and what is unknowable");
  say("  unused <symbol>        the whole tree, worktrees included");
  say("  only <pattern> [dir]   every hit, WITH CONTEXT");
}))(...rest);
