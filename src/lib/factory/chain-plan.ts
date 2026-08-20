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
  proposed: { line: string; quote?: string | null }[],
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
    if (!entry.quote || !entry.quote.trim()) {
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
