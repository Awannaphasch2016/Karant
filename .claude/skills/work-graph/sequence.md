# sequence — from a complete gap census to a defensible order

Minted 2026-08-30 at the sponsor's word. The pattern it implements is his:
**gap found → census → close plan**, with the return edge ToC insists on and
most people drop.

Named `sequence` rather than `cycle-analysis` because **cycles are a condition
it handles, not its subject** (sponsor's correction): the mode orders
interdependent work whether or not the graph has knots. The enumeration station
is `census`, not `sweep` — "sweep" already means label hygiene here (#57) and
rule-prose repair in `/semantic-alignment`, and a fourth sense would be the
mis-mint this house made once already (CONTEXT.md: Gap, the refusals).

Vocabulary this mode is written in, defined in CONTEXT.md and NOT restated
here: **Gap** (judged vs derived) · **Knot** · **Bootstrap cut** · **Cadence**
(silence as a stop) · **Slack** · **Constraint**.

## Why the first station exists

A mode that accepts a list and emits a confident order is the
verifies-nothing shape: **a missing gap does not produce a wrong-LOOKING
order, it produces a plausible one.** So the planner closes over it —
`sequence` may never emit an order without a coverage declaration. Coverage is
the first station's whole output, and it is stated even when it is poor.

## The stations

**1 · census — enumerate a DECLARED population**
- Say what the population IS before counting it. Sources, each named:
  the tracker (open issues, milestones), the session's own commitments,
  `docs/record/lens-runs.md`, the board's queue, standing asks, and the
  derived findings from any structural work since the last run.
- Classify every item as **judged** or **derived** (CONTEXT.md: Gap). The
  split is not decoration: it says who can find more of that kind.
- Print **coverage**: sources swept · sources EXCLUDED with reasons · the
  admission that unswept sources make everything downstream provisional.
  A refused or unreachable source is ABSENT, never silently zero.
- Done when: the population is stated, every item is classified, and the
  exclusions are named.

**The standing capture file — `docs/record/gaps.jsonl`**

It is a census source, and it is the only one that is already classified:
each line carries `kind: "judged" | "derived"` as `/gap` recorded it at the
moment of noticing. Read it with `node scripts/gap.mjs list` (or
`list --kind derived`); it is append-only, so a line is never removed and a
gap closed since capture is reported as closed rather than dropped.

Sweeping it is not optional and not sufficient. Not optional: it is the only
source that holds gaps nobody filed anywhere else — that is why it exists.
Not sufficient: it holds only what someone thought to type, so the other
sources above are still swept, and a census that names this file alone
declares poor coverage and says so.

**2 · structure — build the graph, condense the knots**
- One edge per dependency, each carrying its REASON in the sponsor's terms
  ("X waits on Y because…"). An unlabelled edge is an assertion with no
  handle and is not admissible.
- Find the knots (strongly connected components). Condense each to one node;
  what remains is always acyclic — the ordering was never the hard part.
- For every knot, name the **bootstrap cut**: which item gets done crudely,
  by hand, outside the process it is meant to establish. Mark it as a
  PROPOSAL; the cut is a judgement the sponsor may overturn.
- Edges are the agent's reading of the sponsor's work, so the whole station
  is a proposal to be corrected — say so in the output.

**3 · order — ToC, out loud**
- Name **the constraint**: the item or knot that governs the rest.
- Order by what the constraint releases, not by discovery order or appetite.
- Say what is **subordinated** (worth doing, waits) and what is **elevated**
  (worth spending slack on now).
- Every position carries its reason and, where it exists, its cut.
- Nothing here overrides a goal's calendar: a delivery pin is a fact, not a
  priority.

**3b · lanes — the width, not just the line** *(added 2026-08-31)*

An order alone cannot answer "how many of these can run at once", and it looks
as though it can: a reader takes the top three and starts them, when two of the
three may sit in one chain. So station 3 does not finish at a ranked list.

- Cut the graph into **lanes** (CONTEXT.md: Lane) — chains that share no
  dependency edge, each workable start to finish by one seat.
- State the **width** (CONTEXT.md: Width) — the largest set with no edge among
  its members. This is the ceiling, and it is a fact about the graph.
- Then state the three bounds SEPARATELY, because they are three different
  things and only the first is in the graph:
  1. **width** — what the dependencies permit
  2. **seats** — how many branches have a worktree (`npm run family`, the `⑂`
     column). Two lanes cannot run on one seat
  3. **shared mutable resources** — two lanes with no edge between them still
     collide if both edit the same file, and the build is the common one: a
     lane touching `scripts/guards/` or a message dictionary red-lights every
     other lane's commit. **This bound has no representation in the graph and
     must be checked by hand at every cut.**
- Where the constraint is a freeze or a date, say which lanes are FROZEN and
  which are free. A frozen lane is not a lane that is slow; it is a lane that
  cannot legally start, and the difference decides what to do this afternoon.

**4 · repeat edge — declare when this dies**
- ToC's fifth step, which is the one everyone skips: *if the constraint is
  broken, go back to step one — do not let inertia become the constraint.*
- Declare the **cadence** that re-runs this: on event (a gap filed, a
  constraint closed) or on schedule. Silence is a stop: a re-run that finds
  no new gaps and no changed order emits no signal and costs nothing.
- State what evidence would change the order, so a reader can falsify it
  without re-running.

## Output

Prose is the floor. A rendered graph is warranted when the population exceeds
what a reader holds at once (~12 items) or when any knot has more than two
edges — drawn per `/explain-visually`'s rules, from a checked-in edge list and
never hand-drawn, because a hand-drawn graph rots exactly as the board did.

## What this mode refuses

- To emit an order without a coverage declaration.
- To draw an edge it cannot give a reason for.
- To rank inside a knot instead of cutting it.
- To treat a captured concept as a closed gap — **capture masquerades as
  closure**, and a glossary entry with nothing built against it is still open.
- To decide what the sponsor should want. It orders; it does not choose goals.
- **To report width as capacity.** Width is what the graph permits; seats and
  file collisions are what the world permits, and a plan quoting the first as
  though it were the third sends four agents at two worktrees.

## Pushed items (armored 2026-08-31)

The sponsor may **push** an item — elevate it above where this mode placed it
(CONTEXT.md: Push). A push is not an override: the ordering's objection stays
on the record beside it, so a later reader sees both what was advised and what
was chosen. Render a pushed item in its new position, marked, with the position
it was given and the reason it was placed there. An ordering that quietly
absorbs a push has destroyed the only evidence that the two disagreed.

In prose this mode is **work-graph-sequence**, never bare "sequence" — that word
belongs to the sequence diagram.
