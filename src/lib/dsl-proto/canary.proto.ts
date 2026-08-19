/*
  PROTOTYPE — THROWAWAY. Type-level canaries.

  @ts-expect-error inverts the compiler: the line below each directive MUST
  fail to typecheck, and if it ever compiles cleanly tsc reports
  "Unused '@ts-expect-error' directive" — so a guarantee that silently stops
  holding turns the build red. This file passing `tsc` IS the test suite.
*/

import { line } from "./proto.ts";

/* Control — a valid line must compile, or the canaries below prove nothing. */
export const ok = line("canary_ok", {
  stations: ["trigger", "evaluate", "confirm"],
  decisions: [{ id: "fine", at: "evaluate" }],
  inFactory: false,
});

/* THE invariant v2-model.ts claims is asserted and never asserts:
   a decision on a station this line does not walk. */
export const misplaced = line("canary_misplaced", {
  stations: ["trigger", "evaluate", "confirm"],
  decisions: [
    // @ts-expect-error -- "decide" is not a station this line walks
    { id: "misplaced", at: "decide" },
  ],
  inFactory: false,
});

/* A station name that does not exist at all. */
export const typo = line("canary_typo", {
  // @ts-expect-error -- "triger" is not one of the eleven stations
  stations: ["triger", "confirm"],
  inFactory: false,
});
