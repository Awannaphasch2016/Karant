/*
  The Karant DSL, v1 seed — promoted from the proto/dsl-core prototype
  (commit 44ed43a) by the #71 dogfood. ADR-0005 binds it: the DSL earns its
  refactor by reproducing what it replaces, and `npm run dsl-parity-checks`
  holds compile() to v2-model.ts's WORKFLOW_TYPES deep-equally.

  WHAT THIS FILE IS ALLOWED TO KNOW — the organization layer only:
  which stations exist, which a line walks, where its decisions sit, and what
  SHAPE of judgment each decision asks of a person. It refuses to model
  authority, evidence, retry, durability, pacing, or wording — those live in
  the execution, presentation and infrastructure layers, and every place the
  #71 scenario needed one of them is recorded in scenario.ts as an explicit
  below-org input rather than smuggled in here.

  Two projections, named, because they answer different callers:

    compile()   — the v2-model projection: EXACTLY the shape WORKFLOW_TYPES
                  exports today ({id, uses, inFactory, decisions:{id,at}}),
                  nothing more. deepStrictEqual parity is the contract, so a
                  new attribute must NOT widen this output.
    surfaces()  — the judgment-shape projection: decisionPointId → shape,
                  for the callers (the ask surfaces) the old model never had.

  Measured 2026-08-16 across the ten real lines, only two structural
  invariants hold — stations strictly ascending, and every decision on a
  station its line walks. Everything else a designer would reach for is
  falsified by a real line (code_review has verify with no execute;
  documentation never triggers; requirement_discovery has TWO decisions at
  one station).
*/

export const STATIONS = [
  "trigger",
  "perceive",
  "interpret",
  "reconstruct",
  "evaluate",
  "decide",
  "plan",
  "execute",
  "verify",
  "confirm",
  "continue",
] as const;

export type Station = (typeof STATIONS)[number];

/*
  The SHAPE of the judgment a decision asks of a person — organization
  vocabulary, deliberately named for the judgment and not the widget:

    comparison — pick among rendered alternatives ("which of these?")
    threshold  — set a quantitative boundary ("above what amount?")
    selection  — choose among named options with implications
    approval   — accept or reject something, on evidence

  How a shape RENDERS (cards, a slider, a diff view) is presentation and
  lives with the component that draws it. Note what the #71 scenario measured
  about this field: it is a DEFAULT, not a law — the same decision point
  (feature_development.design_tradeoffs) was exercised there as a comparison
  in one ask and a selection in another, so the shape finally belongs to the
  ASK INSTANCE (execution layer) and the org model can only propose.
*/
export type JudgmentShape = "comparison" | "threshold" | "selection" | "approval";

export type LineDecision = {
  id: string;
  at: Station;
  /** Default judgment shape; an ask instance may override. See above. */
  surface?: JudgmentShape;
  /*
    WHO MAY RESOLVE this judgment — gap 5 (#73), the field the mapping skill
    was blocked on. The five values are CONTEXT.md's Authority patterns,
    verbatim. ABSENT means "not yet decided" (behavior defaults to
    human_gate); an explicit "human_gate" means CHOSEN — the adoption rule
    requires the record to tell those apart, or "chosen" and "the only thing
    expressible" look identical. Adoption is ordered, never ranked: start at
    human_gate, move only on recorded evidence the person changed nothing.
    Declaration holds the PATTERN (org policy, stable per line); the instance
    layer keeps per-ask facts (an override exercised, who resolved). Nothing
    here touches asks, 0060, or enforcement — a declared pattern is a
    classification; what makes a judgment binding is still which machine it
    happens on.
  */
  authority?: AuthorityPattern;
};

export type AuthorityPattern =
  | "human_gate"              // a person decides, always — today's universal truth
  | "threshold_delegation"    // the actor decides below a stated bound
  | "human_on_exception"      // the actor decides; a person takes the unusual case
  | "policy_constrained"      // the actor decides within a written policy
  | "dual_authorization";     // two parties must agree

export type DslLine = {
  id: string;
  stations: readonly Station[];
  decisions: readonly LineDecision[];
  /*
    Execution-layer history carried as an org-model fact — a known hold from
    the isolation gap analysis, kept because parity with WORKFLOW_TYPES
    requires it until DSL v2 relocates it.
  */
  inFactory: boolean;
};

/*
  The `const` type parameter infers S as the literal tuple the author wrote,
  so S[number] is the union of THIS line's stations. NoInfer matters: `at` is
  otherwise an inference position too, and a misplaced station would WIDEN S
  instead of erroring — the failure would vanish into the type it was
  supposed to be checked against. canary.ts holds tsc to this.
*/
export function line<const S extends readonly Station[]>(
  id: string,
  spec: {
    stations: S;
    decisions?: readonly { id: string; at: NoInfer<S[number]>; surface?: JudgmentShape; authority?: AuthorityPattern }[];
    inFactory: boolean;
  },
): DslLine {
  return {
    id,
    stations: spec.stations,
    decisions: spec.decisions ?? [],
    inFactory: spec.inFactory,
  };
}

/** 0060's id format, `<line>.<decision>`, constructed in exactly one place. */
export function decisionPointId(lineId: string, decisionId: string): string {
  return `${lineId}.${decisionId}`;
}

/** One-based station number — the value runs.current_function carries. */
export function stationNumber(s: Station): number {
  return STATIONS.indexOf(s) + 1;
}

/** The shape v2-model.ts exports today. `uses` is numbers; `at` stays a name. */
export type CompiledLine = {
  id: string;
  uses: number[];
  inFactory: boolean;
  decisions: { id: string; at: Station }[];
};

export function compile(lines: readonly DslLine[]): CompiledLine[] {
  return lines.map((l) => {
    const uses = l.stations.map(stationNumber);

    for (let i = 1; i < uses.length; i++) {
      if (uses[i] <= uses[i - 1]) {
        throw new Error(
          `${l.id}: stations must be strictly ascending in station order — ` +
            `"${l.stations[i]}" (${uses[i]}) follows "${l.stations[i - 1]}" (${uses[i - 1]})`,
        );
      }
    }
    for (const d of l.decisions) {
      /* The type system already refuses this; the runtime check is for callers
         that arrive without types — a JSON file, a database row. */
      if (!l.stations.includes(d.at)) {
        throw new Error(`${l.id}: decision "${d.id}" sits at "${d.at}", which this line does not walk`);
      }
    }

    /* The v2-model projection — surface deliberately NOT emitted, so
       deepStrictEqual parity with WORKFLOW_TYPES keeps holding. */
    return {
      id: l.id,
      uses,
      inFactory: l.inFactory,
      decisions: l.decisions.map((d) => ({ id: d.id, at: d.at })),
    };
  });
}

/*
  The authority projection: decisionPointId → declared pattern. Like surface,
  authority is deliberately NOT emitted by compile() — parity with
  WORKFLOW_TYPES holds by construction even for a line that declares it — and
  consumers read this projection instead. Only EXPLICIT declarations appear:
  an absent entry means "not yet decided", which is a different fact from
  human_gate chosen, and the map must not blur them.
*/
export function authorities(lines: readonly DslLine[]): Map<string, AuthorityPattern> {
  const out = new Map<string, AuthorityPattern>();
  for (const l of lines) {
    for (const d of l.decisions) {
      if (d.authority) out.set(decisionPointId(l.id, d.id), d.authority);
    }
  }
  return out;
}

/** The judgment-shape projection: decisionPointId → default shape. */
export function surfaces(lines: readonly DslLine[]): Map<string, JudgmentShape> {
  const out = new Map<string, JudgmentShape>();
  for (const l of lines) {
    for (const d of l.decisions) {
      if (d.surface) out.set(decisionPointId(l.id, d.id), d.surface);
    }
  }
  return out;
}
