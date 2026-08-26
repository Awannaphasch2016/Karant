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

## Inputs — spoken, never looked up

The priorities come from the person, in the ask, this invocation:
"client deliverable Thursday — demo first", "clear my desk", "what unblocks
Nordize". If the ask names no priority, ask for it in one line — **never
substitute a remembered one**: yesterday's priority wearing today's date is
exactly the staleness this mode exists to avoid. Deadlines already stored as
milestones are objective and read from the graph; everything else subjective
is an argument.

## Steps

1. **Read the live graph** — `read_open_issues` + `read_edges` via
   [read-ops.md](read-ops.md), with the standard validating read. Never the
   🧭 page; it may be stale.
2. **Restate the lens** in one line — the priorities as heard, and what they
   exclude ("demo-first: UI walkthrough and its blockers outrank everything;
   DSL stream defers"). The person corrects it here or the ordering that
   follows is garbage-in.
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
- **Inferring priorities** from the plan narrative, memory, or a previous
  lens run. The narrative records what WAS decided; the lens asks what
  matters NOW, and only the person knows.
- **Per-person lenses for people not in the conversation.** Ordering the
  graph under an absent person's guessed priorities is fiction. Real when
  the second decider is (#55), not before.
