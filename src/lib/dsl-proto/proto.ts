/*
  PROTOTYPE — THROWAWAY. Not production, not imported by anything outside
  src/lib/dsl-proto/. Exists to answer three questions before src/lib/dsl/ is
  written for real:

    1. Does a `const`-generic builder make a decision on an undeclared station
       a COMPILE error?  (canary.proto.ts)
    2. Can compile() reproduce v2-model.ts's WORKFLOW_TYPES deep-equally, for
       all ten lines?  (parity.proto.mts)
    3. Do @ts-expect-error fixtures work as type-level canaries on this repo's
       TypeScript?  (canary.proto.ts, plus one deliberate red run)

  Deliberately NOT here: any rule about which stations may appear together.
  Measured 2026-08-16 across the ten real lines, only two structural invariants
  hold — stations strictly ascending, and every decision on a station its line
  walks. Everything else a designer would reach for is falsified by a real
  line (code_review has verify with no execute; documentation never triggers;
  requirement_discovery has TWO decisions at the same station).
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

export type ProtoLine = {
  id: string;
  stations: readonly Station[];
  decisions: readonly { id: string; at: Station }[];
  inFactory: boolean;
};

/*
  The `const` type parameter (TS 5.0+) infers S as the literal tuple the author
  wrote, so S[number] is the union of THIS line's stations. NoInfer (TS 5.4+)
  matters: `at` is otherwise an inference position too, and a misplaced station
  would WIDEN S instead of erroring — the failure would vanish into the type it
  was supposed to be checked against.
*/
export function line<const S extends readonly Station[]>(
  id: string,
  spec: {
    stations: S;
    decisions?: readonly { id: string; at: NoInfer<S[number]> }[];
    inFactory: boolean;
  },
): ProtoLine {
  return {
    id,
    stations: spec.stations,
    decisions: spec.decisions ?? [],
    inFactory: spec.inFactory,
  };
}

/** The shape v2-model.ts exports today. `uses` is numbers; `at` stays a name. */
export type CompiledLine = {
  id: string;
  uses: number[];
  inFactory: boolean;
  decisions: { id: string; at: Station }[];
};

export function compile(lines: readonly ProtoLine[]): CompiledLine[] {
  return lines.map((l) => {
    const uses = l.stations.map((s) => STATIONS.indexOf(s) + 1);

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

    return {
      id: l.id,
      uses,
      inFactory: l.inFactory,
      decisions: l.decisions.map((d) => ({ id: d.id, at: d.at })),
    };
  });
}
