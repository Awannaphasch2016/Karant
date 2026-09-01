/**
 * What a chain does next, decided from its arguments.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS IS A PURE FUNCTION IN ITS OWN FILE, AND WHY IT IMPORTS NOTHING
 * -----------------------------------------------------------------------------
 *
 * `v2-loop.ts` set the precedent and gave the reason: "Inside the server action
 * it could only be exercised by paying a vendor, and a test that costs money is
 * a test nobody runs twice."
 *
 * `api/chains/walk` calls a model in the middle of its loop, so the loop cannot
 * be run without spending. The part that must not be wrong — WHICH station runs
 * next, and WHETHER a person is owed a stop afterwards — is decidable from a
 * shape and a number, so `chain-walk-checks` drives it across all ten lines and
 * every station for nothing.
 *
 * NO IMPORTS, deliberately. `v2-loop.ts`, `v2-model.ts` and `config.ts` are all
 * import-free for the same reason: a check script runs them through Node's ESM
 * loader, which needs explicit file extensions, while the app compiles the same
 * files with extensionless resolution. A pure module that reaches for another
 * src module is a pure module no script can load. Found the obvious way, by
 * writing one that did.
 *
 * So this takes the SHAPE of a line rather than a workflow. It does not need to
 * know what a production line is; it needs to know which stations run and which
 * of them owe somebody a stop.
 *
 * -----------------------------------------------------------------------------
 * THE STOP COMES AFTER THE STATION, NOT BEFORE IT
 * -----------------------------------------------------------------------------
 *
 * `modelStations()` INCLUDES the decision stations, and `v2-model.ts` says why:
 * "a gate with nothing in front of it is a button, not a decision. The person
 * deciding 'Requirements & scope' has to be reading a reading of the brief."
 *
 * So a decision station is RUN — producing the thing to read — and the stop
 * happens once it has. A walk that stopped BEFORE would hand somebody a decision
 * with nothing behind it; one that ran PAST would take the decision for them.
 * The field is called `stopAfter` so that ordering is stated rather than
 * remembered.
 */

/** A line reduced to what the walk needs: which stations run, which of them stop. */
export type LineShape = {
  /** Ascending station numbers that call a model — `modelStations(w)`. */
  stations: number[];
  /** Station number -> decision id, for the stations a person must answer. */
  decisions: { station: number; id: string }[];
};

/*
  A STOP CAN CARRY MORE THAN ONE DECISION, AND THAT WAS FOUND BY COUNTING.

  `requirement_discovery` puts `solution_approach` AND `what_not_to_build` both
  at `decide` (station 6). So the walk stops there ONCE while `0060` counts TWO
  decision points — 29 decisions across the ten lines, but only 28 stops.

  CHAINS.md §5.1 said twenty-nine of both until 2026-08-19. The distinction
  matters for §13.3's calculate button: "how many times will this interrupt me"
  is the stop count, and it is not the number 0060 carries.

  So this is `decisions`, plural. A shape that returned only the first would
  silently drop a question somebody is owed.
*/
export type NextStep =
  | { kind: "run"; station: number; stopAfter: false }
  | { kind: "run"; station: number; stopAfter: true; decisions: string[] }
  | { kind: "line-complete" };

/**
 * The next station for a line, given how far it has already got.
 *
 * `done` is `runs.current_function` — the LAST station that ran, or 0 for a run
 * that has not started. It is read off the row rather than counted in a loop,
 * which is `0001`'s rule: "Never hold them in worker closure state across a
 * suspend: the fuse that guarantees a human eventually sees the run would reset
 * to zero on resume, silently, in the worst possible direction."
 */
export function nextStep(shape: LineShape, done: number): NextStep {
  const station = shape.stations.find((s) => s > done);
  if (station === undefined) return { kind: "line-complete" };

  const decisions = shape.decisions.filter((d) => d.station === station).map((d) => d.id);
  return decisions.length
    ? { kind: "run", station, stopAfter: true, decisions }
    : { kind: "run", station, stopAfter: false };
}

/**
 * Every stop a line will make, in order — what a person is signing up for when
 * they put this line in a plan.
 *
 * §5.1 counts twenty-nine of these across the ten lines, and §5.2's point is
 * that a ten-line chain therefore interrupts somebody twenty-nine times. This is
 * what lets a plan say so BEFORE it is confirmed rather than after.
 */
export function stopsFor(shape: LineShape): { station: number; decisions: string[] }[] {
  const out: { station: number; decisions: string[] }[] = [];
  let done = 0;
  for (;;) {
    const step = nextStep(shape, done);
    if (step.kind === "line-complete") return out;
    if (step.stopAfter) out.push({ station: step.station, decisions: step.decisions });
    done = step.station;
  }
}

/** How many DECISIONS a line carries — 0060's number, not the stop count. */
export function decisionCount(shape: LineShape): number {
  return stopsFor(shape).reduce((n, s) => n + s.decisions.length, 0);
}

/**
 * The longest stretch a line runs without stopping.
 *
 * The number a single request has to be able to afford. Measured across the ten
 * lines it is four; if a line ever exceeds what one request can carry, the walk
 * returns `budgetExhausted` and the caller calls again — the same contract
 * `api/ingest/drain` offers.
 */
export function longestUnattended(shape: LineShape): number {
  let worst = 0;
  let run = 0;
  let done = 0;
  for (;;) {
    const step = nextStep(shape, done);
    if (step.kind === "line-complete") return Math.max(worst, run);
    run += 1;
    if (step.stopAfter) { worst = Math.max(worst, run); run = 0; }
    done = step.station;
  }
}

/**
 * Whether a line finishes on a stop.
 *
 * THIS IS THE PROPERTY PHASE 3 RESTS ON. If a line's last model station is a
 * decision, nothing runs after the final stop, so the line can only be finished
 * by a person asking — and a chain therefore never needs a background principal
 * to cross a line boundary. Measured true for all ten lines. If it is ever false
 * for one, that line can complete itself unattended and the no-driver design is
 * wrong for it.
 */
export function endsOnAStop(shape: LineShape): boolean {
  if (shape.stations.length === 0) return false;
  const last = shape.stations[shape.stations.length - 1];
  return shape.decisions.some((d) => d.station === last);
}
