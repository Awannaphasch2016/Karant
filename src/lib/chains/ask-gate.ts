/**
 * MAY A CHAIN WALK PAST A QUESTION NOBODY ANSWERED? — #87 F7/F12.
 *
 * -----------------------------------------------------------------------------
 * MEASURED 2026-08-28, TRAIL 1: IT DID
 * -----------------------------------------------------------------------------
 *
 * Ask `e6c1df17` was OPEN — reason `loop`, "Execute stopped making progress
 * with 12 item(s) still open" — its run was `blocked_ask`, and `/api/chains/walk`
 * ran station 10 anyway. The chain then reached `done` while the ask sat open
 * with a deadline still in the future: the `/asks` surface said "waiting on
 * you" about a question whose run had already finished.
 *
 * A DECISION stop was already a gate. An ASK stop was only a pause, because
 * nothing on the chain path ever read the `asks` table.
 *
 * WHY A PURE FUNCTION. The route can only be exercised with a database and a
 * vendor; this decision can be exercised with neither, and it is the half that
 * must not be wrong. Same rationale `nextStep` carries.
 *
 * WHY IT READS THE TABLE RATHER THAN `runs.status`. 0056 lets a stalled loop
 * raise its OWN ask. The row is the fact; `runs.status` is a label that can lag
 * it, and a gate built on the label opens whenever the label is late.
 *
 * WHAT THIS DELIBERATELY DOES NOT DO — the second half of F12. The finding
 * proposed that a completing line "resolves-or-voids its open loop-asks". It
 * must not, for two reasons that agree:
 *
 *   · AUTHORITY. `asks`' UPDATE policy (0003, `answer`) requires
 *     `karant_clearance(org_id) >= ask_required_rank(reason, risk_keys)`. A
 *     walk running as an ordinary caller would have the update REFUSED — and
 *     PostgREST reports a refused write as success affecting zero rows, so the
 *     void would appear to work and change nothing.
 *   · MEANING. An ask exists because a person's judgement was wanted. Closing
 *     it on their behalf to let the machine continue answers the question
 *     "may we skip you?" with "yes", silently.
 *
 * So F12's symptom is closed by PREVENTION: with this gate, a line cannot
 * reach line-complete while one of its asks is open, so no chain finishes
 * `done` over an open ask. The ask stays open until a person answers it.
 *
 * KNOWN CONSEQUENCE, STATED RATHER THAN DISCOVERED LATER: nothing in this
 * codebase sets `asks.state = 'expired'`. The state is in 0001's CHECK and
 * `deadline` is a column, but no reaper implements it — so an unanswered ask
 * blocks its chain indefinitely. That is the honest behaviour of a stop, and
 * it is REPORTED (`stoppedBecause: "ask_open"`, with the ask's id, headline and
 * deadline) rather than presenting as a hang. Recorded as a gap.
 */

export type OpenAskRow = {
  id: string;
  headline?: string | null;
  reason?: string | null;
  deadline?: string | null;
};

export type AskGate =
  | { stop: false }
  | { stop: true; kind: "unreadable"; message: string }
  | { stop: true; kind: "ask_open"; ask: OpenAskRow; openAsks: number };

/**
 * @param rows  asks for this run with `state = 'open'` — already filtered by
 *              the query, so a row's presence IS the fact.
 * @param error the read's error, if any.
 *
 * A READ FAILURE STOPS THE WALK. "I could not tell whether a person is waiting"
 * is not "nobody is waiting", and only one of those is safe to continue on.
 * This is the same rule the spend fuse follows, for the same reason: the
 * silent direction is the dangerous one.
 */
export function askGate(
  rows: readonly OpenAskRow[] | null | undefined,
  error?: { message: string } | null,
): AskGate {
  if (error) {
    return {
      stop: true,
      kind: "unreadable",
      message: `Cannot tell whether this run is waiting on a person: ${error.message}`,
    };
  }
  const open = rows ?? [];
  if (open.length === 0) return { stop: false };
  return { stop: true, kind: "ask_open", ask: open[0], openAsks: open.length };
}
