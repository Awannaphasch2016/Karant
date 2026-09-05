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
   spoken priority; leverage (longest unblock chain) breaks ties.
   **The slack rule** (deadline feasibility is a hard filter, not a
   preference): goals are the substrate's MILESTONES — name, due date,
   acceptance in the description; read fresh every invocation via
   `read_goals` in [read-ops.md](read-ops.md), so an ad-hoc goal change is
   live immediately. Which tasks serve which goal is COMPUTED from the
   dependency closure, never stored (an issue holds at most one milestone;
   overlap is real, so membership must be derived). While every goal's slack
   (time to its line minus estimated remaining work on its chain, blockers
   included) exceeds its buffer, leverage rules and nothing interrupts. At
   slack ≤ buffer that goal's chain becomes the ⏰ deadline-bound
   constraint: it preempts — queuing the ⚡ leverage constraint, never
   deleting it; zero-cost moves on the queued item survive — and the lens
   says so in wrap-up terms with a resumption plan. **Every goal change and
   every preemption rechecks ALL goal lines**: goals share tasks, so a
   satisfied deadline can silently break the next one.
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
   up, the tie leverage broke) — and each line's **move**: the next physical
   action, from the closed catalogue **DO · DRAFT · UNBLOCK · SPLIT ·
   DELEGATE · ASK · FILE** (a task is never doable; only its move is). The
   constraint is announced with its binding type — **⚡ leverage-bound**
   (conversion applies) or **⏰ deadline-bound** (finish-only; conversion is
   OFF) — and its cardinality is 1, always: a second item wanting in is the
   spine's head, or evidence the constraint was not identified.
   Below the slice, one line naming what the
   lens EXCLUDED and that it still exists — a slice is a view, not the graph.
6. **Render the Move Board — EVERY lens run, no judgment call** (amended
   2026-08-29: the board is the sponsor's pit-wall todo note, and a glance
   surface has one contract — current whenever looked at. A "no-change
   render" does not exist by construction: the gauges are TIME-DERIVED, so
   every read changes the display — the skipped render of run 13's follow-up
   left slack inked at 2.48d while the read said 2.55d. Same URL always —
   republish in place; history lives in the log block, lens-runs.md and the
   ops log, never in page proliferation. The stamp IS the freshness
   contract: board stamp = last read. Light-delta renders stay cheap —
   stamp + gauges + whatever moved): the answer as Eisenhower quadrants — importance
   (y) = the confirmed lens, urgency (x) = the graph's blocker chains,
   readiness and deadlines. Cells in this graph's vocabulary: *your move
   now* · *next, sequenced* · *delegate — ready-for-agent is Eisenhower's
   third cell with a machine standing in it* · *excluded, still existing*.
   **Page order is the cockpit sweep** — lens quote → pace panel →
   constraint band → Horizon → spine/pool/ground: gauges before the track.
   **The pace panel** (instruments, not alarms): three gauges with their
   glance-questions — fuel (slack vs buffer; insurance zone HATCHED; only
   the surplus bracketed free), pace (required rate as a tick; the tick's
   TREND is the reading — flat/falling/rising), traction (dry line; dashed
   candidate frame, distinct from a parked-but-real empty frame). Dim by
   rule: colour is a claim each gauge earns separately — fuel first (pure
   arithmetic; promotes when ~3–5 actuals exist and the buffer has been
   right-sized once, to green above buffer / amber at buffer / red below,
   where the slack rule already speaks), pace inherits via the trend,
   traction last if ever. Geometry now, colour later: promotion is a one-step
   visual change because frames, ticks, zones and trend slots pre-exist.
   **The Horizon is forward-only with two zones**: spent blocks leave (their
   contribution lives in the velocity factor); the goal line divides
   must-fit-before (full blocks, slack-governed) from flows-after (the
   continuing spine, dim, capped at ~3, faded — seeing further and
   pretending precision are different things, and the fade is the boundary).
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
   axis pinned to time; this page is that special case drawn. The board's
   geometry is spine + pool + ground (the constraint ordering makes urgency
   ordinal wherever it reaches, so the top quadrants fuse into one serialized
   spine); the constraint band holds EXACTLY one item, and the band, the
   Horizon AND the pace panel must all derive from the same fresh read —
   the panel has NO cadence of its own; every gauge recomputes per
   invocation or the page disagrees with itself. **Slack in particular is
   ONE number computed once per read and merely DISPLAYED in three places**
   (the Horizon bracket, the projected-marker caption, the fuel gauge) —
   render it from a single value, never re-derive it per display. **And
   geometry IS a display**: the Horizon's block widths and marker position
   are drawn AT SCALE from the same numbers (state the px-per-day), and the
   slack formula is written on the strip — slack = time to the earliest goal
   line − Σ(remaining required blocks), availability assumptions stated,
   never hedged. Caught 2026-08-27 rev 2: the page held THREE slack values
   at once — eyeballed geometry (1.15d), carried narrative (1½d), and the
   formula's answer (2.7d) (a defect class caught
   twice: band-vs-Horizon by the sponsor 2026-08-26; panel-vs-Horizon on
   run 8, 2026-08-27). These rules are this page's instance of **Concord**
   (the conceptual visual coordination formula) — the general stance lives
   in `explain-visually/SKILL.md`; skill extraction is tripwire
   Nordize/karant#82. **The Move Board's concept map** (layer 1, the
   reference instance — reconstruct THIS when asked "have you checked
   concord?"):
   - **slack** ← defined-by(goal line, Σ remaining required blocks) — it has
     no existence apart from those two
   - **fuel** = re-display-of(slack) — the gauge must READ as the Horizon's
     number re-shown, never as a fifth instrument
   - **pace** = rate-of(slack) over calendar time — its tick derives, its
     trend is the reading
   - **urgency** = ordinal-under(the constraint's ordering), and it reaches
     the SPINE ONLY — any encoding implying urgency on the pool or ground
     claims a relation the map lacks
   - **traction** = adjacent (candidate; no defined relation yet) — hence
     the dashed frame, which IS the map speaking
   - **the constraint band** = head-of(spine) — same item, elevated, never a
     second item
   - **glory sweep** = aggregate-of(session residue) · spends(slack) ·
     re-prices(pace) · **never member-of(required chain)** — a sweep block
     drawn among required blocks would move the goal marker and lie

   **The sweep inventory — a standing lens step (2026-08-27).** Every lens
   run inventories the SESSION RESIDUE: work that exists only in this
   conversation — started-not-finished, discussed-not-committed,
   promised-not-filed — explicitly excluding what the tracker already holds
   (issues, commits, milestones are graph territory, already on the board).
   The residue is summed into ONE estimated block — the **glory sweep** —
   rendered in the Horizon's SLACK ZONE (between the chain-end marker and
   the goal line, visibly eating slack, goal marker unmoved: the placement
   IS the proof it costs the goal nothing). Its cost is also read on the
   pace tick as a delta ("sweep ≈ 0.4d → rate 0.43 → 0.47"), because pace
   is the unit the driver feels; the radio call "do we have a free pit
   stop?" is answered from these two readings. Honest boundary, stated on
   the block when non-obvious: the lens can only inventory what the session
   SAID — residue never mentioned aloud is invisible, and the countermeasure
   is to say the work out loud or file it. Why this step exists: untracked
   session residue nearly evaporated twice on 2026-08-27 (the board
   restructure living only in a log line; the Nordize ask on no list at
   all) — the sweep block makes residue permanently visible and priced.

   **The pace cache — the lens's THIRD dual-write (2026-08-28).** Every lens
   run also writes `~/.claude/cockpit/pace.json`:
   `{goal, due, required_d, buffer_d, rate_at_read, head, asof_run,
   asof_ts, source}` — the cockpit statusline's `goal` line renders it
   between renders, recomputing ONLY the time axis locally (slack =
   (due − now) − required_d); it never computes graph facts, so this file
   is the single seam between the lens's head and the cockpit's display
   (one computation, one more projection — concord across two repos, met
   at an artifact rather than at each other's prose, per the skill-
   composability findings). The `asof_run`/`asof_ts` stamp is mandatory
   content: the statusline's fresh-vs-stale token comes from it. On
   reading a HEAD ITEM completed, the lens banks the turns it consumed as
   an actual (ops_log), turn-denominated — the dataset that retires
   t-shirt estimates. The **Horizon
   strip** (when goals exist): the active chain on time, goal lines from
   milestones, markers scaled by the velocity factor — **checked, not
   obeyed**; the goal-constrained resequencing is computed at crossing time
   as the reminder, never maintained as a standing plan. Estimates are
   t-shirt rough, proposed at the restate gate; until actuals accumulate in
   the ops log the velocity factor is ×1.0 with a generous buffer, and the
   strip says so.
7. **Leave nothing** on the tracker. State out loud that no tracker write occurred.
   Done when: the answer names issues and reasons, the exclusions are named,
   and the tracker shows zero writes from this invocation. The published page
   is not a violation of "persists nothing": it is a stamped trace of the
   process, same doctrine as the 🧭 cache — the thing that must never persist
   is the priority AS STATE, i.e. anything a later run would read back in.
   No run reads this page.

## Activation paths — one door

Every path below invokes THIS procedure via `scripts/lens.sh`; none may
reimplement any part of it. Run identity is the ops log row id (DB-assigned —
concurrent paths cannot collide); the git run file is a MIRROR, the ops log
is authoritative; every row stamps its `source`. A second lens implementation
is the history-corruption vector this section exists to forbid.

| source | how | the restate gate |
|---|---|---|
| `session` | interactive `/work-graph lens` | in conversation, as above |
| `headless-spoken` | `scripts/lens.sh "<priority>"` | the argument IS the spoken lens — gate satisfied by it |
| `headless-inferred` | `scripts/lens.sh` bare | infer ONLY from a transcript whose mtime is ≤30 min (the live process observed from outside; older is residue and refused). The board renders with an **UNCONFIRMED · inferred from session <id>** watermark and the inferred lens quoted — the page is the restate surface; the person's next act confirms (nothing) or corrects (rerun spoken). Name the session read; with several live, pick most recent and say so |
| `headless-loop` | the #81 watcher, on objective-state change | reuses the LAST CONFIRMED lens, quoted and dated, watermarked stale-lens; never infers, never persists |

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

## The panel recompute rule (armored 2026-08-30, from the sponsor's catch)

Every lens invocation that republishes the board recomputes the pace panel's
INSTRUMENTS — fill widths, ticks, brackets, the aria narration — from the
fresh read, never just the prose bands. Runs 16–17 patched words while the
gauges kept run 15's numbers; the sponsor caught it from one skim ("I still
see G1"), plus an undeclared ↔ glyph in the fuel row. Three obligations:
(1) instruments recompute from one fact model, stated in the figure by rule
(width = value × declared scale); (2) every glyph is declared — a mark with
no legend meaning is a defect (visual algebra); (3) the board opens with a
"Δ since run N-1" strip, because a stable layout hides real turnover from a
skimming reader — the shape staying similar must never mean nothing changed.

## Goal semantics (armored 2026-08-30, from the sponsor's goal-model rulings)

- **Versions share their goal's deadline** (CONTEXT.md: Goal). A lineage
  renders as ONE goal — anchor and instruments read the latest version;
  banked scope keeps a DELIVERY PIN on the timeline. Never render two
  versions as two goals (the run-17 defect).
- **Slack is chain-aware over the goal queue** (CONTEXT.md: Slack); the
  anchor is the minimum-slack goal. Undated goals render as visible,
  uncomputed ghosts.
- **Stretch pace is labeled aspirational** — a tick that can dissolve is
  never drawn as an obligation.
- **A date enters the instruments only ratified.** The Friday-G1.1 defect:
  an agent-proposed, never-ratified date became the pace denominator for a
  day. Proposed dates render as proposals, outside the math.
- At a stretch deadline the lens's job is the SCORING pass: score KRs,
  bank what scored, dissolve the rest into the pool with scores attached.

## The Move Board's structure is governed elsewhere (armored 2026-08-30)

The board's element roster, order, and rendering rules live in ONE place:
`~/.claude/cockpit/boards/BOARD-SPEC.md`, with the sponsor-ratified golden
copy at `~/.claude/cockpit/boards/archive/APPROVED-run29-baseline.html`.
Every render of the board:

1. READS the spec and the golden copy first — never regenerate from
   memory of the page (the run-8→23 palimpsest and the run-24 deletion
   both grew from memory-based edits).
2. Regenerates WHOLE; diffs the result against the golden copy —
   structural divergence without the sponsor's word is a defect by
   definition; only facts and run-stamps may differ.
3. Before publishing, READS THE FULL OUTPUT as a reader would (the run-29
   fetch that found the broken DOM is the founding instance) — a page you
   have not read end-to-end is a page you cannot claim matches anything.

This section is a pointer, not a copy: if it disagrees with BOARD-SPEC.md,
the spec wins and this pointer gets fixed.

## The gap file is part of the population (armored 2026-08-31)

`lens` read only the tracker until the sponsor asked whether it saw gaps. It
did not — `docs/record/gaps.jsonl` was read by `work-graph-sequence`'s census
alone, so two modes of one skill ranked two different populations. Every lens
run now sweeps the gap file as well, and says so in its coverage: a gap nobody
filed as an issue is still work, and an ordering that cannot see it is ordering
a fiction.

Naming note from the same exchange: write **work-graph-sequence** in prose, never
bare "sequence" — that word already belongs to the sequence DIAGRAM in the
evidence grammar.
