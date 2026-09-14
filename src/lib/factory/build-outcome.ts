/**
 * WHAT A BUILD RETURNS, AND WHICH COMMANDS A BUILD IS — the venue-neutral half.
 *
 * =============================================================================
 * WHY THIS IS ITS OWN FILE
 * =============================================================================
 *
 * `local-build.ts` opens with `import "server-only"`, which is correct — it
 * spawns processes and must never reach a browser bundle. But it makes the file
 * unimportable from anything that is not Next, so the CONTRACT could not be
 * read by a check script, and a second venue could not share it without
 * dragging the process-spawning with it.
 *
 * That is the pattern `CLAUDE.md` already records for a different file:
 * "shared constants go in a plain module — `TTL_DAYS` lives in
 * `src/lib/mcp/ttl.ts`, not in `mcp/actions.ts`". And the reason `key.ts` is
 * praised for being "NOT in r2/sign.ts, so it is testable".
 *
 * `local-build.ts` re-exports both of these, so **every existing import keeps
 * working** and nothing had to be chased across the codebase.
 *
 * =============================================================================
 * THE SHAPE IS LOAD-BEARING, NOT DECORATIVE
 * =============================================================================
 *
 * `v2-repo.ts` reads `build.log` to decide which AI-draft banner an archive
 * carries, looking for `[karant] build exited N`. Two venues returning
 * different shapes would make the CHOICE OF VENUE change what the archive
 * claims about itself — which is the failure `CLAUDE.md` names as "a banner
 * does not have to drift to become false; the product can move underneath it".
 *
 * So a venue is swappable exactly as far as it honours this type.
 */

/**
 * The commands a build runs, decided 2026-08-20 — `RUNNER.md` §12.
 *
 * `typecheck` is subsumed by `build`, and `test` is DEFERRED because running a
 * model's tests against that model's code is close to circular. It is written
 * into the head of `build.log` so a result read later says which steps were
 * ATTEMPTED, rather than leaving a reader to infer it from which ones appear.
 */
export const JOB_SHAPE = ["install", "lint", "build"] as const;

export type BuildOutcome = {
  /** `ok` · `failed` · `skipped` — never a bare boolean, because there are three. */
  state: "ok" | "failed" | "skipped";
  /** Which phase decided it: install, lint, build, or none. */
  phase: "install" | "lint" | "build" | "none";
  exitCode: number | null;
  log: string;
  /** Why nothing ran, when `state` is `skipped`. Always set in that case. */
  reason: string | null;
};
