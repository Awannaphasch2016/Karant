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
  /**
   * The line carries a quote, and the quote is NOT in the request.
   *
   * Separate from `no-justification` because they are different mistakes and a
   * person fixes them differently: one line has nothing behind it, the other has
   * something that does not check out.
   */
  | { kind: "quote-not-in-request"; line: string }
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
/**
 * Normalised for comparison only. NEVER stored.
 *
 * DUPLICATED from `chain-obligations.ts` rather than imported, for the reason
 * that file already gives: both modules are import-free so a check script can
 * load them through Node's ESM loader, and an import between them would need an
 * explicit `.ts` extension the app build does not accept.
 *
 * NFC and never NFKC. U+0E33 has a compatibility decomposition, so NFKC would
 * ACCEPT a quote that is not character-for-character in the request -- it
 * loosens the verbatim claim rather than tightening it. Measured, and recorded
 * in chain-obligations.ts.
 */
function comparable(text: string): string {
  return text.normalize("NFC").replace(/\s+/g, " ").trim().toLowerCase();
}

/**
 * Is this quote actually in that request?
 *
 * EXPORTED so the form can show the same verdict live that the validator will
 * reach at Calculate. A screen that computed this with its own copy of the
 * normaliser could disagree with the refusal it is trying to pre-empt -- the
 * same reason `orderByPhase` lives beside the `PHASE` table rather than in the
 * component that offers the fix.
 *
 * An empty quote is NOT "in" anything: emptiness is `no-justification`, a
 * different problem with a different remedy, and returning true here would let
 * it slip past as satisfied.
 */
export function quoteIsInRequest(quote: string | null | undefined, request: string | null | undefined): boolean {
  if (!quote || !quote.trim()) return false;
  if (!request || !request.trim()) return false;
  return comparable(request).includes(comparable(quote));
}

/**
 * Could `current` have been produced from `previous` by DELETING characters
 * only -- never by inserting any?
 *
 * REPORTED FROM THE FORM 2026-09-10: trimming noise out of a request already
 * read -- text nobody wanted, never anything new -- tripped the same "station
 * 0 has not read this" block as typing something new in. The two are not the
 * same risk. An INSERTION can hide an obligation nobody has extracted; a pure
 * DELETION cannot, because every character left in `current` is one
 * `previous` already contained, in the same order -- there is nothing new for
 * a re-read to find.
 *
 * Compared on the RAW strings, not `comparable()`'s normalised form: this
 * gates a paid model call, not a verbatim-quote match, and a change of case or
 * whitespace is still something station 0 has not seen, however small.
 *
 * A quote breaking because the deleted span WAS the evidence for a line is a
 * separate, already-caught failure -- `quoteIsInRequest` against the picked
 * lines' own quotes, checked independently of this.
 */
export function addsNothingUnread(previous: string, current: string): boolean {
  if (current.length > previous.length) return false;
  let i = 0;
  for (let j = 0; j < previous.length && i < current.length; j++) {
    if (previous[j] === current[i]) i++;
  }
  return i === current.length;
}

/**
 * @param request The request the plan claims to be quoting. OPTIONAL, and the
 *   optionality is a real distinction rather than convenience.
 *
 *   `api/chains/plan` is the FREE advisory route and may run before a chain row
 *   exists, so it has only what a browser sent it -- checking a client's quote
 *   against a client's request proves nothing about either. `startChain` reads
 *   the prompt from the ROW and is where the rule is actually enforced. Omitted,
 *   the verbatim test does not run and `no-justification` is all that remains,
 *   which is exactly the behaviour every caller had before 2026-08-22.
 */
export function validatePlan(
  proposed: ProposedLine[],
  knownLines: readonly string[],
  request?: string | null,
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
    if (!entry.chosenByHand) {
      if (!entry.quote || !entry.quote.trim()) {
        problems.push({ kind: "no-justification", line: entry.line });
      } else if (request != null && request.trim()) {
        /*
          THE QUOTE IS CHECKED AGAINST THE REQUEST, which it was not until
          2026-08-22. `validatePlan` was never GIVEN the request, so its only
          test was that the string was non-empty -- and the quote box on
          `/chains/new` accepts free text. Anything typed there passed, and the
          closing report would then present it as justification the request
          contained. `chain-obligations.ts` had enforced verbatim for
          obligations the whole time; the plan's own quotes were on the
          honour system.
        */
        if (!quoteIsInRequest(entry.quote, request)) {
          problems.push({ kind: "quote-not-in-request", line: entry.line });
        }
      }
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

/*
  LINES WITH NO PLACE ON THE LADDER, BY DESIGN — 2026-09-14.

  `iso_documents` produces the nine ISO delivery documents, and a chain may
  want them at any point: before requirement discovery as the plan of record,
  after feature development or code review as the delivery set. Giving it a
  rung would call two of those three "going backwards", which is the warning
  crying wolf that gets warnings ignored.

  So it is not placed at all, and that is a different fact from a line nobody
  placed: `unknown-order` means this file has not heard of the line and flags
  it; FLOATING means the ladder has deliberately nothing to say. A floating
  line never raises a note, the lines on either side of it are compared with
  each other as if it were not there, and `orderByPhase` leaves it where the
  person put it.
*/
const FLOATING: ReadonlySet<string> = new Set(["iso_documents"]);

/** True for a line that may sit anywhere in a chain without comment. */
export const isFloatingLine = (line: string): boolean => FLOATING.has(line);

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
  /* The last line that IS on the ladder. Compared against rather than
     `lines[i - 1]`, so a floating line between two others does not hide a
     genuine step backwards across it: feature_development → iso_documents →
     requirement_discovery still goes backwards, and says so. */
  let prev: string | null = null;
  for (const line of lines) {
    if (FLOATING.has(line)) continue;
    const here = PHASE[line];
    /* An UNKNOWN line still becomes `prev`, exactly as before: the step after
       it has nothing on the ladder to be compared with, so it raises nothing.
       Only a FLOATING line is stepped over. */
    if (here === undefined) { notes.push({ kind: "unknown-order", line }); prev = line; continue; }
    const before = prev === null ? undefined : PHASE[prev];
    /* Equal is fine — three lines share phase 3, and building a feature after
       fixing a bug is ordinary. Only a step DOWN the ladder is remarked on. */
    if (prev !== null && before !== undefined && here < before) {
      notes.push({ kind: "goes-backwards", from: prev, to: line });
    }
    prev = line;
  }
  return notes;
}

/**
 * The same lines, re-ordered down the phase ladder.
 *
 * THIS READS THE SAME `PHASE` TABLE `planNotes` DOES, and that is the whole
 * reason it lives here rather than in the form. A "fix the order" button that
 * sorted by its own copy of the ladder could disagree with the note that
 * offered it -- and a fix which does not silence the warning that prompted it
 * is worse than no fix, because the person stops trusting both.
 *
 * The sort is STABLE, so lines sharing a phase keep the order a person put them
 * in. Three lines share phase 3; deciding between `bug_fixing` and
 * `feature_development` is not something the ladder knows and not something
 * this function should invent.
 *
 * An unknown line sorts LAST and keeps its relative position. The ladder has
 * nothing to say about it, and placing it would be a judgement the table does
 * not carry -- `planNotes` already raises `unknown-order` for it separately.
 */
export function orderByPhase(lines: readonly string[]): string[] {
  /* A FLOATING line keeps its exact position; only the lines around it are
     sorted into the slots that remain. Sorting it too would move the ISO set
     somewhere the person did not put it, in the name of fixing an order the
     ladder never objected to. */
  const sorted = lines
    .map((line, i) => ({ line, i, phase: PHASE[line] }))
    .filter((x) => !FLOATING.has(x.line))
    .sort((a, b) => {
      const ap = a.phase ?? Number.POSITIVE_INFINITY;
      const bp = b.phase ?? Number.POSITIVE_INFINITY;
      return ap === bp ? a.i - b.i : ap - bp;
    })
    .map((x) => x.line);

  let next = 0;
  return lines.map((line) => (FLOATING.has(line) ? line : sorted[next++]));
}
