/**
 * THE "DO NOT REBUILD THESE" LIST MUST NAME FILES THAT ARE THERE.
 *
 * -----------------------------------------------------------------------------
 * WHY
 * -----------------------------------------------------------------------------
 *
 * `commands.mjs` already makes the argument for the command list, and it is the
 * same argument: a list that names something deleted is worse than one that
 * omits it, because a reader who checks one entry and finds nothing stops
 * checking the others.
 *
 * It happened. `src/lib/factory/v1-run.ts` was listed from the one-door refactor
 * (`00473b3`) until the 2026-09-12 path audit, and `2bfd2ac` had deleted it
 * along with the rest of Factory V1 — the SAME commit that deleted
 * `/factory/[orgSlug]/runs/[runId]` and left `runHref` pointing at it. One
 * deletion, two rotted references, neither noticed for weeks, because nothing
 * compared either list against the disk.
 *
 * -----------------------------------------------------------------------------
 * WHAT IT CHECKS, AND WHAT IT DELIBERATELY DOES NOT
 * -----------------------------------------------------------------------------
 *
 * Existence, and nothing else. A path in that block resolves to a file, to a
 * directory, or — for the migration shorthand, which names `0005_typed_tables`
 * rather than the full filename — to a file in that directory beginning with it.
 *
 * It CANNOT check that a description is still true. `src/app/(app)/factory/` is
 * listed as "the factory floor", the directory is still there because the chain
 * and V2 pages live under it, and the floor page itself went with `2bfd2ac`. A
 * pass here is "the path exists", never "the sentence beside it is accurate".
 */

import { existsSync, readdirSync, statSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { ROOT } from "../lib/files.mjs";
import { report } from "../lib/report.mjs";
import { readFileSync } from "node:fs";

const HEADING = "## Do not rebuild these";

/** Roots a token must start with to be read as a path rather than as prose. */
const ROOTS = ["src/", "supabase/", "scripts/", "mcp/", "docs/", "tools/", "public/"];

/** A path, a directory, or the migration shorthand — a filename PREFIX. */
function resolves(rel) {
  const full = join(ROOT, rel);
  if (existsSync(full)) return true;
  /* `supabase/migrations/0005_typed_tables` names 0005_typed_tables.sql. Only
     ever a prefix within its own directory — never a glob across the tree. */
  const dir = join(ROOT, dirname(rel));
  if (!existsSync(dir) || !statSync(dir).isDirectory()) return false;
  const stem = basename(rel);
  return readdirSync(dir).some((f) => f.startsWith(stem));
}

export function checkFileManifest() {
  let md;
  try {
    md = readFileSync(join(ROOT, "CLAUDE.md"), "utf8");
  } catch (e) {
    report("manifest-paths-are-real", "SKIP", `Could not read CLAUDE.md: ${e.message}`);
    return;
  }

  const start = md.indexOf(HEADING);
  if (start === -1) {
    report("manifest-paths-are-real", "SKIP",
      `CLAUDE.md has no "${HEADING}" heading — nothing to compare against the disk.`);
    return;
  }
  /* The fenced block that follows the heading, and only that block. Prose below
     it names paths too, often as examples, and those are not a manifest. */
  const open = md.indexOf("```", start);
  const close = md.indexOf("```", open + 3);
  if (open === -1 || close === -1) {
    report("manifest-paths-are-real", "SKIP",
      "No fenced block under the heading — the list's shape changed; update this rule.");
    return;
  }

  const missing = [];
  const checked = new Set();
  for (const line of md.slice(open + 3, close).split("\n")) {
    const head = line.match(/^(\S+)/)?.[1];
    if (!head || !ROOTS.some((r) => head.startsWith(r))) continue;

    /*
      ` · ` JOINS SIBLINGS, and they come in two shapes. A sibling carrying its
      own `/` is a full path (`src/lib/projects/ · src/lib/runs/stop.ts`); one
      without is a bare filename beside the first (`en.json · th.json`), which
      resolves against the first token's directory.
    */
    const [, rest = ""] = line.split(/\s{2,}/, 1).length ? [null, line] : [];
    const tokens = [head];
    for (const m of rest.matchAll(/·\s*(\S+)/g)) {
      const sib = m[1];
      /*
        A `·` ALSO SEPARATES PROSE — `config.ts   rows · stations · gates.` — so
        a sibling has to look like a filename rather than like a word. The first
        version of this rule accepted anything containing a dot and reported
        `gates.` missing, which is a false positive, which is how a rule gets
        switched off. It must carry a real extension, or a `/`.
      */
      if (!/^[\w.@[\]()-]+(\/[\w.@[\]()-]+)*\/?$/.test(sib)) continue;
      if (!sib.includes("/") && !/\.[A-Za-z0-9]+$/.test(sib)) continue;
      tokens.push(sib.includes("/") ? sib : join(dirname(head), sib).split("\\").join("/"));
    }

    for (const tok of tokens) {
      const rel = tok.replace(/\/$/, "");
      if (checked.has(rel)) continue;
      checked.add(rel);
      if (!resolves(rel)) missing.push(`${rel}   (named in CLAUDE.md)`);
    }
  }

  report("manifest-paths-are-real", missing.length ? "FAIL" : "PASS",
    missing.length
      ? `${missing.length} path(s) in "Do not rebuild these" are not on disk. A reader who ` +
        `checks one entry and finds nothing stops checking the rest.`
      : `All ${checked.size} paths named in "Do not rebuild these" resolve on disk. ` +
        `Existence only — never that the description beside one is still true.`,
    missing);
}
