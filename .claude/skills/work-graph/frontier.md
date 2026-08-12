# frontier — what now, and who waits on whom

Read-only: this mode has no path to the write half of
[tracker-ops.md](tracker-ops.md) and refuses any request to change what it
finds — findings route to intake as a fresh item instead.

## Steps

1. **Read the live graph.** `read_open_issues` + `read_edges` via
   [tracker-ops.md](tracker-ops.md). Never answer from memory or from the 🧭
   page — the view may be stale; the labels are canonical.
2. **Partition every open issue** into exactly one group:
   - **blocked** — any open blocker on its edges. A stale edge (blocker
     closed or missing) is reported by name, never silently followed.
   - **waiting on <name>** — wears `needs-info` + a `[name]-comment`: that
     person's move.
   - **ready for a human / ready for an agent** — the ready labels.
   - **inconsistent** — contradictory state labels (e.g. ready + needs-info
     together). Flag it as a defect; never guess which label wins.
   Done when: every open issue appears in exactly one group.
3. **Compute leverage.** For each issue whose closing would unblock others,
   count the downstream chain through the edges; flag the longest.
4. **Answer both directions, per person.** For the asker: *your move* (their
   ready + waiting-on-them items), *whom you wait on and for what*, and *who
   waits on you* (issues where clearing your item unblocks someone). Then the
   agent-ready list, the inconsistencies, and the leverage flag.
   Done when: the answer names issues, people, and chains — an answer without
   issue numbers is a mood, not a frontier.
