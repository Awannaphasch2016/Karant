/**
 * File collection — the one walk of the repository every rule reads from.
 *
 * Extracted verbatim from scripts/guards.mjs. Nothing here decides anything;
 * it answers "which files exist" and "is this file in this rule's scope".
 */

import { readdirSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = join(fileURLToPath(new URL("../../..", import.meta.url)), ".");

export const IGNORED_DIRS = new Set([
  "node_modules", ".next", ".git", ".vercel", "dist", "build", "coverage", ".turbo",
  // The bench directories are gitignored working material, not repo content: a
  // corpus, its outputs, and the Python venvs the extractors run in. Every rule
  // reads a candidate with readFileSync(f, "utf8"), and venv-unstructured
  // carries a 517 MB CUDA object (libcublasLt.so.13) — past V8's maximum string
  // length, so guards did not fail a check, it CRASHED with ERR_STRING_TOO_LONG
  // before reaching the end of its own rule list. They also accounted for
  // 102,997 of the 103,716 files walked, so excluding them is the difference
  // between scanning the repository and scanning a machine.
  // (First added in 5392160; LOST in merge 8f33fa8, which resolved this file to
  // the pre-fix side — re-applied 2026-08-19. A merge can revert a fix without
  // a conflict marker in sight; the hang it brought back is how this was found.)
  "bench-corpus", "bench-tools", "bench-out",
]);

/** @returns {string[]} repo-relative paths, POSIX-separated */
export function walk(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (e.name.startsWith(".") && e.name !== ".github" && !e.name.startsWith(".env")) continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      if (IGNORED_DIRS.has(e.name)) continue;
      walk(full, out);
    } else if (e.isFile()) {
      out.push(relative(ROOT, full).split(sep).join("/"));
    }
  }
  return out;
}

export const ALL_FILES = walk(ROOT);

/**
 * Files no rule may scan.
 *
 * The suite names every banned construct in order to ban it, so it fails all of
 * its own greps. That was one file — `scripts/guards.mjs` — until the suite was
 * split; the patterns now live under `scripts/guards/`, and the exemption
 * follows them there. It is the same exemption for the same reason, widened
 * from an exact path to the directory that replaced it.
 *
 * Vendored bundles are third-party bytes nobody here writes — flagging them
 * trains people to ignore the whole report, which is the only way a guard truly
 * fails.
 */
export const isSuiteFile = (p) => p === "scripts/guards.mjs" || p.startsWith("scripts/guards/");
export const isVendored = (p) => /\.min\.(js|mjs|css)$/.test(p) || p.includes("/vendor/");

export function inScope(path, scope, exclude = []) {
  if (isSuiteFile(path) || isVendored(path)) return false;
  if (exclude.some((s) => (s.endsWith("/") ? path.startsWith(s) : path === s))) return false;
  return scope.some((s) =>
    s.endsWith("/") ? path.startsWith(s) : path === s || path.endsWith(s),
  );
}
