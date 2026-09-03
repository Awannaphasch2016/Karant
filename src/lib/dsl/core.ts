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
                  exports today ({id, uses, decisions:{id,at}}),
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
  /*
    WHOSE decision it is, and who must be asked or told. Role ids from the
    same line. `authority` says how the accountable party exercises it.
  */
  parties?: DecisionParties;
  /*
    MAY this decision be satisfied without a live human press — i.e. by an
    already-authorized actor (an agent, or a declared phantom seat) executing a
    class a human declared delegable IN ADVANCE. Same shape as `authority`:
    ABSENT means "not declared" and behaves as non-delegable (a human decides);
    an explicit `false` means CHOSEN non-delegable, so "chosen" and "the only
    thing expressible" stay distinguishable. Ruled by Anak 2026-09-03 as a
    bottom-of-the-ladder CAPABILITY flag; the binding judgment it encodes is the
    human's up-front declaration, never the executor's. Like `authority`, this
    is a CLASSIFICATION and enforces nothing: run_gates (0047) still decides who
    may open a gate, and a phantom clears it as a real login, not as the caged
    machine. What auto-satisfaction MUST record — auto-satisfied via a delegable
    declaration, who declared it, which seat executed — is the honesty spine and
    lives in run_events, never as a human `answered_by`. See
    docs/record/phantom-gate-authorization-2026-0903.md.
  */
  delegable?: boolean;
};

export type AuthorityPattern =
  | "human_gate"              // a person decides, always — today's universal truth
  | "threshold_delegation"    // the actor decides below a stated bound
  | "human_on_exception"      // the actor decides; a person takes the unusual case
  | "policy_constrained"      // the actor decides within a written policy
  | "dual_authorization";     // two parties must agree

/*
  WHO DOES THE WORK — the organization layer, borrowed rather than invented.

  Anak's ruling, 2026-08-31: do NOT lower this file's abstraction to model
  agents. Borrow the abstractions an ORGANIZATION already uses for its members
  — role, responsibility, who answers for a decision — and let an agent fill
  them, on the strength of AGENT EQUIVALENCE: an agent is shaped like a person
  in every property this layer cares about, and differs in exactly one, which
  is that it is not a person. It performs work, it judges, it can be
  accountable. Keeping the abstraction at the organization level is what
  carries the analogy, and the analogy is what lets a reader reason about
  coordination they have never seen before.

  THE BORROW IS RACI — the responsibility-assignment vocabulary, taken with its
  own definitions rather than re-cut:
    Responsible — performs the work
    Accountable — answers for the outcome; exactly one, or none
    Consulted   — asked BEFORE, two-way
    Informed    — told AFTER, one-way

  It already fits what this file had. `authority` says HOW accountability is
  exercised (a person always, below a bound, on exception…); `accountable`
  says WHOSE it is. They are different questions and both were needed.

  AND THE BOUNDARY, WHICH IS THE WHOLE REASON THIS IS SAFE TO ADD HERE:
  AN ORG CHART IS A DECLARATION, NOT AN ACCESS-CONTROL LIST. A job title
  grants nobody database access, and neither does a role declared here. This
  is a classification, exactly as `authority` already says of itself —
  enforcement lives where it has always lived, in the policies and in
  `run_gates`, which is the only table whose cage has no escape clause. A
  vocabulary that LOOKS enforceable and is not would be the worse outcome, and
  is the objection this paragraph exists to answer.
*/

/*
  A role is filled by a party, and a party is a person or an agent. Both is the
  default and the point — a role that only one kind can fill is the exception
  and must say so.
*/
export type PartyKind = "person" | "agent";

export type Role = {
  /** Referenced by stations and decisions on the same line. */
  id: string;
  /** What this role answers for, in one sentence. A position, never a name. */
  responsibility: string;
  /** Omitted means BOTH — the agent-equivalence default. */
  filledBy?: readonly PartyKind[];
};

/** Consulted before and informed after — the two halves RACI adds to a decision. */
export type DecisionParties = {
  /** WHOSE outcome this is. At most one, by the rule below. */
  accountable?: string;
  /** Asked before it is taken. Two-way. */
  consulted?: readonly string[];
  /** Told after it is taken. One-way. */
  informed?: readonly string[];
  /*
    Roles that must NOT be accountable for this decision, because their work is
    what is being judged. Declared rather than inferred — see the note in
    compile(), and the rule this replaced.
  */
  independentOf?: readonly string[];
};

export type DslLine = {
  id: string;
  stations: readonly Station[];
  decisions: readonly LineDecision[];
  /*
    The positions this line has. Declared once, referenced by id — so a
    misspelled reference is caught rather than silently creating a role.
  */
  roles?: readonly Role[];
  /*
    station → the role that PERFORMS it. The missing half measured on
    2026-08-31: the file could say who may DECIDE and had no way to say who
    DOES the work, so "the finder must not be the judge" was inexpressible.
  */
  performers?: Readonly<Partial<Record<Station, string>>>;
  /*
    Execution-layer history carried as an org-model fact — a known hold from
    the isolation gap analysis, kept because parity with WORKFLOW_TYPES
    requires it until DSL v2 relocates it.
  */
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
    decisions?: readonly {
      id: string;
      at: NoInfer<S[number]>;
      surface?: JudgmentShape;
      authority?: AuthorityPattern;
      parties?: DecisionParties;
    }[];
    roles?: readonly Role[];
    /* Keyed by a station THIS line walks — the same NoInfer trick as `at`. */
    performers?: Partial<Record<NoInfer<S[number]>, string>>;
  },
): DslLine {
  return {
    id,
    stations: spec.stations,
    decisions: spec.decisions ?? [],
    ...(spec.roles ? { roles: spec.roles } : {}),
    ...(spec.performers ? { performers: spec.performers } : {}),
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

    /*
      The organization rules. Same place as the structural ones, because a
      role reference that resolves to nothing is the same class of defect as a
      decision on a station the line does not walk.
    */
    const declared = new Set((l.roles ?? []).map((r) => r.id));
    for (const [station, roleId] of Object.entries(l.performers ?? {})) {
      if (!l.stations.includes(station as Station)) {
        throw new Error(`${l.id}: a performer is named for "${station}", which this line does not walk`);
      }
      if (!declared.has(roleId)) {
        throw new Error(`${l.id}: station "${station}" is performed by "${roleId}", which this line does not declare`);
      }
    }
    for (const d of l.decisions) {
      const p = d.parties;
      if (!p) continue;
      /*
        EXACTLY ONE ACCOUNTABLE, OR NONE — never two. The type already says
        one, and this catches the caller arriving without types. The rule is
        RACI's own and it is also the lesson #62 taught here in another form:
        a validator that accepts "at least one" reported a graph clean while a
        thing wearing two states sat in it. Absent means NOT YET ASSIGNED,
        which is a different fact from assigned-to-nobody.
      */
      for (const ref of [
        ...(p.accountable ? [p.accountable] : []),
        ...(p.consulted ?? []),
        ...(p.informed ?? []),
      ]) {
        if (!declared.has(ref)) {
          throw new Error(`${l.id}: decision "${d.id}" names role "${ref}", which this line does not declare`);
        }
      }
      /*
        INDEPENDENCE, DECLARED — and the history matters, because the first
        version of this rule was wrong and its own dogfood caught it.

        It first read: the performer of a station may not be accountable for a
        decision on that station. That refused `finding_loop` on 2026-08-31 —
        a classifier that PERFORMS the interpretation and ANSWERS for it, which
        is ordinary RACI; responsible and accountable are routinely one party,
        and RACI's actual rule is "exactly one accountable", not "accountable
        differs from responsible".

        The real constraint is narrower and is NOT derivable from the station
        graph: whoever produced the SUBJECT of a judgement should not answer
        for that judgement. Subject-hood is not modelled here and inferring it
        from station adjacency is what made the first rule over-refuse. So
        independence is DECLARED per decision, by the only party who knows
        which role's work is under examination.
      */
      for (const ref of p.independentOf ?? []) {
        if (!declared.has(ref)) {
          throw new Error(`${l.id}: decision "${d.id}" requires independence from "${ref}", which this line does not declare`);
        }
        if (p.accountable === ref) {
          throw new Error(
            `${l.id}: decision "${d.id}" declares independence from "${ref}" and makes it accountable — ` +
              `self-assessment. A role cannot answer for a judgement of its own work.`,
          );
        }
      }
    }

    /* The v2-model projection — surface deliberately NOT emitted, so
       deepStrictEqual parity with WORKFLOW_TYPES keeps holding. */
    return {
      id: l.id,
      uses,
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

/*
  The delegability projection: decisionPointId → whether a human declared this
  decision-class satisfiable without a live press. Like `authorities`/`surfaces`
  it is projected, NOT emitted by compile(), so the WORKFLOW_TYPES parity holds
  by construction. Only decisions that DECLARE delegable appear; an absent entry
  is non-delegable (a human decides), exactly as an absent `authority` defaults
  to human_gate. This map classifies; it never enforces — run_gates does.
*/
export function delegable(lines: readonly DslLine[]): Map<string, boolean> {
  const out = new Map<string, boolean>();
  for (const l of lines) {
    for (const d of l.decisions) {
      if (d.delegable !== undefined) out.set(decisionPointId(l.id, d.id), d.delegable);
    }
  }
  return out;
}

/*
  The organization projection: who performs what, and who answers for what.
  Like `surface` and `authority`, none of this is emitted by compile() — the
  parity contract with WORKFLOW_TYPES holds by construction for a line that
  declares roles, and consumers read these projections instead.
*/

/** lineId → the positions that line declares. */
export function roles(lines: readonly DslLine[]): Map<string, readonly Role[]> {
  const out = new Map<string, readonly Role[]>();
  for (const l of lines) if (l.roles?.length) out.set(l.id, l.roles);
  return out;
}

/** `<line>.<station>` → the role that performs it. Only explicit declarations. */
export function performers(lines: readonly DslLine[]): Map<string, string> {
  const out = new Map<string, string>();
  for (const l of lines) {
    for (const [station, roleId] of Object.entries(l.performers ?? {})) {
      out.set(`${l.id}.${station}`, roleId);
    }
  }
  return out;
}

/** decisionPointId → who answers for it, who is asked, who is told. */
export function parties(lines: readonly DslLine[]): Map<string, DecisionParties> {
  const out = new Map<string, DecisionParties>();
  for (const l of lines) {
    for (const d of l.decisions) {
      if (d.parties) out.set(decisionPointId(l.id, d.id), d.parties);
    }
  }
  return out;
}

/*
  Can this role be filled by an agent? The agent-equivalence default is YES —
  an undeclared `filledBy` means both, because the whole point is that the
  positions are the same and only the holder differs. A role restricted to a
  person is the exception and had to say so.
*/
export function canBeFilledBy(role: Role, kind: PartyKind): boolean {
  return role.filledBy === undefined || role.filledBy.includes(kind);
}
