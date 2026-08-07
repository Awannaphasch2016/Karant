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
  /** True when `runs.workflow_row` already accepts this line — 0001's CHECK. */
  inFactory: boolean;
  decisions: DecisionPoint[];
};

export const WORKFLOW_TYPES: WorkflowType[] = [
  {
    id: "bug_fixing",
    uses: [1, 2, 4, 5, 7, 8, 9, 10, 11],
    inFactory: true,
    decisions: [
      { id: "root_cause_unclear", at: "evaluate" },
      { id: "fix_approach_uncertain", at: "plan" },
      { id: "risky_change_approval", at: "confirm" },
    ],
  },
  {
    id: "feature_development",
    uses: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    inFactory: true,
    decisions: [
      { id: "requirements_scope", at: "interpret" },
      { id: "design_tradeoffs", at: "decide" },
      { id: "release_readiness", at: "confirm" },
    ],
  },
  {
    id: "code_review",
    uses: [1, 4, 5, 9, 10, 11],
    inFactory: true,
    decisions: [
      { id: "risk_impact_judgment", at: "evaluate" },
      { id: "approval_rejection", at: "confirm" },
    ],
  },
  {
    id: "incident_response",
    uses: [1, 2, 4, 5, 6, 7, 8, 9, 10, 11],
    inFactory: true,
    decisions: [
      { id: "severity_priority", at: "evaluate" },
      { id: "mitigation_strategy", at: "decide" },
      { id: "communication_closure", at: "confirm" },
    ],
  },
  {
    id: "requirement_discovery",
    uses: [1, 2, 3, 4, 5, 6, 11],
    inFactory: true,
    decisions: [
      { id: "need_validation", at: "interpret" },
      { id: "solution_approach", at: "decide" },
      { id: "what_not_to_build", at: "decide" },
    ],
  },
  {
    id: "documentation",
    uses: [2, 3, 4, 7, 8, 9, 10, 11],
    inFactory: true,
    decisions: [
      { id: "audience_scope", at: "interpret" },
      { id: "accuracy_completeness", at: "verify" },
      { id: "publish_update_decision", at: "confirm" },
    ],
  },
  {
    id: "project_coordination",
    uses: [1, 4, 5, 6, 7, 9, 10, 11],
    inFactory: false,
    decisions: [
      { id: "priorities_resources", at: "evaluate" },
      { id: "risk_dependency", at: "decide" },
      { id: "scope_timeline_changes", at: "confirm" },
    ],
  },
  {
    id: "customer_support",
    uses: [1, 2, 3, 4, 5, 6, 8, 9, 10, 11],
    inFactory: false,
    decisions: [
      { id: "escalate_or_resolve", at: "decide" },
      { id: "compensation_decisions", at: "decide" },
      { id: "sensitive_case_handling", at: "confirm" },
    ],
  },
  {
    id: "accounting_finance",
    uses: [1, 2, 3, 4, 5, 6, 8, 9, 10, 11],
    inFactory: false,
    decisions: [
      { id: "exception_handling", at: "evaluate" },
      { id: "policy_compliance", at: "decide" },
      { id: "approve_reports", at: "confirm" },
    ],
  },
  {
    id: "sales_deal_closing",
    uses: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    inFactory: false,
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
 *
 * For Feature Development that is stations 3, 6, 8 and 10 — four calls, the same
 * order of cost as the existing Factory's three paid gates. For Code Review it
 * is two, because that line has no Execute.
 */
export function modelStations(w: WorkflowType): number[] {
  const executeNo = functionNumber("execute");
  const decisions = w.decisions.map((d) => functionNumber(d.at));
  const set = new Set(decisions);
  if (w.uses.includes(executeNo)) set.add(executeNo);
  return [...set].filter((n) => w.uses.includes(n)).sort((a, b) => a - b);
}
