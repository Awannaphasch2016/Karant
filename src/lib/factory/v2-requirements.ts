/**
 * Turning a typed brief into traced requirements.
 *
 * =============================================================================
 * WHY THE FACTORY'S PATH DOES NOT FIT, AND WHAT IS KEPT FROM IT
 * =============================================================================
 *
 * The Factory extracts requirements from a CLIENT'S OWN DOCUMENTS: `sweepEvidence`
 * retrieves passages, `REQUIREMENTS_SYSTEM` extracts obligations, and
 * `validateRequirements` drops any whose quote is not verbatim in the passages
 * the model was shown. Every requirement therefore carries a filename, a page
 * and a chunk id, and a reader can go and look.
 *
 * Factory V2 has no document. Its obligation is a sentence somebody TYPED, and
 * pretending otherwise would be the worst thing this module could do — a
 * requirement rendered with an empty citation beside requirements that have real
 * ones invites the reader to assume the gap is a rendering fault rather than the
 * truth about where it came from.
 *
 * So the SHAPE is kept and the SOURCE is different, and the difference is
 * visible in the row: a V2 requirement has `citations = []` and
 * `tor_clauses = {}`, because there is no document and no clause. What is kept
 * is the discipline that matters — the quote must be VERBATIM from the brief,
 * and a requirement whose quote is not there is dropped rather than trusted.
 *
 * That check is not ceremony. A model asked for obligations will happily
 * produce "the system must be secure" from a brief that says nothing of the
 * kind, and a test derived from an invented obligation is worse than no test:
 * it passes, and it certifies something nobody asked for.
 *
 * =============================================================================
 * THE CHAIN IS THE PRODUCT
 * =============================================================================
 *
 * brief sentence -> requirement -> test -> verdict from a named runner.
 *
 * `run_tests.requirement_id` is NOT NULL in 0048 precisely so no link can be
 * skipped, and `attachTests` in requirements.ts is reused unchanged — it only
 * ever needed requirements with refs, and it already reports the ones that got
 * no test rather than hiding them.
 */

/** What the model is asked for at Plan. One object, one array, nothing else. */
export const V2_REQUIREMENTS_SYSTEM = [
  "You are reading a REQUEST somebody typed, and the plan that was proposed for",
  "it. List the obligations the request actually states.",
  "",
  'Return ONLY a JSON object: { "requirements": [{ "quote": string,',
  '"title": string, "area": string }] }',
  "",
  "RULES:",
  "1. `quote` is copied WORD FOR WORD from the request. Not from the plan, not",
  "   from your own summary of it. A quote that is not in the request is thrown",
  "   away, and the obligation with it.",
  "2. `title` is your short statement of what that quote obliges, in English.",
  "3. `area` is one or two words: interface, data, behaviour, styling, tooling.",
  "4. Only what the request STATES. It does not say the software must be secure,",
  "   fast, accessible or tested unless it says so — do not add obligations",
  "   somebody would have to meet but nobody wrote down.",
  "5. One obligation per distinct thing asked for. Twelve at most; if the",
  "   request states more, take the twelve a reader would check first.",
  "6. If the request states no testable obligation at all, return an empty",
  "   array. That is a real answer.",
].join("\n");

export type ProposedRequirement = {
  quote?: string;
  title?: string;
  area?: string;
};

export type BriefRequirement = {
  /** REQ-01. Assigned here, never by the model. */
  ref: string;
  title: string;
  /** Verbatim from the brief, as the model returned it. */
  quote: string;
  area: string;
};

export type BriefRequirements = {
  requirements: BriefRequirement[];
  /** Refused because the quote was not in the brief, or it arrived empty. */
  dropped: { quote: string; why: string }[];
};

/** Twelve is the cap in rule 5, enforced here so a model ignoring it cannot. */
const MAX_REQUIREMENTS = 12;

/**
 * NFC, and runs of whitespace collapsed.
 *
 * The ONLY tolerance. A model re-wrapping a long line is not a different quote,
 * and refusing over a newline would drop honest work. Anything else — a changed
 * word, a dropped negation, a "should" become a "must" — fails containment and
 * the requirement goes, which is the entire point.
 *
 * NFC and never NFKC: U+0E33 has a compatibility decomposition, so an NFKC pass
 * would silently alter Thai text before comparing it.
 */
function comparable(text: string): string {
  return text.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Keep the obligations the brief actually contains, and say what was refused.
 *
 * Refusals are RETURNED. A requirement dropped in silence is an obligation the
 * reader never learns was claimed, and the count is what tells somebody the
 * model is inventing rather than reading.
 */
export function validateBriefRequirements(
  proposed: readonly ProposedRequirement[],
  brief: string,
): BriefRequirements {
  const haystack = comparable(brief);
  const requirements: BriefRequirement[] = [];
  const dropped: { quote: string; why: string }[] = [];
  const seen = new Set<string>();

  for (const p of proposed) {
    const quote = (p.quote ?? "").trim();
    const title = (p.title ?? "").trim();

    if (!quote || !title) {
      dropped.push({ quote: quote.slice(0, 80), why: "empty quote or title" });
      continue;
    }
    if (requirements.length >= MAX_REQUIREMENTS) {
      dropped.push({ quote: quote.slice(0, 80), why: `more than ${MAX_REQUIREMENTS}` });
      continue;
    }

    const needle = comparable(quote);
    if (!needle || !haystack.includes(needle)) {
      /* The one that matters. An obligation nobody wrote down, certified by a
         test that passes, is worse than having no test at all. */
      dropped.push({ quote: quote.slice(0, 80), why: "not in the request" });
      continue;
    }
    if (seen.has(needle)) {
      dropped.push({ quote: quote.slice(0, 80), why: "duplicate" });
      continue;
    }
    seen.add(needle);

    requirements.push({
      /* Refs number the SURVIVORS, so REQ-02 always means "the second
         requirement that survived". A model-supplied ref would leave holes
         where drops happened, and the matrix would cite something absent. */
      ref: `REQ-${String(requirements.length + 1).padStart(2, "0")}`,
      title: title.slice(0, 300),
      quote: quote.slice(0, 2000),
      area: (p.area ?? "").trim().slice(0, 40),
    });
  }

  return { requirements, dropped };
}

/**
 * The requirement block the test-writing model is shown.
 *
 * Deliberately the same shape as `requirementBlock` in requirements.ts, so
 * `TESTS_SYSTEM` reads identically whether the requirement came from a client
 * document or from a typed brief. Refs first, so its rule 1 is checkable.
 */
export function briefRequirementBlock(requirements: readonly BriefRequirement[]): string {
  return requirements
    .map((r) => `${r.ref}  ${r.title}\n    quoted from the request: "${r.quote}"`)
    .join("\n\n");
}
