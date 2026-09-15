/**
 * The Software Factory's three axes, in one place.
 *
 * ---------------------------------------------------------------------------
 * ROWS · STATIONS · GATES — AND WHICH ONE CARRIES AUTHORITY
 * ---------------------------------------------------------------------------
 *
 * `docs/spec/FACTORY.md` §2 is the reference. In short:
 *
 *   WORKFLOWS         `runs.workflow_row`     6 values   a label
 *   STATIONS          `runs.current_function` 1–11       a label, explicitly
 *   GATES             `run_gates.stage`       1–8        THE ONE THAT GATES
 *
 * Only the third is authoritative, and it does not live on `runs` for a
 * specific reason: 0008 grants table-level UPDATE there and the agent cage on
 * that table has an escape clause letting an agent write its own run. 0047 put
 * the gate in its own table whose cage has no escape clause, so "a gate is
 * opened by a human, or it is not opened" is enforced by Postgres rather than
 * by an `if` a refactor can drop.
 *
 * ---------------------------------------------------------------------------
 * EVERY LIST HERE MIRRORS A `CHECK` CONSTRAINT
 * ---------------------------------------------------------------------------
 *
 * `WORKFLOW_ROWS` is `runs.workflow_row`'s constraint from 0001; `LIVE_STATES`
 * is a subset of `runs.status`'s. They are copies, and a copy drifts — so
 * anything unlisted must render RAW rather than fall back to a guessed label.
 * An unknown value is a schema change, and inventing wording for it hides that.
 */

/**
 * `runs.workflow_row` — the CHECK, widened from six to ten by `0055`.
 *
 * Order is the floor's row order, so the original six keep their positions and
 * the four added lines follow. They are separated below because the distinction
 * is real and load-bearing: the first six are software delivery and the Factory
 * runs them end to end; the last four come from the same model and have never
 * been exercised by an actual run.
 *
 * `db-checks` check 9 compares this array against the LIVE constraint, reading
 * `pg_constraint` rather than the migration file — a migration written and
 * never applied would otherwise agree with itself perfectly. The file header
 * says a copy drifts; this is the copy it was talking about.
 */
export const WORKFLOW_ROWS = [
  "requirement_discovery",
  "documentation",
  /* 0081 — the nine ISO delivery documents, separated from documentation. */
  "iso_documents",
  "feature_development",
  "code_review",
  "bug_fixing",
  "incident_response",
  /* 0055 — the non-software lines. Same eleven stations, same three-decision
     shape; what differs is that nothing has run one yet. */
  "project_coordination",
  "customer_support",
  "accounting_finance",
  "sales_deal_closing",
] as const;

export type WorkflowRow = (typeof WORKFLOW_ROWS)[number];

/** `t()` key for a workflow. Data value in, key out — never a label. */
export function rowLabelKey(row: string): string {
  return `factory.row.${row}`;
}

export function isKnownRow(row: string | null): row is WorkflowRow {
  return row !== null && (WORKFLOW_ROWS as readonly string[]).includes(row);
}

/**
 * On the floor — a subset of `runs.status`.
 *
 * Shared with `/agents`, which defined it first and named the same three. Two
 * copies of this list would disagree the first time a status was added, and the
 * disagreement would present as a run vanishing from one page and not the other.
 */
export const LIVE_STATES = ["queued", "running", "blocked_ask"] as const;

/**
 * The eight gates, in order. `stage` is 1-based, so index 0 is gate 1.
 *
 * `costs` marks the gates that call a model. It drives one line of copy and
 * nothing else — the actual spend comes from `runs.spend_usd`, which the
 * database owns. A junior needs to learn that Build costs money and Draft does
 * not BEFORE running something expensive, which is why it is on screen at all.
 */
export const GATES = [
  { stage: 1, key: "draft", costs: false },
  { stage: 2, key: "review", costs: true },
  { stage: 3, key: "prebuild", costs: true },
  { stage: 4, key: "build", costs: true },
  { stage: 5, key: "validate", costs: false },
  { stage: 6, key: "release", costs: false },
  { stage: 7, key: "document", costs: false },
  { stage: 8, key: "monitor", costs: false },
] as const;

export const GATE_COUNT = GATES.length;

export function gateLabelKey(stage: number): string {
  const gate = GATES.find((g) => g.stage === stage);
  return gate ? `factory.gate.${gate.key}` : "factory.gate.unknown";
}

/**
 * Which gate a run is at, from its gate log.
 *
 * `run_gates` is APPEND-ONLY and deliberately has no unique key on
 * `(run_id, stage)`: a failed Validate sends a run back to gate 3, so a gate is
 * legitimately opened more than once. The current gate is therefore the stage
 * of the LATEST row, never `max(stage)` — a run that looped back would
 * otherwise still claim to be at the furthest gate it ever reached.
 *
 * No rows means gate 1. Drafting is where a run begins, and it begins there
 * without anyone having pressed anything.
 */
export function currentGate(rows: readonly { stage: number }[]): number {
  return rows.length ? rows[0].stage : 1;
}

/**
 * `t()` keys for the eleven stations, in `runs.current_function` order.
 *
 * Lived as a private copy in `/agents/page.tsx`, and a second copy appeared in
 * the run detail page the day it was written — with the wrong prefix, which
 * rendered `agents.fn.continue` on screen where a station name belonged. A key
 * that does not resolve prints itself, so the bug is visible; the next one
 * might not be.
 *
 * NOT the same keys as `factoryV2.function.*`. Those describe what a function
 * IS, for somebody meeting the model; these are short labels for a ribbon. Two
 * audiences, two strings, one list of eleven.
 */
export const STATION_LABEL_KEYS = [
  "agents.function.trigger",
  "agents.function.perceive",
  "agents.function.interpret",
  "agents.function.reconstruct",
  "agents.function.evaluate",
  "agents.function.decide",
  "agents.function.plan",
  "agents.function.execute",
  "agents.function.verify",
  "agents.function.confirm",
  "agents.function.continue",
] as const;

/**
 * The per-run ceiling `0001` gives a run, in USD.
 *
 * A COPY of `runs.budget_usd`'s default, and copies drift — which is why
 * `db-checks` compares this against the live column default rather than trusting
 * the comment. It is here because 0070 makes `startRun` create a chain of one,
 * and that chain needs a ceiling: left unset it would take 0065's $25 default
 * and a single hand-started run would silently acquire five times the headroom
 * it has always had.
 *
 * This module is plain, not `"use server"`, so a constant may live in it —
 * CLAUDE.md: "Every export from a `"use server"` module must be an async
 * function … `tsc` has nothing to say about it, so typecheck passes and build
 * fails."
 */
export const RUN_BUDGET_USD = 5.0;
