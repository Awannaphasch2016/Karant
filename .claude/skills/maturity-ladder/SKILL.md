---
name: maturity-ladder
description: Apply the maturity-ladder lens to a capability, an event, an output, or a claim — name its rungs, locate where it sits, check whether it has PROOF for that rung, flag unearned climbs, and on a failure recommend climbing DOWN. Use when something is described with staging language ("first X then later Y", "for now/eventually", "when it's stable"), when a capability could exist at several levels of reach/risk, when a claim may outrun its proof, or when a fault appears at a level a thing was not proven ready for. MVP — run it, collect evidence, evolve it (Anak 2026-09-03).
---

# Maturity ladder

The full theory is `docs/record/maturity-ladders.md` — read it; this skill is the
walkable procedure over it. A **maturity ladder** is how a capability grows:
ordered rungs of increasing reach/risk, value available low, each climb earned by
PROOF, each rung a valid resting place. This is an **MVP** — Anak's instruction
was implement-and-run so evidence drives the improvement; note what it gets wrong
so the next version is earned, not guessed (the skill on itself).

## The walk

**1 · detect.** Is there a ladder here? Look for the signals (record §"Early-detection"):
staging language · risk-scales-with-reach · readiness-uncertainty · a
ready-half + not-ready-half (the split *is* the rung boundary) · touches a
boundary (security / live state / policy / another party's trust) · a
reversibility gradient. If none fire, say "no ladder here" and stop — not
everything is one.

**2 · name the rungs.** Enumerate them low→high. For each rung give its
**anatomy** (record §"Anatomy of a rung"): *reach* · *blast radius* (what a
mistake damages — scratch file / branch / repo / live prod / another's trust) ·
*guardrail* (the disaster-prevention procedure for THIS rung's environment) ·
*teardown/revoke* (remove the risk surface when the rung is exited — revoke >
discipline) · *proof-to-enter* (the test the rung below must pass).

**3 · locate + check proof.** Which rung is the thing at NOW — and does it have
the proof that rung requires? Quote the evidence, or name its absence.

**4 · flag unearned climbs.** Anything at rung N with no proof of N-1 is fragile
by construction. Name it plainly; the first fault there is the demotion
evidence. (The founding instance: "verified" claimed on localhost with no proof
on the real host.)

**5 · on a failure, recommend DESCENT.** A problem at rung N is evidence it never
earned rung N. The honest move is to demote to the rung it can actually hold —
say which rung, and what proof would re-earn the climb.

**6 · never auto-climb (or auto-descend).** Climbing and descending are
judgements. This skill PROPOSES the rung, the proof/failure evidence, and the
recommended move; a human rules. It changes nothing by itself.

## Output

A short reading: *the ladder · its rungs (with anatomy for the load-bearing
ones) · where the thing sits · has-proof or unearned · the recommended
climb/hold/descend, with evidence.* Add the ladder to the corpus in
`docs/record/maturity-ladders.md` if it is new.

## What this skill does not do

It does not decide whether to climb — a human does. It does not treat every
staged thing as a ladder (a one-off "first do A then B" is a plan, not a
capability ladder). And being an MVP, it records its own misses: when it names a
rung wrong or flags a climb that was actually earned, that is the evidence its
next version is built on — the skill is itself on rung 1, run-and-collect.
