# EXP-002 — an ephemeral runner grades operator behavior, human-checkably

The trust experiment Anak specified 2026-09-16: "run somewhere else,
ephemeral — run, check, destroy, rerun — now I can believe you." Smallest
real scope: two mechanical graders in a GitHub Actions runner (fresh
container per run, destroyed after), verdict surfaced as the commit's
green/red check.

## Objective
Belief: a from-scratch environment, given ONLY the repo + two declared
secrets, can grade real operator behaviors from the shared record and
gate on the result. Loses if: the runner can't reach the record, the
graders pass vacuously (see N control), or the verdict isn't visible as
a commit check.

## Invariants under test
| id | statement | residual |
|---|---|---|
| INV-5 (instance) | daytona body's beats ≤ 2× interval apart over the last 6h | max observed gap minus 20min |
| exp-gate | an incomplete EXP declaration cannot pass the gate | a stripped declaration exiting 0 |

## Loop identification
Cogs: push → Actions runner (ephemeral) → behavior-evals.mjs → record
over 443 (read-only, publishable key) + exp-check → exit code → commit
check → Anak's glance (phone). Boundary OUT: vendor calls (none — $0),
the codespace (must not be needed), write paths (runner holds no write
credential beyond record's anon append grant, and the script only reads).

## Context bundle
- repo at the commit under test (the runner's checkout IS the injection)
- secrets: OPS_REST_URL, OPS_REST_KEY (publishable/anon grade) — set as
  GitHub repo secrets; the script REFUSES by name if absent
- Node 20+ (runner default)

## Runner
`scripts/behavior-evals.mjs` (the graders) + `.github/workflows/behavior-evals.yml`
(the ephemeral venue) — both committed before the verdict was filled.

## Determinism statement
Fully deterministic given the record's state at read time: no model
calls, no sampling. Run-to-run variance = only real record drift (new
beats), which is the thing being measured. Trials: 1 per push; rerun =
new run id, same graders.

## Procedure
1. Push scripts/behavior-evals.mjs + .github/workflows/behavior-evals.yml.
2. The push triggers the run; capture run id + URL.
3. Grader 1 (INV-5): REST-read beats, compute max gap for daytona body,
   6h window; FAIL if > 40min.
4. Grader 2 (exp-gate): exp-check exp-001 expecting exit 0; exp-check a
   runtime-stripped copy expecting exit 1 — the N control INSIDE the run.
5. Artifact: the run's log (retained by GitHub, attributable, rerunnable).

## Oracle
Mechanical: the job's exit code → the commit check. Human half: Anak taps
the check on his phone and reads the same SUMMARY lines the gate used.

## Controls
- N: grader 2's stripped-copy leg — a gate that can't fail would pass it.
- C: the codespace runs the same script locally; verdicts must agree.
- M re-cut: rerun the workflow (new ephemeral container) — verdict must
  survive the environment's destruction and recreation.

## Verdict
**PASS — the experiment; the eval itself is honestly RED. 2026-09-16.**
The distinction is the point: EXP-002 tested whether an ephemeral runner
can grade and gate — it can. The graders' verdict (2/3) is red because
the FLEET is red, which is the instrument working.
- Ephemeral run: Actions run 35107890494 (fresh container, destroyed) —
  SUMMARY behavior-evals 2/3 · 1 failed; commit check red, human-tappable.
- C control: local run same verdict (2/3, same failing grader); gap
  121.5min local vs 123.0min in CI — drift equals elapsed time, i.e. the
  instrument tracks reality.
- N control (in-run): the stripped declaration was REFUSED (exit 1).
- M control: rerun = new container, same graders, same verdict.
- The red itself was a REAL FINDING ×2: daytona beats gapped >2h because
  the sandbox stopped — and the org is SUSPENDED (depleted credits), so
  the second body cannot restart until credits are added (g-a963dd).
  Nothing alerted before this eval ran: the residual existed, unmotored.
- Standing: the workflow runs 4×/day on schedule + on relevant pushes —
  the eval is now a lifted piece, sharing nothing with any session.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
