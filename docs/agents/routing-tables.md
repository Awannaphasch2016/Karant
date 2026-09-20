# The two routing tables — units, decision types, and where things land

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

Anak, 2026-09-20, correcting a false choice I had offered (decision type OR
capability): **both, as a pipeline.**

```
work arrives
   ↓
CAPABILITY      → which unit can do this
   ↓
the unit works
   ↓
DECISION TYPE   → is a human owed a judgment, and which kind?  (null is a value)
   ↓
(capability × decision type) → WHICH ROOM ON THE DESK
```

**Two tables, two owners.** The unit owns what it can do and what it can raise.
The **desk** owns where things land. If each unit chose its own destination the
desk would stop cohering — every new unit inventing a placement, every sign
meaning slightly less. Placement is a desk rule; raising is a unit's.

---

## Table 1 · Decision types — DERIVED, not invented

The factory already declares 29 decision points (`0060`, `v2-model.ts`). They
are not 29 types. Grouped by the station they attach to, they collapse to six —
and the station is the right key, because it is *what the person is being asked*,
not *what the work is about*.

| type | at | n | the question | example points |
|---|---|---|---|---|
| **Scope** | `interpret` | 4 | what is being asked; what is in and out | `requirements_scope` · `need_validation` · `audience_scope` ×2 |
| **Assessment** | `evaluate` | 6 | how serious, how ranked, does it qualify | `severity_priority` · `risk_impact_judgment` · `qualification_judgment` · `priorities_resources` · `root_cause_unclear` · `exception_handling` |
| **Direction** | `decide` | 9 | which way; what trade-off; what NOT to build | `design_tradeoffs` · `what_not_to_build` · `solution_approach` · `escalate_or_resolve` · `policy_compliance` · `pricing_terms_approval` · `mitigation_strategy` · `risk_dependency` · `compensation_decisions` |
| **Approach** | `plan` | 1 | how, when the route is unclear | `fix_approach_uncertain` |
| **Accuracy** | `verify` | 2 | is this right and complete | `accuracy_completeness` ×2 |
| **Approval** | `confirm` | 9 | may this go out | `approval_rejection` · `release_readiness` · `risky_change_approval` · `publish_update_decision` ×2 · `sensitive_case_handling` · `scope_timeline_changes` · `communication_closure` · `close_or_walk_away` · `approve_reports` |
| **None** | — | — | the agent is sure enough to act | *the null case, and it is a VALUE* |

**`None` is the load-bearing row.** It makes the auto-run branch a row in this
table rather than a special path around it, which is the tiered cascade Anak
scouted: a cheap tier clears the obvious, only the middle band escalates, and
*which band* IS the decision type. It is also where a confidence signal would
attach — if a judgment is confident enough, `None`; if not, the uncertainty is
itself the routing answer. **Unbuilt, and gated on a calibration certificate:
an uncalibrated confidence carried into a routing decision is a guess wearing a
number.**

## Table 2 · Units — capability, and what each can raise

Only the first row exists. The rest are named from work that already happens
under no name — 190 subagent launches, one description ever repeated.

| unit | capability | can raise | state |
|---|---|---|---|
| `recon` | investigate against primary sources | — (returns a file) | **BUILT** — `.claude/agents/recon.md` |
| `factory` | run a line to a deliverable | Scope · Direction · Accuracy · Approval | exists as the V2 machine; not a named unit |
| `ops` | fleet, venues, cost, liveness | Assessment · Direction | unnamed — this is what I do ad hoc |
| `semantic` | vocabulary: mint, rename, reconcile | Direction · Approval | `/semantic-alignment` is the procedure; no unit |
| `triage` | what is next, and for whom | Assessment | `toc` + `/work-graph` exist; no unit |
| `deliver` | hand an artifact to a recipient | Approval | `tg-send` exists; no unit |

## Table 3 · The desk — (capability × decision type) → room

Rooms that exist today: `semantics` · `fleet` · `priorities` · `opslog` ·
`receipts` · `General`.

| capability ↓ · decision type → | Scope | Assessment | Direction | Approach | Accuracy | Approval | None |
|---|---|---|---|---|---|---|---|
| `factory` | `priorities` | `priorities` | `priorities` | `priorities` | `priorities` | `priorities` | `opslog` |
| `ops` | — | `fleet` | `fleet` | `fleet` | `fleet` | `fleet` | `opslog` |
| `semantic` | `semantics` | `semantics` | `semantics` | — | `semantics` | `semantics` | `opslog` |
| `triage` | — | `priorities` | `priorities` | — | — | — | `opslog` |
| `deliver` | — | — | — | — | — | `receipts` | `receipts` |
| `recon` | — | — | — | — | — | — | `opslog` |

Two things this makes visible that prose did not:

- **`None` always goes to `opslog`.** An agent acting without asking still
  leaves a trace, in one place, which is what makes unattended work auditable
  rather than invisible. `deliver` is the exception: a send is a receipt.
- **Most of the grid is empty, and that is information.** `ops` raises no Scope
  because infrastructure work is not scoped by a person; `deliver` raises only
  Approval because everything before the send is somebody else's decision.

## What this replaces

A hard-wired `replyThread` in the bot that answers wherever a message arrived.
That is a **transport default**, not a routing decision — right often enough to
hide that it was never decided. Under these tables the thread of origin becomes
the FALLBACK for work whose pair has no room, not the rule.

## Unbuilt, and stated

Nothing reads these tables. They are prose describing a router that does not
exist — `habitual` on the enforcement grade, like almost everything else. The
first structural step is the smallest: make `tg-room post` take a
`(capability, decision-type)` pair instead of a room name, so the desk table is
consulted rather than remembered.
