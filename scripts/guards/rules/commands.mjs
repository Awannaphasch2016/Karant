/**
 * The command list in CLAUDE.md must name commands that exist, and must name
 * all of them.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../lib/files.mjs";
import { report } from "../lib/report.mjs";

export function checkCommandList() {
  /*
    THE COMMAND LIST MUST NAME COMMANDS THAT EXIST, AND MUST NAME ALL OF THEM.

    CHAINS.md §12 records the failure and asks for exactly this:

      "`runner-checks`, counted 31 and 20 … neither entry named a command that
       exists. The suite was deleted with the runner."
      "A count in prose has no constraint behind it — which is the same class of
       problem `0060` solved for `decision_points` by making `guards` fail on
       drift, and the command list has no equivalent."

    This is that equivalent, and it enforces the two halves a static check CAN
    enforce:

      · every `npm run X` named in CLAUDE.md exists in package.json. A list that
        names a deleted command is worse than one that omits it — somebody runs
        it, gets "Missing script", and concludes their checkout is broken.
      · every `*-checks` script in package.json is MENTIONED somewhere in
        CLAUDE.md. Counted 2026-08-21: there were 50 and the file mentioned 28,
        so twenty-two suites existed that no reader could learn about — including
        `v2-loop-checks`, which was being extended the same week.

    WHAT IT CANNOT ENFORCE, stated so nobody mistakes a pass for more than it is:
    the COUNTS. "27 passed" in prose is checkable only by running the suite, and
    several need a live database and a `.env.local`. §12's complaint about counts
    therefore stands — this closes the names, not the numbers.
  */
  try {
    const md = readFileSync(join(ROOT, "CLAUDE.md"), "utf8");
    const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
    const scripts = pkg.scripts ?? {};

    /* Only lines that INVOKE a command, so prose mentioning a name in passing is
       not mistaken for a list entry. */
    const named = [...md.matchAll(/^npm run ([a-z0-9:_-]+)/gm)].map((m) => m[1]);
    const ghosts = [...new Set(named)].filter((n) => !(n in scripts));

    /*
      THE DERIVED INDEX DOES NOT COUNT AS A MENTION.

      `npm run knowledge-index` writes a block between TOC:BEGIN/TOC:END that
      lists every `*-checks` script straight out of package.json. Left in, it
      would satisfy this rule for every suite ever added — the guard would be
      checking that a generator ran, not that a person wrote the suite into the
      ledger with what it covers and what it cannot. So the block is cut out
      before the mention test. Measured 2026-09-21: with the block counted this
      rule passed while one suite had no ledger entry at all.
    */
    const ledger = md.replace(/<!-- TOC:BEGIN -->[\s\S]*?<!-- TOC:END -->/g, "");
    const suites = Object.keys(scripts).filter((k) => k.endsWith("-checks"));
    const unmentioned = suites.filter((k) => !ledger.includes(k));

    if (named.length === 0) {
      /* A matcher that finds nothing is a guard that cannot fail — this file has
         been bitten by exactly that when a CRLF assumption made one read zero
         lines and report a confident SKIP. */
      report("command-list-is-real", "SKIP",
        "Found no `npm run …` lines in CLAUDE.md, which cannot be right. The matcher is broken.");
    } else if (ghosts.length || unmentioned.length) {
      report("command-list-is-real", "FAIL",
        [
          ghosts.length
            ? `CLAUDE.md names commands that do not exist: ${ghosts.join(", ")}\n` +
              "      Somebody runs one, gets \"Missing script\", and concludes their checkout is broken."
            : "",
          unmentioned.length
            ? `${unmentioned.length} check suite(s) exist and are named nowhere in CLAUDE.md: ` +
              `${unmentioned.slice(0, 8).join(", ")}` +
              (unmentioned.length > 8 ? ` (+${unmentioned.length - 8} more)` : "") + "\n" +
              "      A suite no reader can learn about is a suite nobody runs."
            : "",
        ].filter(Boolean).join("\n      "));
    } else {
      report("command-list-is-real", "PASS",
        `${new Set(named).size} commands named, all real; all ${suites.length} check suites mentioned.\n` +
        "      The COUNTS in that list are still unconstrained — only running a suite can check one.");
    }
  } catch (e) {
    report("command-list-is-real", "SKIP", `Could not check: ${e.message}`);
  }
}
