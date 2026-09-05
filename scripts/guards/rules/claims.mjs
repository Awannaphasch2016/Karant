/**
 * CLAUDE.md's "Never claim completion", enforced two ways: the banner text is
 * pinned character for character, and the phrasings it exists to prevent are
 * banned from anything a person or a generated document can see.
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ALL_FILES, inScope } from "../lib/files.mjs";
import { report } from "../lib/report.mjs";
import { grepRule } from "../lib/grep.mjs";

/*
  ---------------------------------------------------------------------------
  THE AI-DRAFT BANNER IS ONE STRING, NOT TWO
  ---------------------------------------------------------------------------

  S6: "Every completed run card and every generated `.md` carries the AI-draft
  header — the same English string as CLAUDE.md, VERBATIM."

  That box records the dashboard once carrying a Thai paraphrase, and says the
  two texts "are now one". They were not: the dashboard had the right words
  joined by an em dash where CLAUDE.md uses a line break, and nothing compared
  them. A banner that drifts is worse than no banner — it is a promise about
  what the software did NOT do, and once two versions exist nobody can say which
  one a client was shown.

  This compares the constant in `src/lib/ai/draft-banner.ts` against the fenced
  block in CLAUDE.md, character for character. Editing either alone turns it red.
*/
function checkDraftBanner() {
  const id = "ai-draft-banner-verbatim";
  const why =
    "The AI-draft banner must be one string. CLAUDE.md is the authority; src/lib/ai/draft-banner.ts must match it exactly.";

  /*
    TWO BLOCKS NOW, AND BOTH ARE PINNED.

    A single fenced block was enough until `local-build.ts` made Karant execute
    something: on a run that built, "not run" is ambiguous and "It cannot
    execute code" is false. This guard could not see that — it compares CLAUDE.md
    against the constant, and the two still agreed while both were wrong. So the
    second banner is now checked the same way, and a THIRD block or a missing one
    is a failure rather than something the first match quietly skips.
  */
  const claude = readFileSync("CLAUDE.md", "utf8");
  const blocks = [...claude.matchAll(/```\r?\n(⚠ AI draft[\s\S]*?)\r?\n```/g)]
    .map((x) => x[1].replace(/\r/g, "").trim());
  if (blocks.length !== 3) {
    return report(id, "FAIL",
      `${why}\n      CLAUDE.md holds ${blocks.length} fenced AI-draft block(s); expected 3 ` +
      "(the draft banner, the one for a run Karant built, then the one for a page listing many runs).");
  }

  const bannerPath = "src/lib/ai/draft-banner.ts";
  if (!existsSync(bannerPath)) {
    return report(id, "FAIL", `${why}\n      ${bannerPath} does not exist.`);
  }
  const src = readFileSync(bannerPath, "utf8");

  /* Rebuild each constant from its literal parts rather than importing it — a
     guard that imports the thing it checks inherits whatever that module does.
     `(?![_A-Z])` so `AI_DRAFT_BANNER` does not match `AI_DRAFT_BANNER_BUILT`. */
  const literalOf = (name) => {
    const lit = src.match(new RegExp(`${name}(?![_A-Z])\\s*=\\s*([\\s\\S]*?);`));
    if (!lit) return null;
    return [...lit[1].matchAll(/"([^"]*)"/g)]
      .map((x) => x[1].split(String.fromCharCode(92) + "n").join(String.fromCharCode(10)))
      .join("")
      .trim();
  };

  /* ORDER IS THE CONTRACT — the blocks are matched positionally against
     CLAUDE.md. Moving one in the document without moving it here compares the
     wrong pair, which fails loudly rather than silently; that is what makes
     positional acceptable at three. */
  const wanted = [
    ["AI_DRAFT_BANNER", blocks[0]],
    ["AI_DRAFT_BANNER_BUILT", blocks[1]],
    ["AI_DRAFT_BANNER_MANY", blocks[2]],
  ];
  for (const [name, spec] of wanted) {
    const actual = literalOf(name);
    if (actual === null) {
      return report(id, "FAIL", `${why}\n      Could not find the ${name} literal.`);
    }
    if (actual !== spec) {
      return report(id, "FAIL",
        `${why}\n      ${name}\n      CLAUDE.md: ${JSON.stringify(spec)}\n      constant : ${JSON.stringify(actual)}`);
    }
  }

  /* And each has to be USED — a constant nobody renders is not a banner. */
  const users = ALL_FILES.filter(
    (f) => !f.endsWith("draft-banner.ts") && readFileSync(f, "utf8").includes("AI_DRAFT_BANNER"),
  );
  if (!users.length) {
    return report(id, "FAIL", `${why}\n      Nothing imports AI_DRAFT_BANNER, so no banner is rendered.`);
  }
  const builtUsers = ALL_FILES.filter(
    (f) => !f.endsWith("draft-banner.ts") && readFileSync(f, "utf8").includes("AI_DRAFT_BANNER_BUILT"),
  );
  if (!builtUsers.length) {
    return report(id, "FAIL",
      `${why}\n      Nothing imports AI_DRAFT_BANNER_BUILT, so a run that BUILT still ships the ` +
      "banner saying Karant cannot execute code.");
  }
  const manyUsers = ALL_FILES.filter(
    (f) => !f.endsWith("draft-banner.ts") && readFileSync(f, "utf8").includes("AI_DRAFT_BANNER_MANY"),
  );
  if (!manyUsers.length) {
    return report(id, "FAIL",
      `${why}\n      Nothing imports AI_DRAFT_BANNER_MANY, so a page listing many runs is either ` +
      "carrying a per-run banner that is wrong about most of the rows, or carrying none at all.");
  }

  /*
    Nothing in the RUNNING CODE may retype the wording instead of importing it.

    Scoped to `src/` and `mcp/`, not everything. A first version scanned every
    file and failed on PHASE-1.md, README.md and this guard itself — all of
    which quote the banner on purpose, because documentation about a string has
    to contain the string. What must not happen is a second RENDERED copy.
  */
  const retyped = ALL_FILES.filter(
    (f) =>
      !f.endsWith("draft-banner.ts") &&
      (inScope(f, ["src/"]) || inScope(f, ["mcp/"])) &&
      /⚠ AI draft/.test(readFileSync(f, "utf8")),
  );
  if (retyped.length) {
    return report(id, "FAIL",
      `${why}\n      The wording is retyped instead of imported.`, retyped);
  }

  report(id, "PASS",
    `${why}\n      All three blocks match CLAUDE.md verbatim; rendered by ${users.length} file(s) — ` +
    `${builtUsers.length} can emit the built form, ${manyUsers.length} the many-run form.`);
}

function checkNoOverclaim() {
  /*
    ---------------------------------------------------------------------------
    NOTHING CLAIMS IT BUILT, TESTED OR SHIPPED ANYTHING
    ---------------------------------------------------------------------------

    S6: "No generated artifact or UI string claims a build, a test run, or
    production readiness."

    CLAUDE.md gives the reason in full: the deployed product has no execution
    environment. Vercel has no filesystem and no subprocess, so the running agent
    cannot clone, install, build or test. A sentence claiming otherwise is not
    optimistic, it is false — and it is false in the direction a client acts on.

    Scoped to text a USER or a generated document can see. The words are perfectly
    legitimate in a test suite that really does run, which is why `scripts/` is
    not in scope.
  */
  grepRule({
    id: "no-overclaim",
    why:
      "The deployed product cannot build, test or deploy anything (CLAUDE.md). A UI string or generated artifact claiming it did is false in the direction a client acts on.",
    scope: ["src/", "mcp/"],
    pattern:
      /\b(all tests? (?:pass|passed|passing)|tests? (?:pass|passed) (?:successfully|cleanly)|build (?:succeeded|successful|passed)|successfully built|ready for production|production[- ]ready|fully tested|verified working|deployed successfully|it builds|builds (?:fine|cleanly|without errors)|compiles (?:fine|cleanly|successfully)|runs correctly|tests? are green|the build is green)\b/i,
  });
}

export function checkCompletionClaims() {
  checkDraftBanner();
  checkNoOverclaim();
}
