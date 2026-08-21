/**
 * What a plan will cost a person, before anything is spent.
 *
 * prompt/CHAINS.md §4 (station 0) and §13.3 (the calculate button).
 *
 * -----------------------------------------------------------------------------
 * IMPORT-FREE, FOR THE REASON chain-walk.ts RECORDS
 * -----------------------------------------------------------------------------
 *
 * A check script loads these through Node's ESM loader, which needs explicit
 * file extensions, while the app compiles them with extensionless resolution. A
 * pure module that reaches for another src module is one no script can load.
 * So this takes shapes and prices as arguments; the route assembles them.
 *
 * -----------------------------------------------------------------------------
 * TWO NUMBERS OF DIFFERENT KINDS, AND THEY MUST NOT BE RENDERED ALIKE
 * -----------------------------------------------------------------------------
 *
 * §13.3: "`6 stops · $12.40` implies both are known. They are not."
 *
 *   STOPS are EXACT. A sum over v2-model.ts. No model call, instant, free, and
 *   right — and `chain-walk-checks` proves it across all ten lines.
 *
 *   COST is a BOUND, never a prediction. Execute loops to its ceiling, Verify
 *   reworks to the lap limit, and what a station actually emits has never been
 *   measured (§10, row one). So this returns a FLOOR and a CEILING and refuses
 *   to average them, because the midpoint of two guesses is a third guess that
 *   reads like a fact.
 *
 * The types keep them apart: `stops` is a number, `cost` is a range with no
 * `estimate` field to reach for.
 */

/** A line reduced to what a plan needs to know about it. */
export type PlannedLine = {
  id: string;
  /** How many times this line stops for a person — `stopsFor(shape).length`. */
  stops: number;
  /** How many decisions those stops carry. 0060's number; two can share a stop. */
  decisions: number;
  /** Stations that call a model — `modelStations(w).length`. */
  modelCalls: number;
  /** Whether the line has an Execute, which is what loops. */
  loops: boolean;
};

export type PlanProblem =
  | { kind: "unknown-line"; line: string }
  | { kind: "no-justification"; line: string }
  | { kind: "duplicate-line"; line: string }
  | { kind: "empty-plan" }
  | { kind: "too-long"; length: number; max: number };

/** The most lines a plan may name. `runs.workflow_row` knows ten. */
export const MAX_PLAN_LINES = 10;

/**
 * One line of a plan, and how it earned its place.
 *
 * TWO KINDS OF JUSTIFICATION, AND CONFLATING THEM WOULD FABRICATE ONE.
 *
 * §4.3's rule is about a MODEL proposing lines: "a line that cannot quote
 * anything does not go in the plan", which kills the failure where a planner
 * adds `code_review` because it sounds thorough.
 *
 * A person picking `feature_development` off a list has justified it too — by
 * picking it. There is no quote, because there is often no request to quote
 * from: `/factory-v2`'s start form takes a brief and a dropdown, not a
 * paragraph to read. Writing the brief into `quote` to satisfy the validator
 * would manufacture exactly the evidence §4.3 exists to demand, and the closing
 * report would later show it as though a model had found it in the request.
 *
 * So the two are recorded apart. `quote` means "these words in the request ask
 * for this line". `chosenByHand` means "a person picked this deliberately, and
 * that is the whole justification".
 */
export type ProposedLine = {
  line: string;
  /** Verbatim from the request. Absent when a person chose the line directly. */
  quote?: string | null;
  /**
   * A person picked this line rather than a model proposing it.
   *
   * NOT a way around the quote rule. It is only ever set by a path where a
   * human made the choice at a keyboard — `startRun`'s dropdown — and never by
   * anything parsing a model's answer. `api/chains/propose` cannot set it: it
   * builds plan entries from parsed JSON and passes quotes only.
   */
  chosenByHand?: boolean;
};

/**
 * Everything wrong with a proposed plan, at once.
 *
 * §4.3: "a line that cannot quote anything does not go in the plan." That kills
 * the failure where a model adds `code_review` because it sounds thorough, and
 * it makes the human's confirmation a real reading rather than a rubber stamp.
 *
 * Returns ALL problems rather than the first. A planner that fixes one and
 * resubmits, three times, is three paid calls to learn what one answer could
 * have said.
 */
export function validatePlan(
  proposed: ProposedLine[],
  knownLines: readonly string[],
): PlanProblem[] {
  const problems: PlanProblem[] = [];
  if (proposed.length === 0) return [{ kind: "empty-plan" }];
  if (proposed.length > MAX_PLAN_LINES) {
    problems.push({ kind: "too-long", length: proposed.length, max: MAX_PLAN_LINES });
  }

  const seen = new Set<string>();
  for (const entry of proposed) {
    if (!knownLines.includes(entry.line)) problems.push({ kind: "unknown-line", line: entry.line });
    /* A quote OR a person's deliberate pick. Neither is the refusal. */
    if (!entry.chosenByHand && (!entry.quote || !entry.quote.trim())) {
      problems.push({ kind: "no-justification", line: entry.line });
    }
    if (seen.has(entry.line)) problems.push({ kind: "duplicate-line", line: entry.line });
    seen.add(entry.line);
  }
  return problems;
}

/**
 * How often a plan interrupts a person, and how many questions it asks.
 *
 * These differ: `requirement_discovery` and `customer_support` each put two
 * decisions on one station, so 29 decision points across the ten lines are only
 * 27 stops. §5.1 said twenty-nine of both until it was counted.
 *
 * The INTERRUPTION count is `stops`. It is the one to show a person, because it
 * is the number of times they will be pulled back to this.
 */
export function planStops(lines: PlannedLine[]): { stops: number; decisions: number } {
  return {
    stops: lines.reduce((n, l) => n + l.stops, 0),
    decisions: lines.reduce((n, l) => n + l.decisions, 0),
  };
}

/**
 * A bound on what a plan can cost. NOT a prediction.
 *
 * `perCallCeilingUsd` is `estimateStationUsd`'s output for one station at its
 * `maxTokens` — exact on the output side because the provider cannot exceed it,
 * approximate on the input side, and deliberately wrong in the expensive
 * direction. `catalogue.ts` warns what that costs: "An estimate that is wrong in
 * the expensive direction looks conservative and quietly stops the pipeline."
 *
 * FLOOR is every model station running once and nothing looping.
 * CEILING is every loop running to its limit.
 *
 * The gap between them is large and is not a defect of this function — it is
 * the honest width of what is knowable before §10's measurement exists.
 */
export function planCostBound(
  lines: PlannedLine[],
  perCallCeilingUsd: number,
  executeIterations: number,
  reworkLaps: number,
): { floorUsd: number; ceilingUsd: number; measured: false } {
  let floor = 0;
  let ceiling = 0;
  for (const l of lines) {
    floor += l.modelCalls * perCallCeilingUsd;
    /*
      A looping line can run Execute up to `executeIterations` times, and Verify
      can send it back `reworkLaps` times — two ceilings, through two more paid
      stations each lap, which v2-loop.ts is explicit are different cycles.
    */
    const extra = l.loops ? (executeIterations - 1) + reworkLaps * 2 : 0;
    ceiling += (l.modelCalls + extra) * perCallCeilingUsd;
  }
  return {
    floorUsd: round4(floor),
    ceilingUsd: round4(ceiling),
    /* Named so a caller cannot mistake a bound for an observation. §10 row one
       is what would change it, and it does not exist yet. */
    measured: false,
  };
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000;
}

/* ---------------------------------------------------------------------------
   ORDERING — ADVISORY, AND HERE IS WHY IT IS NOT A REFUSAL.
   ---------------------------------------------------------------------------

   §4.3 asked for "an adjacency rule — which line may follow which", on the
   grounds that `accounting_finance → incident_response` is a typo somebody will
   spend an afternoon on. That is true, and a strict matrix is still the wrong
   instrument. Two things killed it:

     · IT WOULD REFUSE THE DOCUMENT'S OWN EXAMPLE. §4's worked request runs
       requirement_discovery → feature_development → documentation →
       sales_deal_closing, which crosses from engineering to commercial. Any
       matrix tight enough to catch the typo rejects that too.
     · BACKWARDS IS SOMETIMES RIGHT. `code_review → requirement_discovery` looks
       reversed and is exactly correct when a review finds the requirement was
       wrong. A rule that cannot express "unusual but intended" will be worked
       around, and a validator people route around is worse than none.

   So this NOTES rather than refuses. A note travels to the human stop §4 already
   requires, where somebody who knows what they meant decides. Problems block;
   notes inform; they are separate types so a caller cannot conflate them.

   THE LADDER IS A JUDGEMENT AND IS LABELLED AS ONE. It is not derived from
   anything in the schema — no CHECK, no migration, nothing measured. It is one
   plausible reading of what these ten lines are for, and the only claim made for
   it is that going backwards down it is worth a second look. */

/** Where a line sits in the rough order work tends to move. A judgement. */
const PHASE: Record<string, number> = {
  project_coordination: 1,   // plan the work
  requirement_discovery: 2,  // decide what it is
  incident_response: 3,      // something is on fire
  bug_fixing: 3,             // fix what is broken
  feature_development: 3,    // build what is wanted
  code_review: 4,            // check what was built
  documentation: 5,          // write it down
  customer_support: 6,       // put it in front of people
  sales_deal_closing: 6,     // sell it
  accounting_finance: 7,     // account for it
};

export type PlanNote =
  | { kind: "goes-backwards"; from: string; to: string }
  | { kind: "unknown-order"; line: string };

/**
 * Steps in a plan that are worth a second look, and no more than that.
 *
 * A note is NEVER a refusal. It exists so the person confirming the plan sees
 * the thing they might have mistyped, next to everything else they are already
 * being asked to confirm.
 */
export function planNotes(lines: string[]): PlanNote[] {
  const notes: PlanNote[] = [];
  for (let i = 0; i < lines.length; i++) {
    const here = PHASE[lines[i]];
    if (here === undefined) { notes.push({ kind: "unknown-order", line: lines[i] }); continue; }
    if (i === 0) continue;
    const before = PHASE[lines[i - 1]];
    /* Equal is fine — three lines share phase 3, and building a feature after
       fixing a bug is ordinary. Only a step DOWN the ladder is remarked on. */
    if (before !== undefined && here < before) {
      notes.push({ kind: "goes-backwards", from: lines[i - 1], to: lines[i] });
    }
  }
  return notes;
}
