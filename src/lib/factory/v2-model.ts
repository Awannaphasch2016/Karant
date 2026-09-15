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

import { V2_BUNDLE_SYSTEM, V2_DOCUMENTS_SYSTEM, V2_ISO_DOCUMENTS_SYSTEM } from "./v2-bundle.ts";


/**
 * How a V2 write identifies itself in `run_events.payload` and `ai_settings`.
 *
 * Spelled out in six places in `factory-v2/actions.ts`, three of them inside a
 * `payload` object — where a typo does not fail, it just produces an event that
 * no query for V2 will ever return. The audit trail would look thinner than the
 * run actually was, and nothing would say why.
 *
 * It is also the `component_id` `ai_settings` keys the per-org model choice on,
 * so the same string decides which model a station calls.
 */
export const V2_SOURCE = "factory_v2";


/**
 * The two `workflow_artifacts.stage` values V2 writes by number rather than
 * through `gateForStation()`.
 *
 * `stage` is the FACTORY's gate, 1–8. V2 has eleven stations and no gates, so
 * where a V2 row lands is a mapping decision, not a lookup — and both of these
 * were bare numerals at four call sites, including a `.neq("stage", 7)` whose
 * whole job is to keep the archive out of its own contents. Get that number
 * wrong and the ZIP packs the previous ZIP, which succeeds.
 */
export const DELIVERABLE_STAGE = 4;  // gate 4 Build — where Execute's files sit
export const ARCHIVE_STAGE = 7;      // gate 7 Document — the handed-over folder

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
    /*
      EXECUTE ADDED 2026-09-13. It had Verify and no Execute, which meant the
      line reviewed code and produced NOTHING — while `line-deliverable.ts`
      had always declared it a `"repository"`, a deliverable it could not make.
      That inconsistency is what this closes.

      What it produces is its OWN artifact — the reviewed change, as a
      repository — so Verify has something to build and the fix-loop
      (Execute -> Verify -> open items -> Execute) closes the way it does on
      `bug_fixing`. This is NOT the capability to run a CLIENT's existing
      repository: no line ingests one, and #152 is explicit that such a thing
      "should be scoped in deliberately or left out, never folded in quietly".
    */
    id: "code_review",
    uses: [1, 4, 5, 8, 9, 10, 11],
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
  /*
    THE NINE ISO DELIVERY DOCUMENTS — separated from `documentation` on
    2026-09-14. Same stations and the same three stops, chosen by the person
    who asked for it: a proven shape, and the decisions mean the same thing
    here — who and what the set is for, whether it is accurate and complete,
    whether to publish it. What differs is the deliverable, which is fixed at
    nine (`FIXED_DOCUMENT_SET` in line-deliverable.ts), and the prompt.

    It sits OUTSIDE the phase ladder in chain-plan.ts, so a chain may run it
    before requirement discovery or after feature development or code review
    without being told it is going backwards.
  */
  {
    id: "iso_documents",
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

/**
 * `station-02-` — everything before a note's station id, and the ONLY place the
 * number is formatted.
 *
 * IT IS ZERO-PADDED, and that padding was the bug. `runs/note-url.ts` wrote its
 * own `LIKE` pattern as `station-${station}-%`, which matches nothing for
 * stations 1 to 9 and matches correctly for 10 and 11 — so eight of the eleven
 * stations reported "no note is stored" on a note that was sitting in R2, and
 * the two that worked made the rule look right. Reported 2026-09-14 as
 * "I click Download this note (.md) but nothing happened".
 *
 * That file's own comment said the suffix must not be reconstructed "because a
 * reconstruction would have to know the naming rule in a second place". The
 * reasoning was right and it reconstructed the PREFIX anyway. So the prefix is
 * a function now, and there is no second place.
 */
export function stationNotePrefix(station: number): string {
  return `${STATION_NOTE_PREFIX}${String(station).padStart(2, "0")}-`;
}

export function stationNoteName(station: number): string {
  const id = FUNCTION_IDS[station - 1] ?? String(station);
  return `${stationNotePrefix(station)}${id}.md`;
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

/**
 * =============================================================================
 * WHAT EACH STATION IS ASKED TO DO
 * =============================================================================
 *
 * Moved here from `factory-v2/actions.ts` on 2026-08-09 so that ONE file answers
 * both halves of "what is this workflow": which stations it walks, and
 * what each of those stations is told. They were two files, and changing a
 * line's behaviour meant knowing which.
 *
 * -----------------------------------------------------------------------------
 * KEYED BY STATION, NOT BY LINE — AND THAT IS AN OPEN DESIGN QUESTION
 * -----------------------------------------------------------------------------
 *
 * Every line shares these. `incident_response`'s Evaluate is byte-identical to
 * `code_review`'s Evaluate, and it is arguable they should not be.
 *
 * Keying them by line INSTEAD would be worse, not better: ten lines use
 * `interpret` and nine of them want the same words, so a per-line table is nine
 * copies to keep in step and one place for them to drift apart. The shape that
 * would actually work is an OVERRIDE — the station brief by default, and a line
 * naming its own only where it differs.
 *
 * That is not built, deliberately. It needs three decisions nobody has made:
 * whether an override may replace the brief or only append to it, whether
 * `guards` must prove every override names a station the line actually uses,
 * and whether the override belongs in this file or in the database beside the
 * `runs.workflow_row` CHECK that already governs which lines exist.
 *
 * -----------------------------------------------------------------------------
 * THESE ARE STRINGS, AND THE BUNDLER IS WHY THEY CAN LIVE HERE
 * -----------------------------------------------------------------------------
 *
 * This module is imported by `FactoryV2.tsx`, which is `"use client"`. Prompts
 * are not secrets, but shipping four kilobytes of them to every browser would
 * be waste. They are plain `const` exports with no side effects, so they
 * tree-shake out of the client bundle — verified after the move by grepping the
 * built client chunks for a distinctive phrase rather than assuming.
 */
/** What each station is asked to do. Keyed by station id, not by number. */
export const STATION_BRIEF: Record<string, string> = {
  interpret:
    "State what is actually being asked for, in your own words. Then list every place the request is ambiguous or under-specified, as questions a person must answer. Do not resolve them yourself.",
  reconstruct:
    "Assemble the context this work would sit in: the stack implied, the conventions, and what it would touch. Name what you are assuming.",
  evaluate:
    "Weigh the request against goals, constraints and risk. Say what is in scope, what is out, and what is risky and why.",
  decide:
    "Propose one approach, and say plainly what you are choosing NOT to do, with the trade-off behind each choice.",
  plan:
    "Break the approach into ordered steps somebody else could carry out and check. Each step needs a visible finish condition.",
  /*
    Execute does NOT use this table. It goes through `V2_BUNDLE_SYSTEM`, because
    its output is not prose — it is a file list that has to survive
    `validateBundle` and land in R2 as separate objects.

    Its OWN prompt, not the Factory's. `BUNDLE_SYSTEM` forbids a build step,
    which is right for a document opened from `file://` and wrong for a
    repository somebody clones — and reusing it is why a brief asking for
    Next.js produced plain HTML. See v2-bundle.ts.
  */
  verify:
    "Check the artifact against the request. List what you verified BY READING, and separately list what cannot be verified without running it.",
  confirm:
    "Summarise what would ship, and what a person is accepting by approving it. Be specific about what remains unproven.",
};

export const STATION_SYSTEM = [
  "You are one station in a human-supervised workflow. You do one station's work and stop.",
  "",
  "You produce DRAFTS. You have no filesystem, no shell and no network: you cannot run, build,",
  "install, deploy or test anything, and no test has been executed. Never write that something",
  // guard-allow:no-overclaim — this is the SYSTEM PROMPT forbidding the phrase.
  "works, passes, is tested, or is production-ready. Say what you wrote and what remains unproven.",
  "",
  "Be concise and concrete. A person is reading this to make a decision, not to be reassured.",
].join("\n");

/*
  =============================================================================
  EXECUTE LOOPS ON ITSELF
  =============================================================================

  The source model marks EXECUTE — and only Execute — as recursive. It is the
  one station that is not finished when it has produced something once: a
  repository is built by adding to it.

  ---------------------------------------------------------------------------
  THE DANGEROUS PART IS NOT THE LOOP, IT IS THE STOPPING
  ---------------------------------------------------------------------------

  A loop that cannot tell progress from motion will run until the budget is
  gone, producing plausible variations of the same thing. `0001` anticipated
  this and the columns have been sitting unused ever since:

      open_items    jsonb not null default '[]'
      no_progress_iterations int not null default 0

  with the comment "Loop detector. The model may CLOSE an item but may not edit
  or remove one."

  ---------------------------------------------------------------------------
  THAT INVARIANT IS ENFORCED BY THE SHAPE, NOT BY A CHECK
  ---------------------------------------------------------------------------

  The list lives on the run. The model never receives it as editable text — it
  is shown ids and asked which it CLOSED, plus any new work it discovered. There
  is no field through which it could reword an item or make one vanish, so the
  rule holds because the contract offers no way to break it. A check would have
  to be remembered; a shape cannot be forgotten.

  Progress is therefore decidable: an iteration that closed nothing made none.
  Two of those in a row and the run stops and raises an `ask` with
  `reason = 'loop'` — a value 0001 defined for this and nothing has used.

  The FIRST iteration is exempt: it has nothing to close because it is what
  creates the list.
*/

export const EXECUTE_SYSTEM = [
  V2_BUNDLE_SYSTEM,
  "",
  "THIS STATION RUNS MORE THAN ONCE. Return the JSON object described above with",
  "two extra keys:",
  "",
  '  "closed": string[]  — ids of the open items you FINISHED this turn.',
  '  "open":   string[]  — work that remains, one short line each. New only.',
  "",
  "You are shown the open items by id. You cannot reword one and you cannot",
  "delete one: close it, or leave it. Claiming to have closed something you did",
  "not is the one failure this design cannot detect, and a person is reading the",
  "list.",
  "",
  "Return the COMPLETE file set every turn, not a patch. Files you do not",
  "mention are dropped.",
  "",
  "When nothing remains, return an empty `open`.",
].join("\n");

/**
 * THE DOCUMENTS TWIN OF `EXECUTE_SYSTEM` — #87 F9.
 *
 * Same loop contract (this station runs more than once, `closed` and `open`),
 * different deliverable. Built from the same suffix so the two cannot drift on
 * the loop half, which is the half `v2-loop.ts` and the rework ceiling depend on.
 */
export const EXECUTE_DOCUMENTS_SYSTEM = [
  V2_DOCUMENTS_SYSTEM,
  "",
  "THIS STATION RUNS MORE THAN ONCE. Return the JSON object described above with",
  "two extra keys:",
  "",
  '  "closed": string[]  — ids of the open items you FINISHED this turn.',
  '  "open":   string[]  — work that remains, one short line each. New only.',
  "",
  "You are shown the open items by id. You cannot reword one and you cannot",
  "delete one: close it, or leave it. Claiming to have closed something you did",
  "not is the one failure this design cannot detect, and a person is reading the",
  "list.",
  "",
  "Return the COMPLETE file set every turn, not a patch. Files you do not",
  "mention are dropped.",
  "",
  "When nothing remains, return an empty `open`.",
].join("\n");

/**
 * The `iso_documents` twin — the SAME loop suffix, by construction.
 *
 * Swapping the head of `EXECUTE_DOCUMENTS_SYSTEM` rather than restating its
 * tail means the part `v2-loop.ts` and the rework ceiling depend on (`closed`,
 * `open`, the complete file set every turn) cannot differ between the two
 * documents lines.
 */
export const EXECUTE_ISO_DOCUMENTS_SYSTEM = EXECUTE_DOCUMENTS_SYSTEM.replace(
  V2_DOCUMENTS_SYSTEM,
  V2_ISO_DOCUMENTS_SYSTEM,
);
