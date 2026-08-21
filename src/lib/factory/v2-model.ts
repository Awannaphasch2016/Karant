/**
 * The Grand Unified Human Work Model — the data behind /factory-v2.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS IS A MODULE AND NOT A TABLE
 * -----------------------------------------------------------------------------
 *
 * Two reasons, and the second is the one that decides it.
 *
 * A compile-time constant, like `src/lib/ai/catalogue.ts` — this is not tenant
 * data, and a table would make every render a round trip.
 *
 * And `runs.workflow_row` carries a CHECK from `0001` naming SIX values. Four of
 * the ten below — project coordination, customer support, accounting, sales —
 * are not among them. Persisting a V2 run would mean widening a constraint in
 * 0001-era territory, which CLAUDE.md says to stop and raise rather than do on
 * the way to something else. So V2 writes nothing, and the four extra lines can
 * be demonstrated before anybody argues about the migration.
 *
 * -----------------------------------------------------------------------------
 * EVERY STRING HERE IS A KEY
 * -----------------------------------------------------------------------------
 *
 * Names and descriptions live in `src/messages/*.json`. This file and those
 * dictionaries are generated from one table, so a key a component asks for and
 * a key a dictionary holds cannot drift apart.
 *
 * -----------------------------------------------------------------------------
 * DECISION-POINT PLACEMENT IS PROPOSED, AND THE UI SAYS SO
 * -----------------------------------------------------------------------------
 *
 * The source infographic states WHICH decisions need a human and never at which
 * function. It cannot be inferred either: Bug Fixing carries three decision
 * points and has no DECIDE tick at all, so the two axes are independent.
 *
 * `at` below is therefore a PROPOSAL. It is asserted to be a function the line
 * actually uses — an unreachable gate would be worse than none — but which of
 * that line's functions is a judgement, and every one is labelled `proposed` on
 * screen rather than presented as read from the source.
 */

export const FUNCTION_IDS = [
  "trigger",
  "perceive",
  "interpret",
  "reconstruct",
  "evaluate",
  "decide",
  "plan",
  "execute",
  "verify",
  "confirm",
  "continue",
] as const;

export type FunctionId = (typeof FUNCTION_IDS)[number];

/** 1-based, matching `runs.current_function`'s `check … between 1 and 11`. */
export function functionNumber(id: FunctionId): number {
  return FUNCTION_IDS.indexOf(id) + 1;
}

export type DecisionPoint = {
  id: string;
  /** PROPOSED placement — see the header. Always a function the line uses. */
  at: FunctionId;
};

export type WorkflowType = {
  id: string;
  /** Function numbers this workflow uses, ascending. The SEQUENCE it runs in. */
  uses: number[];
  decisions: DecisionPoint[];
};

/*
  inFactory WAS FALSE ON FOUR LINES, AND IT WAS A STALE FACT RATHER THAN A
  JUDGEMENT.

  The flag drives one border, two chips and a note, and the note said what it
  meant: "This line is not in `runs.workflow_row` — the CHECK in 0001 names six,
  and this is not one of them. It can be walked here; it cannot yet be run."

  `0055_workflow_rows_ten.sql` widened that CHECK to ten and names
  project_coordination, customer_support, accounting_finance and
  sales_deal_closing explicitly. So the sentence stopped being true, and four
  cards went on telling people a line could not be run when the database had
  accepted it since. Corrected 2026-08-19.

  The MECHANISM stays — a line the CHECK does not accept must say so — and
  `guards`' workflow-row-vocabulary now fails if this list, 0055's CHECK and
  0065's karant_workflow_rows() ever disagree again. It is the drift itself that
  was undetectable, not this particular instance of it.

  AND THEN THE FLAG ITSELF WENT, 2026-08-21. Correcting it to `true` on all ten
  left a field that could no longer be anything else: `workflow-row-vocabulary`
  requires this list, the CHECK and `karant_workflow_rows()` to be IDENTICAL, so
  a line with `inFactory: false` cannot exist beside a passing guard. It drove a
  border, two chips and a note, and every one of those branches had become
  unreachable — a chip asserting a distinction on every card while no card could
  ever carry the other value.

  A hard-coded fact about the database is what went stale the first time, so it
  is not hard-coded a second time. `isKnownRow()` in config.ts DERIVES it from
  `WORKFLOW_ROWS`, which is the copy of the CHECK, and `FactoryV2.tsx` asks that
  at render. The safety net survives — a line the CHECK does not accept still
  says so, and now it says so from evidence rather than from a boolean somebody
  has to remember to change.
*/
export const WORKFLOW_TYPES: WorkflowType[] = [
  {
    id: "bug_fixing",
    uses: [1, 2, 4, 5, 7, 8, 9, 10, 11],
    decisions: [
      { id: "root_cause_unclear", at: "evaluate" },
      { id: "fix_approach_uncertain", at: "plan" },
      { id: "risky_change_approval", at: "confirm" },
    ],
  },
  {
    id: "feature_development",
    uses: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    decisions: [
      { id: "requirements_scope", at: "interpret" },
      { id: "design_tradeoffs", at: "decide" },
      { id: "release_readiness", at: "confirm" },
    ],
  },
  {
    id: "code_review",
    uses: [1, 4, 5, 9, 10, 11],
    decisions: [
      { id: "risk_impact_judgment", at: "evaluate" },
      { id: "approval_rejection", at: "confirm" },
    ],
  },
  {
    id: "incident_response",
    uses: [1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
    decisions: [
      { id: "severity_priority", at: "evaluate" },
      { id: "mitigation_strategy", at: "decide" },
      { id: "communication_closure", at: "confirm" },
    ],
  },
  {
    id: "requirement_discovery",
    uses: [1, 2, 3, 4, 5, 6, 11],
    decisions: [
      { id: "need_validation", at: "interpret" },
      { id: "solution_approach", at: "decide" },
      { id: "what_not_to_build", at: "decide" },
    ],
  },
  {
    id: "documentation",
    uses: [2, 3, 4, 7, 8, 9, 10, 11],
    decisions: [
      { id: "audience_scope", at: "interpret" },
      { id: "accuracy_completeness", at: "verify" },
      { id: "publish_update_decision", at: "confirm" },
    ],
  },
  {
    id: "project_coordination",
    uses: [1, 4, 5, 6, 7, 9, 10, 11],
    decisions: [
      { id: "priorities_resources", at: "evaluate" },
      { id: "risk_dependency", at: "decide" },
      { id: "scope_timeline_changes", at: "confirm" },
    ],
  },
  {
    id: "customer_support",
    uses: [1, 2, 3, 4, 5, 6, 8, 9, 10, 11],
    decisions: [
      { id: "escalate_or_resolve", at: "decide" },
      { id: "compensation_decisions", at: "decide" },
      { id: "sensitive_case_handling", at: "confirm" },
    ],
  },
  {
    id: "accounting_finance",
    uses: [1, 2, 3, 4, 5, 6, 8, 9, 10, 11],
    decisions: [
      { id: "exception_handling", at: "evaluate" },
      { id: "policy_compliance", at: "decide" },
      { id: "approve_reports", at: "confirm" },
    ],
  },
  {
    id: "sales_deal_closing",
    uses: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    decisions: [
      { id: "qualification_judgment", at: "evaluate" },
      { id: "pricing_terms_approval", at: "decide" },
      { id: "close_or_walk_away", at: "confirm" },
    ],
  },
];

/** Data value in, t() key out. An unknown id must render RAW — see CLAUDE.md. */
export function functionLabelKey(id: string): string {
  return `factoryV2.function.${id}.name`;
}
export function functionDescKey(id: string): string {
  return `factoryV2.function.${id}.desc`;
}
/** What this function asks of the brief — guidance, never a produced answer. */
export function functionAskKey(id: string): string {
  return `factoryV2.ask.${id}`;
}
export function workflowLabelKey(id: string): string {
  return `factoryV2.workflow.${id}.name`;
}
export function workflowDescKey(id: string): string {
  return `factoryV2.workflow.${id}.desc`;
}
export function decisionLabelKey(id: string): string {
  return `factoryV2.decision.${id}`;
}

/**
 * The stations that call a model, for a given line.
 *
 * -----------------------------------------------------------------------------
 * WHY NOT ALL ELEVEN
 * -----------------------------------------------------------------------------
 *
 * Eleven calls a run is eleven times the bill for a shape nobody asked for, and
 * most stations have nothing to produce — `trigger` is a request arriving,
 * `continue` is a decision to stop.
 *
 * The rule is: a station calls a model when somebody needs to look at what it
 * produced.
 *
 *   · every DECISION station, because a gate with nothing in front of it is a
 *     button, not a decision. The person deciding "Requirements & scope" has to
 *     be reading a reading of the brief.
 *   · EXECUTE, when the line uses it, because that is the artifact.
 *   · VERIFY, when the line has an Execute to verify.
 *   · PLAN, when the line has an Execute — that is where the acceptance tests
 *     are written, and a test is exactly what "define how the decision will be
 *     executed" means when the thing being defined is a finish condition.
 *
 * -----------------------------------------------------------------------------
 * VERIFY WAS MISSING, AND THAT MADE THE WHOLE STATION A NO-OP
 * -----------------------------------------------------------------------------
 *
 * Added 2026-08-08. Feature Development's decisions sit at 3, 6 and 10, so this
 * returned [3, 6, 8, 10] and station 9 was walked past in about a second: the
 * ribbon lit it, the run recorded it, and NOTHING happened there. A station
 * called Verify that verifies nothing is worse than one that is absent, because
 * the interface reports it as done.
 *
 * It surfaced when `checkBuildability` was wired into station 9 and never ran
 * once on a real Feature Development run — the loop-back could not fire because
 * the station that decides it was never called.
 *
 * Only when the line HAS an Execute. Verifying a line that produced no artifact
 * would be a model asked to check something that does not exist, which is an
 * invitation to invent a verdict.
 *
 * For Feature Development that is stations 3, 6, 8, 9 and 10 — five calls. For
 * Code Review it is two, because that line has no Execute and so nothing for
 * Verify to read.
 */
export function modelStations(w: WorkflowType): number[] {
  const executeNo = functionNumber("execute");
  const verifyNo = functionNumber("verify");
  const planNo = functionNumber("plan");
  const decisions = w.decisions.map((d) => functionNumber(d.at));
  const set = new Set(decisions);
  const builds = w.uses.includes(executeNo);
  if (builds) set.add(executeNo);
  /* Verify reads what Execute stored. With no Execute there is nothing to read,
     and a station asked to check an artifact that does not exist will produce a
     verdict rather than admit the gap. */
  if (builds && w.uses.includes(verifyNo)) set.add(verifyNo);
  /* Plan writes the requirements and the acceptance tests. With no Execute
     there is nothing to accept, and generating tests for an artifact that will
     never exist produces a matrix of verdicts nobody can ever fill in. */
  if (builds && w.uses.includes(planNo)) set.add(planNo);
  return [...set].filter((n) => w.uses.includes(n)).sort((a, b) => a - b);
}

/**
 * Which Factory gate a station belongs to — FACTORY.md section 5.
 *
 * `workflow_artifacts.stage` is `check (stage between 1 and 8)` and it means the
 * GATE, not the station. A V2 run stores notes and files against it, so the row
 * has to say the true thing: an artifact from station 6 belongs to gate 3
 * Prebuild, which is the gate that covers stations 5 to 7.
 *
 * Gate 7 Document has no station behind it — it is the archive — so nothing maps
 * to it here and `packageRun` names it directly.
 */
export function gateForStation(station: number): number {
  if (station <= 1) return 1;      // trigger
  if (station <= 4) return 2;      // perceive · interpret · reconstruct
  if (station <= 7) return 3;      // evaluate · decide · plan
  if (station === 8) return 4;     // execute
  if (station === 9) return 5;     // verify
  if (station === 10) return 6;    // confirm
  return 8;                        // continue
}

/**
 * The note a station leaves behind — `station-03-interpret.md`.
 *
 * FLAT, with no directory. `isSafeArtifactName` refuses a `/` in an artifact
 * name, so `docs/03-interpret.md` was rejected by `workflowOutputKey` and every
 * note was silently dropped: the store threw, the catch logged, and a resumed
 * run had no context at all. The archive adds the `docs/` prefix when it packs.
 *
 * The `station-` prefix is what tells a note from a deliverable, since both are
 * stored against the same run and Execute's files sit at the same gate.
 */
export const STATION_NOTE_PREFIX = "station-";

export function stationNoteName(station: number): string {
  const id = FUNCTION_IDS[station - 1] ?? String(station);
  return `${STATION_NOTE_PREFIX}${String(station).padStart(2, "0")}-${id}.md`;
}

/** `station-03-interpret.md` -> `docs/03-interpret.md`, for the archive. */
export function archivePathForNote(filename: string): string {
  return `docs/${filename.slice(STATION_NOTE_PREFIX.length)}`;
}

/**
 * `station-03-interpret.md` -> 3. The inverse of `stationNoteName`.
 *
 * Returns 0 rather than throwing on anything that is not a station note: the
 * caller is deciding which header a file carries, and a name it cannot read
 * must fall through to the default rather than fail the whole archive.
 */
export function stationOfNote(filename: string): number {
  const m = filename.match(/^station-(\d{2})-/);
  return m ? Number(m[1]) : 0;
}
