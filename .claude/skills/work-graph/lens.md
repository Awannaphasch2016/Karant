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
5. **Answer** — the ordered slice with issue numbers, each line carrying WHY
   it sits where it sits (the blocker below it, the priority that pulled it
   up, the tie leverage broke). Below the slice, one line naming what the
   lens EXCLUDED and that it still exists — a slice is a view, not the graph.
6. **Leave nothing.** State out loud that no write occurred. Done when: the
   answer names issues and reasons, the exclusions are named, and the tracker
   shows zero writes from this invocation.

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
