# frontier — what now, and who waits on whom

Read-only, structurally: the only seam this mode opens is
[read-ops.md](read-ops.md), which holds no operation that changes anything.
A request to fix what it finds routes to intake as a fresh item.

## Steps

1. **Read the live graph.** `read_open_issues` + `read_edges` via
   [read-ops.md](read-ops.md). Never answer from memory or from the 🧭
   page — the view may be stale; the labels are canonical.
2. **Partition every open issue** into exactly one group:
   - **blocked** — any open blocker on its edges. A stale edge (blocker
     closed or missing) is reported by name, never silently followed.
   - **waiting on <name>** — wears the **undecided** state directed at that
     person: their move.
   - **ready for a human / ready for an agent** — wears the matching **ready**
     state.
   - **inconsistent** — two states that cannot coexist (ready and undecided
     together). Flag it as a defect; never guess which one wins.

   States are named as concepts here; the seam's vocabulary table
   ([read-ops.md](read-ops.md)) is where a concept becomes a label
   string, and `docs/agents/issue-labels.md` says which may coexist.
   Done when: every open issue appears in exactly one group.
3. **Compute leverage.** For each issue whose closing would unblock others,
   count the downstream chain through the edges; flag the longest.
4. **Answer both directions, per person.** For the asker: *your move* (their
   ready + waiting-on-them items), *whom you wait on and for what*, and *who
   waits on you* (issues where clearing your item unblocks someone). Then the
   agent-ready list, the inconsistencies, and the leverage flag.
   Done when: the answer names issues, people, and chains — an answer without
   issue numbers is a mood, not a frontier.
