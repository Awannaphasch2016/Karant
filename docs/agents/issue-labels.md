# Issue labels

**Status: Proposed** — awaiting `anak-approve` + `nordize-approve` on
[Nordize/karant#25](https://github.com/Nordize/karant/issues/25). Until both
land, the migration below does not run and the old labels stay. #24 holds the
superseded earlier discussion.

Applies to every label an agent or a human touches on `Nordize/karant` issues.

---

## 1. Every label is durable or ephemeral

- **Durable** — what the issue *is about*: `bug`, `enhancement`, `question`,
  `proposal`, `dev-workflow`. Lives for the issue's whole life, never encodes
  state, may grow without ceremony.
- **Ephemeral** — the issue's *state machine*: added and removed as the issue
  moves, and the add/remove events are the signal stream later automation (or
  a Buzz-style chat surface) consumes via webhooks. A closed issue wearing an
  ephemeral label is a defect — except `wontfix`, the one ephemeral-terminal
  label.

State is nothing but the set of ephemeral labels worn. No assignees — a
person-label carries a verb, which an assignee cannot.

## 2. The inventory

| Label | Class | Meaning |
|---|---|---|
| `needs-triage` | ephemeral | Entrance state, applied to every new issue |
| `needs-info` | ephemeral | Blocked on input — never without a `[name]-comment` beside it |
| `ready-for-agent` | ephemeral | Fully specified; an AFK agent can take it |
| `ready-for-human` | ephemeral | Next move needs a human |
| `wontfix` | terminal | Will not be actioned. "Done" is just *closed*, no label |
| `[name]-comment` | ephemeral | Directed request: "you, respond in this thread" |
| `[name]-approve` | ephemeral | Self-asserted: "I'm satisfied with the direction as written" |
| `blocked-by:N` | ephemeral | Edge: blocked by issue N. Hard, confirmed dependencies only — see §4 |
| `bug` `enhancement` `question` `proposal` `dev-workflow` | durable | Topic |

Person-verbs are **closed at `comment` and `approve`** — discuss, inform and
review were folded into `comment` deliberately (the thread's request comment
carries the specifics). A new verb is a proposal, not an ad-hoc label.

## 3. The six rules

1. **Self-only approve.** `[name]-approve` is added only by its own name;
   `[name]-comment` is anyone's to add or remove, in either direction. This
   asymmetry is what makes two approves mean agreement.
2. **Stale-approval.** Whoever materially edits a proposal removes *all*
   `[name]-approve` in the same edit — the label equivalent of GitHub
   dismissing stale PR reviews.
3. **`needs-info` never travels alone** — at least one `[name]-comment` names
   who unblocks it, and whoever clears the last one flips the state label in
   the same breath.
4. **Agreement is a conjunction.** `anak-approve` ∧ `nordize-approve` → retag
   `ready-for-*`. Absence of an approve means only "not yet"; objection lives
   in the thread, visible as the issue not moving.
5. **Ephemeral hygiene.** Ephemeral labels come off at close; durable ones
   never encode state and never come off.
6. **Total state while deciding** (amended in, 2026-08-06, before any
   review). When an issue wears `proposal` + `needs-info` — awaiting
   agreement — every dev carries exactly one of `[name]-comment` or
   `[name]-approve` at all times, and the proposer registers their own
   approve at filing. Settled = every person-label is an approve; a bot
   needs no roster, and **whoever adds the last approve performs the
   retag in the same breath** (the rule-3 pattern, applied to approval). Absence of a person-label is a defined state only
   outside proposals, where it means "nothing pending from me". This
   dissolved a trade rule 4 had accepted: on a proposal, absence no longer
   conflates "hasn't looked" with "looked and objects". Scope note (amended
   with §4): rule 6 applies to issues in the *Awaiting-agreement cluster* —
   a proposal that is `blocked-by` another issue is Blocked, not deciding,
   and carries no person-labels until unblocked.

## 4. Edges: `blocked-by:N`

Inter-issue dependency is an **ephemeral label** `blocked-by:N` (N = the
blocking issue's number, no `#`). Anyone — human or agent — may add or
remove one: an edge asserts a fact, not a stance, so no self-only rule.

- **Coupling.** An open `blocked-by:N` ⇒ the issue wears `needs-info`. The
  `[name]-comment` naming who unblocks it lives on the *blocking* issue,
  transitively along the chain — measured live on #19 → #20 → #22, where
  the one human request (`nordize-comment` on #22) serves the whole chain.
- **Same breath.** Whoever closes a blocker removes the edge label from its
  dependents and flips their state in the same act. A `blocked-by:N` whose
  N is closed is a lint error; an edge label no issue wears gets deleted
  (garbage collection).
- **Hard edges only.** The store holds confirmed dependencies exclusively.
  Agent-inferred low-confidence relations stay *advisory* — drawn dashed in
  the work graph, never labeled — until a human confirms (label it) or
  dismisses (it vanishes). Keeps "nothing is blocking you" trustworthy.
- **What edges are not.** Sub-issues stay reserved for decomposition
  (the wayfinder pattern), never blocking — blocking is a DAG, sub-issues
  are a tree. Prose mentions are *input* for edge inference, never the
  store: measured on this tracker 2026-08-06, half of all cross-issue
  mentions were provenance or context, not dependencies.

### Derived views — computed, never stored

The **work graph** is rendered from labels alone: issues grouped into
**state clusters**, actor nodes whose out-edges are their **queues**, and
`blocked-by` chains giving **leverage** (what each action unblocks).
Cluster derivation, in precedence order:

```
closed / wontfix          → Terminal
blocked-by present        → Blocked
proposal + needs-info     → Awaiting agreement
ready-for-*               → Ready
otherwise                 → Dormant (no pending request)
```

No cluster is ever a label; if a rendering and the labels disagree, the
labels are right and the renderer has a bug.

Diagrams (decision tree + state machine, enlargeable):
<https://claude.ai/code/artifact/8a1a7012-aa10-44db-8227-68c922ce2a14> — note
the artifact is private to Anak's claude.ai account until shared from the
page's menu; the same state machine renders as mermaid inside #25 itself.

## Phase-1 amendments — 2026-08-12, single-owner mode (ADR-0003)

Adopted solo under single-owner mode; Nordize reviews at the daily sync.
Four amendments, from the tagging-system scenario test and the discussion it
fed:

- **A1 · Triage is an action, not a state.** `needs-triage` is retired from
  the inventory: classification-before-interaction (the intake spine) is the
  entrance, so issues born through the skill are triaged by construction.
  An issue born outside the skill is detected as *untriaged* by read-time
  validation (A4) — a derived verdict at read time, never a stored label.
- **A2 · Explicit owner-state.** Rule 6's total-state principle, applied in
  single-owner form (the W5 relabel had accidentally suspended it): every
  open, unblocked `proposal` wears exactly one of `needs-info +
  anak-comment` (undecided — on the owner's desk) or `anak-approve`
  (direction settled). Bare `proposal` is a **violation, not a meaning**:
  absence never carries state. Phase 2 restores rule 6 as written, for
  everyone.
- **A3 · Close reasons branch the unblock.** §4's same-breath rule gains the
  branch the substrate already records: a blocker closed as *completed* →
  dependents' edges removed and state flipped (genuinely unblocked); closed
  as *not planned* (or `wontfix`) → dependents are **flagged for re-triage,
  never silently unblocked** — their premise may have died with the blocker.
- **A4 · Reads validate.** Every work-graph read (intake's first step,
  frontier, render) validates the graph's shape before any interaction:
  total state present (A2), no stale edges (§4), no unknown person-verbs,
  and — on suspicion — verb additions checked against the GitHub timeline
  (rule 1 finally has a detector). Violations are reported in the read's
  output; repairs are proposed writes through the confirm gate, never silent
  fixes. When routing is unknown, the fallback is `[name]-comment` for every
  participant — an explicit "who needs to know?" that self-corrects as those
  who know flip their own label.

The custodian question these answer: in a pull-based world, **the read path
is the custodian of transitions** (ADR-0004).

## 5. Migration — gated on the approvals

Delete `good first issue`, `help wanted`, `invalid`, `duplicate`,
`documentation`, `Anak_audit`. Rename `dev workflow` → `dev-workflow`. Convert
`needs for upcoming demo` to a milestone. `docs/agents/triage-labels.md` needs
no remapping — every string the skills consume survives.

## 6. Where this file sits, and how maturity is tracked

It sits in `docs/agents/` because that is the layer `CLAUDE.md` points skills
at for tracker and label knowledge — the customization layer the
`/setup-matt-pocock-skills` run created for exactly this. It was briefly in
`preferences/` (2026-08-06, same day) and moved here because that folder's
charter is presentation-only and the consumers of label knowledge look here.

**Maturity is carried by the Status header at the top, not by location.**
Location encodes audience — who reads a file, and when. When #25 gets both
approves, the header flips to Adopted and the migration in §4 runs; nothing
moves. Only a rule that must be enforced on every turn, unprompted, would
ever earn a line in `CLAUDE.md` — that is a context-cost decision, not a
maturity one.

## 7. Status

Added 2026-08-06, while #25 awaits both approves. Amended twice the same
day: rule 6 (total state while deciding) — before any review, so the
stale-approval rule had nothing to strip — and §4 (the `blocked-by` edge
layer and derived work graph), validated first as a dry run on the live
backlog, on which the second amendment exercised rule 2 for real:
`anak-approve` was stripped from #25 with the body edit and re-registered.
The standard is being *operated* on the live backlog as a demonstration
while #25 stays open; every application is provisional until Nordize's
approve lands.

Amended 2026-08-12 under single-owner mode: A1–A4 above (triage-as-action,
explicit owner-state, close-reason branch, validating reads), adopted solo
per ADR-0003 and carried to the daily sync for Nordize's review. The A2
relabel and the tripwire filings run as a confirmed write batch; A4 lands in
the work-graph skill the same day.
