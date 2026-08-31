#!/usr/bin/env node
// gap-checkpoint — a Stop hook that asks, at the moment work claims to be
// done, whether anything undecided is being quietly rounded off.
//
// WHY STOP. Gap capture (scripts/gap.mjs, /gap) costs one line, and it still
// only happens when someone remembers. CONTEXT.md's Cadence entry says a
// cadence's SILENCE is a stop by construction: put an unbounded question on a
// tick and the tick either produces a signal or produces nothing, and nothing
// is the resting state. The tick chosen here is the end of a turn — because
// that is when an undecided thing gets rounded off into "done".
//
// THE LOAD-BEARING RULE: SILENCE MUST BE FREE. A checkpoint that speaks on
// every Stop is a nag, and a nag gets disabled — at which point the cadence
// has produced less than no capture at all. So this file stays silent unless
// tracked or untracked files actually changed, and it stays silent a SECOND
// time on the same unchanged set of changes (that is Cadence's `backoff`
// discipline: lengthen the interval after silent ticks rather than emit a
// stream of small costs).
//
// IT NEVER BLOCKS. No `decision: "block"`, no exit 2, no throw that escapes.
// Every internal failure exits 0 with no output. A broken checkpoint must not
// become a broken session — the whole point is a question, and an unanswered
// question is not an error.
//
// Node built-ins only. No dependency, no network, no database.
//
//   KARANT_GAP_CHECKPOINT=0   turns it off entirely.
//
// Install: see scripts/hooks/README.md. It carries the settings.json snippet
// and is NOT applied for you — a person's harness config is theirs to change.

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join } from "node:path";

// Every path below is inside try/catch at the call site; main() itself is
// wrapped. There is exactly one exit, and it is 0.
function main() {
  if (process.env.KARANT_GAP_CHECKPOINT === "0") return;

  const input = readStdin();

  // The harness sets this when a Stop hook already fired and Claude is
  // continuing. Speaking again would double the prompt for one stop.
  if (input && input.stop_hook_active === true) return;

  const cwd = (input && typeof input.cwd === "string" && input.cwd) || process.cwd();
  const root = git(cwd, ["rev-parse", "--show-toplevel"]);
  if (!root) return; // not a git repo — nothing to compare against, so nothing to say

  // --porcelain covers tracked modifications AND untracked files; a new file
  // nobody staged is exactly the kind of work that claims to be done.
  const porcelain = git(root, ["status", "--porcelain", "--untracked-files=all"]);
  if (porcelain === null) return;

  const entries = parsePorcelain(porcelain);
  if (entries.length === 0) return; // ── THE SILENCE RULE. Nothing changed, nothing said.

  // Backoff: the same set of changes, unchanged since the last time we asked,
  // gets asked about once. Ask again only when the work has actually moved on.
  const sig = signature(root, entries);
  const statePath = join(root, ".git", "karant-gap-checkpoint.json");
  if (readState(statePath) === sig) return;
  writeState(statePath, sig);

  process.stdout.write(JSON.stringify({ systemMessage: message(entries) }) + "\n");
}

function readStdin() {
  try {
    const raw = readFileSync(0, "utf8");
    return raw.trim() ? JSON.parse(raw) : null;
  } catch {
    return null; // no stdin, or not JSON — the hook still works without it
  }
}

function git(cwd, args) {
  try {
    return execFileSync("git", ["-C", cwd, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 5000,
      // Trailing newlines only. A blanket .trim() eats the LEADING space of
      // porcelain's two-character status column (" M a.txt"), and every path
      // then loses its first character. Measured 2026-08-31, in this file.
    }).replace(/\n+$/, "");
  } catch {
    return null;
  }
}

// `XY path`, with `XY orig -> path` for renames and quoted paths when a name
// carries a character git escapes. We want the path a person would recognise,
// so a rename reports its destination.
function parsePorcelain(text) {
  return text
    .split("\n")
    .filter((l) => l.length > 0)
    .map((l) => {
      const code = l.slice(0, 2);
      let path = l.slice(3);
      const arrow = path.indexOf(" -> ");
      if (arrow !== -1) path = path.slice(arrow + 4);
      return { code, path: path.replace(/^"|"$/g, "") };
    });
}

// The signature is the changed set PLUS how much each file changed, so
// "same files, more work" still asks. HEAD is in it because a commit is a
// different moment even when the working tree looks identical.
function signature(root, entries) {
  const head = git(root, ["rev-parse", "HEAD"]) || "no-head";
  const stat = git(root, ["diff", "--stat", "HEAD"]) || "";
  const set = entries.map((e) => `${e.code} ${e.path}`).sort().join("\n");
  return createHash("sha256").update(`${head}\n${set}\n${stat}`).digest("hex");
}

function readState(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8")).signature ?? null;
  } catch {
    return null;
  }
}

// .git/ is not a tracked location, so writing here cannot change what
// `git status` reports. A failure to persist means the next stop asks again —
// annoying, never broken, so it is swallowed.
function writeState(path, signature) {
  try {
    writeFileSync(path, JSON.stringify({ signature, at: new Date().toISOString() }) + "\n");
  } catch {
    /* ignore */
  }
}

// Naming the paths is the point. A generic "did you miss anything?" is
// answered "no" without thinking; "src/lib/answer/cite.ts changed" is a
// question about something.
function message(entries) {
  const SHOW = 5;
  const shown = entries.slice(0, SHOW).map((e) => `  ${e.code.trim().padEnd(2)} ${e.path}`);
  const rest = entries.length - shown.length;
  const more = rest > 0 ? `\n  … and ${rest} more file${rest === 1 ? "" : "s"}` : "";

  return [
    "[gap-checkpoint] Work is being called done. Changed here:",
    shown.join("\n") + more,
    "",
    "Is anything undecided being rounded off — a choice made because it had to",
    "be made, a question closed without an answer, something that should exist",
    "and does not? Capture it before it evaporates:",
    "",
    '  npm run gap -- judged "<what is missing>"',
    '  npm run gap -- derived "<structural finding>" --source <file:line>',
    "",
    "Nothing to capture is a complete answer. Silence off (this session):",
    "KARANT_GAP_CHECKPOINT=0",
  ].join("\n");
}

try {
  main();
} catch {
  /* a broken checkpoint must not become a broken session */
}
process.exit(0);
