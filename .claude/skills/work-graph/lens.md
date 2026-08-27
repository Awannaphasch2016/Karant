# lens — an ordered slice, under YOUR priorities, leaving no trace

The subjective half of the graph, run as a **process, never a state** (the
#48 reframe, 2026-08-26): priorities arrive as arguments in the ask, the
ordering is computed against a fresh read, the answer is given, and nothing
persists — no file, no label, no cache. `docs/plan.md` remains the only
durable trace of subjectivity, updated at the close of work; a lens answer is
mid-work and disposable by design. A stale stored priority would read as a
current one, which is worse than none.

Read-only, structurally: the only seam this mode opens is
[read-ops.md](read-ops.md). A request to change what it finds — an edge to
add, a milestone to set, a wrong label — routes to intake as a fresh item.

## Inputs — fresh, never retrieved

The line is **fresh vs stale**, not spoken vs inferred. Two legitimate
sources, one ladder:

1. **Spoken priority** — named in the ask, this invocation ("client
   deliverable Thursday — demo first"). Always wins.
2. **In-session focus** — what the person and agent are working on RIGHT NOW
   in this conversation. The session IS the subjective process, running; its
   context is current by construction, so reading it is observing the
   process live, not retrieving state. **Proposed only, never acted on
   silently**: it enters at the restate step below, where the person corrects
   or confirms before any ordering happens.

If neither yields a priority, ask in one line. **Never substitute a
retrieved one** — memory, a prior lens run, the plan narrative, another
session: those are the process's residue, and residue is state; yesterday's
priority wearing today's date is exactly the staleness this mode exists to
avoid. Deadlines already stored as milestones are objective and read from
the graph.

The graph then does what the session cannot do for itself: **enrich** (map
the fuzzy focus onto issue numbers), **discover** (graph facts the focus
touches that the conversation never mentioned — a forgotten blocker), and
**recover** (threads the session dropped that the graph still holds open).
Discovery is part of the answer, not a silent expansion of the slice: a
recovered thread is offered below the slice, never merged into it unasked.

## Steps

1. **Read the live graph** — `read_open_issues` + `read_edges` via
   [read-ops.md](read-ops.md), with the standard validating read. Never the
   🧭 page; it may be stale.
2. **Restate the lens** in one line — the priorities as heard OR as read
   from the session, marked which ("spoken: …" / "inferred from this
   session: …"), and what they exclude. The person corrects it here or the
   ordering that follows is garbage-in. An inferred lens the person has not
   confirmed never proceeds past this step.
3. **Slice** — keep the issues the stated priorities touch, plus every open
   blocker of a kept issue (dependency-valid: a slice that omits a blocker
   is a list that lies about being startable).
4. **Order within the slice** — blockers before dependents, always; then the
   spoken priority; leverage (longest unblock chain) breaks ties. Deadlines
   from milestones outrank spoken priority only when the person said so.
   **"Leverage" spoken as the priority itself** is a named criterion
   (constraint-first, Theory of Constraints): rank by hard edges cleared
   (stored `blocked-by`) PLUS soft edges eased (makes-easier/quicker —
   inferred at read time, offered as inference, never stored). And check the
   conversion move before accepting any amber at the top: a constraint
   waiting on a person often decomposes into a draftable part (agent, now)
   and a verdict (person, one word) — the agent's highest-leverage act is
   usually that conversion.
5. **Answer** — the ordered slice with issue numbers, each line carrying WHY
   it sits where it sits (the blocker below it, the priority that pulled it
   up, the tie leverage broke). Below the slice, one line naming what the
   lens EXCLUDED and that it still exists — a slice is a view, not the graph.
6. **Render the quadrant page** (when the person wants it visual, or asked
   once for this session): the answer as Eisenhower quadrants — importance
   (y) = the confirmed lens, urgency (x) = the graph's blocker chains,
   readiness and deadlines. Cells in this graph's vocabulary: *your move
   now* · *next, sequenced* · *delegate — ready-for-agent is Eisenhower's
   third cell with a machine standing in it* · *excluded, still existing*.
   **Third dimension — whose move**, categorical and objective, derived from
   labels and edges, encoded as border + a named tag, never color alone:
   *solid* = your/agent's move now · *amber* = ⏳ waits on a NAMED person
   (chase or park — a wait without a named waiter is a mood, not a state) ·
   *dashed* = ⛓ inert until its blocker closes (the move is the blocker).
   Every waiting item shows its clearing act. Eisenhower assumes everything
   on the chart is yours to do; the graph knows better — this is GTD's
   waiting-for list, drawn. Published via `publish_view` in
   [publish-ops.md](publish-ops.md), which holds the address, favicon and
   title. The page is the TRACE of this one
   invocation: it must carry the invocation stamp, the lens sentence
   verbatim, and the staleness banner ("this ordering died with its
   conversation — re-ask"). Time management is priority management with one
   axis pinned to time; this page is that special case drawn.
7. **Leave nothing** on the tracker. State out loud that no tracker write occurred.
   Done when: the answer names issues and reasons, the exclusions are named,
   and the tracker shows zero writes from this invocation. The published page
   is not a violation of "persists nothing": it is a stamped trace of the
   process, same doctrine as the 🧭 cache — the thing that must never persist
   is the priority AS STATE, i.e. anything a later run would read back in.
   No run reads this page.

## What this mode refuses

- **Persisting the ordering** anywhere — including "for next time". Re-ask;
  it is one read cheap.
- **Inferring priorities from residue** — the plan narrative, memory, a
  previous lens run, another session. The narrative records what WAS
  decided; the lens asks what matters NOW. The current session is the one
  exception, because it is the now — and even it only proposes, at restate.
- **Per-person lenses for people not in the conversation.** Ordering the
  graph under an absent person's guessed priorities is fiction. Real when
  the second decider is (#55), not before.
