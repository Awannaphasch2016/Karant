# Standing ruling — phantom identity may satisfy a workflow gate (capability test)

**Ruled by Anak, 2026-09-03, during/after the Wewebplus session.** A phantom
identity (starting with his own P'Tar seat in `wewebplus`) may **satisfy a
human decision gate** in a Factory-V2 / chain walk, so a workflow runs to a
finished deliverable without blocking on a live human press.

## The framing (his words, paraphrased)

This is a **bottom-of-the-ladder capability test**: rung one is *does the
mechanism work at all* — can a phantom advance a gate and let the walk
complete. **Security is the complexity you add when SCALING**, not a
prerequisite for proving the capability exists. Right now it is only his own
team touching the system, so he accepts the risk to verify capability. *"Just
assume that I say yes. I know this is a security risk but it's just my team
using at the moment."*

## What this authorizes

- The DSL gains a **per-decision `delegable`** notion (performer: human | agent).
  A gate declared delegable may be satisfied by an agent/phantom.
- For the capability test, **treat Anak's declaration as granted** — his
  phantom seat may satisfy its own runs' gates without a separate per-run
  human press.

## The guardrail that does NOT relax (honesty, not security)

The event record must state the gate was **auto-satisfied by a phantom under
standing authorization** — it must NEVER record that a human personally judged
the decision. This is the `answered_by` vs `answered_via` distinction raised in
`docs/spec/MCP-ANSWER-SURFACE.md`; it is the honesty spine, load-bearing at
every rung, and is not part of the security complexity being deferred.

## What is DEFERRED to the scaling rung (not now)

Who may declare a decision delegable, real authorization on that declaration,
the full audit trail, and any weakening of the phantom-no-binding-judgment rule
for parties other than the account owner's own seats. The founding rule —
*"a phantom may exercise permissions, never originate binding judgment; the
machine cannot open its own gates"* — is **relaxed only for Anak's own seats,
only for capability verification**, and the reconciliation (a human declares a
class of decision delegable in advance) is the intended shape when this climbs
the ladder. See the two design agents' output (identity/Principal abstraction;
DSL delegable-gate model) launched 2026-09-03.
