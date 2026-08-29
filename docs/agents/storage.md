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
| **me, across sessions** | personal memory | the agent's memory directory | per user | until contradicted — if another engineer would want it, it is a record |

The first shelf is the most expensive in the system: it is paid on every
call. Only text that passes the *rule* test belongs there. A record on that
shelf is the single largest avoidable cost in an agent session.

The age test applies to a **passage**, not a file: one file may hold several
types, and the failure the test exists to find is a record-shaped passage on a
rule-shaped shelf. `/shelve` runs it; every run is logged in
`docs/record/shelve-runs.md` (§6).

Before adding a ninth row: can placement be decided from the
"when does it enter context" question alone? If a second question is needed,
it is a sub-case of a row above.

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
