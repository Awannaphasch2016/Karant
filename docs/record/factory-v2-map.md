# `FactoryV2.tsx` — the map, and the move sequence

**A RECORD, dated 2026-08-31, against sha256
`a5f828efa868f3b18ab49a7840378caf7066a838cddca7d8c9b70538b36d4a76`
(1558 lines).** Every line number below is against that file. The moment a line
moves, the numbers are wrong and this file is history; re-derive rather than
trust it.

**This is a READING.** `/refactor` station 3 says read the whole file, and the
whole file was read — but a reading can be wrong about what is reachable, and
where it is uncertain it says so out loud below rather than rounding to
confidence.

The evidence and ruling for the target are `docs/record/refactor-targets.md`.
The oracle is `scripts/factory-v2-oracle.mts`. **Nothing here has been moved.**

---

## 1 · What is in the 1558 lines

| lines | responsibility | pure? | touches |
|---|---|---|---|
| 1–31 | imports | — | 3 server-action modules, 5 pure libs, 2 components |
| 32–64 | the header essay: what the page demonstrates and what it deliberately does not | — | — |
| 66–82 | `STEP_MS`, `EXECUTE_STATION`, `type Step`, `stepsFor()` | **pure** | — |
| 84–132 | `ProjectOption`, `ModelOption`, `ResumeState` — the exported prop types | **pure** | — |
| 134–149 | component signature and its five props | — | — |
| 150–154 | `t()` and `labelOrRaw` — the data-value label fallback, restated from `dictionary.ts` because that module is `server-only` | **pure** | i18n context |
| 155–385 | **38 `useState` declarations**, one `useTransition`, interleaved with roughly 150 lines of commentary | — | all state |
| 387–396 | derived: `trimmedName`, `nameBad`, `modelIsClaude`, `claudeMdRequested`, `workflow`, `steps` | **pure** | — |
| 398–445 | derived walk facts: `done`, `current`, `blocking`, `halted`, `needsModel`, `isExecuteStation`, `isConfirmStation`, `hasExecute`, `awaitingOutput` | **pure** | — |
| 446 | `barRef` | — | DOM |
| 448–453 | effect · the seconds ticker (`setInterval` 1000, gated on `working \|\| packing`) | — | timer |
| 454–458 | effect · **the walk** (`setTimeout(STEP_MS)`; the gate is what halts it) | — | timer |
| 460–482 | effect · `advance(runId, station)` — writes `runs.current_function` | — | **server** |
| 484–602 | effect · **`runStation`** — 119 lines: the pause/attach/ceiling guards, the call, and the whole rework decision on the way back | — | **server**, money |
| 604–607 | effect · `finishRun` | — | **server** |
| 609–639 | effect · `packageRun`, and the note on why `docs/` only exists in this browser | — | **server** |
| 641–653 | effect · the inter-station bar, driven by `requestAnimationFrame` | — | DOM |
| 655–729 | `choose()` — 26 setters, `startRun`, then the sequential attachment upload | — | **server** |
| 731–750 | `reset()` — 15 of the same setters, refused on a resumed run | — | — |
| 752–1008 | **the chooser render** (257 lines): the eleven-function table · the brief · attachments · project/name/model/effort/CLAUDE.md controls · the model hold · ten workflow cards with the stops-vs-decisions chip | — | — |
| 1010–1046 | run view: error banner and the control bar (Back · Restart · Pause · spend · status chip) | — | — |
| 1048–1110 | the run header card: title, brief, ribbon, auto-note, attachments panel, the "live in the database" panel, the not-in-factory note | — | — |
| 1112–1319 | **the station card**: heading · what this step asks · the model-output block, which is itself the Execute chips, the open items, the rework/ceiling/stalled notes, the working bar, the correction editor and the output `<pre>` | — | **server** (`correctStation`, inline at 1250) |
| 1321–1444 | **the decision gate**, and inside it Confirm's send-back form | — | **server** (`recordDecision` 1339, `sendBack` 1396) |
| 1446–1465 | the inter-station progress bar | — | — |
| 1467–1555 | the completion card: three-states-not-two, decisions made, the archive panel, `BuildPanel` | — | — |

### The 38 pieces of state, grouped by what they are actually about

Grouping them is the map's real output — the file has no such grouping and the
declarations are in the order they were needed, not the order they belong in.

| group | state |
|---|---|
| **the form**, before a run exists | `brief` · `projectId` · `modelId` · `effort` · `wantsClaudeMd` · `outputName` · `pending` |
| **the walk** | `selectedId` · `step` · `recorded` · `paused` |
| **the run's identity** | `runId` · `error` · `busy` (dead — see §4) |
| **station output** | `outputs` · `working` · `elapsed` · `editing` · `draft` · `saving` |
| **Execute's loop** | `pass` · `cappedOut` · `openItems` · `executeDone` · `stalled` |
| **the rework ceiling** | `laps` · `lapCeiling` (a const, not state) · `reworking` · `defects` · `checked` · `uncheckedKinds` |
| **Confirm's refusal** | `sendBackOpen` · `sendBackReason` · `sendingBack` |
| **attachments** | `attaching` · `attached` |
| **the handover** | `spend` · `storedFiles` · `repo` · `packing` |

Six groups of that list are **only meaningful once a run exists**, and the first
group is **only meaningful before one does**. That is the seam §3 is built on.

---

## 2 · The observable ordering the output depends on

`/refactor` station 4: write it down before anything moves, and treat it as a
constraint on every later move. For this component it is four orderings, and
**three of them print nothing**:

1. **The walk.** `step` indexes `steps`, which is `workflow.uses` in order.
   Every station renders from `current = steps[step]`. A move that changes how
   `step` is derived from `resume.station` changes which station a resumed run
   lands on — and the existing code already guards the `-1` case explicitly
   (line 160–165), which is the shape of a bug that was found once.
2. **The server-action call order.** `advance` before `runStation`, `finishRun`
   before `packageRun`, `startRun` before every `attachToRun`, and the
   attachments strictly one at a time. **None of this is rendered.** Both
   canaries in `docs/record/refactor-targets.md` changed only this.
3. **Effect declaration order.** The seven effects run in source order on every
   commit. `advance` is declared before `runStation` and after the walk timer,
   and moving one across another is exactly the class of defect the founding
   refactor's hoisting pass produced.
4. **State-setter order inside a single handler.** `choose()` calls 26 setters
   and then starts the run; the rework branch at 573–592 clears
   `outputs[station]` *and* sets `step`, and both orderings are load-bearing
   because React batches them into one commit.

---

## 3 · The seams

Named by **what each unit reads**, not by line count — station 5.

### S1 · the pure model helpers → `factory-v2/steps.ts`
`STEP_MS`, `EXECUTE_STATION`, `type Step`, `stepsFor()` (66–82) and the derived
walk facts at 398–445. They read a `WorkflowType` and a `step` index and nothing
else. **No state, no props, no context.** This is the shared library of station 6.

### S2 · the prop types → `factory-v2/types.ts`
84–132. Imported by `page.tsx` and `[runId]/page.tsx` as well; moving them makes
the component file shorter without touching anything that runs.

### S3 · the chooser → `factory-v2/Chooser.tsx`
752–1008, 257 lines, reading exactly seven pieces of state (`brief`,
`projectId`, `modelId`, `effort`, `wantsClaudeMd`, `outputName`, `pending`) plus
`projects`, `models`, `modelHoldReason` and `nameBad`, and calling exactly one
thing outward: `choose(id)`. **It shares no state with the run view at all.** It
is the cleanest seam in the file and the safest first real move.

### S4 · the completion card → `factory-v2/Completion.tsx`
1467–1555. Reads `steps`, `workflow.decisions`, `checked`, `defects`,
`uncheckedKinds`, `packing`, `repo`, `storedFiles`, `elapsed`, `runId`, and
calls `reset`. Props-only, no setters except `reset`.

### S5 · the decision gate and send-back → `factory-v2/Gate.tsx`
1321–1444. Reads `current.decisions`, `recorded`, `isConfirmStation`,
`hasExecute`, `laps`, `lapCeiling`, `sendBack*`. **Not pure**: it calls
`recordDecision` and `sendBack` inline and then performs a nine-setter state
transition. Extracting the *view* is easy; extracting the *transition* is not,
and §5 keeps them apart.

### S6 · the station card → `factory-v2/StationCard.tsx`
1112–1319 minus the gate. Reads the most: `current`, `step`, `steps`, `working`,
`outputs`, `elapsed`, `pass`, `executeDone`, `cappedOut`, `reworking`, `laps`,
`stalled`, `openItems`, `defects`, `editing`, `draft`, `saving`, `barRef`, and
calls `correctStation` inline. **The widest seam and therefore the last.**

### S7 · the run loop → `factory-v2/useRunLoop.ts`
The seven effects (448–653) plus `choose` and `reset` (655–750), plus the state
they own. This is the deep seam: it is where all the money, all the server calls
and all the ordering live. It is also the only extraction where a mistake is
both invisible on screen and expensive, which is why it is not attempted before
everything around it is already proved.

### Where the reading is uncertain

- **Is `choose()` separable from the chooser?** It is called only from a card
  click, but it resets run state the chooser never reads. It is written above as
  belonging to S7, and that is a judgement, not an observation. If S3 is done
  first, `choose` stays behind as a callback prop — which is the low-risk answer
  and the one §5 takes.
- **`labelOrRaw` (154) is duplicated from `ConversationClient.tsx`** and the
  comment says so. Whether the two should become one module is a *behavioural*
  question about the dictionary, not a structural one, and it is out of scope.
- **Does anything outside this file import `stepsFor` or `Step`?** They are not
  exported today. Making them exported is a widening, small, and it should be
  said out loud in the log rather than buried — the same class of motion as the
  founding run's `EXEMPT_FILES` widening.
- **The `useTransition` at 233** is entangled with `choose`'s async body. Whether
  the transition boundary can move with the function has not been established by
  experiment, only by reading. **Assume it cannot until an oracle run says so.**

---

## 4 · What was noticed and NOT changed — station 8

Written down, left standing. Each is a finding for a later, separate diff.

1. **`busy` is dead.** Line 233 destructures it from `useTransition` and no line
   reads it. The three `aria-busy` matches in the file are unrelated string
   literals.
2. **`choose()` calls 26 setters and `reset()` calls 15**, the 15 being a subset
   of the 26 (counted, not read: `grep -o "set[A-Za-z]*("` over each function).
   The eleven `choose` has and `reset` lacks are `error`, `selectedId`, `runId`,
   `sendBackOpen`, `sendBackReason`, `attached`, `editing`, `draft`, `attaching`,
   `checked`, `uncheckedKinds`. Some of those omissions are obviously right
   (`reset` must not clear `selectedId`) and some are not obviously anything,
   and no comment distinguishes them.
3. **Two effects declare dependency arrays their bodies do not match.** The
   `runStation` effect (602) omits `outputs`, `laps`, `steps`, `brief`,
   `modelId`, `effort`, `workflow`; the `packageRun` effect (639) omits `repo`
   and `packing` while its body tests both. Both are almost certainly deliberate
   — the omissions are what stops the effect re-firing — but nothing says so,
   and an eslint rule would "fix" either into a loop that spends money.
4. **`t("factoryV2.iteration", { n: pass, max: 5 })` at line 1156 hard-codes 5**
   while every other reference uses `MAX_EXECUTE_ITERATIONS`. If that constant
   ever changes, one chip disagrees with the two beside it.
5. **The Pause/Resume button is `disabled={halted}`**, so a run resumed onto a
   gate cannot be un-paused until the decision is recorded. Deliberate and
   undocumented; now pinned by the oracle as
   `resume/pause-button-disabled-at-a-gate`.
6. **Roughly 150 of the 231 state-declaration lines are commentary**, several
   paragraphs of it stranded from the code it explains (the "BOUNDED TWICE"
   essay at 277–312 explains a jump that happens at 573–592). Moving a comment
   with the code it explains is a permitted motion at station 8 — and it must be
   said out loud, not buried in the diff.

---

## 5 · The move sequence

**No move below has been executed.** Each is a separate commit, each runs the
oracle after it, and the oracle must come back `diff empty` before the next
begins — station 7: *run the oracle after every structural move, not at the
end. A diff that first appears three moves later costs three moves to bisect.*

Ordered so that **each move's blast radius is smaller than the next one's**, and
the moves whose failure would be invisible come last.

| # | move | what the oracle proves for it | risk |
|---|---|---|---|
| **0** | **Re-baseline.** Re-run `--capture` on the tree as it stands the day the refactor starts, and diff the new baseline against the one taken 2026-08-31. If it differs, the file changed during the freeze and *that* is the news. Add the `factory-v2-oracle` npm script and the CLAUDE.md command line in this same move — before any code moves, so the tooling change and the code changes are never in one diff | that the baseline is of *this* snapshot. **The founding run's one-line `1388 → 1386` diff was a concurrent session, not the refactor** — an oracle reading a moving tree is valid against one snapshot of it | none |
| **1** | **S2 · types out** (84–132 → `types.ts`). Type-only; erased at build time | all 31 scenarios unchanged. A red here means the module boundary or the path alias is wrong, not that logic broke — the five-function suspect list of station 6 | very low |
| **2** | **S1 · the pure helpers out** (66–82 and the derived block 398–445 → `steps.ts`). **This is station 6's plumbing move: extract the shared library and move zero logic.** *Keep it if you keep only one* | the walk scenarios: `walk/auto-advance-to-the-first-gate` is the whole ordering constraint in one entry, and `confirm/no-execute-no-send-back` proves `hasExecute` still discriminates | low |
| **3** | **S3 · the chooser out** (752–1008 → `Chooser.tsx`), `choose` staying behind as a callback prop | the seven `chooser/*` scenarios byte for byte, plus `start/*` — which prove the callback still fires `startRun` with the same argument object and still refuses on a bad folder name with **no** call at all | low |
| **4** | **S4 · the completion card out** (1467–1555 → `Completion.tsx`) | `done/packaged` and `done/three-states-not-checked`. The second is the one that matters: three states, not two, and `checked === false` must keep reading *not checked* | low |
| **5** | **S5 · the gate's VIEW out** (1321–1444 → `Gate.tsx`), with `recordDecision`/`sendBack` and their state transitions passed in as callbacks and left in the parent | `confirm/send-back`, `confirm/send-back-spent`, `confirm/no-execute-no-send-back`, `walk/gate-holds-then-releases`. The last is the important one — it proves an unrecorded decision still halts the timer and recording it still resumes the walk with no second click | medium |
| **6** | **S6 · the station card's VIEW out** (1112–1319 → `StationCard.tsx`), `correctStation` likewise left behind as a callback | `correct/station`, `correct/not-offered-on-execute`, `resume/working-bar-and-elapsed`, `resume/execute-*`. Widest prop list in the file, so the most likely place for a prop to be dropped and render `undefined` | medium |
| **7** | **S7 · the run loop out** (448–750 → `useRunLoop.ts`) — **last, and alone in its own diff** | every scenario, and the **call log above all**. Both canaries live in this move's blast radius, and both were invisible in the DOM. Also the `timers still pending after unmount` line: a dropped effect cleanup presents as a run that skips a station, never as an error | **high** |
| **8** | **Canary, again.** Re-apply canary B (`advance`'s dependency array), confirm the right scenarios go red with the right names and exit 1, restore, confirm green is byte-identical to the move-0 baseline | that the refactored component can still *fail*. A suite that can no longer fail is worse than the file you started with | — |
| **9** | **The step log**, in the order things actually happened, false starts included, and what was **not** done — appended to `docs/record/refactor-targets.md` | — | — |

### Rules that hold across every move

- **Transcribe by script, not by hand** (station 7). A hand that retypes a
  paragraph of commentary can reword it, and a reworded comment passes review.
  This file is roughly a third commentary and that commentary is why the file is
  trusted — the same reason the founding run refused to delete `guards.mjs`'s.
- **Structural and behavioural never in one diff.** Everything in §4 waits.
- **After any hoisting or flattening pass, grep for the shape that broke** —
  statements now at module scope that used to be inside a function — and
  hand-check every produced module, not the one that failed.
- **If exactly one scenario differs and it makes no sense, check `git status`
  against what it was at move 0** before suspecting the move.
- **`next build` is not optional and is not the oracle.** The oracle has no
  Next.js in it: a lost `"use client"`, a hook in a file that no longer carries
  one, a non-async export from an action module — all pass 31/31 and fail the
  build. Every move ends with both.
