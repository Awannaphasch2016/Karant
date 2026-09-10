/**
 * The states FactoryV2 can be in, written down.
 *
 * ---------------------------------------------------------------------------
 * WHY A CATALOGUE AND NOT A CRAWLER
 * ---------------------------------------------------------------------------
 *
 * `/refactor` station 4 says: write down the observable ordering the output
 * depends on, BEFORE anything moves, and treat it as a constraint. For
 * `guards.mjs` that ordering was one array of 34 ids. For a React component it
 * is a set: the distinct (props, state) pairs the component renders
 * differently for, plus the order the server actions are called in as the run
 * walks. Neither is discoverable by machine — a crawler over 30-odd pieces of
 * state would enumerate mostly unreachable combinations and still miss the
 * reachable ones that matter, because reachability here is decided by what a
 * server action returned three renders ago.
 *
 * So the catalogue is a READING, and the honest consequence is that anything
 * not listed here is not covered. Each entry says what it exists to pin, so a
 * later reader can tell a deliberate gap from an oversight.
 *
 * ---------------------------------------------------------------------------
 * MOST RUN STATES ARE REACHED THROUGH `resume`, NOT THROUGH CLICKING
 * ---------------------------------------------------------------------------
 *
 * `ResumeState` is a door straight into the middle of a run: station, pass,
 * open items, outputs, laps used, laps ceiling. Walking there by simulated
 * clicks would take twenty ticks per scenario and would prove the walk, not the
 * station. The walk gets its own scenarios (`walk/*`); everything else arrives
 * by the door.
 */

import type { Scenario } from "./types.mts";

const PROJECTS = [
  { id: "p-alpha", name: "Alpha", status: "active" },
  { id: "p-beta", name: "Beta", status: "active" },
];
const MODELS = [
  { id: "claude-sonnet-5", label: "Sonnet 5", isClaude: true },
  { id: "openai/gpt-5", label: "GPT-5", isClaude: false },
];

const BASE = {
  projects: PROJECTS,
  models: MODELS,
  defaultModelId: "claude-sonnet-5",
  modelHoldReason: null as string | null,
};

/** Feature Development: the only line that uses all eleven stations. */
const FD = "feature_development";
/** Code Review: six stations, no Execute — the "nowhere to send it back to" line. */
const CR = "code_review";

function resume(over: Partial<import("./types.mts").Resume> = {}) {
  return {
    runId: "run-0001",
    workflowId: FD,
    brief: "Add a CSV export to the reports page.",
    projectId: "p-alpha",
    station: 1,
    pass: 1,
    openItems: [] as string[],
    outputs: {} as Record<number, string>,
    spend: 0,
    wantsClaudeMd: false,
    outputName: "",
    lapsUsed: 0,
    lapsCeiling: 2,
    ...over,
  };
}

/** Station text long enough to prove a `<pre>` renders, short enough to diff. */
const OUT = (n: number) => `station ${n} said something`;
const OUTPUTS_TO = (upTo: number) => {
  const o: Record<number, string> = {};
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) if (n <= upTo) o[n] = OUT(n);
  return o;
};

export const SCENARIOS: Scenario[] = [
  /* ---------------------------------------------------------------- chooser */
  {
    id: "chooser/base",
    pins: "the whole chooser: eleven-function table, brief box, project/model/name controls, ten workflow cards with their stop-vs-decision chips",
    props: { ...BASE },
    steps: [],
  },
  {
    id: "chooser/no-projects-and-hold",
    pins: "the empty-project select is DISABLED with its own hint, and the model hold is printed rather than hidden",
    props: { ...BASE, projects: [], modelHoldReason: "factory_v2 is not_ready" },
    steps: [],
  },
  {
    id: "chooser/non-claude-model",
    pins: "GREYED, NOT HIDDEN — the CLAUDE.md tick and the effort select go to opacity .45 and disabled, and their hint text changes",
    props: { ...BASE },
    steps: [{ select: "factoryV2.modelLabel", value: "openai/gpt-5" }],
  },
  {
    id: "chooser/claude-md-tick-survives-model-change",
    pins: "the tick is NOT cleared when the model changes: ticked under Claude, greyed but still checked under GPT-5, live again on the way back",
    props: { ...BASE },
    steps: [
      { clickSelector: 'input[type="checkbox"]' },
      { snap: "ticked, Claude" },
      { select: "factoryV2.modelLabel", value: "openai/gpt-5" },
      { snap: "ticked, greyed" },
      { select: "factoryV2.modelLabel", value: "claude-sonnet-5" },
    ],
  },
  {
    id: "chooser/bad-folder-name",
    pins: "a typed name is VALIDATED not repaired: aria-invalid and the error string replace the hint in place",
    props: { ...BASE },
    steps: [{ type: "factoryV2.outputNamePlaceholder", value: "../etc/passwd" }],
  },
  {
    id: "chooser/bad-name-refuses-start",
    pins: "clicking a workflow card with a bad name shows the error and starts NOTHING — the call log must stay empty",
    props: { ...BASE },
    steps: [
      { type: "factoryV2.outputNamePlaceholder", value: "../etc/passwd" },
      { clickCard: FD },
    ],
  },
  {
    id: "chooser/attachments-add-and-remove",
    pins: "files chosen before the run exists are listed with their size and can be removed by index",
    props: { ...BASE },
    steps: [
      { attach: [["schema.sql", 2048], ["layout.png", 51200]] },
      { snap: "two pending" },
      { click: "factoryV2.attachRemove" },
    ],
  },

  /* ------------------------------------------------------------------ start */
  {
    id: "start/feature-development",
    pins: "the FIRST call ordering out of the chooser: startRun, then advance for station 1. The walk begins before the insert returns",
    props: { ...BASE },
    steps: [
      { type: "factoryV2.briefPlaceholder", value: "Add a CSV export." },
      { clickCard: FD },
    ],
  },
  {
    id: "start/attachments-uploaded-one-at-a-time",
    pins: "startRun, then attachToRun ONCE PER FILE in the order they were chosen — sequential, never parallel",
    props: { ...BASE },
    steps: [
      { attach: [["schema.sql", 2048], ["notes.md", 128]] },
      { clickCard: FD },
      { tick: 1200 },
    ],
  },
  {
    id: "start/attachments-hold-the-walk",
    pins: "NOTHING IS ASKED OF A MODEL UNTIL EVERY ATTACHMENT IS STORED. With the upload still in flight, four STEP_MS ticks must leave the run on station 1",
    props: { ...BASE },
    script: { attachToRun: "never" },
    steps: [
      { attach: [["schema.sql", 2048]] },
      { clickCard: FD },
      { tick: 1200 }, { tick: 1200 }, { tick: 1200 }, { tick: 1200 },
    ],
  },
  {
    id: "start/refused",
    pins: "a refused insert pauses the run and prints the reason; no advance follows",
    props: { ...BASE },
    script: { startRun: () => ({ ok: false, message: "not allowed here" }) },
    steps: [{ clickCard: FD }],
  },
  {
    id: "start/not-in-factory-line",
    pins: "a line the 0055 CHECK does not carry is chipped and noted on BOTH the card and the run header",
    props: { ...BASE },
    steps: [{ clickCard: "sales_deal_closing" }],
  },

  /* ------------------------------------------------------------------- walk */
  {
    id: "walk/auto-advance-to-the-first-gate",
    pins: "THE ORDERING THE OUTPUT DEPENDS ON. Four STEP_MS ticks from station 1 must produce advance(1),advance(2),advance(3) and stop at the interpret gate — the count and order of `advance` calls IS the walk",
    props: { ...BASE },
    steps: [{ clickCard: FD }, { tick: 1200 }, { tick: 1200 }, { tick: 1200 }, { tick: 1200 }],
  },
  {
    id: "walk/gate-holds-then-releases",
    pins: "the Continue button does not exist: an unrecorded decision halts the timer, and recording it resumes the walk with no second click",
    props: { ...BASE },
    script: { runStation: () => ({ ok: true, text: "interpretation" }) },
    steps: [
      { clickCard: FD },
      { tick: 1200 }, { tick: 1200 },
      { snap: "held at station 3" },
      { tick: 5000 },
      { snap: "still held after five seconds" },
      { click: "factoryV2.decide" },
      { tick: 1200 },
    ],
  },
  {
    id: "walk/pause-halts-the-timer",
    pins: "Pause stops the walk: five seconds of virtual time from station 1 produce no further advance. (That pause also stops the CALL is pinned by resume/lands-paused, where the run is already sitting on Execute.)",
    props: { ...BASE },
    steps: [
      { clickCard: FD },
      { click: "factoryV2.pause" },
      { tick: 5000 },
    ],
  },

  /* ----------------------------------------------------------------- resume */
  {
    id: "resume/pause-button-disabled-at-a-gate",
    pins: "found by this oracle while writing it: on a station carrying an unrecorded decision the Pause/Resume button is `disabled={halted}`, so a resumed run landing on a gate cannot be un-paused until the decision is taken. Recording it first is the only route forward",
    props: { ...BASE, resume: resume({ station: 6, outputs: OUTPUTS_TO(5) }) },
    steps: [
      { click: "factoryV2.resume" },
      { snap: "click on the disabled button did nothing" },
      { click: "factoryV2.decide" },
      { click: "factoryV2.resume" },
    ],
  },
  {
    id: "resume/lands-paused",
    pins: "A RESUMED RUN STARTS PAUSED. advance is written (it authorises nothing), runStation is not — landing must not spend",
    props: { ...BASE, resume: resume({ station: 8, outputs: OUTPUTS_TO(7), spend: 0.0286 }) },
    steps: [{ tick: 5000 }],
  },
  {
    id: "resume/execute-loop-one-pass",
    pins: "Execute holds the run across passes: pass counter, open items, and the release when the server says done",
    props: { ...BASE, resume: resume({ station: 8, pass: 2, openItems: ["wire the export button"], outputs: OUTPUTS_TO(7) }) },
    script: {
      runStation: () => ({ ok: true, text: "wrote 6 files", done: true, iteration: 2, openItems: [], charged: true, usd: 0.12, files: ["a.ts", "b.ts"] }),
    },
    steps: [{ click: "factoryV2.resume" }, { snap: "after the pass" }, { tick: 1200 }],
  },
  {
    id: "resume/execute-stalled",
    pins: "a stalled loop has raised an ask, so the run PAUSES rather than finishing — and says so",
    props: { ...BASE, resume: resume({ station: 8, pass: 3, outputs: OUTPUTS_TO(7) }) },
    script: {
      runStation: () => ({ ok: true, text: "no progress", done: false, iteration: 3, openItems: ["still stuck"], askRaised: true }),
    },
    steps: [{ click: "factoryV2.resume" }],
  },
  {
    id: "resume/execute-capped-out",
    pins: "THE CEILING IS ENFORCED BEFORE THE CALL. Pass 5 with output present must call NOTHING and show the ceiling chip, not an error",
    props: { ...BASE, resume: resume({ station: 8, pass: 5, outputs: OUTPUTS_TO(8) }) },
    steps: [{ click: "factoryV2.resume" }, { snap: "capped, still on Execute" }, { tick: 1200 }],
  },
  {
    id: "resume/verify-sends-it-back",
    pins: "the rework jump: blocking>0 at Verify spends a lap, clears station 9's own output, and sets the step back to Execute",
    props: { ...BASE, resume: resume({ station: 9, pass: 2, outputs: OUTPUTS_TO(8) }) },
    script: {
      runStation: () => ({ ok: true, text: "3 defects", blocking: 3, checked: true, uncheckedKinds: [] }),
    },
    steps: [{ click: "factoryV2.resume" }],
  },
  {
    id: "resume/verify-at-lap-ceiling-does-not-jump",
    pins: "the same finding with the laps spent must NOT jump — and defects are still recorded, which is the bug the completion card used to under-report",
    props: { ...BASE, resume: resume({ station: 9, pass: 2, lapsUsed: 2, lapsCeiling: 2, outputs: OUTPUTS_TO(8) }) },
    script: {
      runStation: () => ({ ok: true, text: "3 defects", blocking: 3, checked: true, uncheckedKinds: [] }),
    },
    steps: [{ click: "factoryV2.resume" }, { tick: 1200 }],
  },
  {
    id: "resume/station-fails",
    pins: "a failed station PAUSES rather than skipping, and the working label must not read Working over the red banner. Station 7, not 3: a station carrying a decision renders Pause/Resume DISABLED, so the run cannot be un-paused there at all",
    props: { ...BASE, resume: resume({ station: 7, outputs: OUTPUTS_TO(6) }) },
    script: { runStation: () => ({ ok: false, message: "the model returned unparseable JSON" }) },
    steps: [{ click: "factoryV2.resume" }],
  },
  {
    id: "resume/working-bar-and-elapsed",
    pins: "the bar is keyed on `working`, not on the absence of output — and the seconds counter is the fallback when the sweep is off",
    props: { ...BASE, resume: resume({ station: 7, outputs: OUTPUTS_TO(6) }) },
    script: { runStation: "never" },
    steps: [{ click: "factoryV2.resume" }, { tick: 1000 }, { tick: 1000 }, { tick: 1000 }],
  },

  /* --------------------------------------------------------------- confirm */
  {
    id: "confirm/send-back",
    pins: "Confirm's other half: the reason is REQUIRED, the button is disabled until there is one, and the send clears the decisions at and after Execute",
    props: { ...BASE, resume: resume({ station: 10, outputs: OUTPUTS_TO(9) }) },
    steps: [
      { click: "factoryV2.sendBack" },
      { snap: "open, no reason yet" },
      { type: "factoryV2.sendBackPlaceholder", value: "the export drops the header row" },
      { snap: "reason typed" },
      { click: "factoryV2.sendBackConfirm" },
    ],
  },
  {
    id: "confirm/send-back-spent",
    pins: "at the ceiling there is no button at all, only the sentence saying the laps are spent",
    props: { ...BASE, resume: resume({ station: 10, lapsUsed: 2, lapsCeiling: 2, outputs: OUTPUTS_TO(9) }) },
    steps: [],
  },
  {
    id: "confirm/no-execute-no-send-back",
    pins: "a line with no Execute has produced no artifact, so send-back is not offered — Code Review, station 10",
    props: { ...BASE, resume: resume({ workflowId: CR, station: 10, outputs: { 1: OUT(1), 4: OUT(4), 5: OUT(5), 9: OUT(9) } }) },
    steps: [],
  },

  /* --------------------------------------------------------------- correct */
  {
    id: "correct/station",
    pins: "the edited text BECOMES the output, everything after it is dropped, later decisions are un-recorded, and the step goes back one",
    props: { ...BASE, resume: resume({ station: 6, outputs: OUTPUTS_TO(6) }) },
    steps: [
      { click: "factoryV2.correct" },
      { snap: "editing" },
      { type: null, value: "what the person actually meant" },
      { click: "factoryV2.correctSave" },
    ],
  },
  {
    id: "correct/not-offered-on-execute",
    pins: "Execute's output is a file set, not prose — no Correct button there",
    props: { ...BASE, resume: resume({ station: 8, outputs: OUTPUTS_TO(8) }) },
    steps: [],
  },

  /* ------------------------------------------------------------------ done */
  {
    id: "done/packaged",
    pins: "the completion card, finishRun then packageRun in that order, the archive panel and the build terminal",
    props: { ...BASE, resume: resume({ workflowId: CR, station: 11, outputs: { 1: OUT(1), 4: OUT(4), 5: OUT(5), 9: OUT(9), 10: OUT(10), 11: OUT(11) } }) },
    steps: [{ click: "factoryV2.resume" }, { tick: 1200 }, { tick: 1200 }],
  },
  {
    id: "done/three-states-not-checked",
    pins: "THREE STATES, NOT TWO. checked=false must read `not checked`, never `nothing found`",
    props: { ...BASE, resume: resume({ workflowId: CR, station: 10, outputs: { 1: OUT(1), 4: OUT(4), 5: OUT(5), 9: OUT(9) } }) },
    script: { runStation: () => ({ ok: true, text: "no rules for this stack", checked: false, blocking: 0, uncheckedKinds: ["python"] }) },
    steps: [{ click: "factoryV2.decide" }, { click: "factoryV2.resume" }, { tick: 1200 }, { tick: 1200 }],
  },
];
