# Demo arc — the emotional trajectory of the existing 9-step walk

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

Prepared for the sponsor ahead of Thu 2026-09-03, 10:00 BKK. This is a read of
the rehearsed script at
`/home/codespace/.claude/cockpit/rehearsal/demo/dry-run.md` — **not a
redesign**. The click path is untouched; the three suggestions below are
talk-track wording and emphasis only.

## The strategic inversion, stated once

For this audience the instinct is to stage the AI *doing things* as the peaks
and the pauses as dead air. Invert it. Karant's differentiators are the
moments it **refuses**: the pricing before the spend, the verbatim-or-dropped
obligations, the walk stopping at a human gate, the banner that asserts no
outcome. Those are the peaks. The generation itself is table stakes the
audience has seen elsewhere; the refusals are what nobody else shows because
nobody else has them.

## The arc, step by step

| step | beat | temperature | note |
|---|---|---|---|
| 1 | the ask | neutral, fast | "one request, two workflows" — keep it under a minute; this is setup, not payoff |
| 2 | **first peak: it prices itself** | rising | Calculate is free and instant — a machine that tells you the bill before spending is already unlike a chat window. Point at floor/ceiling AND the 6 stops: "and these six are where it will wait for you" plants step 5's payoff early |
| 3 | **second peak: verbatim or dropped** | high | the obligations panel filling with quotes taken word-for-word from the request is the "it may only work on what the request actually says" moment. This is the newest segment (trail 1 skipped it) — it is also the highest-variance one; budget the $0.10–0.30 and the wait. If the panel is slow, narrate what it is doing rather than filling silence with claims |
| 4 | start | dip, expected | planning → running is a status change, not a moment. Move through it |
| 5 | **the summit: the stop** | highest | the walk halts at `requirements_scope` and will not proceed. This is the product's thesis performed. Risk: rushing to answer it makes it look like a dialog box. Let it sit (see adjustment 1) |
| 6 | the long middle | **attention-death risk** | multiple stops, similar-looking. The workflow boundary is the one narratable event here — and it is also the script's sharpest edge (F8). Keep each remaining stop to one sentence; the audience learned the pattern at step 5 |
| 7 | **third peak: the honest ending** | high, different key | done — and the summary leads with a banner that claims *nothing*. For a room that has watched vendors overpromise, this is the emotional differentiator. Read it aloud (see adjustment 2). Then the per-workflow costs: the money story closes here |
| 8 | resolution | warm, calm | the conversation view — "a place you can leave and return to, rebuilt from the database". This is the durability beat after the drama. Do not let it become a feature tour of the prototype's future (the script's own NOTE: show what exists) |
| 9 | the coda: proof | grounded | the fixture beside the live chain — "this ran three days ago". $0.86, done. It converts today's performance from a one-off into a repeatable fact |

**Where attention dies:** step 4's wait and step 6's repeated stops. The
mitigation is pacing, not content: steps 1 and 4 fast, one sentence per stop
in 6, save breath for 5 and 7.

**Where the magic moment is:** step 5 — but only if it is framed as the
machine obeying its cage, not as the demo waiting on the presenter.

## Three adjustments (wording/emphasis only; click path untouched)

1. **Step 5 — add a deliberate two-beat silence before speaking, then one
   added line:** after the walk stops, say nothing for a moment, then:
   *"Notice what just happened: it is not asking politely — it cannot
   continue. No agent, no prompt, no tool can open this gate; only a person
   can."* Justification: the arc's summit is a refusal, and refusals read as
   glitches unless explicitly claimed as intent. The added sentence is
   accurate — `run_gates` (migration 0047) is the one table whose agent cage
   has no escape clause, and `factory-checks` tests exactly that
   behaviourally. The existing line ("a stop is a gate…") stays; this
   precedes it.

2. **Step 7 — read the banner aloud, verbatim, instead of pointing at it.**
   Justification: the banner is the third peak's whole content, and it is
   pinned character-for-character by `npm run guards` — reading it word for
   word *is* the demonstration that the wording is engineered, not legal
   boilerplate. A pointed-at banner is furniture; a read-aloud banner is a
   thesis. Follow with the existing per-workflow-costs beat.

3. **Step 6 — reorder the say-column so the safe phrasing is the only
   phrasing rehearsed.** The current cell states the risky sentence first
   ("the second workflow starts with the first one's conclusions") and then
   instructs not to say it. Under stage pressure, the first-listed sentence
   is the one that comes out. Rehearse only: *"the second workflow **carries
   context forward** from the first — what that hand-off carries is something
   we deliberately do not overclaim."* Justification: F8 is the script's own
   finding (trail 1 demonstrably re-implemented rather than reused), and the
   second clause turns the limitation into brand voice instead of a dodged
   topic.

## Overclaim scan of the current talk tracks

Checked against CLAUDE.md's never-claim tables and the sharp-edges list:

- **Step 6 (F8)** — the risky sentence is physically present in the script's
  say-column before its own correction. Not an overclaim as written, but a
  loaded gun on stage. Adjustment 3 above.
- **Step 9 — "same code you just watched."** True only because the freeze
  holds through Thursday; the fixture ran 2026-08-28 and the freeze forbids
  code changes until after the demo. Safe phrasing that stays true even if
  anyone forgets a hotfix: *"this ran three days ago, under the freeze that
  is still in force — nothing has changed underneath it."* If any deploy
  happens before Thursday for any reason, the original sentence becomes
  false; the reworded one forces the presenter to check.
- **Step 5 — "trail 1 proved this held across 7h"** — correctly evidence-
  shaped (names the trail and the duration). Keep.
- **Step 2 — "the machine prices itself before it spends"** — accurate;
  Calculate is the free route. Keep.
- **Step 3 — "it may only work on what the request actually says"** —
  grounded in `v2-requirements.ts` (verbatim quote or dropped). Keep. One
  caution: do not extend it to "so the output will satisfy the request" —
  that inference is exactly what the banners refuse.
- **Step 8** — every claim in the cell carries its verification date
  (2026-08-29) and the current-surface caveat. Keep, including the caveat.
- Nothing in the script claims execution, correctness, or test results — the
  three cardinal sins of the never-claim tables. The script is clean; the
  risks are all in what a presenter might *add* under pressure. The
  objection map (`docs/reports/demo-objections.md`) exists for exactly those
  moments.

## The abort line, read as arc

If the abort fires, the story does not break — it *becomes* objection O14
("what happens when it fails?") answered live: switch tabs, and the kept
fixture is a complete, honestly-labelled, $0.86 exhibit. Rehearse the pivot
sentence once: *"and this is what failing looks like here — out loud, with the
finished record beside it."* A vendor demo that survives its own failure is
rarer than one that avoids it.
