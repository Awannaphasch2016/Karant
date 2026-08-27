/*
  Type-level canaries. @ts-expect-error inverts the compiler: the line below
  each directive MUST fail to typecheck, and if it ever compiles cleanly tsc
  reports "Unused '@ts-expect-error' directive" — so a guarantee that silently
  stops holding turns `npm run typecheck` red. This file passing tsc IS the
  test suite; it exports nothing anyone should import.
*/

import { line } from "./core.ts";

/* Control — a valid line must compile, or the canaries below prove nothing.
   Carries an explicit authority so the field's happy path is exercised. */
export const ok = line("canary_ok", {
  stations: ["trigger", "evaluate", "confirm"],
  decisions: [{ id: "fine", at: "evaluate", surface: "selection", authority: "human_gate" }],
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

/* A judgment shape that does not exist — the new field must be closed too. */
export const badShape = line("canary_bad_shape", {
  stations: ["trigger", "decide", "confirm"],
  decisions: [
    // @ts-expect-error -- "slider" is a widget name, not a judgment shape
    { id: "widget_named", at: "decide", surface: "slider" },
  ],
  inFactory: false,
});

/* An authority value that does not exist — the field must be closed. A wrong
   pattern name failing tsc is what keeps 'approval_needed' or a typo'd
   'human-gate' from silently minting a sixth pattern. */
export const badAuthority = line("canary_bad_authority", {
  stations: ["trigger", "decide", "confirm"],
  decisions: [
    // @ts-expect-error -- "manager_signoff" is not one of the five Authority patterns
    { id: "invented_pattern", at: "decide", authority: "manager_signoff" },
  ],
  inFactory: false,
});
