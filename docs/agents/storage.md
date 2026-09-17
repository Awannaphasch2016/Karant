# Where agent-facing writing goes

A standing rule, adopted 2026-08-21. It decides where any artifact an agent
or a person writes for agents is stored, by two questions that an agent can
answer alone — no judgement call per file.

## 1. The age test: what would make this untrue?

Classify a piece of writing by the event that would falsify it, never by
what it calls itself. A file will describe itself as a spec while being a
history; it cannot lie about what would falsify it.

| If the answer is… | it is a… | which ages… | and is stale when… |
|---|---|---|---|
| nothing — it could only have been *wrong* on the day it was written | **record** | never | never; it can only be corrected, by appending |
| the product moving underneath it, silently | **rule** | silently | the check beside it goes red — or no check exists |
| the next person running it and it failing | **procedure** | fast | someone runs it and it fails |
| someone deciding they prefer otherwise | **preference** | on decision | it is reversed out loud |
| the branch merging | **working note** | at merge | the branch is gone |
| its condition being met — or the decision it guards being superseded | **tripwire** | when it fires | never; it becomes a record of what was met and when |

The type fixes the maintenance regime: a record is append-only and dated; a
rule is short and sits beside the check that enforces it (a rule with no
check is a record wearing a rule's clothes); a procedure is kept alive by use
and deleted when nobody runs it.

## 2. The shelf: when does it enter an agent's context?

Location falls out of the answer.

| Enters context… | Type | Lives in | Tracked | Lifetime |
|---|---|---|---|---|
| **every session, unasked** | rule · front door | `CLAUDE.md` | yes | until its check changes |
| **when invoked by name** | procedure | `.claude/skills/` · `scripts/` | when someone else runs it | until it fails when run |
| **when searched or linked** | record | work graph (`#N`) · `docs/adr/` · `docs/record/` · migration and module headers | yes | forever, append-only |
| **when the reader chooses a style** | preference | `preferences/` | yes | until reversed |
| **only this branch** | working note | the PR description · an issue comment · `docs/plan.md` "current focus" | no file | until merge |
| **once, then by link** | one-off report | a published artifact, its URL pasted into the record that needed it | no | the link's |
| **when its observer looks** | tripwire | wherever the observer can read it — a check script, a hook, a schedule, or a `tripwire` issue read on a cadence; the `tripwire` label on the graph is the register | yes | armed → fired |
| **when a term is used or challenged** | vocabulary | `CONTEXT.md` (the glossary; house shape: definition · `_Provenance_` · `_Avoid_`) | yes | until superseded — entries are amended by `/semantic-alignment`, never silently rewritten |
| **in bulk, when a census sweeps the list** | gap | `docs/record/gaps.jsonl` (§2c) | yes | noticed → filled, append-only |
| **me, across sessions** | personal memory | the agent's memory directory | per user | until contradicted — if another engineer would want it, it is a record |

The first shelf is the most expensive in the system: it is paid on every
call. Only text that passes the *rule* test belongs there. A record on that
shelf is the single largest avoidable cost in an agent session.

The age test applies to a **passage**, not a file: one file may hold several
types, and the failure the test exists to find is a record-shaped passage on a
rule-shaped shelf. `/shelve` runs it; every run is logged in
`docs/record/shelve-runs.md` (§6).

Before adding a row: can placement be decided from the
"when does it enter context" question alone? If a second question is needed,
it is a sub-case of a row above.

That test was applied to the **gap** row on 2026-08-31 and it passed — see
§2c, which also records the ruling that a gap is **not** a seventh writing
type. Note that the table already carries rows that are not one of §1's six
types (one-off report, vocabulary, personal memory): a shelf row answers
*where does this enter context*, which is a different question from *what
would falsify it*, and the two axes do not have to line up one-to-one.

### 2b. The durability ladder — the shelf's second axis (2026-08-29)

The rows above answer *what kind* of writing a passage is; this axis answers
*how long its home must outlive the writer*:

conversation < `/tmp` (reaped without notice) < the durable session home
(`~/.claude/cockpit/`) < the repo < the tracker.

Every promotion up this ladder so far was paid for with a loss — the board
source eaten by the tmp reaper three times before moving to the durable
home; a rehearsal's driver and trail log eaten MID-RUN (strike four). The
rule that moves artifacts BEFORE the loss instead of after:

**An artifact referenced across ≥2 sessions, or cited by any durable
surface (a published page, an issue, the board), must not live below the
durable-home rung.** When `/shelve` places a passage, it checks this axis
too: a working file that something durable now points at has been promoted
by the pointing, whether or not anyone moved it.

| Folder | Type | Holds |
|---|---|---|
| `docs/spec/` | record with rules inside | `SPRINTS.md` (execution order and measurements), `PHASE-1.md`, `FACTORY.md`, `RUNNER.md`. Moved from `prompt/` on 2026-08-21 — the name was a fossil of the day the files were fed to a model as its prompt. Nothing referred to them for the folder; 203 references pointed at what they hold |
| `docs/adr/` | record | decisions, `ADR-000N`. `0000-anthropic-direct-key.md` predates the series and was moved in |
| `docs/record/` | record | `lessons.md` — the dated post-mortems behind `CLAUDE.md`'s rules, append-only, one entry per lesson, each pointing back at its rule. Candidates for backfill into the work graph as precedent nodes |
| `docs/diagrams/` | build input for a record | `*.src.html`, built by `tools/build-flow-doc.mjs`; built output is ignored, never tracked. A one-off diagram is published and linked, per `preferences/diagrams.md` |
| `docs/agents/` | rule · procedure | how agents work here: this file, the tracker, labels, domain docs |

### 2c. The gap shelf — and the ruling that a gap is not a seventh type (2026-08-31)

`/gap` and `scripts/gap.mjs` created `docs/record/gaps.jsonl` without a
shelving run behind them. This section is that run, taken late. It settles two
separate questions, and conflating them is what made the shelf look absent.

**Question one — is a gap a seventh writing type?** No.

A gap, per `CONTEXT.md`, is a noticed absence: dated, classified `judged` or
`derived`, written as the noticing and never as the fix. Put it to §1's
question — *what would make this untrue?*

Nothing does. The tempting answer is "the absence being filled", and it is
wrong, because it reads the line in the present tense. A gap line asserts
**that on this date this absence was noticed**, and filling the absence leaves
that assertion exactly as true as it was. What the fill changes is whether the
line is still *actionable* — which is a fact about the reader's use of it, not
about its truth. That is §1's first row, word for word: *nothing — it could
only have been wrong on the day it was written*, ages never, *can only be
corrected, by appending*.

**A gap is a record.** The convergence is the evidence: `scripts/gap.mjs`
arrived independently at the record regime — append-only, dated, "a gap that
turns out to be closed is closed by a later record, never by deleting the
noticing" — without any shelf telling it to. A file that had picked the wrong
regime would have grown an edit path or a `closed: true` flag. It did not.

Two near-misses, ruled out explicitly so they are not re-argued:

- **Tripwire.** Structurally the closest — armed → fired, and on firing it
  becomes a record of what was met and when. But a tripwire is *armed by a
  decision it guards* and *has an observer that evaluates its condition*. A gap
  guards no decision and has no observer; nothing re-evaluates "is this still
  missing?" on any cadence. (That absence is itself captured, as
  `g-20260831-4d1248`.) A tripwire with no observer is a broken tripwire; a gap
  with no observer is an ordinary gap. Different things.
- **Working note.** Ages at merge — but a gap outlives the branch that noticed
  it, and most gaps are noticed outside any branch's scope at all.

**Question two — does it need a shelf row?** Yes, and that is what was actually
missing.

§2's key is *when does it enter an agent's context*. Records enter "when
searched or linked", and a gap does not: nobody searches for a gap by name and
nothing links to one. Gaps enter **in bulk, unfiltered, when a census sweeps
the whole list** — `/work-graph`'s `sequence` mode reading every line at
ordering time. That is a distinct entry condition, and it decides placement
without asking a second question, which is the bar §2 sets. Hence a row, under
the type **record**, on its own shelf.

**The shelf.**

| | |
|---|---|
| File | `docs/record/gaps.jsonl` — one JSON object per line, newline-terminated |
| Writer | `scripts/gap.mjs` **only**, via `/gap` or `npm run gap --`. Nothing else appends, and nothing edits |
| Fields | `id` (`g-YYYYMMDD-<6 hex>`) · `at` (ISO 8601) · `kind` (`judged` \| `derived`) · `text` (the noticing, one sentence) · `source` (optional `file:line` or ref, only where a real one backs it) |
| Readers | `/gap list`; `/work-graph`'s `sequence` census |
| Regime | **APPEND-ONLY.** No line is ever edited or removed — including a line that turns out to be wrong, duplicated, or already closed |

**How a gap is closed.** By appending, never by deleting — the noticing is the
record, and removing it would destroy the dated fact that the absence went
unseen until then. Closure is a *new line naming the closed id*:

```bash
node scripts/gap.mjs derived "closes g-20260831-0c13b9 — docs/agents/storage.md §2c now holds the gap shelf" --source docs/agents/storage.md
```

Two honest limits on that, stated rather than assumed:

- **There is no structured `closes` field.** `scripts/gap.mjs` writes five keys
  and no more, so a closure is machine-findable only by the id appearing in
  another line's `text`. Giving the script a `closes` flag is a real
  improvement and has not been made; until it is, the convention above is the
  whole mechanism.
- **Closure is a claim, not a check.** Nothing verifies that the named absence
  was actually filled. A closure line is evidence that somebody said so, on a
  date — which is exactly what a record is, and exactly what it is not safe to
  read as a verdict.

**Recurrence beats closure.** `CONTEXT.md`'s second axis applies here: a gap
captured more than once is not a gap being ignored, it is evidence that what
was captured is a symptom. Append the recurrence; do not close it harder.

## 4. Records and the work graph

A record may be backfilled into the work graph as a closed issue — one per
lesson, titled by the lesson, body carrying its date, the file and section
where the rationale lives, and the check that now guards it. That enriches the
past without rewriting it. **The issue points at the file; the file never
points at the issue.** Rationale stays colocated with the constraint it
justifies (`0061` says "FACTORY.md §9", not "#87"), survives a substrate change
(ADR-0001), and reads without a network. Intake goes through the work graph's
itemised confirm like any other write.

## 5. Three things this rule does not decide

- Which of the 39 untracked skills under `.claude/skills/` to track — that is
  Nordize/karant#27 and #28, open. The rule says: tracked when someone else
  runs it.
- Whether `CLAUDE.md`'s non-negotiables should themselves be checks. Several
  already are (`guards`); the rest are listed as rules without checks and are
  candidates.
- Anything about the product. This is about the writing around it.

## 6. The shelving run log

`/shelve` is the procedure that applies §1 and §2. It is built as a skill
first and logged like a reference implementation: every run appends one entry
to `docs/record/shelve-runs.md` — scope, passages seen, the count per type,
every stop taken and what the person answered, and a one-word felt mark. The
log is a record (append-only, dated). Its purpose is not to measure the skill
but to give the vibe a memory: when the skill is later written as a line in
the DSL, the log is what the line is held against, and the gaps it exposes in
the DSL are filed, not patched. Decided 2026-08-21.

## The birth rule (2026-09-17, Anak)

Placement is decided AT CREATION by what the thing IS — never deferred to
a later shelving pass. Durability is free: writing to the repo or the
record costs what /tmp costs, so "start local, promote later" buys
nothing and sells transposition cost plus loss risk (the EXP-004 runner
rescue; the inquiry rebuild; three recycles in one day). The age test
runs at birth:
- fact / event / label / verdict → the record (or its tables) — shared,
  append-only, body-readable over 443
- code / rule / procedure → the repo
- /tmp → ONLY what is genuinely disposable: if the next recycle ate it
  and nobody would re-create it, it was scratch; anything you would
  re-create was never scratch.
The free-first ladder is unchanged — it governs COST and RISK when
renting capabilities, not durability. Durability has no ladder.
Anak: "the bottom rung is no longer a good starting point when the
higher rung can do the same thing without the need to transpose."

### Unification with the maturity ladder (2026-09-17, Anak)

The birth rule does not contradict "start at the bottom and climb with
proof" — it completes it. The ladder's law was never start-at-zero; it
was NEVER OCCUPY A RUNG WITHOUT PROOF, and proof comes two ways: climb it
yourself (the first time), or CITE A STANDING CERTIFICATE — a prior
climb's evidence, still valid (Anak: "a fast lane through case
reference"). Re-climbing a proven rung yields no knowledge, only
transposition cost. Unified: start at the highest rung you hold a
certificate for; climb only where none exists; a failure revokes or
narrows the certificate (then climb down, per the maturity-ladder lens).
A certificate certifies the INVARIANT, not the venue — which is what
makes it transferable to new artifacts. The ratchet is the certificate
ledger.
