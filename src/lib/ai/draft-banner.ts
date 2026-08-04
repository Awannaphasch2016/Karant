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
