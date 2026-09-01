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
