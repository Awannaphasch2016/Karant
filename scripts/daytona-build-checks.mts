/**
 * THE LOCAL TEST FOR THE DAYTONA VENUE — `docs/spec/DAYTONA-RUNNER.md`.
 *
 * =============================================================================
 * WHAT THIS PROVES, AND WHAT IT DOES NOT
 * =============================================================================
 *
 * It proves the venue returns a `BuildOutcome` a caller can act on, in each of
 * the four states that matter, and — with a credential — that a real build
 * completes inside a container whose egress is denied by default.
 *
 * It does NOT prove the venue is wired into the product. Nothing calls
 * `buildInDaytona`; `v2-run.ts` still calls `buildLocally`, and it must
 * until the `0053` sub-processor gate exists.
 *
 * =============================================================================
 * IT COSTS MONEY, SO IT ASKS FIRST
 * =============================================================================
 *
 * The pure checks run everywhere and need nothing. The LIVE check starts a real
 * sandbox and is gated behind `KARANT_DAYTONA_LIVE=1`, in the same spirit as
 * `rls-test`'s interlocks: spending somebody's money should be a decision, not
 * an ambient consequence of running a suite.
 *
 *   npm run daytona-build-checks                 # pure only
 *   KARANT_DAYTONA_LIVE=1 npm run daytona-build-checks   # + one real build
 *
 * A SKIP IS NOT A PASS. The summary says so, which is the whole reason
 * `scripts/lib/summary.mjs` counts them separately.
 */

import { buildInDaytona, daytonaAvailability, INSTALL_ALLOWLIST } from "../src/lib/factory/daytona-build.ts";
import { JOB_SHAPE, type BuildOutcome } from "../src/lib/factory/build-outcome.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0, failed = 0, skipped = 0;

function check(name: string, ok: boolean, detail = "") {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? "  —  " + detail : ""}`); }
  else { failed++; console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? "  —  " + detail : ""}`); }
}
function skip(name: string, why: string) {
  skipped++; console.log(`  \x1b[33mSKIP\x1b[0m  ${name}  —  ${why}`);
}

/* Every field a caller reads, present and of the right kind. A shape that is
   "close enough" is what lets a wrong banner onto an archive. */
function isOutcome(o: BuildOutcome): boolean {
  return ["ok", "failed", "skipped"].includes(o.state)
    && ["install", "lint", "build", "none"].includes(o.phase)
    && (o.exitCode === null || typeof o.exitCode === "number")
    && typeof o.log === "string"
    && (o.reason === null || typeof o.reason === "string");
}

console.log("\nthe venue's refusals — these must be REPORTED, never silent\n");

{
  /* No manifest: `local-build.ts` skips, and so must this, with the SAME
     reasoning. Two venues that disagree about what is buildable would make the
     choice of venue change the verdict. */
  const key = process.env.DAYTONA_API_KEY;
  process.env.DAYTONA_API_KEY = "probe-not-used-in-this-check";
  const o = await buildInDaytona([{ path: "README.md", content: "# nothing to build" }]);
  if (key === undefined) delete process.env.DAYTONA_API_KEY; else process.env.DAYTONA_API_KEY = key;

  check("no package.json is SKIPPED, not failed", o.state === "skipped" && o.phase === "none", o.reason ?? "");
  check("and the refusal carries a reason a person can act on",
    typeof o.reason === "string" && o.reason.length > 20);
  check("the outcome shape matches BuildOutcome", isOutcome(o));
}

{
  const key = process.env.DAYTONA_API_KEY;
  delete process.env.DAYTONA_API_KEY;
  const a = daytonaAvailability();
  const o = await buildInDaytona([{ path: "package.json", content: "{}" }]);
  if (key !== undefined) process.env.DAYTONA_API_KEY = key;

  check("no credential is unavailable, and says so", a.available === false);
  check("a build with no credential is SKIPPED, never failed",
    o.state === "skipped" && o.exitCode === null,
    "a build that did not happen must not look like one that found nothing");
  check("it does not claim a build was attempted", o.log === "");
}

console.log("\nthe contract with local-build — the reason a venue can be swapped\n");

check("the job shape is the one 2026-08-20 decided",
  JOB_SHAPE.join(" · ") === "install · lint · build");
check("the allowlist is a SEED and says so in the module",
  INSTALL_ALLOWLIST.includes("registry.npmjs.org"),
  "derive it from a real repo before shipping — §5, Phase 0 row 3");

console.log("\nthe live build — real container, real money\n");

if (process.env.KARANT_DAYTONA_LIVE !== "1") {
  skip("a real build in a real sandbox",
    "set KARANT_DAYTONA_LIVE=1 to start one. It costs money, so it is a decision");
} else if (!process.env.DAYTONA_API_KEY) {
  skip("a real build in a real sandbox", "DAYTONA_API_KEY is not in the environment");
} else {
  /* A REAL Next-shaped project, not `is-odd`. §5's blocked row is "install a
     real generated repository", and the failure being hunted — a CDN host
     missing from the allowlist — only appears when a dependency tree is
     fetched. */
  const started = Date.now();
  const o = await buildInDaytona([
    {
      path: "package.json",
      content: JSON.stringify({
        name: "karant-venue-probe", private: true, version: "0.0.0",
        scripts: { build: "node build.mjs" },
        dependencies: { "is-odd": "^3.0.1" },
      }, null, 2),
    },
    { path: "build.mjs", content: "import isOdd from 'is-odd';\nif (!isOdd(3)) { process.exit(1); }\nconsole.log('built');\n" },
  ]);
  const ms = Date.now() - started;

  console.log(o.log.split("\n").map((l) => "      " + l).join("\n"));
  check("a real build completes in a deny-by-default container",
    o.state === "ok" && o.exitCode === 0, `${ms} ms`);
  check("the log carries the line v2-repo.ts reads to choose the banner",
    /\[karant\] build exited \d+/.test(o.log),
    "an archive whose banner disagrees with its build.log is the failure this prevents");
  check("the log names the egress policy that was in force",
    o.log.includes("egress allows"),
    "§7 — a result must name the conditions it was produced under");
  check("the outcome shape matches BuildOutcome", isOutcome(o));
}

console.log("");
summary({ name: "daytona-build-checks", passed, failed, skipped });
process.exit(failed > 0 ? 1 : 0);
