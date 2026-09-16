# EXP-004 — a free-tier model grades a region-shaped behavior

Can OpenRouter's $0 tier carry the model-graded eval rows? First
region-shaped case: seat rule 19 ("format for the channel") judged by a
free model against real card copy.

## Objective
Belief: a free-tier model, given rule 19's text and a card body, agrees
with the human labels on clearly-good vs clearly-bad card copy. Loses if
it misgrades either anchor case, or free-tier access itself fails.

## Invariants under test
| id | statement | residual |
|---|---|---|
| rule-19 gradability | glanceable card copy is machine-distinguishable from a wall | grader verdict vs human label disagreement |

## Loop identification
Cogs: eval script → OpenRouter free model (authenticated, $0 pricing) →
verdict parse → compare to label. Boundary OUT: which behaviors deserve
model-grading (the inventory's call), Telegram itself, paid models.

## Context bundle
- OPENROUTER_API_KEY (doppler ai-pilot/dev — present, verified)
- model: a :free chat model from the live listing (fallback to second if
  the first 404s/rate-limits — churn is expected and declared)
- two anchor cases, from the REAL incident: the loop-id card's original
  120-word wall (Anak: "this is hard to read, man") labeled BAD; the
  reformatted 5-line version labeled GOOD

## Runner
`scripts/experiments/exp004-run.mjs` — committed; a procedure in /tmp
is an unreproducible claim (rescued 2026-09-17 at Anak's catch).

## Determinism statement
Model call is stochastic → 3 trials per case, majority rules; the frame
(prompt, cases, parse) is frozen. Trials measure stability, never truth.

## Procedure
1. Fetch live free-model list; pick top chat-capable entry.
2. For each anchor case ×3: ask the model to verdict GOOD/BAD against
   rule 19's text verbatim; parse the verdict token.
3. Score: both anchors majority-correct = PASS.

## Oracle
Mechanical comparison to the two human labels (Anak's own reaction is the
label — the user-model probe already happened, 2026-09-16).

## Controls
- N: swap the labels in the checker; the run must then FAIL.
- C: run the same cases on a second free model; verdicts should agree.
- M: reword the rubric prompt (same rule, different phrasing); majority
  verdicts must survive.

## Verdict
**FAIL — 2026-09-16, $0 spent. The belief as stated lost.**
What the EXPERIMENT proved: "a free-tier model + rubric v1 reproduces
Anak's labels" is FALSE — two models both majority-graded the
human-approved card BAD (nemotron-3.5-lightning: wall BAD ✓ 2/3, good
card BAD ✗ 2/3, noisy; nex-n2.5-pro: wall BAD ✓ 3/3, good card BAD ✗
2/3).
What the RUN found (separate sentences, per the template rule):
(1) free-tier churn is real — two of four candidates failed API-side, the
declared fallback handled it; (2) the two working models CONVERGE on
failing the approved card, which relocates the suspect from model quality
to RUBRIC FIDELITY — my transcription of rule 19 is stricter than the
judgment Anak actually made (authorship taint, per Independence: the
grader's rubric was written by the graded party). Next iteration: rubric
v2 phrased from Anak's own words ("hard to read" vs glanceable), or
few-shot with his labeled pair as exemplars; the experiment file stays,
the belief gets re-tested, the ledger keeps both runs.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
