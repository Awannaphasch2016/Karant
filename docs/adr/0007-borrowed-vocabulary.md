# Vocabulary is borrowed with its definition, or coined — never borrowed and redefined

Karant's concepts have counterparts in fields that named them decades ago:
business process management, enterprise architecture, organization and
management theory, decision management. Until 2026-08-23 the glossary drew on
them informally, and the cost showed up twice — `CONTEXT.md` had made
*production line* canonical and listed **workflow** under `_Avoid_`, while the
schema, the code and the interface all said `workflow_row`, `WORKFLOW_TYPES`
and `"Workflows"`, and `"production line"` appeared in no source file. The
glossary was telling readers to avoid the word everything else used.

Decided 2026-08-23, three parts.

**1. Borrow the word and its definition, or coin a new one.** A borrowed word
carrying a local meaning is worse than an invented one: the reader applies the
textbook meaning and is silently wrong, with nothing to warn them. Where a
narrower meaning is genuinely needed, the entry says *how* it is narrowed.

**2. Every term records its provenance** — `borrowed` (naming the field),
`narrowed` (with the restriction stated), or `coined` (no counterpart exists).
This is not bookkeeping. It makes each borrow auditable against its source, and
the distribution is itself evidence for issue #67, the tripwire on adopting an
existing standard over a custom DSL. A glossary that comes out mostly
`borrowed` is convergence a reader can see.

**3. `Workflow` is canonical** for a kind of work a run performs.
*Production line* survives only as manufacturing-flavoured prose. The sweep
followed the age test rather than being total: rule-shaped writing was updated
(`CLAUDE.md`, `docs/spec/FACTORY.md`), and four uses inside dated records were
left exactly as written (`FACTORY.md`'s provenance table, three `SPRINTS.md`
entries). **A record is not repaired.**

## Considered and rejected

**Keep *production line*.** The manufacturing metaphor is vivid and coherent
with *station*, *factory* and *gate*. Rejected because the canonical term would
then appear in no source file, and the glossary would keep instructing readers
away from the word the schema uses.

**Both, split by layer** — *workflow* at the organization layer, *production
line* inside the runtime. Rejected as a second `station`/`function`: one
concept under two words, which this repo already carries once and lists as a
collision to say out loud.

**Name the DSL "Organizational Pattern Language".** Rejected on the same
principle. A pattern language is a *catalogue* of named arrangements; a DSL is
the *notation* a choice is written in. Collapsing them would cost the sentence
the work depends on — "this workflow uses Human-on-Exception" — because the
patterns belong as values inside the notation, not as its name.

## Consequences

Two collisions are now stated rather than latent, and both will meet readers
who know the source fields: **gate** is not BPMN's *gateway* (branching, no
authority), and **actor** is not a *role* (a named set of permissions in the
`0003` clearance ladder — the two are independent axes).

The glossary reaches two tiers above the product — **capability** and
**process** — which Karant does not model. That is deliberate: *process* names
the sequence-of-workflows thing that had no word, so its absence from the
schema is now a visible gap rather than a nameless one.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

## Addendum, 2026-08-23 — marker classes settled, schema seeded not decided

Seven markers exist. Each answers a distinct question, and the questions fall
into four classes: **identity** (the definition body), **boundary** (`_Avoid_`,
`_Collision_`), **ancestry** (`_Provenance_`, `_Tradition_`,
`_Where we depart_`, `_Not a departure_`), **embodiment** (`_Realization_`).
Those classes are settled — each was minted against a failure that actually
happened rather than one imagined.

**The schema is not settled, on purpose.** Which markers are required, whether
a term may carry two of a kind, and whether a guard can parse them are all
deferred. Four of the seven have one instance apiece; fixing a shape from a
single example is the error `ADR-0005` was written to avoid at the DSL layer,
and it is the same error here. A schema would also invite completing the grid —
98 terms by 7 slots — which manufactures the very departures the file counts as
evidence.

Instance counts at the moment of seeding, for whoever checks the trajectory:

| marker | instances |
|---|---|
| `_Avoid_` | 60 |
| `_Provenance_` | 21 |
| `_Collision_` | 5 |
| `_Tradition_` | 1 |
| `_Where we depart_` | 1 |
| `_Not a departure_` | 1 |
| `_Realization_` | 1 |
| `_Note_` (unclassed) | 1 |

98 terms, 12 sections. One real departure. The seed is recorded in
`CONTEXT.md`'s header as an open block naming what closes it, because an open
loop an agent can act on has to live in the file that is loaded every session —
nothing carries between sessions except the artifact.

This diverges from `.claude/skills/domain-modeling/CONTEXT-FORMAT.md`, which is
deliberately loose and written to work in any repo. The divergence is recorded
here rather than by editing that skill.

- 2026-08-28 · chain-merge adoption run (/semantic-alignment, define ×4): Chain · Stop · Walk · Obligation — an IN-TEAM borrow class: Nordize's coinages adopted with definitions QUOTED VERBATIM from the merged code, completing Δ3's done-when. Collisions recorded: stop↔gate, walk↔track-walk/G1-walks.

- **2026-09-06 — the Objects-acts-instruments sitting ("mint all"):** twelve
  terms in one ratification. Three carry inversion-grade departures worth this
  line: *reify/anthropomorphize* borrowed as **neutral operations** against
  ordinary usage where both are fallacies (the ladder is the line);
  *Objecthood* borrowed from metaphysics **minus essences and modal
  properties** (a Karant object is only its matured property bundle);
  *seatworthiness* borrowed from conformance traditions that certify against
  a **closed** spec, departed to an **open observation set that grows by
  casualty**. Trade-off argued and accepted: heavy source domains taken for
  their discipline, with the baggage explicitly refused in `_Where we
  depart_` markers rather than silently imported.
