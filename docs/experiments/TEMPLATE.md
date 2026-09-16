# EXP-000 — <name>

The universal experiment format (2026-09-16): no "it works" without one of
these. An experiment is a loop identification with a motor run under
declared context, measured as residuals against declared invariants.
An incomplete declaration must refuse to run, not run vaguely.

## Objective
The belief under test, stated so it can LOSE. (Design model made explicit.)

## Invariants under test
| id | statement | residual (how measured) |
|---|---|---|

## Loop identification
Cog-set · couplings · boundary (what is declared OUT). A wrong cut distorts
the shape the result is measured against — re-cut in Controls.

## Context bundle (the deterministic injection)
Exactly what the runner needs, BY NAME: files, env vars (name + which
Doppler config), fixtures, flags. Nothing ambient. A runner missing one
item refuses with the item's name.

## Runner
The executable procedure lives in `scripts/experiments/` and is COMMITTED
before the Verdict is filled. A runner in /tmp or inline-only makes the
experiment unreproducible — the proof includes the instrument.

## Determinism statement
Which steps are deterministic, which are stochastic (model calls), and for
the stochastic ones: trials count + the agreement rule. Trials measure
STABILITY, never truth (canary lesson 2026-09-14).

## Procedure
Numbered steps. Each step names its evidence artifact.

## Oracle
What pronounces pass/fail — a command, a file comparison, or a NAMED human
(feel/form/fit/intent). "Looks right to the runner" is not an oracle.

## Controls
- Negative (N): break it on purpose; the oracle must go red.
- Consistency (C): a second route to the same fact must agree.
- Re-cut (M): move the loop boundary; the conclusion must survive.

## Verdict (after the run — never before)
Result · evidence (quoted output, seq/commit refs) · residuals remaining ·
what this does NOT show. Keep TWO things in separate sentences, always:
what the EXPERIMENT proved (its objective, via its controls) and what the
RUN happened to find (payload findings on real data). Blurring them is a
claim outrunning its evidence (g-20260916-9aadd3, caught by Anak on
EXP-002's report).

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
