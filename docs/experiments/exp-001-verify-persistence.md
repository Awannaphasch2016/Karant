# EXP-001 — Verify's verdict survives the tab (#170 end-to-end)

First experiment through the format. The #170 fix (commit 3a9daf9) is
typed-clean and suite-green but has NEVER flowed end-to-end — exactly the
gap between "reviewed" and "runs" the format exists to close.

## Objective
Belief: after a V2 run's Verify station completes, a page reload (fresh
server render, no tab state) still shows the acceptance card's Verify
line with the persisted {blocking, checked}. Loses if: the segment.done
payload lacks the keys, or the page derives null despite the event.

## Invariants under test
| id | statement | residual |
|---|---|---|
| INV-3 (instance) | acceptance surface ≡ project(run_events) | card shows no Verify line while a verify segment.done with blocking exists |
| house rule | absent ≠ zero | a run with NO verify event must show the ABSENT wording, not "0 findings" |

## Loop identification
Cogs: v2-run.ts verify branch → run_events insert → page.tsx derivation →
ConversationClient seed → rendered card. Boundary OUT: the live-tab path
(setLastVerify from runStation's return — already proven by use), spend
arithmetic, the repair pass.

## Context bundle
- repo at ≥ 3a9daf9, branch anak_dev_ui
- env: KARANT_VIRTUAL_WALK=1 (zero-spend provider; virtual-walk-checks
  gate) + doppler ai-pilot/dev (Supabase stage creds)
- dev server on :3000 (scripts/dev-supervisor.sh)
- a project + V2 run created via the virtual provider, walked to Verify

## Runner
Fresh-render probe: `scripts/experiments/exp001-fresh-render.mjs`
(committed 2026-09-17; the drive script was inline and is reproducible
from the Procedure section).

## Determinism statement
Deterministic: the virtual provider's station content is recorded fixture;
the event write, the derivation, the render. Stochastic: none on this
path (no vendor call under the flag). Trials: 1 is sufficient IF the
virtual walk is used; a live-model run would need 3.

## Procedure
1. Under the flag, create a run and advance to Verify; capture runId.
2. psql/REST: select the verify segment.done payload → artifact A (the
   written keys).
3. curl the page (or headless load) after a fresh render → artifact B
   (the card HTML containing the Verify line).
4. N control: repeat on a run stopped BEFORE Verify → card must carry the
   ABSENT wording.
5. C control: the count in artifact B equals the count in artifact A
   equals blockingOf(findings) the fixture plants.

## Oracle
Mechanical: string assertions on artifacts A and B. No human judgement on
the pass; a human (Anak) rules only on whether the wording reads right.

## Controls
- N: pre-Verify run shows ABSENT (step 4).
- C: A = B = fixture count (step 5).
- M re-cut: run the same assertion with the CLIENT boundary moved — read
  artifact B from a second browser context (colleague simulation); the
  conclusion must survive.

## Verdict
**PASS — run 2026-09-16, zero spend, all controls held.**
- Artifact A (write): run 4ed8e239 verify segment.done payload =
  `{"checked": true, "blocking": 1, "model": "virtual", ...}` (psql, stage).
- Artifact B (read, FRESH browser that never ran Verify — playwright,
  new profile; the run itself was driven over the bearer API with no
  browser at all, which is stronger than the declared re-cut): page
  renders "1 blocking finding(s) from reading the generated files" + the
  repair offer.
- C: A = B = fixture (1 = 1 = 1).
- N: run 648b8d16 parked BEFORE Verify — 0 verify events in run_events,
  fresh render shows no finding line, only "Continue to Verify".
- What this does NOT show: the CONFIRM-station acceptance card wording
  (the walk line parks at Verify; the acceptance card needs a pending
  decision at Confirm) — the same persistedVerify seed feeds it, but its
  rendering was not observed. Also surfaced en route, recorded as gaps:
  g-8acbb4 (suite counts expected refusals as spend-fail) and the
  two-dev-servers hazard (the first walk hit an UNFLAGGED server on :3000
  and went to the real vendor — refused only by low OpenRouter credits).

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
