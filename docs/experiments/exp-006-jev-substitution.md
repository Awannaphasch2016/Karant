# EXP-006 — Jev (TypeSafe AI) as a point-shaped decision engine

A substitution-certificate trial under the Resource algebra's law 2, with
its scope clause: this certifies (jev × this-rubric × run-date) on ONE
step — never "System One models" as a class. BLOCKED on access:
waitlist-only at declaration (2026-09-17); everything below is ready so
the run starts the day a key exists.

## Objective
Belief: Jev can replace the LLM/keyword hybrid on ONE point-shaped step —
the deck's SCOPE CLASSIFICATION (issue text → one of six lanes) — with
accuracy ≥ the current keyword classifier against Anak-corrected labels,
at a fraction of premium-model cost. Loses if accuracy drops below the
keyword baseline, or calibrated confidence fails to flag its own misses
(high-confidence wrong answers = the calibration claim falsified for us).

## Invariants under test
| id | statement | residual |
|---|---|---|
| substitution law | lane assignment quality survives the swap | disagreements with the labeled set beyond baseline |
| calibration claim | confidence correlates with correctness | high-confidence errors count |

## Loop identification
Cogs: labeled set (issue → correct lane) → Jev API call → typed decision
+ confidence → comparison vs labels and vs keyword baseline. Boundary
OUT: which scopes exist (the priorities page's call), the deck UI, other
Jev use cases.

## Context bundle
- JEV_API_KEY (Doppler ops/dev — ABSENT; the trial's entry condition)
- labeled set: docs/experiments/labels/lanes.jsonl — accumulating from
  Anak's lane corrections in the live deck (each correction is a label)
- baseline: the SCOPES keyword classifier in telegram-card-bot.mjs,
  frozen at the run's commit

## Runner
`scripts/experiments/exp006-jev-lanes.mjs` — COMMITTED 2026-09-17, before
any verdict. It refuses without the key, refuses below 20 Anak-confirmed
labels, and refuses on an unparsed response shape rather than guessing.

## API shape (UNVERIFIED — from a video walkthrough, not TypeSafe docs)
Rob Shocks' walkthrough (2Bs0Ink_-Uo, transcript on file) shows: a request
carries a STATE (text/JSON: email, user, transaction context) plus typed
questions of three primitives — **choice** (options from a criteria list),
**score** (a scale), and a boolean/probability primitive — evaluated IN
PARALLEL with no autoregressive loop; responses return the selection with
LIKELIHOOD and CONFIDENCE. Our lane task is a textbook `choice`. Claimed
latency ~185ms; claimed 20–200x cheaper than comparable models; Vercel
reported 6x faster than Gemini 2.5 Flash-Lite and "saturated the eval"
(HIS CLAIM, no methodology). Confirm every shape detail against the real
docs before trusting the runner's mapping.

## The "cannot hallucinate" claim — scrutinized, not accepted
The marketing (and the video's title) says Jev cannot hallucinate. The
honest reading: it does not GENERATE TEXT, so it cannot fabricate prose —
but it can absolutely be WRONG, i.e. select the wrong option. Form is not
correctness. This experiment's calibration leg exists precisely for that:
a high-confidence wrong classification is the failure mode the claim
obscures, and `highConfWrong > 0` falsifies the calibration claim FOR US.

## Determinism statement
Jev's decisions are the object under test; 3 trials per item, majority.
Keyword baseline fully deterministic. Comparison mechanical.

## Procedure
1. Freeze the labeled set (≥20 Anak-verified lane labels) and baseline.
2. Run all items through Jev ×3; record decision + confidence.
3. Score: accuracy vs labels; baseline accuracy; calibration curve
   (confidence deciles vs correctness).
4. Verdict per the scoped law: pass/fail for THIS pair, dated.

## Oracle
Mechanical: label agreement counts. Human half: Anak rules only on
whether the labeled set itself was right (feel-oracle on the labels).

## Controls
- N: shuffle labels; the scorer must then report ~chance.
- C: keyword baseline scored by the same scorer on the same set.
- M: re-run with lane definitions reworded; conclusion must survive.

## Verdict
UNRUN — blocked on access (waitlist). Nothing above claims Jev works.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
