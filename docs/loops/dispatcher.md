# Loop declaration — dispatcher (the standing heartbeat)

First loop identification under the 2026-09-16 mint. CONTEXT.md: Loop
identification, Mesh-independence check.

## Objective (continuous)
Every body's aliveness and lane depth is visible on the shared record
within one interval, without any conversation igniting it.

## Cog-set
| cog | what it does | evidence it moved |
|---|---|---|
| dispatcher.mjs (per body) | wakes on interval, gathers lanes, appends beat | its own log line |
| record_append (443/5432) | lands the beat row | seq returned |
| the record | holds beats as shared state | readable from any body |
| pit wall (bot) | renders per-body beat age | board row |
| **Anak's glance** | notices a red/stale body and acts | a revive or an ask |

## Couplings
interval fires → beat lands → board age resets → glance stays green.
Break any one and the next cog visibly starves (stale age → red dot).

## Boundary (declared OUT)
- toc census content (the dispatcher reports depth, does not drain it)
- the tick (a different loop; reads the same record but is not driven by beats)
- seat replies (proven out by the 09-16 re-cut — they starve the TICK, not this loop)

## Invariants enforced (see INVARIANTS.md)
INV-5: every beat ≤ interval old per live body — this loop IS that
invariant's motor; the pit wall's age column renders its residual.

## Mesh-independence checks
| date | re-cut tried | conclusion before | after | verdict |
|---|---|---|---|---|
| 2026-09-16 | added "Anak's glance" cog (was implicit) | "loop closes at the board" | unchanged for beat-visibility; glance needed only for REPAIR | PASS — but exposed that repair is a second loop (Heal), not this one |
| — | split codespace/daytona into two declarations | — | — | UNRUN |

## Known distortion risk
"Anak's glance" is the only cog with no mechanical evidence of motion — a
board nobody reads is a loop that silently opens. The wheel (push altitude)
exists to close exactly this.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
