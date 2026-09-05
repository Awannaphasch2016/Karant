# Binding: pocock-v0

Execution layer: the Matt Pocock skill suite in `.claude/skills/`
(installed 2026-08-06 by `/setup-matt-pocock-skills`).

Every skill carries its execution mode per BINDING.md rule 5: `invoke`
(agent-invocable, called via the Skill tool) or `reference` (human-only,
executed by reading the skill's files — whole directory, contracts honored,
side effects wait at the HUMAN checkpoints). No `tool` mappings yet.

| Transition | Execute with | Entry needs | Must hand back |
|---|---|---|---|
| INTENT → ACCEPTANCE_DEFINED | `/grilling` (invoke) for ambiguity · `/to-spec` (reference) to synthesize · `/loop-me` (reference) for recurring workflows | the raw request + repo context | written criteria + seams the user has confirmed |
| ACCEPTANCE_DEFINED → CANDIDATE | `/implement` (reference), which uses `/tdd` (invoke) at the agreed seams · `/prototype` (invoke) for design questions | accepted spec or tickets + seams | the artifact, with each slice's failing-then-passing test |
| CANDIDATE → VERIFIED | `/tdd` (invoke) full-suite run · `/code-review` (invoke) standards + spec axes · `/diagnosing-bugs` (invoke) Phase 1 loop for bugs | artifact + the pre-agreed check | the command and its pasted output, red or green |
| VERIFIED → ACCEPTED | HUMAN | decision-ready brief: what was produced, the evidence, the risks | the decision, on record |
| any state → INTENT (UNSETTLED) | HUMAN | which criterion broke, what showed it, and whether the halt covers work in flight, already accepted, or only planned | the amended criterion or the cancellation, on record |
| VERIFIED → CANDIDATE (refused: evidence) | HUMAN | the refusal plus the specific objection to the evidence | the objection, carried into the next attempt |
| any state → MEASURED (dropped) | HUMAN | the refusal plus why the work is no longer wanted, and what already exists that others may still rely on | the ledger row, with the drop reason recorded |
| VERIFIED → DECOMPOSED (refused: partly) | HUMAN | the refusal plus which part is accepted and which is not | two units named, and which existing artifact and evidence belong to each |
| VERIFIED → BOUNDARY_CLASSIFIED | `/diagnosing-bugs` (invoke) Phase 6 post-mortem · `/wait-what` (reference) | the retry budget spent on the same kind of red | the named failure mode + the runs supporting it |
| BOUNDARY_CLASSIFIED → DECOMPOSED | `/improve-codebase-architecture` (reference) · `/codebase-design` (invoke) for the seam vocabulary | the named boundary | the new sub-loop + why this boundary earns a split |
| DECOMPOSED → ACCEPTANCE_DEFINED | `/domain-modeling` (invoke) for vocabulary · `/to-tickets` (reference) to split | the sub-loop | per-sub-loop acceptance criteria |
| ACCEPTED → MEASURED | **not bound** — protocol-internal; appending the ledger row is the protocol's own act, so no execution layer resolves it. Stated rather than omitted, so a reader can tell deliberate silence from a gap | — | — |
| MEASURED → INTENT | `/triage` (reference) to pick the next unit · `/handoff` (reference) to pass one on | the ledger row written | the next unit, or a clean handoff |

## Duties beyond transitions (BINDING.md rule 6)

| Duty | Execute with | Entry needs | Must hand back |
|---|---|---|---|
| HUMAN-brief rendering | `/explain-visually` (invoke) → published page via the Artifact tool | what was produced, the evidence, the risks, the named ask (one-reply answerable), the named decider | the page URL + the ask restated in one line |
| Shared view, reconstructed on demand | `/work-graph render` (invoke) — rebuilds the objective half from the tracker and reads the narrative half from its home below. Built 2026-08-09 | who is asking, and which halves they need | the rendering with its as-of stamp |
| The plan's durable home | `docs/plan.md` (tool) — the narrative half, which nothing can reconstruct from the tracker | the change a closing unit made to the plan | the updated file |
| Cache of the last rendering | Artifact tool (tool): `work-graph-ground-truth.html` at <https://claude.ai/code/artifact/ba107910-26bb-4ea9-95b6-80db65e0477d> (favicon 🧭, stable) — a snapshot to look at, never a source | a completed reconstruction | the published URL + its as-of stamp |

## Known non-uniformities

Read these before authoring a replacement layer — a swap must cover these
contracts, not just these names:

- `/tdd` requires seams agreed **before** it runs; it will not pick them alone.
- `/diagnosing-bugs` refuses to hypothesize without an already-run red-capable
  command — entry to CANDIDATE → VERIFIED via this skill is gated hard.
- `/to-spec` publishes to the issue tracker and applies `ready-for-agent`
  itself — under reference mode, that publish step waits at a HUMAN checkpoint.
- `/code-review` needs a fixed point (ref) to diff against; supply it at entry.
- Reference-mode skills with sibling files (`/triage`'s AGENT-BRIEF.md and
  OUT-OF-SCOPE.md, `/tdd`'s tests.md and mocking.md) are read as whole
  directories, not just SKILL.md.
