/*
  The stopping condition for Factory V2's self-looping Execute.

  Execute is the one station the source model marks recursive, and it is the only
  place in V2 that can spend money more than once for one station. So the part
  that decides whether to go round again is the part that must not be wrong.

  The first live run closed every open item on pass one and finished — which
  means the stall path, the ceiling and the invented-id case were never touched
  by it. Those are exactly the paths that cost money when they are wrong, and
  reaching them with a real model would mean paying for a stalled loop on
  purpose. `applyLoopTurn` is pure, so they are reachable here for nothing.

  Run: npm run v2-loop-checks
*/
import {
  applyLoopTurn,
  MAX_EXECUTE_ITERATIONS,
  MAX_NO_PROGRESS,
  MAX_REWORK_LAPS,
  REWORK_LAPS_CEILING,
  reworkCeiling,
  reworkLapsUsed,
  canReworkAgain,
  type OpenItem,
} from "../src/lib/factory/v2-loop.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0;
let failed = 0;

function check(label: string, ok: boolean, detail = ""): void {
  if (ok) passed++;
  else failed++;
  const mark = ok ? "\x1b[32mPASS\x1b[0m" : "\x1b[31mFAIL\x1b[0m";
  console.log(`  ${mark}  ${label}${detail ? `  —  ${detail}` : ""}`);
}

const items = (...texts: string[]): OpenItem[] =>
  texts.map((text, i) => ({ id: `a${i + 1}`, text }));

console.log("\nFactory V2 — the Execute loop's stopping condition\n");

/* --- pass one is special --------------------------------------------------- */
{
  const d = applyLoopTurn({ openItems: [], closedIds: [], newOpen: ["wire the keypad"], iteration: 1, noProgress: 0 });
  check("pass one creates the list and is not a stall",
    d.madeProgress && d.noProgress === 0 && !d.done,
    `open=${d.nextOpen.length} noProgress=${d.noProgress}`);
  check("...and the new item gets an id derived from the pass",
    d.nextOpen[0]?.id === "i1-1", d.nextOpen[0]?.id ?? "none");
}

/* --- finishing ------------------------------------------------------------- */
{
  const d = applyLoopTurn({ openItems: items("a", "b"), closedIds: ["a1", "a2"], newOpen: [], iteration: 2, noProgress: 0 });
  check("closing everything finishes the loop",
    d.finished && d.done && d.nextOpen.length === 0 && d.closed === 2);
}
{
  const d = applyLoopTurn({ openItems: items("a", "b"), closedIds: ["a1"], newOpen: ["c"], iteration: 2, noProgress: 0 });
  check("closing some and finding more keeps it going",
    !d.done && d.nextOpen.length === 2 && d.closed === 1,
    `open=${d.nextOpen.map((o) => o.text).join(",")}`);
}

/* --- the stall, which the live run never reached --------------------------- */
{
  const first = applyLoopTurn({ openItems: items("a"), closedIds: [], newOpen: [], iteration: 2, noProgress: 0 });
  check("a pass that closes nothing counts as no progress",
    !first.madeProgress && first.noProgress === 1 && !first.done);

  const second = applyLoopTurn({ openItems: items("a"), closedIds: [], newOpen: [], iteration: 3, noProgress: first.noProgress });
  check(`${MAX_NO_PROGRESS} in a row stalls and hands it to a person`,
    second.stalled && second.done && !second.finished,
    `noProgress=${second.noProgress}`);
}
{
  /* CANARY. Progress must RESET the counter, or a run that stumbles once and
     then works for an hour still stalls at its next bad pass. */
  const d = applyLoopTurn({ openItems: items("a", "b"), closedIds: ["a1"], newOpen: [], iteration: 4, noProgress: 1 });
  check("CANARY: closing something resets the no-progress counter",
    d.noProgress === 0 && !d.stalled, `noProgress=${d.noProgress}`);
}

/* --- the ceiling ----------------------------------------------------------- */
{
  const d = applyLoopTurn({
    openItems: items("a", "b"), closedIds: ["a1"], newOpen: [],
    iteration: MAX_EXECUTE_ITERATIONS, noProgress: 0,
  });
  check(`the ceiling stops it at ${MAX_EXECUTE_ITERATIONS} even while progressing`,
    d.capped && d.done && !d.finished && !d.stalled);
}
{
  /* Finishing on the last allowed pass is finished, not capped — the difference
     is what the page tells a person, and "we ran out of passes" reads as a
     failure where "nothing remains" does not. */
  const d = applyLoopTurn({
    openItems: items("a"), closedIds: ["a1"], newOpen: [],
    iteration: MAX_EXECUTE_ITERATIONS, noProgress: 0,
  });
  check("finishing on the last pass reports finished, not capped",
    d.finished && !d.capped);
}

/* --- the invariant: close only, never edit or remove ----------------------- */
{
  const d = applyLoopTurn({ openItems: items("a", "b"), closedIds: ["nope", "a9"], newOpen: [], iteration: 2, noProgress: 0 });
  check("CANARY: an invented id closes nothing",
    d.closed === 0 && d.nextOpen.length === 2 && !d.madeProgress,
    "an id that matches nothing must not be able to retire real work");
}
{
  /* Re-sending an item's text must not touch the item. It used to be added
     alongside as a second copy, which preserved the invariant and grew the list;
     it is now dropped as a duplicate, which preserves the invariant and does
     not. Either way the original keeps its id and its wording. */
  const before = items("wire the keypad", "add dark mode");
  const d = applyLoopTurn({ openItems: before, closedIds: [], newOpen: ["wire the keypad"], iteration: 2, noProgress: 0 });
  check("an item's text cannot be rewritten by re-sending it",
    d.nextOpen[0].text === "wire the keypad" && d.nextOpen[0].id === "a1" && d.nextOpen.length === 2,
    "the model addresses ids; it is never handed the text to edit");
}
{
  /* A model that cannot close an item tends to re-report it every turn, so the
     list grows by one copy per pass while the work stays the same. Seen on a
     real run: the same sentence twice, the second carrying the first's id inside
     its own text. Without this the list is longest exactly when least is
     happening — the opposite of what somebody reading it needs. */
  const d = applyLoopTurn({
    openItems: items("wire the keypad"), closedIds: [],
    newOpen: ["wire the keypad", "  wire the keypad  "], iteration: 2, noProgress: 0,
  });
  check("re-reported work does not duplicate the list",
    d.nextOpen.length === 1, `${d.nextOpen.length} item(s) after two re-reports`);
}
{
  const d = applyLoopTurn({ openItems: items("a"), closedIds: [], newOpen: ["b", "b", "c"], iteration: 2, noProgress: 0 });
  check("duplicates within a single turn collapse too",
    d.nextOpen.length === 3, d.nextOpen.map((o) => o.text).join(","));
}
{
  const d = applyLoopTurn({
    openItems: items("a"), closedIds: [],
    newOpen: Array.from({ length: 50 }, (_, i) => `item ${i}`),
    iteration: 2, noProgress: 0,
  });
  check("a turn cannot add unbounded work",
    d.nextOpen.length === 21, `${d.nextOpen.length} items after a 50-item turn`);
}
{
  const d = applyLoopTurn({ openItems: [], closedIds: [], newOpen: ["  ", "", "real"], iteration: 1, noProgress: 0 });
  check("blank items are dropped rather than stored",
    d.nextOpen.length === 1 && d.nextOpen[0].text === "real");
}


/* ------------------------------------------------ the rework ceiling (0071) */
console.log("\n  the rework ceiling — a SPEND control, so it is arithmetic and not a hidden button\n");

const sendBack = { type: "gate.reopened", payload: { source: "factory_v2", reason: "fix it" } };
const correction = { type: "gate.reopened", payload: { source: "factory_v2", corrected: true, chars: 9 } };
const segment = { type: "segment.done", payload: {} };

check("no events means no laps used", reworkLapsUsed([]) === 0);

check("a send-back counts as a lap", reworkLapsUsed([sendBack]) === 1);

check("THE ONE THAT WOULD BE CONFLATED: a CORRECTION does not",
  reworkLapsUsed([sendBack, correction, correction]) === 1,
  "a person rewriting a station costs nothing; counting it would forfeit a paid lap nobody spent");

check("other event types are ignored",
  reworkLapsUsed([segment, segment, sendBack]) === 1);

check("an org setting of null gets the default",
  reworkCeiling(null) === MAX_REWORK_LAPS && reworkCeiling(undefined) === MAX_REWORK_LAPS);

check("ZERO is preserved, not treated as unset",
  reworkCeiling(0) === 0,
  "no rework is a coherent choice: Verify reports and a person reads it");

check("a setting above the hard ceiling is CLAMPED",
  reworkCeiling(50) === REWORK_LAPS_CEILING,
  "§6.4 — an admin typing 50 is a budget in a for loop. The CHECK enforces it; this is the second reader of the same rule");

check("a negative setting cannot invert the ceiling", reworkCeiling(-3) === 0);

check("a non-numeric setting falls back rather than producing NaN",
  reworkCeiling(Number.NaN) === MAX_REWORK_LAPS,
  "jsonb and PostgREST both hand numbers back through JSON");

check("the hard ceiling is MAX_EXECUTE_ITERATIONS",
  REWORK_LAPS_CEILING === MAX_EXECUTE_ITERATIONS,
  "a rework ceiling above the iteration ceiling lets the slower, more expensive loop outrun the faster one");

check("under the ceiling, another lap is allowed",
  canReworkAgain([sendBack], 2).allowed === true);

check("AT the ceiling it is refused, and the numbers come back to say so",
  (() => { const r = canReworkAgain([sendBack, sendBack], 2);
           return r.allowed === false && r.used === 2 && r.ceiling === 2; })(),
  "the refusal has to name what was used and what the limit was, or it is unactionable");

check("a ceiling of zero refuses the FIRST lap",
  canReworkAgain([], 0).allowed === false,
  "or zero silently means the default and an org that asked for no rework pays for two");

check("CANARY: corrections alone never exhaust the ceiling",
  canReworkAgain([correction, correction, correction, correction], 2).allowed === true,
  "if this ever fails, corrections are being billed as laps");

/*
  THE SUMMARY CAME AFTER `process.exit()` AND SO NEVER RAN — found 2026-09-13.

  `CLAUDE.md`: every `*-checks` script ends with ONE line, `SUMMARY <name>
  <passed>/<total>`, and "a refusal (missing env, an interlock) prints NO
  summary line. Grep stdout for `^SUMMARY `." So this suite passed 29 checks
  and reported, to anything reading the convention, that it had REFUSED —
  exit 0 and silence. The two lines below were unreachable.
*/
console.log(`\n${passed} passed${failed ? `, \x1b[31m${failed} failed\x1b[0m` : ""}\n`);
summary({ name: "v2-loop-checks", passed, failed });
process.exit(failed > 0 ? 1 : 0);
