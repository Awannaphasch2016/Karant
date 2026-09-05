---
name: palad-run
description: Drive one unit of work through the PALAD state machine, resolving every transition through the active binding.
disable-model-invocation: true
argument-hint: "the unit of work, or nothing to resume the one in flight"
---

Run one unit of work to ACCEPTED — or to an honest stop — using the `palad`
skill as the protocol. Resolve every transition through the active binding
(`palad/BINDING.md`); never name execution tooling yourself.

1. **Locate the unit's state.** Name the state and the evidence for the claim.
   No evidence → it is in the earlier state. This binds hardest on **re-entry**:
   a unit picked up by a session that did not create it is re-derived from
   durable evidence only — what a stranger could find on disk, in a published
   page, or in the ledger. Anything that lived solely in the earlier
   conversation is gone, and the unit falls back accordingly. Say the fall-back
   out loud; inheriting a claim nobody can prove is the failure this prevents.

2. **Fast path.** When the whole unit fits one sitting and its check is
   obvious, that IS the largest useful loop: agree the acceptance criterion in
   one exchange, execute, verify, and go to step 5. The protocol earns its
   ceremony on units that outlive a sitting, not on typo fixes.

3. **Advance one transition.** Resolve it in the active binding and honor the
   handoff contract in both directions:
   - **Bound** — execute the mapping per its declared mode (invoke the skill,
     read and follow the referenced files, or call the tool), supplying what
     its entry needs; collect the evidence it must hand back before claiming
     the new state.
   - **HUMAN** — prepare the decision-ready brief — rendered visually per the
     active binding; stating what was produced, the evidence, the risks,
     exactly what feedback is needed (answerable in one reply), and which
     humans decide — present it, and stop until decided. Pass only when the
     unit's agreed acceptance rule is satisfied; silence never counts toward
     it. On a refusal, get the reason before acting: it selects between
     returning to drafting, re-opening the criteria, splitting the unit, and
     dropping it.
   - **UNBOUND** — stop; the missing binding is the finding to report.
   - **UNSETTLED** — at any point, if the work shows that an agreed acceptance
     criterion is false, stop there: brief the human on which criterion broke
     and what showed it, and take the affected unit back to INTENT so its
     acceptance can be re-agreed. Doubt is written down and carried to the next
     scheduled stop instead of halting. Never continue against a criterion you
     have already found to be wrong.

4. **On red, spend the retry budget inside the execution.** Failure output
   feeds the next attempt — that is convergence working, not a state change to
   report. After **3** reds of the same kind, the repetition itself is boundary
   evidence: stop retrying and take VERIFIED → BOUNDARY_CLASSIFIED instead.

5. **Close the traversal.** Append the ledger row (`palad/LEDGER.md`): path
   taken, execution used, retries, outcome, human touchpoints, canary runs,
   cost notes. The unit is not done while the row is unwritten — including on
   a stop. If the unit changed the plan, write that change to the plan's
   durable home — the shared view is reconstructed on demand and owes nothing
   to this close, but a narrative that exists only in this conversation will
   not survive it.

Done when the unit is at ACCEPTED with its row written, or stopped at a HUMAN
or UNBOUND edge with the brief or finding delivered and the row written.
