/*
  INTERNAL LINES — how THIS project works, expressed in the DSL.

  PRECEDENT: our-loop.ts, which established that our own coordination is a
  SEPARATE export. The reason is load-bearing and repeated here because this
  file must never be merged into that array: `DSL_LINES` is parity-locked to
  v2-model.ts's WORKFLOW_TYPES by `npm run dsl-parity-checks` (deep equality,
  length included), and the product's ten workflow types are a CLOSED
  vocabulary held by a CHECK in 0055, with their decision points held at
  twenty-nine by 0060. An internal line joining that array fails parity
  loudly; a product line leaking into THIS array would widen the product's
  vocabulary SILENTLY, which is the worse direction.

  WHAT CHECKS AN INTERNAL LINE, SINCE PARITY CANNOT.
  Parity works for a product line because there is a literal to be faithful
  to. An internal line has no literal. So the oracle is different, and as of
  2026-09-12 it exists: A RECORDED RUN. `record_events` on the ops project
  holds the migration walk below as it actually happened (the run recorded at
  seq 98, with the canary rows around it). A line here is a claim about a
  process, and the record is what the claim is checked against — semantic
  conformance, with the record as the probe source, rather than deep equality
  against a constant.

  EVIDENCE STRENGTH, STATED HONESTLY. The line below is derived from ONE run.
  This file's own tradition is that designers' intuitions get falsified by
  real lines — code_review has verify with no execute, documentation never
  triggers, requirement_discovery has two decisions at one station, none of
  which a designer would have guessed. One instance is a HYPOTHESIS. Expect
  the second and third migrations to change it, and change it rather than
  defending it.
*/

import { line } from "./core.ts";

/*
  THE MIGRATION WALK — promoted on Anak's word, 2026-09-12, by the rule agreed
  that afternoon: a process is ready for the DSL when its INPUTS CAN BE LISTED,
  not when it feels mature. This one's are: the target database, the objects it
  may touch, and the invariants to assert. It also passed the stillness test —
  it did not change during a day in which /semantic-alignment changed three
  times.

  Instances behind it: sixty-odd migrations in supabase/migrations (0049, 0059,
  0061 are the ones whose headers argue hardest), plus scripts/ops-log/0003,
  which is the run the record holds.

  THE STATIONS, AND WHY reconstruct IS ABSENT. Every other station was walked
  on 2026-09-12. `reconstruct` — rebuilding a situation from evidence — was
  not: reading the existing schema and the ops_log precedent is perceive, and
  nothing had to be reconstructed because nothing was broken. A migration
  prompted by an INCIDENT would walk it, and that is a different line.
*/
export const MIGRATION_WALK = line("migration_walk", {
  stations: [
    "trigger",    // a schema change is needed
    "perceive",   // the existing schema, the precedents, the lessons, the rules
    "interpret",  // what the change must carry — which invariants are at stake
    "evaluate",   // weigh the shapes it could take
    "decide",     // the rulings
    "plan",       // write the header that carries the argument
    "execute",    // apply, in ONE transaction, so a partial failure leaves nothing
    "verify",     // canary it — then break it ON PURPOSE and watch it go red
    "confirm",    // accept what the canary said
    "continue",   // record the run, point the rules at it, make it durable
  ],
  roles: [
    {
      id: "author",
      responsibility: "Writes the migration and its header, applies it, and runs the canary.",
    },
    {
      id: "sponsor",
      responsibility: "Rules on the shape the change takes, and accepts or rejects what the canary showed.",
      /*
        A person, not both. Accepting your own canary is self-assessment, which
        this project has already filed as a defect elsewhere — see our-loop.ts,
        where reproposing it was caught by the same question.
      */
      filledBy: ["person"],
    },
  ],
  performers: {
    perceive: "author",
    plan: "author",
    execute: "author",
    verify: "author",
    continue: "author",
    decide: "sponsor",
  },
  decisions: [
    {
      /* Sibling table vs widening an existing one — 2026-09-12's instance. */
      id: "substrate_choice",
      at: "decide",
      surface: "selection",
      authority: "human_gate",
      parties: { accountable: "sponsor", consulted: ["author"] },
    },
    {
      /*
        Which invariants the change must carry, and which are deferred. TWO
        decisions at one station: legal, and precedented by
        requirement_discovery. Separate from substrate_choice because on
        2026-09-12 they were ruled hours apart and could have gone either way
        independently.
      */
      id: "invariant_scope",
      at: "decide",
      surface: "selection",
      authority: "human_gate",
      parties: { accountable: "sponsor", consulted: ["author"] },
    },
    {
      /*
        A DECISION AT execute — measured, not designed. ORC-1 on 2026-09-12:
        the apply needed a credential the author did not hold, and how it
        reached the apply (the sponsor running it, a standing secret, a
        restricted role) was a judgment that arose MID-EXECUTE. A designer
        would have put this at plan; the run says otherwise.
      */
      id: "credential_route",
      at: "execute",
      surface: "selection",
      authority: "human_gate",
      parties: { accountable: "sponsor", informed: ["author"] },
    },
    {
      /*
        THE ONE ORG CLAIM THIS LINE MAKES, and it is checkable: the party that
        wrote and applied the migration may not be the party that accepts its
        canary. compile() refuses a line whose accountable role is one it
        declared independence from, so this is enforced by the model rather
        than asserted in prose.
      */
      id: "apply_approval",
      at: "confirm",
      surface: "approval",
      authority: "human_gate",
      parties: { accountable: "sponsor", independentOf: ["author"], consulted: ["author"] },
    },
  ],
});

export const INTERNAL_LINES = [MIGRATION_WALK];
