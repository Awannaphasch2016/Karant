#!/usr/bin/env node
/**
 * Vercel `ignoreCommand`. Decides whether a push is worth building.
 *
 * INVERTED EXIT CODES, and getting them backwards silently stops all deploys:
 *   exit 0  → SKIP the build   (Vercel reuses the previous deployment)
 *   exit 1  → BUILD
 *
 * Two jobs:
 *
 *   1. Skip documentation-only pushes. `prompt/`, `README.md`, `doc/` and the
 *      like change often and change nothing that ships. A build costs minutes
 *      and produces a byte-identical bundle.
 *
 *   2. Build everything else. When the diff cannot be determined — a first
 *      deploy, a shallow clone, a force push — BUILD. Failing open here is
 *      correct: the cost of an unnecessary build is a minute, the cost of a
 *      skipped one is a deploy that silently never happened.
 *
 * Vercel supplies VERCEL_GIT_COMMIT_REF and, on a normal build, a git checkout
 * deep enough for `git diff HEAD^ HEAD`.
 */

import { spawnSync } from "node:child_process";

const SKIP = 0;
const BUILD = 1;

/** Paths that cannot affect the built output. */
const DOCS_ONLY = [
  /^prompt\//,
  /^doc\//,
  /^artifacts\//,
  /^skills\//,
  /^\.claude\//,
  /^README\.md$/,
  /^CLAUDE\.md$/,
  /^AGENT\.md$/,
  /^karant-requirement\.txt$/,
  /^\.github\/ISSUE_TEMPLATE\//,
  /\.md$/,
];

function say(verdict, reason) {
  console.log(`vercel-ignore: ${verdict === SKIP ? "SKIP" : "BUILD"} — ${reason}`);
  process.exit(verdict);
}

/*
  `spawnSync` with an ARGV ARRAY and no shell, and `HEAD~1` rather than `HEAD^`.

  Both matter, and the second one bit. `execSync("… HEAD^ HEAD")` routes through
  cmd.exe on Windows, where `^` is the ESCAPE character: the caret is consumed
  escaping the following space and git receives `HEAD HEAD`, which diffs a commit
  against itself and returns nothing. The script then reported "empty diff" on
  every input and, because an unreadable diff fails open, always said BUILD —
  a skip rule that could never skip. Vercel builds on Linux so this would not
  have failed there, only been untestable here, which is worse.

  `HEAD~1` is identical on linear history and has no meaning to any shell.
*/
const diff = spawnSync("git", ["diff", "--name-only", "HEAD~1", "HEAD"], {
  encoding: "utf8",
});

if (diff.error || diff.status !== 0) {
  say(BUILD, "could not read the diff (shallow clone, first deploy, or force push) — building rather than guessing");
}

const changed = (diff.stdout ?? "")
  .split("\n")
  .map((s) => s.trim())
  .filter(Boolean);

if (changed.length === 0) {
  say(BUILD, "empty diff — building rather than guessing");
}

const meaningful = changed.filter((f) => !DOCS_ONLY.some((re) => re.test(f)));

if (meaningful.length === 0) {
  say(SKIP, `${changed.length} file(s) changed, all documentation`);
}

say(
  BUILD,
  `${meaningful.length} of ${changed.length} changed file(s) affect the build ` +
    `(e.g. ${meaningful.slice(0, 3).join(", ")}${meaningful.length > 3 ? ", …" : ""})`,
);
