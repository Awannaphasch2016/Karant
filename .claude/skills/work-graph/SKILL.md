---
name: work-graph
description: "Front door to the Nordize/karant issue graph. Use when the user pastes a brain-dump or asks to capture/file work (intake); asks what to work on or who is waiting on whom (frontier); or asks to refresh the shared 🧭 view (render). Plans before acting; writes only through an itemised human confirm."
---

# /work-graph

One door, four modes. Every tracker touch goes through the planner below, and
every tracker command lives in [tracker-ops.md](tracker-ops.md) — no mode
runs a tracker command or spells a label string itself.

## The planner — always run this first

1. **Detect** which modes the input implies. Triggers:
   - declarative content about work to do, decisions made, things noticed →
     `intake`
   - "what should I work on / who's waiting / am I blocking" → `frontier`
   - "refresh / update the view" → `render`
   - nothing detected + declarative content → assume `intake`; nothing
     detected + a question → ask the user, in one line, which mode they meant.
2. **Close** over the rules: any write-mode in the plan appends `render` last.
3. **Print the plan** as one ordered line, then run it. An explicit mode
   (`/work-graph intake …`) skips detection but still prints.

Done when: the printed plan names every mode that will run, in order, before
any mode has run.

## Modes

| Mode | State | Procedure |
|---|---|---|
| `intake` | built — full spine: propose → confirm → write | [intake.md](intake.md) |
| `frontier` | built — read-only | [frontier.md](frontier.md) |
| `render` | built — runs last in any writing plan | [render.md](render.md) |
| `sweep` | deferred by design (spec: Nordize/karant#49) | — |

## Not this skill's job

A request matching these gets the pointer, not an improvised answer and not a
clarifying question:

| Request smells like | Belongs to |
|---|---|
| notify / ping / "tell them when…" | the event bridge — Nordize/karant#46 part 3 |
| priority, deadline ordering, "what first for the demo" | the lens — #48; the graph stores shared facts only |
| label hygiene at scale, stale-edge cleanup | `sweep` — deferred by design (#49) |
| reaching the graph from Slack or another surface | the work-graph MCP — #46 part 1 |

## The four-way classification

Every intake item lands in exactly one:

| Verdict | Meaning | Becomes |
|---|---|---|
| **new work** | no open issue covers it | a proposed issue, in the label shape of `docs/agents/issue-labels.md` |
| **constraint** | bears on an existing issue | a proposed comment on that issue |
| **taste** | style/ergonomics, not work | a `preferences/` entry (via `/preference`) |
| **covered** | an open issue already holds it | dropped — always shown with the match (issue number + the matching text) |

Low confidence → **covered-or-dropped side**, said out loud. An over-eager
extractor that turns musing into issues is the failure mode that kills
trackers; a visible drop costs one read line to rescue.

## Write invariants

These bind every mode that ever writes (none in this slice):

- Nothing writes without an itemised human confirm showing each item's
  destination, labels, and match evidence; per-item veto.
- Every written issue or comment carries the AI-draft banner and the full
  label shape from `docs/agents/issue-labels.md` (provisional while #25 is
  Proposed). The proposer's own `[name]-approve` goes on at filing.
- A dependency edge is stored (per tracker-ops) only when a human has
  confirmed it; inferred edges are advisory prose in the body.
- Re-running the same input proposes zero writes — classification against the
  live graph is what makes intake idempotent.
