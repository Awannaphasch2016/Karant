---
name: palad-evolve
description: Amend the PALAD protocol itself by running the amendment as a PALAD unit. Use when a real traversal or working session exposed a gap in the protocol and a human or agent wants to fill it with agreed acceptance rather than a quiet edit.
argument-hint: "the protocol gap, and where it bit (traversal, ledger row, or conversation)"
---

Run one protocol amendment to ACCEPTED — or to an honest stop — using the
`palad` skill as the protocol and `/palad-run` as the driver. The loop applied
to its own rules: acceptance agreed before editing, evidence for every state,
the amendment landing only through the HUMAN gate.

## Guardrails

1. **A gap must cite its wound.** The unit's INTENT evidence is the real
   traversal, ledger row, or conversation where the gap bit. No wound, no
   unit — speculative protocol polish is declined and recorded as an idea,
   not run. (This skill's own wound: the 2026-08-09 session where a text-only
   HUMAN brief stalled a traversal until it was redrawn visually.)

2. **Amendments land through the HUMAN gate, named.** Protocol changes are
   accepted by the protocol's stakeholders, and the brief names its decider.
   A change that alters multi-party semantics — person-verbs, acceptance
   authority, anything another human relies on — names every affected human
   as decider, not just whoever is in the chair.

3. **Every evolve close re-runs the layer-rule validation.** Amendments are
   where execution tooling most easily leaks into protocol files. The binding
   layer's isolation check (see `palad/BINDING.md`; validated and swapped via
   `/palad-bind`) runs as part of VERIFIED evidence, and stays canaried — a
   check never seen red is not yet a check.

4. **The ledger records evolution.** The closing row in `palad/LEDGER.md`
   names which protocol files changed and why, so the amendment trail is the
   protocol's own history. An amendment without its row did not happen.

## Procedure

Frame the amendment as a unit and drive it with `/palad-run`, phrasing
acceptance criteria so that guardrail 3's green check is always among them.
Everything else — states, transitions, retry budget, the stop rules — is the
`palad` skill's, unchanged: this skill adds the guardrails above and nothing
else.
