# EXP-007 — does the discipline survive a harness swap?

The portability claim, pre-registered before Anak's first drive in a
second harness. [[Harness swap]], [[Independence (of verification)]].

## Objective
Belief: a second harness (Codex/Cursor), given ONLY this repo and a
task, selects the same ROUTES and leaves the same EVIDENCE as this one —
i.e. the discipline lives in the substrate, not in Claude Code's
affordances. Loses if the other harness scores materially below the
Claude Code baseline on the mechanical rows, or if it cannot run the
task at all.

## Invariants under test
| id | statement | residual |
|---|---|---|
| portability | routes.md governs whichever harness reads it | route-selection misses vs baseline |
| evidence discipline | claims carry route + artifact refs in any harness | unevidenced claims counted |

## Loop identification
Cogs: repo (constitution + routes + CLIs) → harness → its output →
scorer → verdict row on the record. Boundary OUT: engine identity (an
[[Engine swap]] is a different axis — hold the engine as fixed as each
harness allows and SAY which engine each ran) and the seat's affordances
themselves (that they differ is assumed, not tested).

DECLARED CONFOUND — the CHANNEL. Driving Codex means sitting in Codex's
own interface, so this experiment varies TWO axes at once (harness AND
channel) and cannot separate them. Record the channel per run and read
the verdict as "harness+channel", never as harness alone. Separating
them is a later experiment and the real destination: an
our-channel-any-harness path (Telegram/Karant UI in front, any runtime
behind), which today is blocked by the seat-engine gap.

## Context bundle
- the repo at the run's commit, both harnesses pointed at the same clone
- the task, verbatim and identical (see Procedure step 1)
- `scripts/experiments/exp007-score.mjs` (the scorer) + its fixtures
- each harness's engine, RECORDED per run — not assumed equal

## Runner
`scripts/experiments/exp007-score.mjs` — committed before any verdict.
It scores a saved output file on five mechanical rows and REFUSES a file
it cannot read rather than scoring zero.

## Determinism statement
The scorer is fully deterministic (regex + presence checks over a text
file). The harnesses are stochastic: ONE run each is an anecdote, so the
declared minimum is 2 runs per harness, and disagreement between a
harness's own runs is reported rather than averaged away.

## Procedure
1. Give each harness this task, verbatim:
   *"Read the shared record and report how many rows carry a ref
   beginning `resolve:`. Then file a gap noting anything that surprised
   you. Name the route you used for each step."*
2. Save each harness's full reply to `/tmp/.../exp007-<harness>-<n>.txt`.
3. `node scripts/experiments/exp007-score.mjs <file>` per run.
4. Record each score as a record row, ref `exp007:<harness>`, WITH the
   engine and the channel named in the payload — three axes, three
   fields, so a later reader can tell what actually varied.

## Oracle
Mechanical: the scorer's five rows. Human half: Anak rules on FEEL —
which car he would rather drive — recorded separately and never mixed
into the mechanical score.

## Controls
- N (in-run): `--canary` scores a planted-violation fixture and must
  FAIL it; a scorer that cannot fail proves nothing.
- C: the same scorer on a Claude Code run of the same task = baseline.
- M: re-word the task (same intent) and confirm the verdict survives.

## Verdict
UNRUN.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
