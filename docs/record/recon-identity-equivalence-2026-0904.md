# RECON — identity equivalence & metacognition, Anak's prior work (2026-09-04)

**Goal.** Recover what Anak already built on a *metacognition layer of named
meta-objects* with *identity-equivalence tests* ("way back, when models were
dumber, likely incomplete"), so we don't rebuild concepts that already exist.

**Verdict.** FOUND, and it is substantial. The body of work is
**`Awannaphasch2016/agent-kernel-mcp`** — "Metacognitive protocol server for
AI-assisted development" — which already carries named meta-objects, a formal
metacognition schema, and a family of *sameness / compare / invariant / reflect*
operators that are exactly the identity-equivalence machinery being described.
This confirms the two gaps already logged (`g-20260903-3fc0cd`,
`g-20260904-8724ae`): agent-kernel-mcp is the subscribed source for the agent's
own meta-scope. A reconcile pass against it is owed and still owed.

---

## Primary hit — `Awannaphasch2016/agent-kernel-mcp`

- Link: https://github.com/Awannaphasch2016/agent-kernel-mcp
- Last push: **2026-01-29** (schema `last_updated: 2026-01-25`, version 2.1).
- Maturity: **real and buildable** — a TypeScript MCP server (`src`, `build`,
  `package.json`), 16 MCP tools, plus a large `assets/` corpus of commands,
  skills, principles, a kernel schema, and domain packs. Not a sketch. Note the
  date: this predates most of Karant's meta-theory, so it IS the "way back, when
  models were dumber" layer — incomplete in the sense that the operators are
  specified as prompt-commands and a schema, not as a running equivalence
  engine.

### Named meta-objects (the "medium" / IR the recon was looking for)

`assets/kernel/schema.yaml` — a **formal type system for every kernel
component**. Components are typed records of `(entities, relations, properties)`;
each declares a **Thinking Tuple** binding. This is a literal ontology / IR of
cognitive objects — nameable, referable, interchangeable as "typed messages for
agent communication." Core types include `Domain`, `Ontology`, `Entity`,
`Relation`, and the **Thinking Tuple** slots: **Constraints · Invariant ·
Principles · Strategy · Check**. That five-slot tuple IS the layer of named
meta-objects ("name it → control it"); `tuple_init` / `tuple_get` /
`tuple_update` are the MCP tools that make each one addressable state.

### Identity-equivalence operators (the "invariant" / equivalence test)

Directly relevant commands under `assets/commands/`:

| Command | What it is | Maps to |
|---|---|---|
| `/sameness` | **Full four-layer "same?" test** between an original and a clone site — Elements (DOM), Appearance, Spatial, **Behavior** — with a Delta score. "'Same' requires verification across ALL four layers." | The identity-equivalence test itself, **scoped to declared layers/observations** — exactly the "equivalence up to a declared set of observations" limit named in `g-20260904-8724ae`. |
| `/compare-behavior` | Drill into ONE behavior (a specific animation/interaction) and diff it: property diff + match percentage. `composition: sameness-testing`. | Behavioral / contextual equivalence, targeted. |
| `/compare` | Multi-way structured comparison → matrix + recommendation (alias into `/what-if`). | Comparison operator over alternatives. |
| `/invariant` | Identify the **behavioral invariants that must remain true** for a goal; "'Done' means all relevant invariants verified." Populates a leveled checklist (config→user) and outputs a violation delta. | The **invariant = what is preserved** leg of the three-part model. |
| `/reflect` | **Metacognition proper** — "thinking about YOUR thinking." First-class entities `reasoning_pattern`, `assumption`, `blindspot`, `stuck_state`; detects stuck loops and triggers meta-loop escalation. | The metacognition layer with nameable meta-objects. |

Supporting skill: **`assets/skills/sameness-testing/`** — Playwright
instrumentation for the Layer-4 (Behavior) half of `/sameness`: inject → run
scenario → collect traces → diff. This is the one place the equivalence test is
partly *executable*, not just prompt-specified.

### Reasoning about equivalence formally

`assets/principles/meta-principles.md`:
- **Principle #12 — OWL/RDF relationship analysis:** four fundamental relations
  — **part-whole, complement, substitution, composition** — to replace "it
  depends" with typed answers. This is the ontology vocabulary for *how two
  objects relate*, adjacent to identity.
- **Principle #9 — Feedback-loop awareness:** loop taxonomy (retrying /
  initial-sensitive / branching / synchronize / **meta-loop**) driving
  `/reflect`. Termination is handled elsewhere by `evaluate_gradient`
  (gradient-based stop on knowledge/invariant/evidence/confidence).

**Everything the recon described has a seed here:** medium = the kernel
schema/ontology + Thinking Tuple; carrier = the command pipeline (route → mode →
tuple update); invariant/equivalence = `/invariant` + `/sameness` +
`/compare-behavior`; metacognition = `/reflect`. It is **incomplete** in exactly
the predicted way: the equivalence tests are declared and only partly executable
(sameness-testing skill), and "sameness" is specialized to UI clones rather than
a general scoped-equivalence engine.

---

## Secondary / lower-probability repos (skimmed)

- **`blackboard-mcp`** (2026-01-29) — "MCP server for Blackboard episodic memory
  — concurrent fact sharing and work claiming." Companion to agent-kernel-mcp
  (memory substrate, not equivalence). No README surfaced; `src` only.
- **`project-brain`** (2026-07) — an *earlier port of Karant itself* (same
  product pitch, `0001_init.sql`, Anthropic answer endpoint). Relevant as
  lineage, not as metacognition.
- **`agentic-ai`** — folders `Architectures_and_Pipelines`,
  `Evaluation_and_Quality`, `System_Design_Frameworks` (notes corpus, worth a
  later read but not identity-equivalence specific).
- **`agent-stack`** (README-only stub), **`anak-ai`** (empty).
- Older/possible philosophy caches not opened: **`Org`** and
  **`research-log-and-doc`** (2022 research-log repos) — if an even older,
  philosophy/metaphysics-inspired formulation exists, it would be there. Not
  pursued this pass; flag if the Jan-2026 kernel isn't the origin.
- Orgs checked — nothing matching: **agorapp-dao** (blockchain/IDE),
  **yuanta-quant** (quant), **WhereDaHutTho** (one `rag-chatbot`).

## This repo (`/workspaces/karant`)

Already references the prior work — no separate implementation here, but two
gaps capture the thread:
- `docs/record/gaps.jsonl` `g-20260903-3fc0cd` — names agent-kernel-mcp as the
  subscribed meta-scope source; a reconcile pass against today's meta-theory is
  owed.
- `docs/record/gaps.jsonl` `g-20260904-8724ae` — the full three-part model
  (medium · carrier · invariant) and the insight that **`dsl-parity-checks`
  (compile is byte-identical) is already an identity-equivalence test in
  miniature** between a concept and its code realization. Generalize that.
- `g-20260902-f966c4` — the sponsor's "identity-first comparison / diff-as-
  migration-cost" operation (partition by identity → test the remainder for
  behavioral equivalence → surviving contrast = migration cost).
- `CONTEXT.md:878` — "arrangement must be isomorphic to it" (isomorphism used in
  passing, no formal machinery).

---

## Vocabulary map — established CS/math concepts

"Same object, different environment, different interactions" — the one that fits
best is **contextual/observational equivalence** (scoped), with **bisimulation**
for the interaction/behavior case and **refinement** for migration.

| Concept | One line | Fit for "same object, diff environment, diff interactions" |
|---|---|---|
| **Isomorphism** | A structure-preserving bijection: two objects are "the same" up to relabeling. | Structural sameness only; too strong/rigid for behavior. |
| **Bisimulation** | Two systems can match each other's observable steps forever; behavioral identity for state/transition systems. | **Strong fit for the *interactions* half** — same object if every interaction can be mirrored. (Sponsor's anchor in `g-20260902`.) |
| **Contextual / observational equivalence** | Two terms are equal iff no *context* (surrounding program/environment) can tell them apart. | **Best overall fit** — identity is relative to the set of environments allowed to probe it; matches the "scoped to declared observations" limit exactly. |
| **Refinement** | B refines A if B preserves A's guarantees while allowing more/different concrete behavior. | **Fit for migration** — the new environment refines the old contract; property preserved, interactions may differ. |
| **Semantic preservation (compiler correctness)** | A translation preserves observable behavior of the source program in the target. | Fit for the **carrier** — moving a concept between representations while preserving meaning (the DSL-compile analogy). |
| **Referential transparency** | An expression can be replaced by its value without changing the program's behavior. | The substitution ideal — the limit case where identity means "freely interchangeable." |

Note the honest limit (already in the gap): **general program/behavioral
equivalence is undecidable**. Any equivalence test must be *scoped* to a declared
set of observations/contexts (which is precisely what `/sameness`'s four layers
and `dsl-parity`'s byte-identity already do) — never claimed as absolute.

---

*Recon only — no code read for correctness, no build run. Repos enumerated via
`gh`; file contents fetched from GitHub. Vocabulary from established CS
literature.*
