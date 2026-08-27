/**
 * Which runs did Karant actually build? — and therefore which banner is true.
 *
 * `CLAUDE.md`: *"EXCEPT where Karant executed something, and then that banner is
 * a lie."* `local-build.ts` runs `npm install` and `npm run build` in Karant's
 * own process, so on such a run `AI_DRAFT_BANNER`'s *"It cannot execute code"*
 * is simply untrue.
 *
 * `v2-repo.ts` already gets this right for the ARCHIVE, choosing per run from
 * `build.log`. Every SCREEN got it wrong, and this is what they were missing.
 *
 * -----------------------------------------------------------------------------
 * THE BANNER DESCRIBES THE RUN, NOT THE MACHINE SHOWING IT
 * -----------------------------------------------------------------------------
 *
 * This is the distinction the screens collapsed. `local-build.ts` refuses on
 * Vercel outright, so in the DEPLOYED product Karant genuinely cannot execute
 * code and the blanket sentence is true *of the product, right now*.
 *
 * But a run built on somebody's laptop is still that run a week later, viewed in
 * production. The fact is a property of the run and it outlives the environment
 * that produced it — so a page that reasons from `process.env.VERCEL` would put
 * "It cannot execute code" under the record of a build that happened. What is
 * being described is the run in front of the reader.
 *
 * -----------------------------------------------------------------------------
 * THE ARTIFACT ROW, NOT AN EVENT — AND NOT THE LOG'S CONTENTS EITHER
 * -----------------------------------------------------------------------------
 *
 * `CLAUDE.md` requires the choice be *"read out of `build.log`, not from an
 * event, so a run packed before any of this still describes itself correctly."*
 * A `workflow_artifacts` row with `filename = 'build.log'` IS that artifact's
 * existence, recorded when it was stored; it is not an inference from something
 * a station said about itself. `build-actions.ts` asks the same question the
 * same way.
 *
 * The CONTENTS are deliberately not read, and that is not laziness:
 * `AI_DRAFT_BANNER_BUILT` claims NO OUTCOME. It says a build was run and points
 * at the log, *"which is true whether that build passed or failed"* — so
 * existence is exactly the fact needed, and fetching the body from R2 for every
 * card on a list would buy nothing but latency.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";


/* `bannerForRun` deliberately does NOT live here — see its note in
   draft-banner.ts. This module is the QUERY; that one is the DECISION, and only
   the decision is testable without a database. Re-exported so a caller needs
   one import rather than two. */
export { bannerForRun } from "@/lib/ai/draft-banner";

/**
 * Of these runs, which have a `build.log` stored against them.
 *
 * ONE query for a whole page. A list rendering a card per run must not issue a
 * query per card — the factory floor gets slower exactly as somebody starts
 * relying on it, which is the same reason `/chains` batches its event lookup.
 *
 * RLS scopes this: `workflow_artifacts` is reachable only for runs the caller
 * can already see, so a run id the reader has no business knowing about simply
 * comes back absent.
 *
 * FAILS TOWARDS THE CAUTIOUS BANNER. If the query errors, every run comes back
 * "not built" and the screen says *"It cannot execute code"* — which is the
 * WRONG direction, and is chosen deliberately over the alternative: claiming a
 * build happened because a lookup failed would invent an execution that never
 * occurred. Neither is good; only one of them fabricates.
 */
export async function builtRunIds(
  supabase: SupabaseClient<Database>,
  runIds: readonly string[],
): Promise<Set<string>> {
  const ids = [...new Set(runIds.filter(Boolean))];
  if (ids.length === 0) return new Set();

  const { data, error } = await supabase
    .from("workflow_artifacts")
    .select("run_id")
    .in("run_id", ids)
    .eq("filename", "build.log");

  if (error) {
    /* Reported rather than swallowed. A silent catch here degrades every banner
       on the page to the claim that is false on a built run, and nothing would
       say why. */
    console.error("built-runs: could not read build artifacts", error.message);
    return new Set();
  }

  return new Set((data ?? []).map((r) => r.run_id as string));
}

/** The single-run case, spelled out so a caller does not build a one-element array. */
export async function runBuilt(
  supabase: SupabaseClient<Database>,
  runId: string,
): Promise<boolean> {
  return (await builtRunIds(supabase, [runId])).has(runId);
}
