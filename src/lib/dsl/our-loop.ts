/*
  OUR OWN LOOP, EXPRESSED IN THE DSL — the dogfood.

  Anak, 2026-08-31: build the capability to express roles and responsibility at
  the ORGANIZATION level, then dogfood it. This file is the dogfooding half.
  What it expresses is the working relationship this project actually runs on:
  he judges, agents work, and a finding travels from whoever noticed it to
  whoever answers for it.

  IT IS NOT A WORKFLOW TYPE AND MUST NEVER JOIN `DSL_LINES`. That array is
  parity-locked to v2-model.ts's WORKFLOW_TYPES by `npm run dsl-parity-checks`,
  and the product's ten workflow types are a closed vocabulary held by a CHECK
  constraint in 0055. This is a SEPARATE export precisely so that expressing
  our own coordination cannot widen the product's vocabulary by accident.

  WHY IT IS WORTH HAVING AT ALL. On the morning of 2026-08-31 a proposal was
  made — "every finding declares its kind" — and Anak asked the question that
  broke it: who found it, who judges its kind, who declares it, who picks the
  rule, and can one actor do all four? It collapses four roles into one, which
  is self-assessment, and this project had ALREADY filed self-assessment as a
  defect in another place and reproposed it here without noticing.

  At that hour the DSL could not have caught it: it could say a judgment needs
  a person and had no way to say who performs the step before it. It can now,
  and the separation below is CHECKED — the `what_kind` decision declares that
  it must be independent of the finder, and `compile()` refuses a line whose
  accountable role is one it declared independence from.

  AND THIS FILE ALREADY EARNED ITS KEEP. The first version of that rule was
  automatic: the performer of a station may not be accountable for a decision
  there. It refused this line — because a classifier that PERFORMS the
  interpretation and ANSWERS for it is ordinary RACI, where responsible and
  accountable are routinely one party. The dogfood caught an over-strict rule
  on its first run, which is the entire reason for dogfooding.

  WHAT THIS FILE DOES NOT CLAIM. A role here grants nothing. An org chart is
  not an access-control list, and nothing below is enforced at runtime — the
  authority that binds still lives in the policies and in `run_gates`. This is
  a declaration of how the work is meant to be arranged, checkable for internal
  contradiction and nothing more.
*/

import { line, type DslLine } from "./core.ts";

/*
  The positions. Named for what they answer for, never for who holds them —
  and `filledBy` is omitted everywhere except the one place it genuinely binds,
  because the default is that a position does not care whether a person or an
  agent fills it. That default IS agent equivalence, and writing it out on
  every role would turn a principle into boilerplate.
*/
export const FINDING_LOOP: DslLine = line("finding_loop", {
  stations: ["perceive", "interpret", "decide", "continue"],

  roles: [
    {
      id: "finder",
      responsibility:
        "notices that something is missing or wrong, and records it with what it depended on",
    },
    {
      id: "classifier",
      responsibility:
        "answers for what KIND of claim a finding is — a measurement, a verdict, or a judgement about what the project should say",
    },
    {
      id: "sponsor",
      responsibility:
        "answers for what the project should say, and for any decision that changes shared language",
      /*
        THE ONE RESTRICTION ON THE PAGE, and it is the only one that has ever
        been argued for here. Every other role is open by default; this one is
        closed because no number of agreeing agents makes a decision about what
        the project MEANS legitimate. A consensus rule applied here would
        launder a decision into a vote.
      */
      filledBy: ["person"],
    },
  ],

  /* Who performs each station. `interpret` is deliberately NOT the finder. */
  performers: {
    perceive: "finder",
    interpret: "classifier",
  },

  decisions: [
    {
      id: "what_kind",
      at: "interpret",
      surface: "selection",
      /*
        The classifier answers for the kind; the finder is asked, because the
        finder holds context the classifier does not. Consulted is two-way, and
        the finder may not answer for the kind of its own finding. Declared,
        because independence is a property of THIS judgement and cannot be read
        off the station graph — the first version of the rule tried and refused
        this very line.
      */
      parties: { accountable: "classifier", consulted: ["finder"], independentOf: ["finder"] },
      authority: "human_on_exception",
    },
    {
      id: "what_it_means",
      at: "decide",
      surface: "approval",
      /*
        The one decision that is his, always. `human_gate` here is CHOSEN and
        not merely defaulted — 0060's distinction, and it matters: an absent
        authority means "not yet decided", which would be a lie about this one.
      */
      parties: { accountable: "sponsor", consulted: ["classifier"], informed: ["finder"] },
      authority: "human_gate",
    },
  ],
});

/*
  Deliberately absent, and each absence is a fact rather than an omission:

  · no `plan` or `execute` station — this loop ends at a decision. What happens
    afterwards is other work, and folding it in here would make the line
    describe everything and therefore nothing.
  · no role for "who picks the rule". Anak named four roles; three are
    expressible today. The fourth is a policy question — WHICH resolution
    mechanism applies to a kind of conflict — and it belongs to a layer this
    file does not model. Recorded here rather than silently dropped to three.
  · no enforcement. See the header.
*/
export const OUR_LINES: readonly DslLine[] = [FINDING_LOOP];
