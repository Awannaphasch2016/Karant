---
name: work-graph
description: "Front door to the Nordize/karant issue graph. Use when the user pastes a brain-dump or asks to capture/file work (intake); asks what to work on or who is waiting on whom (frontier); asks what to do first under a spoken priority or deadline (lens — an ordered slice, optionally drawn as 🎯 quadrants, persisting nothing); asks to triage the whole backlog — gaps AND issues — into close/aligned/wait/unclear against a stated focus (triage); or asks to refresh the shared 🧭 view (render). Plans before acting; writes only through an itemised human confirm."
---

# /work-graph

One door, four modes. Every tracker touch goes through the planner below, and
every tracker command lives in the seam — [read-ops.md](read-ops.md) and
[write-ops.md](write-ops.md) — no mode
runs a tracker command or spells a label string itself.

## The planner — always run this first

1. **Detect** which modes the input implies. Triggers:
   - declarative content about work to do, decisions made, things noticed →
     `intake`
   - "what should I work on / who's waiting / am I blocking" → `frontier`
   - "refresh / update the view" → `render`
   - "what first, given <priority/deadline>" — a priority or deadline SPOKEN
     in the ask → `lens`
   - "what order do these go in / what unblocks what / we are stuck waiting on
     each other / list the gaps and plan them" — DEPENDENCY structure is the
     question, not a spoken priority → `sequence`. The two are distinct doors:
     `lens` orders a slice under priorities you speak; `sequence` derives the
     order from what waits on what, and always runs its census first.
   - "triage the backlog / what can we close / what's done already / which of
     these align with what we're focusing on / gap + backlog analysis" —
     BUCKETING the whole graph (gaps AND issues) against the current focus is
     the question → `triage`. Distinct from its neighbours: `frontier` answers
     "who's waiting / am I blocking" on the tracker alone; `sequence` derives a
     dependency ORDER; `triage` sorts everything into close · aligned · wait ·
     unclear against a stated focus, and spans BOTH the gap ledger and the
     tracker.
   - nothing detected + declarative content → assume `intake`; nothing
     detected + a question → ask the user, in one line, which mode they meant.
2. **Close** over the rules: any write-mode in the plan appends `render` last —
   a courtesy that warms the cache, never a dependency. The view is
   authoritative because it was reconstructed, not because a plan ran.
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
| `lens` | built — read-only; priorities in as ARGUMENTS, ordered slice out, persists nothing (#48, reframed 2026-08-26) | [lens.md](lens.md) |
| `sequence` | built 2026-08-30 — read-only; a gap census, its dependency graph, a ToC order with the knots' cuts named, and (2026-08-31) the **lanes** that order permits, with width kept distinct from capacity | [sequence.md](sequence.md) |
| `triage` | built 2026-09-03 — read-only; buckets the WHOLE graph (gap ledger + tracker) into close · aligned · wait · unclear against a stated focus; proposes closures through the confirm gate, closes nothing itself | [triage.md](triage.md) |
| `sweep` | **outside v1** by decision (2026-08-13); proposed as Nordize/karant#57, build undecided | — |

## Not this skill's job

A request matching these gets the pointer, not an improvised answer and not a
clarifying question:

| Request smells like | Belongs to |
|---|---|
| notify / ping / "tell them when…" | the event bridge — Nordize/karant#46 part 3 |
| label hygiene at scale, stale-edge cleanup | `sweep` — proposed, #57 |
| reaching the graph from Slack or another surface | the work-graph MCP — #46 part 1 |

## The four-way classification

Every intake item lands in exactly one (five-way since 2026-08-26 — goals
joined when the lens's slack rule made milestones load-bearing):

| Verdict | Meaning | Becomes |
|---|---|---|
| **new work** | no open issue covers it | a proposed issue, in the label shape of `docs/agents/issue-labels.md` |
| **constraint** | bears on an existing issue | a proposed comment on that issue |
| **taste** | style/ergonomics, not work | a `preferences/` entry (via `/preference`) |
| **goal** | a deadline-bearing objective, not a task | a proposed milestone (title · due date · acceptance), via `create_goal`. The over-eager guard applies doubly: a musing about "maybe next week" is not a goal |
| **covered** | an open issue already holds it | dropped — always shown with the match (issue number + the matching text) |

Low confidence → **covered-or-dropped side**, said out loud. An over-eager
extractor that turns musing into issues is the failure mode that kills
trackers; a visible drop costs one read line to rescue.

## Reads validate

Every read of the graph — intake's first step, `frontier`, `render` —
validates its shape before any interaction, per the standard's amendment A4
(`docs/agents/issue-labels.md`): **exactly one** owner-state on every open
unblocked proposal — neither zero nor both — no stale edges, no unknown
person-verbs; suspicious verb additions checked against the tracker's
timeline. *"Exactly one" is load-bearing and was learned the hard way:* a
validator that only tested "at least one" reported the graph clean while an
issue wearing **both the undecided and the settled state** sat in it
(#62, 2026-08-13).

Goal hygiene is validated in the same read: an OPEN milestone past its due
date is a finding (a lapsed goal silently distorts every slack computation),
and a milestone without a due date is not a goal — flagged, never guessed at.
Violations appear in the read's output; repairs are proposed writes through
the confirm gate, never silent fixes.
The read path is the custodian of transitions (ADR-0004).

## Write invariants

These bind every mode that ever writes:

- Nothing writes without an itemised human confirm showing each item's
  destination, labels, and match evidence; per-item veto.
- Every written issue or comment carries the AI-draft banner and the full
  label shape from `docs/agents/issue-labels.md` (**Adopted** 2026-08-13).
- **A new proposal wears exactly one owner-state, never both.** The two
  states, and why the two-person form collapses into a choice under
  single-owner phase, are the explicit-owner-state amendment's to define —
  read it in `docs/agents/issue-labels.md`; the strings live in the seam.
- **No state passes between modes.** Each re-reads the live graph, so a mode
  never trusts what another mode saw.
- A dependency edge is stored (per the seam) only when a human has
  confirmed it; inferred edges are advisory prose in the body.
- Re-running the same input proposes zero writes — classification against the
  live graph is what makes intake idempotent.
- **A confirm option restates the sponsor's idea in the sponsor's terms.**
  An option that embeds the agent's interpretation launders misalignment
  into consent — the 2026-08-30 instance: "replace both" was the agent's
  framing, the sponsor clicked nearest-fit, and two standing views were
  deleted on fake consent. When unsure how to word an option, quote the
  sponsor verbatim and put the interpretation in the description, marked
  as the agent's.
