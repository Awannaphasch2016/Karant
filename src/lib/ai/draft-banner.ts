/**
 * The one sentence this product must never be caught contradicting.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS A CONSTANT AND NOT A STRING IN A COMPONENT
 * ---------------------------------------------------------------------------
 *
 * `CLAUDE.md` fixes the wording and S6 fixes the requirement:
 *
 *     "Every completed run card and every generated `.md` carries the AI-draft
 *      header — the same English string as `CLAUDE.md`, VERBATIM. The agents
 *      dashboard used to carry a Thai paraphrase, so the banner on screen and
 *      the banner in the spec were two different texts; they are now one."
 *
 * They were still two. The dashboard carried the right WORDS joined by an em
 * dash where the spec uses a line break, so a check comparing the rendered
 * string against the spec would have failed — and there was no check.
 *
 * A banner that drifts is worse than no banner: it is a promise about what the
 * software did NOT do, and the moment two versions exist, nobody can say which
 * one a client was shown.
 *
 * `npm run guards` compares this constant against the fenced block in
 * `CLAUDE.md` character for character. Editing either alone turns it red.
 */

/**
 * Verbatim from `CLAUDE.md`. Two lines, joined by a newline — not an em dash,
 * not a space.
 */
export const AI_DRAFT_BANNER =
  "⚠ AI draft · not run · not tested · not reviewed\n" +
  "Karant reads documents and proposes approaches. It cannot execute code.";

/** The same text as lines, for a renderer that needs to lay them out. */
export const AI_DRAFT_BANNER_LINES = AI_DRAFT_BANNER.split("\n");

/**
 * =============================================================================
 * THE SECOND BANNER, FOR A RUN WHERE KARANT ACTUALLY EXECUTED SOMETHING
 * =============================================================================
 *
 * The banner above did not drift. **The product changed underneath it.**
 *
 * `local-build.ts` runs `npm install` and `npm run build` in Karant's own
 * process, so on any run where that happened, `AI_DRAFT_BANNER` is false twice
 * over — "not run" is at best ambiguous, and "It cannot execute code" is simply
 * untrue. Measured on run `14cf1399`, 2026-08-09: the delivered archive carried
 * `build.log` at its root, showing `next build` exiting 0, **beside a README
 * saying nothing had been built by anybody**. A contradiction inside one
 * folder, with the evidence sitting next to the claim.
 *
 * The guard could not see it. It compares this file against CLAUDE.md character
 * for character, and both still agreed — they were consistently wrong. That is
 * the failure mode a verbatim check cannot reach, and the reason this constant
 * exists rather than a reworded single banner: a sentence vague enough to be
 * true of both cases stops naming what happened on the run in front of you.
 *
 * -----------------------------------------------------------------------------
 * WHAT IT DOES NOT SAY, WHICH IS THE POINT
 * -----------------------------------------------------------------------------
 *
 * `CLAUDE.md` — "A RUNNER DOES NOT CHANGE THIS RULE. It changes who the
 * sentence is about." Karant may report what a build reported, naming where and
 * when. It may not speak as though a green build were evidence of anything
 * beyond itself.
 *
 * So this claims no outcome. It says a build was RUN and points at the log,
 * which is true whether that build passed or failed — a run can build several
 * times before it is packaged, and it can be packaged at the rework ceiling
 * with a failing one. Any wording asserting success would be false in both
 * cases, and false in the direction that flatters.
 */
export const AI_DRAFT_BANNER_BUILT =
  "⚠ AI draft · not tested · not reviewed\n" +
  "Karant ran a build for this, on the machine Karant itself was running on — see\n" +
  "build.log for what it printed. Nobody has used it, no test suite exists, and a\n" +
  "build that exits 0 is not evidence the software is correct or that the request\n" +
  "was met.";

/**
 * Which of the two is true of a run.
 *
 * IT LIVES HERE, beside the constants, and not in `built-runs.ts` where the
 * query is. Two reasons, and the second is the one that decides it:
 *
 *   · The choice and the things being chosen between are one unit. Editing a
 *     banner without looking at what selects it is how the pair drifts, which is
 *     this file's whole subject.
 *   · This module imports NOTHING, so a check script can load it through Node's
 *     ESM loader and drive the decision without a database, a vendor or a build.
 *     `built-runs.ts` reaches for `@supabase/supabase-js` and the `@/` alias, so
 *     nothing that lives there is testable that way — and an untested selector
 *     between a true sentence and a false one is exactly what was just fixed.
 *
 * The parameter is `built`, not `canBuild`. A run built on a laptop is still a
 * built run when it is read in production, where `local-build.ts` refuses
 * outright — the fact belongs to the run and outlives the machine showing it.
 */
export function bannerForRun(built: boolean): string {
  return built ? AI_DRAFT_BANNER_BUILT : AI_DRAFT_BANNER;
}

/**
 * =============================================================================
 * THE THIRD BANNER, FOR A SURFACE SHOWING MANY RUNS AT ONCE
 * =============================================================================
 *
 * The two above are about ONE run, and `bannerForRun` picks between them from a
 * fact about that run. The factory floor has no such fact: it lists twenty runs,
 * three of which Karant may have built.
 *
 * Neither of the others can go there. `AI_DRAFT_BANNER` asserts "It cannot
 * execute code", which is false the moment one row on the page was built.
 * `AI_DRAFT_BANNER_BUILT` says "Karant ran a build for THIS" and "see
 * build.log" — singular, and pointing at a file a list page does not carry;
 * choosing it because SOME row built would be wrong about the other seventeen.
 *
 * -----------------------------------------------------------------------------
 * WHAT IT DELIBERATELY OMITS
 * -----------------------------------------------------------------------------
 *
 * There is no "not run" and no claim about execution in either direction. Both
 * would be false for part of any mixed page, and a sentence that is true of only
 * some rows is worse on a list than on a card, because nothing tells the reader
 * which rows it meant.
 *
 * What IS asserted holds for every row without exception: none of it was tested,
 * and none of it was reviewed by a person. The rest is handed to the run pages,
 * which each know the truth about themselves — which is also why this wording
 * tells the reader to open one rather than leaving the absence unexplained.
 *
 * The alternative considered and rejected was carrying NO banner here, on the
 * grounds that CLAUDE.md requires one on "completed run cards" and generated
 * `.md` files, and a floor listing is neither. That is compliant and it is still
 * wrong: this is the page that gets demonstrated to a client, and taking the
 * last caveat off it moves this product in the one direction it must not move.
 */
export const AI_DRAFT_BANNER_MANY =
  "⚠ AI drafts · not tested · not reviewed\n" +
  "Each run below says what was done for it. Open one to see whether Karant\n" +
  "built anything for that run.";
