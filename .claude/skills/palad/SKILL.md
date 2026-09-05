---
name: palad
description: The PALAD protocol — acceptance-loop states, transitions, and the binding contract that resolves transitions to execution tooling. Use when running PALAD, deciding what state a unit of work is in, or when another skill needs the state/transition vocabulary.
---

# PALAD — the protocol layer

PALAD (Progressive Acceptance Loop Architectural Decomposition) runs every unit
of work through a small state machine. This skill is the protocol reference:
the states, the transitions, and the rule that keeps this layer independent of
any execution tooling.

**The layer rule: PALAD instruction files never name execution tooling.**
Transitions are resolved through [BINDING.md](BINDING.md) at run time; only
files under `bindings/` name the tools that execute them, and LEDGER.md's
historical rows may record which execution ran — data, not instructions. That separation is what makes the
execution layer swappable. `/palad-bind` checks the rule and performs swaps.

## What a unit is

**A unit is the span of work that one acceptance ranges over** — one set of
acceptance criteria in, one decision out. Nothing else defines it: not size,
not duration, not how many files it touches.

Three consequences make that usable:

- If part of it could sensibly be accepted on its own, it is **two** units.
- Two things that must be accepted together are **one** unit, however
  unrelated they look.
- Its identity outlives a session — that identity is what re-entry re-derives.

Forming a unit is a judgement made when the acceptance criteria are agreed.
The protocol says how a unit **splits** under repeated failure and
deliberately says nothing about how one is first carved; a refusal that is
partly a yes is usually a sign the carving was wrong.

## States

Every unit of work is in exactly one state, and a state claim requires
evidence — name what you can point at. No evidence means the unit is in the
earlier state.

| State | The unit of work has… | Evidence |
|---|---|---|
| INTENT | a raw request; acceptance undefined | the request itself |
| ACCEPTANCE_DEFINED | acceptance criteria and seams agreed | the written criteria; who agreed them, and who must accept the result — and by what rule |
| CANDIDATE | an attempted artifact | the artifact (diff, doc, draft) |
| VERIFIED | evidence in hand, red or green | the command run and its pasted output |
| ACCEPTED | every decider the rule names has decided | the decision on record, under the rule agreed for this unit — an incomplete decision is not this state |
| BOUNDARY_CLASSIFIED | a named failure mode | the classification + the runs supporting it |
| DECOMPOSED | a new sub-loop with its own acceptance | the sub-loop's criteria |
| MEASURED | its traversal recorded | a row in [LEDGER.md](LEDGER.md) |

## Transitions

Five edge classes:

- **Bound** — executed by whatever the active binding maps it to.
- **HUMAN** — a gate. Never bound to tooling; present a decision-ready
  brief and stop until decided. A brief is decision-ready only when it is
  digestible at a glance — rendered visually where the active binding provides
  a renderer — and states exactly what feedback is needed, answerable in one
  reply, and which human decides. A wall of text at a gate is a protocol
  violation, not a style choice. Where more than one person must decide, the
  gate holds the **set** of deciders and the rule for what counts as
  acceptance — see *Who accepts, and by what rule*. A refusal carries its
  reason — see *When work is refused*.
- **Retry** — VERIFIED-red back to CANDIDATE. Stays *inside* the bound
  execution: it is the convergence loop doing its job, not a state change.
- **UNBOUND** — no mapping exists. Stop and report it; an invented fallback
  here becomes a silent wrong answer in front of a client.
- **UNSETTLED** — an agreed acceptance criterion has stopped being true. Fires
  from any state, on *successful* progress rather than on failure: the work is
  going fine and, in going fine, has shown that something already agreed is
  wrong. Halt, brief the human, and take the affected unit back to INTENT —
  its acceptance is void, so no later state can be claimed. Never bound to
  tooling, for the same reason HUMAN never is.

| Transition | Class |
|---|---|
| INTENT → ACCEPTANCE_DEFINED | bound |
| ACCEPTANCE_DEFINED → CANDIDATE | bound |
| CANDIDATE → VERIFIED | bound |
| VERIFIED → CANDIDATE | retry (inside the execution) |
| VERIFIED → ACCEPTED | HUMAN |
| VERIFIED → BOUNDARY_CLASSIFIED | bound — after the retry budget is spent |
| BOUNDARY_CLASSIFIED → DECOMPOSED | bound |
| DECOMPOSED → ACCEPTANCE_DEFINED | bound — each sub-loop gets its own acceptance |
| ACCEPTED → MEASURED | protocol-internal: append the ledger row |
| MEASURED → INTENT | bound — the next unit of work |
| any state → INTENT | UNSETTLED — outside the loop; fires whenever an agreed criterion is found to be false |
| any state → MEASURED | HUMAN — the work is dropped. Skips acceptance; the row records the reason |
| VERIFIED → DECOMPOSED | HUMAN — a refusal accepting part of the work; the unit was carved wrong |

## Evidence rules

- Observable reality > deterministic verifier > model judgment > model
  self-assessment. Bind the strongest evidence available for each transition.
- A state change without evidence has not happened. "The tests should pass"
  leaves the unit in CANDIDATE.
- **The canary rule:** an acceptance check is untrusted until it has been
  watched rejecting something — break it on purpose, watch it go red, restore
  it. Record the canary in the ledger the first time a check is relied on.
- **A state claim names where its evidence is.** Not that evidence exists —
  *where*: the path, the row, the address. An acceptance that cannot point at
  its ledger row is visibly not an acceptance, which is the whole value of the
  rule: it turns an absence into something a reader trips over instead of
  something nobody notices. Added after an acceptance lived four days in a
  conversation and nowhere else, undetected because the rule below said the
  evidence must be durable without ever requiring anyone to say where it was.
- **Evidence is durable or it is not evidence.** It counts only if someone who
  was not present could later find it — a file, a published page, a ledger row.
  Criteria agreed only out loud, or output shown only in a conversation, stop
  existing when that conversation does, and a state resting on them was never
  really held. Write the evidence where it will outlive the session, or expect
  the unit to fall back.

## When work is refused

A refusal is not one outcome, it is three — and **the reason is the routing**,
so a bare "no" cannot be acted on. Ask for it, then dispatch:

- **"I don't believe the evidence."** Back to CANDIDATE, carrying the objection
  as input to the next attempt. Mechanically the retry path, reached from the
  gate instead of from a red check.
- **"It meets the criteria, but the criteria were wrong."** This is UNSETTLED
  arriving by a different door: the agreement is void, so the unit goes back to
  INTENT and its criteria are re-agreed.
- **"I no longer want this at all."** The unit is dropped: straight to
  MEASURED, skipping acceptance, with the reason in its row. Nothing is erased —
  a dropped unit still had a traversal, and that traversal is what the row
  records.

- **"Part of this is right, part is not."** Not a fourth route — evidence the
  unit was **carved wrong**. A unit is the span one acceptance ranges over, so
  if part of it could sensibly be accepted alone, it was always two units.
  Split it: the accepted part becomes its own unit, already holding its
  artifact and evidence; the rejected part becomes its own unit and takes one
  of the three routes above. Mechanically this is DECOMPOSED, reached from a
  gate instead of from repeated failure — the state that already exists for
  "this should have been more than one unit".

Only the third route needed anything new, and the split needed no new state at
all. The rest are existing paths that were simply unreachable from a gate.

## What this protocol declines, and where each lives

Three adjacent jobs are deliberately not this protocol's. Each is named here
rather than left silent, because a protocol that says nothing about a question
does not decline it — it invites an agent to invent an answer.

**Isolating concurrent work, and merging it.** Two workers touching the same
files is version control's problem, and reconciling their edits afterwards is
a merge. The protocol has no ownership, no claim and no lock, and adding any
would duplicate a solved mechanism. **Who is working on which unit** is
likewise not held here: that is an assignment, and assignments live in the
work graph.

**Priority — which unit to do first.** Ordering by dependency is a shared
fact; ordering by importance is a personal one, and two people may hold
different orderings over the same work without either being wrong. Priority is
therefore personal input to a computed view, never a fact this protocol
stores.

**Cross-unit ordering**, in the detail it needs:

The protocol describes **one** unit's lifecycle and deliberately holds no
relation between units. When one piece of work cannot start until another
finishes, that fact belongs in one of three places, depending on when it is
known:

- **Known before starting** — it is a dependency in the work graph, which is
  the store built to hold exactly that, and keeping it there is what lets the
  protocol stay swappable.
- **Part of what "done" means** — it is an acceptance criterion, and the unit
  cannot be verified until it is met.
- **Discovered mid-flight** — it is UNSETTLED: the assumption that this unit
  could stand alone has just broken.

A waiting state is deliberately *not* added. It would duplicate the work graph
and put the same fact in two stores that could disagree.

## Who accepts, and by what rule

Both the set of deciders **and the rule for what counts as acceptance** are
agreed at the same moment as the acceptance criteria, by the same people, before anyone
knows how the work will turn out. That ordering is the whole safeguard: a rule
fixed in advance cannot be tuned afterwards to produce a wanted answer.

- **Default: unanimous to accept; any single refusal routes to the dispatch.**
  Strictest, so loosening it is always a deliberate act.
- **Other rules are legitimate when chosen on purpose** — one owner decides
  while others advise, when moving matters more than consensus; or unanimity
  required to *refuse*, when a lone objection should open a discussion rather
  than end one. The protocol imposes no governance style; it only insists the
  style be named before the work starts.
- **Silence is never approval, under any rule.** A rule that lets absence pass
  is not a rule, it is a gap.
- **An incomplete decision leaves the unit where it is.** Waiting is not a
  state — the evidence really is still in hand, and only the decision is
  outstanding.

## When UNSETTLED fires

**The threshold: a discovery that would change an already-agreed acceptance
criterion.** Not every surprise — surprises are ordinary. The test is whether
what was found makes something already agreed false.

- **Doubt does not halt.** Three outcomes, not two: an obvious conflict halts
  now; a doubtful case is written down and raised at the next stop already
  scheduled; anything else proceeds. If doubt halted, halts would become noise
  and a reader would learn to wave them through, which destroys the signal the
  rule exists to carry.
- **Follow the broken agreement, not the schedule.** A criterion agreed for
  work not yet started is still an agreement, and breaking it is raised
  immediately — that is the cheapest moment to re-aim or cancel that work,
  because nothing has been built. Raising is not the same as halting: halt only
  when the broken criterion covers the unit in flight or one already accepted.
- **An acceptance is never un-made.** A unit that passed its gate passed
  it on the evidence available then, and the ledger appends rather than
  rewrites. So the row stands and a following row records which criterion was
  superseded and why; the repair is new work, not an erasure of old work.

## The shared view

One view of the work, **assembled when someone asks for it** rather than
maintained on a schedule. It has two halves, and they differ in where they come
from:

- **The objective half** is derived from the store of record and reconstructed
  on demand, so it is current by construction and there is nothing to keep
  fresh.
- **The narrative half** — the plan, the current focus, why a direction was
  taken — is derivable from nothing, because it is exactly what the store of
  record does not hold. It therefore has a durable home of its own and is read
  from there like any other record.

Any published rendering is a **cache**: free to look at, stamped with when it
was made, and never a source. If a rendering and the records disagree, the
records are right. Reconstructing answers the question and refreshes the cache
in the same act, so no traversal owes the view anything.

There is deliberately **no refresh duty**. An earlier version of this section
required closing traversals to republish the view; that existed only because a
cache was mistaken for the store, and it made freshness depend on someone
else's work finishing. Where the halves live and what reconstructs them is the
binding's to say.

## Files on this layer

- [BINDING.md](BINDING.md) — which binding is active, and the contract every
  binding must satisfy.
- `bindings/` — the mappings themselves, one file per execution layer.
- [LEDGER.md](LEDGER.md) — one row per traversal: the cross-run evidence that
  drives the next decomposition (PALAD §12).
