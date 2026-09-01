---
name: map-workflow
description: Map a foreign workflow (a release pipeline, a review ritual, any process with steps and human decisions) onto Karant's eleven-station line model, validated through the real DSL. Use when a workflow is identified as karant-workflow-convertible, when someone asks "could this run as a Karant line?", or when a process needs its human gates made explicit and executable.
---

# Map a workflow onto the Karant line model

Minted 2026-08-30 at the sponsor's word ("so we have a place to refine how
an agent should map any workflow to Karant-style workflow") — deliberately
ahead of full recurrence: this charter is the accumulation point for
mapping craft. Founding instance: the cockpit plugin landing rail
(`plugin_landing`, `uses:[1,2,9,10,11]`) — contract at
Awannaphasch2016/claude-plugins `changes/cockpit-072-rail-on-dsl/`,
rendered at the 🛤️ "Rail on the Line" page. The DSL anticipated this skill
by name (`src/lib/dsl/core.ts`, the authority comment: "the field the
mapping skill was blocked on" — unblocked when `authority` landed).

## "line" means two things here, and only one of them survived the sweep

Read this before anything below, because both senses appear on this page.

- A **workflow** is the register word — `runs.workflow_row`, ten values, one
  of them the unit a run belongs to. It was called a "line" until the
  2026-08-29 sweep retired that word from the register and from every screen.
  **Where this page means the register unit it says "workflow", never "line".**
- A **DSL line** is the construct: `line()` in `src/lib/dsl/core.ts`, held by
  `src/lib/dsl/lines.ts`. That sense was NOT swept and stays. It is always
  written `line()`, "a DSL line", or "the mapped line", and it is what "the
  eleven-station line model" in this skill's title refers to.

A third, unrelated sense — a line of text or code — appears only in file-size
asides and is written "lines of code".

## Convertibility — detect before mapping

A workflow is karant-workflow-convertible when all three hold:
1. **Discrete acts** — it decomposes into steps a runtime could execute or
   a person could perform, each with a stateable outcome.
2. **At least one human judgment** — somewhere a person decides on
   evidence. A fully automatic pipeline is a script, not a
   DSL line; map it only if a gate is being ADDED deliberately.
3. **Order compatibility** — its acts can be assigned to stations without
   violating strictly-ascending order, possibly by relocating an act (see
   station 2's arbitration rule). A workflow that genuinely loops
   station-backwards is chain-tier or instance-tier material (#73, #86),
   not a single DSL line — say so and stop.

## The stations (walk in order; say which you are at)

**1 · name the acts** — list the workflow's steps in ITS OWN words first.
Mapping before naming smuggles the model into the observation.

**2 · assign stations** — each act to one of the eleven
(`src/lib/dsl/core.ts` STATIONS). The strictly-ascending law ARBITRATES,
never you: when an act resists placement (the founding collision:
merge/tag/push acts AFTER verifying, but execute(8) precedes verify(9)),
let the law force the placement (`continue` took it, matching how chains
package post-confirm) and RECORD the strain as a finding for #86. A
finding recorded is the dogfood paying; a workaround smuggled is the
model corrupted.

**3 · place the judgments** — every point where a person decides becomes a
decision `{id, at}` on a station the DSL line walks. If a judgment has no
station to sit on, the station list is wrong — revisit 2.

**4 · shape and authority** — per decision: judgment shape
(comparison · threshold · selection · approval) and authority pattern
(the five in core.ts). Mark authority CHOSEN vs defaulted — the DSL's own
rule: absent and human_gate-chosen are different facts.

**5 · compile through the REAL DSL** — `line()` → `compile()` from
`src/lib/dsl/core.ts` (a JSON definition runs through the same door — the
runtime checks exist for exactly this caller). The two invariants are the
skill's falsifier; a mapping that doesn't compile is wrong, not
"approximately right". Quote the compiled output verbatim wherever the
mapping is recorded.

**6 · record the residue** — what did NOT fit, stated as findings with
addresses (#86 for grammar strains, #73 for instance-layer needs), never
worked around silently. The founding residue: an 11th WORKFLOW may not join the
DSL's `lines.ts` (parity with `WORKFLOW_TYPES` and the database CHECK is
guarded), so a foreign workflow stays a JSON caller.

  (Both senses meet in that sentence: the WORKFLOW is the register unit, the
  `lines.ts` it may not join holds DSL lines. See the vocabulary note above.)

## Layering — what the mapping may and may not contain

Per the DSL's own law: the mapped line is ORGANIZATION only — which
stations, where judgments sit, what shape and authority. Execution (what a
station does in shell/code), presentation (how a surface renders), and
infrastructure stay in the consuming runtime; the founding split is
`rail.line.json` (org) vs `rail.mjs` (execution, ~100 lines of code,
revalidates
the invariants, honors the stop).

## What this skill does not do

It does not execute the mapped line (the consumer builds its runtime); it
does not add DSL lines to karant's `lines.ts` (parity forbids; see
residue);
it does not design the chain tier (#86 owns composition). A mapping's
findings feed those places — this skill only ever produces a validated
line and an honest residue list.

## The thing outside Karant has no name yet, on purpose

A workflow validated by Karant's DSL but executed by a foreign runtime — no
`runs` rows, no entry in the workflow vocabulary — is described the long way
here rather than named. A term for it was minted and REMOVED the same day
(2026-08-30), for two reasons worth keeping so it is not re-minted carelessly:
the coinage carried "line", the legacy register's word that the 08-29 sweep
retired in favour of "workflow"; and the one-door direction may dissolve the
distinction entirely, in which case a term would outlive its referent. One
instance (the plugin landing rail) was never enough to settle either question.
Name it when a second instance exists AND the one-door question is answered.
