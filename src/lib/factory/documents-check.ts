/**
 * WHAT READING A DOCUMENTS HANDOVER CAN PROVE — #87 F9, the verification half.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS EXISTS AS WELL AS THE PROMPT
 * -----------------------------------------------------------------------------
 *
 * `EXECUTE_DOCUMENTS_SYSTEM` ASKS for one file per document named in the
 * request. Asking is not getting. A set that is short by one, handed over
 * without a word, reads as complete — and the closing report would list nine
 * obligations beside eight files and say nothing about the gap.
 *
 * So this reads the files that actually came back and says which requested
 * documents have no file. Same contract as `buildability.ts`, deliberately:
 *
 *   · it can say "this is MISSING"; it can NEVER say "this set is complete"
 *   · an empty finding list is not a verdict, it is an absence of defects found
 *   · every message names a fix, in the imperative
 *
 * A STATION THAT VERIFIES NOTHING IS WORSE THAN ONE THAT IS ABSENT, and the
 * inverse holds too: this must not claim the nine documents are GOOD. It
 * matches names against files. Whether the content of "5. Project Closure" is
 * a closure document is a human judgement, and nothing here touches it.
 *
 * -----------------------------------------------------------------------------
 * WHY MATCHING IS DELIBERATELY LOOSE
 * -----------------------------------------------------------------------------
 *
 * A requested phase reads "7. Software Architectural and Detailed Design"; the
 * file it produces might be `07-software-architectural-and-detailed-design.md`,
 * `software-architecture.md`, or `docs/7 Software Architectural and Detailed
 * Design.md`. Demanding an exact filename would report a delivered document as
 * missing, which is a false alarm in the direction that gets a check switched
 * off. So a phase counts as present when its DISTINCTIVE WORDS appear in a
 * path, and the number alone is never enough — "7" appears in a date.
 *
 * The cost of loose matching, stated: two phases whose words overlap heavily
 * could both match one file. `phaseKey` strips the ordinal and the generic
 * words precisely so what remains is what distinguishes them.
 */

import type { Finding } from "./buildability.ts";

type DocFile = { path: string; content?: string };

/** Words that distinguish nothing — every phase in a set may carry them. */
const GENERIC = new Set([
  "project", "software", "product", "and", "the", "of", "a", "an",
  "detailed", "system",
]);

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * The words that make a phase name distinctive, ordinal and generic words
 * removed. "7. Software Architectural and Detailed Design" -> ["architectural",
 * "design"].
 */
export function phaseKey(phase: string): string[] {
  return norm(phase)
    .split(" ")
    .filter((w) => w && !/^\d+$/.test(w) && !GENERIC.has(w));
}

/**
 * Does any returned file correspond to this requested document?
 *
 * ALL distinctive words must appear in the same path. Requiring all of them is
 * what keeps "Project Planning" and "Project Closure" apart once the generic
 * word "project" is discarded — "planning" and "closure" are what is left, and
 * they do not collide.
 *
 * A phase whose name is ENTIRELY generic has no distinctive words; it is
 * reported as unmatchable rather than silently counted present, because a
 * check that passes on an empty condition is not a check.
 */
export function phasePresent(phase: string, files: readonly DocFile[]): boolean {
  const key = phaseKey(phase);
  if (key.length === 0) return false;
  return files.some((f) => {
    const p = norm(f.path);
    return key.every((w) => p.includes(w));
  });
}

/**
 * Findings for a documents handover measured against what was ASKED FOR.
 *
 * @param files     what Execute actually returned.
 * @param requested the documents the request named, in the person's own words.
 *                  EMPTY means the request named none — and then this reports
 *                  NOTHING, because there is no set to be short of. Absent and
 *                  clean are different facts and a shared return shape is where
 *                  they get conflated.
 */
export function checkDocumentSet(
  files: readonly DocFile[],
  requested: readonly string[],
): Finding[] {
  const out: Finding[] = [];

  /*
    A FILE THAT IS NOT A DOCUMENT AT ALL — the trail-1 failure, where a
    documentation line returned a Vite scaffold. Reported per extension rather
    than per file so a whole scaffold is one finding, not forty.

    MOVED ABOVE THE EMPTY-REQUEST RETURN on 2026-09-14. It sat below it, so it
    only ever ran when a set had been requested — and `documentation` only had a
    requested set when the brief named ISO phases. With the ISO phases moved to
    their own line, `documentation` never has one, and the guard against the
    exact failure this file was written for would have stopped running on the
    line it was written for. Whether a file is a document does not depend on
    what was asked for.
  */
  const CODEISH = /\.(?:[cm]?[jt]sx?|json|lock|toml|ya?ml)$/i;
  const codeish = files.filter((f) => CODEISH.test(f.path));
  const notDocuments: Finding | null = codeish.length > 0
    ? {
        id: "docset-not-documents",
        severity: "blocking",
        file: codeish[0].path,
        message:
          `${codeish.length} returned file(s) are code or configuration, not documents ` +
          `(for example \`${codeish[0].path}\`). This line hands over documents; remove them.`,
      }
    : null;

  if (requested.length === 0) return notDocuments ? [notDocuments] : [];

  /* Nothing came back at all. Reported as its own defect rather than as N
     missing documents, because one sentence is what a person can act on. */
  if (files.length === 0) {
    out.push({
      id: "docset-empty",
      severity: "blocking",
      file: "",
      message:
        `The request named ${requested.length} document(s) and no file was returned. ` +
        `Produce one file per document.`,
    });
    return out;
  }

  for (const phase of requested) {
    if (phaseKey(phase).length === 0) {
      out.push({
        id: `docset-unmatchable-${norm(phase).replace(/ /g, "-") || "unnamed"}`,
        severity: "advisory",
        file: "",
        message:
          `"${phase}" has no distinctive words, so no file can be matched to it. ` +
          `Name the document more specifically, or check it by hand.`,
      });
      continue;
    }
    if (!phasePresent(phase, files)) {
      out.push({
        id: `docset-missing-${norm(phase).replace(/ /g, "-")}`,
        severity: "blocking",
        file: "",
        message: `No file corresponds to "${phase}". Produce it, or say in \`open\` why it is absent.`,
      });
    }
  }

  if (notDocuments) out.push(notDocuments);

  return out;
}

/*
  `requestedIsoPhases(brief)` STOOD HERE until 2026-09-14, and it is gone rather
  than kept for a line that no longer needs it.

  It read ISO phase names back out of a `documentation` run's brief, so that
  line owed the nine documents only when the person had written them into the
  request. Its rule was right — "Karant must not decide that a run owes nine
  documents because a line is called documentation" — and that rule survives:
  `documentation` now owes no fixed set at all.

  The nine phases moved to `iso_documents`, which owes all of them by
  definition. What a run owes comes from `requiredDocumentsFor(line)` in
  `line-deliverable.ts`, and it is the LINE that decides, not a parse of the
  person's wording — a request that happened to spell "Project Planning"
  differently would otherwise have owed eight.
*/
