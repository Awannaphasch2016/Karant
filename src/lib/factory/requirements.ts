import type { BlueprintRequirement } from "@/lib/answer/blueprint";

/**
 * Turning traced requirements into acceptance tests.
 *
 * ---------------------------------------------------------------------------
 * THE GROUNDING IS NOT REBUILT HERE
 * ---------------------------------------------------------------------------
 *
 * `sweepEvidence` retrieves, `REQUIREMENTS_SYSTEM` extracts, and
 * `validateRequirements` checks every quote by containment against the passages
 * the model was actually shown — dropping any requirement whose quote is not
 * there, along with its quote. That path is exercised by `plan-checks`, and a
 * second copy of it would be a second thing to keep honest.
 *
 * This module starts where that ends: from requirements that already carry a
 * verbatim quote, a filename and a chunk id, produce one acceptance test each.
 *
 * ---------------------------------------------------------------------------
 * A TEST IS DERIVED FROM A REQUIREMENT, NEVER FROM THE CORPUS DIRECTLY
 * ---------------------------------------------------------------------------
 *
 * `docs/spec/RUNNER.md` §1: the sentence that wins an acceptance review is "clause
 * 4.2.1 is satisfied — here is the test derived from it". That chain only holds
 * if every test has a requirement above it, and every requirement has a quote
 * above that. A test generated straight from the passages would look identical
 * and prove nothing, because nothing would tie it to an obligation.
 *
 * So `run_tests.requirement_id` is NOT NULL in 0048, and this module never
 * emits a test it cannot attach.
 */

/** What the model is asked for. One object, one array, nothing else. */
export const TESTS_SYSTEM = [
  "You are writing ACCEPTANCE TESTS for requirements taken from a client's own",
  "delivery documents. Each requirement is quoted verbatim from those documents.",
  "",
  "Return ONLY a JSON object: { \"tests\": [{ \"forRef\": string, \"title\": string,",
  "\"steps\": string, \"expected\": string }] }",
  "",
  "RULES:",
  "1. `forRef` MUST be one of the requirement refs given below. A test naming",
  "   anything else is discarded.",
  "2. Write ONE test per requirement, in the order given. Do not merge two",
  "   requirements into one test and do not invent requirements.",
  "3. `expected` is an OBSERVABLE outcome — something a person or a test runner",
  "   can check and disagree with. Never 'the system works correctly'.",
  "4. `steps` is what someone does to reach that outcome. Keep it to a few lines.",
  "5. Test ONLY what the quoted requirement states. If the quote does not say",
  "   enough to test, say so in `expected` beginning with 'UNTESTABLE:' and",
  "   explain what the document would have to state. Do not guess a threshold,",
  "   a timeout, a format or a count that the quote does not give.",
  "6. Write in English. The quote stays in its own language and is not yours to",
  "   translate.",
].join("\n");

export type ProposedTest = {
  forRef?: string;
  title?: string;
  steps?: string;
  expected?: string;
};

export type GeneratedTest = {
  /** TC-01. Assigned here, never by the model — see below. */
  ref: string;
  /** The requirement this attaches to. */
  requirementRef: string;
  title: string;
  steps: string;
  expected: string;
  /** The model said the quote does not state enough to test. */
  untestable: boolean;
};

export type TestGeneration = {
  tests: GeneratedTest[];
  /** Named a requirement that does not exist, or arrived empty. */
  dropped: number;
  /** Requirements that got no test at all. Reported, never hidden. */
  uncovered: string[];
};

const UNTESTABLE = /^\s*UNTESTABLE\s*:/i;

/**
 * Attach proposed tests to real requirements, and report what did not attach.
 *
 * ---------------------------------------------------------------------------
 * THE REF IS ASSIGNED HERE, NOT BY THE MODEL
 * ---------------------------------------------------------------------------
 *
 * Same reasoning as `validateRequirements`: refs number the SURVIVORS, so
 * `TC-02` always means "the second test that attached". If the model supplied
 * them, a dropped test would leave a hole and the coverage matrix would
 * reference something no reader can find.
 *
 * ---------------------------------------------------------------------------
 * UNCOVERED REQUIREMENTS ARE RETURNED, NOT SWALLOWED
 * ---------------------------------------------------------------------------
 *
 * A requirement with no test is the most important thing on the matrix: it is
 * an obligation nobody has proposed a way to demonstrate. Silently returning
 * only the tests that exist would render a matrix that looks complete because
 * the gaps were removed from it — the same shape of error as reporting absence
 * of a clause as absence of an obligation.
 */
export function attachTests(args: {
  proposed: readonly ProposedTest[];
  requirements: readonly Pick<BlueprintRequirement, "ref">[];
}): TestGeneration {
  const known = new Set(args.requirements.map((r) => r.ref));
  const tests: GeneratedTest[] = [];
  const covered = new Set<string>();
  let dropped = 0;

  for (const p of args.proposed) {
    const requirementRef = (p.forRef ?? "").trim();
    const expected = (p.expected ?? "").trim();
    const title = (p.title ?? "").trim();

    if (!known.has(requirementRef) || !title || !expected) {
      dropped++;
      continue;
    }
    /*
      One test per requirement. A second one naming the same ref is a model
      ignoring rule 2, and keeping it would double-count that requirement in
      every total on the matrix.
    */
    if (covered.has(requirementRef)) {
      dropped++;
      continue;
    }
    covered.add(requirementRef);

    tests.push({
      ref: `TC-${String(tests.length + 1).padStart(2, "0")}`,
      requirementRef,
      title: title.slice(0, 300),
      steps: (p.steps ?? "").trim().slice(0, 2000),
      expected: expected.slice(0, 2000),
      untestable: UNTESTABLE.test(expected),
    });
  }

  return {
    tests,
    dropped,
    uncovered: args.requirements.map((r) => r.ref).filter((ref) => !covered.has(ref)),
  };
}

/** The requirement block a model is shown. Refs first, so rule 1 is checkable. */
export function requirementBlock(requirements: readonly BlueprintRequirement[]): string {
  return requirements
    .map((r) => [`${r.ref} — ${r.title}`, `  area: ${r.area}`, `  quote: ${r.quote}`].join("\n"))
    .join("\n\n");
}

/**
 * How much of the corpus's obligation has a proposed demonstration.
 *
 * `untestable` counts SEPARATELY from covered, and that is the point of the
 * whole exercise: a requirement whose quote does not state enough to test is a
 * finding about the DOCUMENT, not a failure of the generator. It is the thing a
 * software house wants to raise with a client before signing, and it is
 * invisible unless it is counted apart.
 */
export function coverage(g: TestGeneration): {
  total: number;
  testable: number;
  untestable: number;
  uncovered: number;
} {
  const untestable = g.tests.filter((t) => t.untestable).length;
  return {
    total: g.tests.length + g.uncovered.length,
    testable: g.tests.length - untestable,
    untestable,
    uncovered: g.uncovered.length,
  };
}
