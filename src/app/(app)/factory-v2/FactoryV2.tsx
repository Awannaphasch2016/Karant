"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import {
  startRun, advance, recordDecision, finishRun, runStation, packageRun, sendBack, correctStation,
} from "./actions";
/* The Factory's attach path, reused rather than rebuilt: it stores under the
   run's own prefix, extracts with the SAME code that reads the corpus, and
   records a file that yielded nothing AS having yielded nothing. */
import { attachToRun } from "../factory/[orgSlug]/attach-actions";
import { useT } from "@/lib/i18n/provider";
import {
  FUNCTION_IDS,
  WORKFLOW_TYPES,
  functionNumber,
  functionLabelKey,
  functionDescKey,
  functionAskKey,
  workflowLabelKey,
  workflowDescKey,
  decisionLabelKey,
  modelStations,
  type WorkflowType,
} from "@/lib/factory/v2-model";
import { stopsFor } from "@/lib/factory/chain-walk";
import { MAX_EXECUTE_ITERATIONS, MAX_REWORK_LAPS } from "@/lib/factory/v2-loop";
import { isSafeFolderName } from "@/lib/factory/key";
import { isKnownRow } from "@/lib/factory/config";
import { Ribbon } from "./Ribbon";
import { BuildPanel } from "@/components/BuildPanel";

/**
 * The Grand Unified Human Work Model, walkable.
 *
 * -----------------------------------------------------------------------------
 * WHAT THIS DEMONSTRATES, AND WHAT IT DELIBERATELY DOES NOT
 * -----------------------------------------------------------------------------
 *
 * One claim, made walkable: any workflow is a SUBSET of eleven cognitive
 * functions taken in SEQUENCE, and the places a person must decide are a
 * separate axis from the functions themselves.
 *
 * Nothing is executed and nothing is persisted. That is not a shortcut taken to
 * ship a demo — `runs.workflow_row` carries a CHECK from `0001` naming six
 * values, and four of the ten lines here are not among them. Writing a V2 run
 * would mean widening an 0001-era constraint on the way to something else, which
 * CLAUDE.md says to stop and raise. So the four extra lines can be SEEN before
 * anybody argues about the migration, and the page says on its face that it
 * stored nothing.
 *
 * -----------------------------------------------------------------------------
 * THE GATE IS THE POINT
 * -----------------------------------------------------------------------------
 *
 * A step carrying a decision point cannot advance until the decision is
 * recorded. That is the whole difference between this and a generic automation
 * graph, where a human-approval step is a node somebody can delete. Here the
 * Continue button is not merely discouraged — it does not act.
 *
 * The placement of each decision point is a PROPOSAL and the panel says so. The
 * source model names which decisions need a person and never which function they
 * belong to, and it cannot be inferred: Bug Fixing carries three decision points
 * and has no DECIDE tick at all.
 */

/** A step in a walk: the function, and any decisions that gate it. */
/** How long a station is shown before the run moves on. Slow enough to read,
    fast enough that an eleven-station line is not a coffee break. */
const STEP_MS = 1100;

/* Execute is station 8. Named once so the rework jump and the pass counter
   cannot disagree about which station they mean. */
const EXECUTE_STATION = functionNumber("execute");

type Step = { fn: (typeof FUNCTION_IDS)[number]; n: number; decisions: string[] };

function stepsFor(w: WorkflowType): Step[] {
  return w.uses.map((n) => {
    const fn = FUNCTION_IDS[n - 1];
    return { fn, n, decisions: w.decisions.filter((d) => d.at === fn).map((d) => d.id) };
  });
}

export type ProjectOption = { id: string; name: string; status: string };
export type ModelOption = {
  id: string;
  label: string;
  /**
   * Whether this is a Claude model, decided on the SERVER from the catalogue.
   *
   * The browser never pattern-matches a model id: two routes reach the same
   * weights and they do not look alike (`claude-sonnet-5` direct,
   * `anthropic/claude-sonnet-5` through OpenRouter), so a `startsWith("claude")`
   * here would grey the checkbox out for half of them.
   */
  isClaude: boolean;
};

/**
 * A run picked back up, rebuilt from the database and R2.
 *
 * Its presence changes what this component IS: with it there is no chooser and
 * no new row, only the run that already exists, continuing from where it
 * stopped. Everything here was read from storage — none of it survived in a
 * browser, which is the whole reason this type exists.
 */
export type ResumeState = {
  runId: string;
  workflowId: string;
  brief: string;
  projectId: string;
  station: number;
  pass: number;
  openItems: string[];
  outputs: Record<number, string>;
  spend: number;
  /** Read off the run, not remembered — the tab that chose it may be gone. */
  wantsClaudeMd: boolean;
  /** Empty when nobody chose; the archive then falls back to the line name. */
  outputName: string;
  /**
   * Rework laps ALREADY USED, counted from `run_events` — not remembered.
   *
   * This was `useState(0)` and rehydrated from nothing, so the ceiling reset on
   * every page reload while the comment beside it said "BOUNDED TWICE". The
   * server enforces it now (`sendBack`), and this exists so the button agrees
   * with the server instead of offering a lap that is about to be refused.
   */
  lapsUsed: number;
  /** This org's ceiling, clamped. `0071` puts the number on the org. */
  lapsCeiling: number;
};

export function FactoryV2({
  projects,
  models,
  defaultModelId,
  modelHoldReason,
  resume,
}: {
  projects: ProjectOption[];
  models: ModelOption[];
  /** What the org chose in /admin, or the catalogue default. */
  defaultModelId: string | null;
  /** Set when the component or the chosen model is held — see catalogue.ts. */
  modelHoldReason: string | null;
  /** Present on /factory-v2/[runId]. Absent on the start page. */
  resume?: ResumeState;
}) {
  const t = useT();
  /* A DATA value's label, falling back to the value ITSELF — `labelOrRaw` from
     the server dictionary, restated here because `dictionary.ts` is
     `server-only`. Same one-liner, same reason, as ConversationClient.tsx. */
  const labelOrRaw = (key: string, raw: string) => { const hit = t(key); return hit === key ? raw : hit; };
  const [selectedId, setSelectedId] = useState<string | null>(resume?.workflowId ?? null);
  /* The step INDEX into this line's station list, derived from the station
     number the database holds. A station the line does not use resolves to -1,
     which would silently restart the run — so it falls back to the beginning
     and the page says nothing false. */
  const [step, setStep] = useState(() => {
    if (!resume) return 0;
    const w = WORKFLOW_TYPES.find((x) => x.id === resume.workflowId);
    const i = w ? w.uses.indexOf(resume.station) : -1;
    return i >= 0 ? i : 0;
  });
  const [recorded, setRecorded] = useState<Record<string, boolean>>({});
  /*
    The brief rides along, and is never sent anywhere.

    Without it the walk is the model in the abstract — eleven definitions and a
    progress ribbon — which demonstrates the shape and nothing about anybody's
    work. With it, each step asks something OF a real request, which is the
    thing the model is for.

    Deliberately not part of `reset()`. Starting the same request again is the
    common case; retyping it is friction with no purpose.
  */
  const [brief, setBrief] = useState(resume?.brief ?? "");
  const [projectId, setProjectId] = useState(resume?.projectId ?? projects[0]?.id ?? "");
  const [modelId, setModelId] = useState(defaultModelId ?? models[0]?.id ?? "");
  /*
    Extended thinking. Chosen fresh per press, same as `modelId` above and for
    the same reason `wantsClaudeMd` below is NOT: this is read by `runStation`
    at the SAME press that supplies it, never at a later station after a
    resume, so nothing here needs to survive one. "" means today's default —
    no thinking block sent at all.
  */
  const [effort, setEffort] = useState<"" | "high" | "max">("");
  /*
    ---------------------------------------------------------------------------
    PRODUCE A `CLAUDE.md`?
    ---------------------------------------------------------------------------

    Offered only when a Claude model is running the line, because that file is
    Claude Code's instruction file: writing one into a repository nobody will
    open with Claude Code is clutter with a confident name.

    GREYED, NOT HIDDEN. A control that vanishes when the model changes reads as
    a rendering glitch — somebody who ticked it, switched model to compare
    prices and looked back would find no trace of the option and no way to know
    whether their tick still counted. Disabled with the reason printed says
    which model would bring it back.

    The tick is NOT cleared when the model changes. It stays, greyed, and is
    ignored while a non-Claude model is selected — switching back restores the
    choice rather than silently discarding it. What reaches the server is
    `wantsClaudeMd && modelIsClaude`, computed in one place below, so the
    disabled state cannot be worked around by changing the model after ticking.
  */
  const [wantsClaudeMd, setWantsClaudeMd] = useState(resume?.wantsClaudeMd ?? false);
  /*
    What the folder in the archive is called, and the archive itself.

    Every Feature Development run downloaded as `feature_development.zip`, so
    two runs of one line were indistinguishable in a downloads folder — which
    is where these files actually live for the person receiving them.

    Blank is allowed and means the line's name. It is VALIDATED rather than
    repaired: somebody is at a keyboard and can be told which character is
    wrong, where quietly stripping it would hand them a download named
    something they did not ask for. The same predicate runs in `startRun` and
    again as a CHECK in 0058 — a form is presentation, an action is the
    boundary, and a constraint is the only one nobody can skip.
  */
  const [outputName, setOutputName] = useState(resume?.outputName ?? "");
  /*
    The run's id once it exists in `runs`. Null means nothing was persisted —
    which is the honest state before Start, and the state the page stays in if
    the insert was refused.
  */
  const [runId, setRunId] = useState<string | null>(resume?.runId ?? null);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  /* Station output, keyed by station number. Held here and nowhere else — the
     text is not persisted, and the page says so rather than implying storage. */
  const [outputs, setOutputs] = useState<Record<number, string>>(resume?.outputs ?? {});
  const [working, setWorking] = useState(false);
  const [spend, setSpend] = useState(resume?.spend ?? 0);
  const [storedFiles, setStoredFiles] = useState<string[]>([]);
  const [repo, setRepo] = useState<{ filename: string; url: string; bytes: number } | null>(null);
  const [packing, setPacking] = useState(false);
  /*
    Seconds since this station started calling a model.

    A sweeping bar says "something is happening"; it cannot say "for how long".
    On a call that runs 60 to 90 seconds that difference matters — at 40 seconds
    a person wants to know whether to keep waiting, and a bar that has looked
    identical since the start answers nothing.

    It is also the fallback: `prefers-reduced-motion` switches the sweep off, and
    a number that keeps changing is the honest signal that survives.
  */
  const [elapsed, setElapsed] = useState(0);
  /*
    Execute's loop state. `pass` counts turns of station 8; `openItems` is what
    the run still has to do, as the model last reported it.

    `executeDone` is what releases the station. Until it is true the run stays on
    Execute, which is the whole point of the recursion mark on that function —
    the other ten stations are done when they have produced once.
  */
  /*
    The pass currently running — not the next one.

    This held `iteration + 1` after every turn, so a finished fifth pass read
    "Pass 6 of 5". The number a person is looking at should be the work in front
    of them, and a counter that can exceed its own maximum is just wrong on its
    face.
  */
  const [pass, setPass] = useState(resume?.pass ?? 1);
  /* Reached the ceiling. Not an error — the passes were spent and produced
     something; there are simply no more. */
  const [cappedOut, setCappedOut] = useState(false);
  const [openItems, setOpenItems] = useState<string[]>(resume?.openItems ?? []);
  const [executeDone, setExecuteDone] = useState(false);
  const [stalled, setStalled] = useState(false);
  /*
    ---------------------------------------------------------------------------
    VERIFY CAN SEND THE RUN BACK TO EXECUTE
    ---------------------------------------------------------------------------

    Station 9 reads the STORED files rather than Execute's account of them, so
    it can find a defect Execute reported nothing about — run 7450ad44's whole
    failure was an import alias with no tsconfig entry, and its open-item list
    came back empty.

    Station 11 in the source model is "Continue — decide whether to repeat,
    iterate, or move on", and this is that decision made from evidence instead
    of from a claim. The findings become open items, Execute reopens, and the
    run walks forward again.

    BOUNDED TWICE — AND FOR A LONG TIME ONE OF THE TWO WAS NOT A BOUND.

    `laps` caps how many times this happens and Execute's own ceiling caps the
    passes inside each lap. That was true of the second and, until 2026-08-21,
    false of the first: this count was `useState(0)` rehydrated from nothing and
    `sendBack` checked nothing, so a page reload handed the run a fresh set of
    laps, indefinitely, on the control that decides how much a run may spend.

    The bound is the SERVER's now — `sendBack` counts `gate.reopened` events and
    reads the org's ceiling — and this state is seeded from the database so the
    button agrees with it rather than offering a lap about to be refused.
  */
  /*
    SEEDED FROM THE DATABASE, not from zero.

    The count is derived from `gate.reopened` events at page load, so a reload
    no longer hands the run two fresh laps. It stays local state after that only
    so the button updates without a round trip — the SERVER is the enforcement
    (`sendBack` refuses past the ceiling), and this is presentation agreeing
    with it rather than standing in for it.
  */
  const [laps, setLaps] = useState(resume?.lapsUsed ?? 0);
  const lapCeiling = resume?.lapsCeiling ?? MAX_REWORK_LAPS;
  const [reworking, setReworking] = useState(false);
  const [defects, setDefects] = useState(0);
  /*
    Did the checker understand this project at all?

    NULL until something has been read. FALSE means every rule it has is for a
    stack this is not — so "0 problems" would be a sentence about nothing. The
    completion card says which of the two happened rather than showing a count
    that means different things on different runs.
  */
  const [checked, setChecked] = useState<boolean | null>(null);
  const [uncheckedKinds, setUncheckedKinds] = useState<string[]>([]);
  /*
    Confirm's other half. The source model calls station 10 "accept it, or send
    it back", and only accepting existed — a gate with one button is not a gate.

    The reason is held here until it is sent, because it is REQUIRED: "do it
    again" with no new information is what the ceiling exists to stop, and a
    person's sentence entering the open-item list is the one thing that gives
    the next Execute pass something it did not already have.
  */
  const [sendBackOpen, setSendBackOpen] = useState(false);
  const [sendBackReason, setSendBackReason] = useState("");
  const [sendingBack, setSendingBack] = useState(false);
  /*
    ---------------------------------------------------------------------------
    FILES CHOSEN WITH THE BRIEF, UPLOADED ONCE THE RUN EXISTS
    ---------------------------------------------------------------------------

    A sentence cannot carry a schema, a layout sketch or a sample of the data.
    `run_attachments` (0050) can, and it is run-scoped — so there is nowhere to
    put a file until `startRun` has returned an id.

    They are therefore held HERE while the brief is being written, and uploaded
    the moment the row exists. The walk is held until that finishes: the run
    auto-advances, station 3 is about three seconds away, and a 4 MB file can
    take longer than that. A station reading the brief WITHOUT the attachment
    somebody just added would be worse than a slow start — it would spend money
    on a reading of half the request.
  */
  const [pending, setPending] = useState<File[]>([]);
  const [attaching, setAttaching] = useState(false);
  const [attached, setAttached] = useState<{ name: string; note: string | null }[]>([]);
  /*
    ---------------------------------------------------------------------------
    CORRECTING A STATION, RATHER THAN REJECTING THE RUN
    ---------------------------------------------------------------------------

    Confirm can already refuse everything. This is the finer instrument: a
    reader who sees Interpret misread the request fixes THAT, instead of
    throwing away eleven stations because the third was wrong.

    The edited text BECOMES the station's output. The run then rewinds to the
    station before it, and on the way forward passes through the corrected one
    without calling a model — a station that already has output does not re-run
    — so Decide, Plan and Execute are re-derived from what the person actually
    meant. Re-running it instead would discard their words and produce a second
    guess, which is not what "I have fixed this" means.
  */
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  /*
    A RESUMED RUN STARTS PAUSED.

    Landing on this page should not immediately spend money. Somebody arriving
    from /agents wants to see where the run got to first; pressing Resume is
    the moment they choose to continue paying.
  */
  const [paused, setPaused] = useState(Boolean(resume));

  const trimmedName = outputName.trim();
  const nameBad = trimmedName.length > 0 && !isSafeFolderName(trimmedName);

  const modelIsClaude = Boolean(models.find((m) => m.id === modelId)?.isClaude);
  /* One expression, read by the UI and by the only thing that sends it. A
     second copy of this `&&` is how a greyed control ends up taking effect. */
  const claudeMdRequested = wantsClaudeMd && modelIsClaude;

  const workflow = WORKFLOW_TYPES.find((w) => w.id === selectedId) ?? null;
  const steps = useMemo(() => (workflow ? stepsFor(workflow) : []), [workflow]);

  /*
    ---------------------------------------------------------------------------
    IT RUNS ITSELF, AND STOPS ONLY WHERE A PERSON DECIDES
    ---------------------------------------------------------------------------

    The first version asked for a click at every station, which put a human in
    eleven places and so said nothing about which ones need one. A workflow that
    pauses everywhere is indistinguishable from a workflow that pauses nowhere:
    in both cases the stops carry no information.

    So the run advances on its own, and the ONLY thing that halts it is an
    unrecorded decision. Feature Development stops three times out of eleven —
    that ratio is the claim the model makes, and now the page demonstrates it
    rather than describing it.

    `blocking` is what gates the timer, so recording the last outstanding
    decision re-runs this effect and the run resumes with no second click. The
    cleanup matters more than it looks: React's development double-invoke would
    otherwise leave a stray timer and the run would skip a station.
  */
  const done = steps.length > 0 && step >= steps.length;
  const current = step < steps.length ? steps[step] : null;
  const blocking = current ? current.decisions.filter((d) => !recorded[d]) : [];
  const halted = blocking.length > 0;

  /*
    Declared HERE, above the timer, because the timer reads them. Hoisting a
    `const` does not help: it is in the temporal dead zone until this line, and
    the error is at runtime rather than at the point that looks wrong.
  */
  const needsModel = Boolean(
    workflow && current && modelStations(workflow).includes(current.n),
  );
  const isExecuteStation = current !== null && FUNCTION_IDS[current.n - 1] === "execute";
  const isConfirmStation = current !== null && FUNCTION_IDS[current.n - 1] === "confirm";
  /* Send-back needs somewhere to send it. A line with no Execute produced no
     artifact, so refusing one would have nothing to act on. */
  const hasExecute = steps.some((s) => s.n === EXECUTE_STATION);
  /*
    Execute is held open across passes. Every other station is finished the
    moment it has produced, so `outputs` alone decides them; Execute is finished
    when the server says its open-item list is empty, it stalled, or it hit the
    ceiling.
  */
  const awaitingOutput =
    needsModel && current !== null &&
    (isExecuteStation ? !executeDone : outputs[current.n] === undefined);

  const barRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!working && !packing) { setElapsed(0); return; }
    setElapsed(0);
    const id = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [working, packing]);
  useEffect(() => {
    if (!workflow || done || paused || halted || working || awaitingOutput || attaching) return;
    const id = setTimeout(() => setStep((s) => s + 1), STEP_MS);
    return () => clearTimeout(id);
  }, [workflow, step, paused, halted, done, working, awaitingOutput, attaching]);

  /*
    ---------------------------------------------------------------------------
    THE RUN MOVES IN THE DATABASE, NOT ONLY ON SCREEN
    ---------------------------------------------------------------------------

    `current_function` is what /agents draws its eleven-dot ribbon from, so
    writing it here is what makes a V2 run visible to somebody who never opened
    this page. `0001` calls that column "LABEL ONLY … it authorises nothing",
    which is exactly why a browser may write it and may not write a gate.

    A refusal PAUSES the run and says why. Advancing needs clearance >= 20
    (0003), so a junior can start a run and cannot move it — and a run that
    silently kept animating while the database refused every write would be a
    demo of nothing.
  */
  useEffect(() => {
    if (!runId || !current) return;
    let cancelled = false;
    void advance(runId, current.n).then((r) => {
      if (!cancelled && !r.ok) { setError(r.message); setPaused(true); }
    });
    return () => { cancelled = true; };
  }, [runId, current?.n]);

  /*
    ---------------------------------------------------------------------------
    THE STATION THAT CALLS A MODEL HOLDS THE RUN WHILE IT DOES
    ---------------------------------------------------------------------------

    `modelStations()` says which ones: every decision station, so the person
    deciding is reading something rather than pressing a button, plus Execute
    where the line has one. The timer is suspended for the duration — a run that
    walked on while a call was in flight would show the decision gate before the
    material it is about.

    A failure PAUSES rather than skipping. Advancing past a station that was
    supposed to produce something, without it, is how a run ends up with a
    confident summary of work that never happened.
  */
  useEffect(() => {
    if (!runId || !current || !needsModel) return;
    /*
      PAUSED MEANS PAUSED, INCLUDING THE MODEL CALL.

      This gated the TIMER and not the call, so a resumed run — which lands
      paused precisely so it does not spend on arrival — fired Execute the
      instant the page rendered, and kept looping. Measured on a real run:
      $0.0286 to $0.3606 while the header read "Paused".

      A pause that stops the clock and not the spending is worse than no pause,
      because the interface says the opposite of what is happening.
    */
    if (paused) return;
    if (working) return;
    /* Nothing is asked of a model until every attachment is stored. See the
       note on `pending`. */
    if (attaching) return;
    /*
      THE CEILING IS ENFORCED HERE, BEFORE THE CALL.

      `runStation` also refuses a pass beyond the ceiling, but it refuses by
      returning an ERROR — which paused the run and put a red banner over work
      that had completed perfectly well. Reaching the ceiling is a normal
      ending: the passes were spent, they produced something, and the run should
      carry on to Verify and package it.

      So the client stops asking. The server guard stays as a backstop for a
      caller that is not this page, and in normal flow it never fires.
    */
    if (isExecuteStation && pass >= MAX_EXECUTE_ITERATIONS && outputs[current.n] !== undefined) {
      if (!executeDone) { setExecuteDone(true); setCappedOut(true); }
      return;
    }
    /* Every station but Execute runs once. Execute runs again until it is done. */
    if (outputs[current.n] !== undefined && !(isExecuteStation && !executeDone)) return;
    const station = current.n;
    setWorking(true);
    void runStation({
      runId,
      workflowId: workflow!.id,
      station,
      brief: brief.trim(),
      modelId: modelId || null,
      effort: (modelIsClaude && effort ? effort : null),
      prior: Object.entries(outputs)
        .map(([n, text]) => ({ station: Number(n), text }))
        .sort((a, b) => a.station - b.station),
    }).then((r) => {
      setWorking(false);
      if (!r.ok) { setError(r.message); setPaused(true); return; }
      setOutputs((o) => ({ ...o, [station]: r.text }));
      if (r.files?.length) setStoredFiles(r.files);
      if (r.charged) setSpend((s) => s + r.usd);
      /*
        THE REWORK DECISION, MADE WHERE THE EVIDENCE ARRIVES.

        `r.blocking` is a count produced by reading files, not by a model. A
        lap is spent only if there is somewhere for it to go: Execute must have
        passes left, or reopening it would land on the ceiling and come
        straight back with nothing changed.
      */
      /*
        ALWAYS RECORDED, NOT ONLY WHEN A LAP IS SPENT.

        This was set inside the rework branch and at Execute, so the LAST
        Verify — the one that runs after the laps are used up — updated
        nothing, and a run that ended with defects outstanding showed the count
        from an earlier pass. The completion card would then under-report the
        exact thing it exists to report.
      */
      if (r.blocking !== undefined) setDefects(r.blocking);
      if (r.checked !== undefined) setChecked(r.checked);
      if (r.uncheckedKinds) setUncheckedKinds(r.uncheckedKinds);
      if (
        r.blocking && r.blocking > 0 &&
        FUNCTION_IDS[station - 1] === "verify" &&
        laps < lapCeiling &&
        pass < MAX_EXECUTE_ITERATIONS
      ) {
        setLaps((l) => l + 1);
        setReworking(true);
        /* Execute reopens, and station 9's own output is cleared so it runs
           again on what comes back — a stale note beside fixed files would be
           the run reporting yesterday's defects. */
        setExecuteDone(false);
        setOutputs((o) => {
          const next = { ...o };
          delete next[station];
          return next;
        });
        setStep(steps.findIndex((s) => s.n === EXECUTE_STATION));
        return;
      }
      if (r.done !== undefined) {
        setOpenItems(r.openItems ?? []);
        setPass(Math.min((r.iteration ?? 1) + 1, MAX_EXECUTE_ITERATIONS));
        setExecuteDone(r.done);
        /* A stalled loop has raised an ask, so the run belongs to a person now.
           Pausing rather than finishing says that without pretending it failed. */
        if (r.askRaised) { setStalled(true); setPaused(true); }
      }
    });
  }, [runId, current?.n, needsModel, executeDone, pass, paused, attaching]);

  useEffect(() => {
    if (!runId || !done) return;
    void finishRun(runId).then((r) => { if (!r.ok) setError(r.message); });
  }, [runId, done]);

  /*
    ---------------------------------------------------------------------------
    THE REPOSITORY IS PACKED FROM THE BROWSER, AND THAT IS NOT AN OVERSIGHT
    ---------------------------------------------------------------------------

    `docs/` is what each station produced, and those texts were never persisted:
    `run_events.payload` is capped at 8 KB by 0001, so the only copy is the one
    on this page. The files under `output/` ARE in R2 already and are read back
    from there by the action — the bytes in storage are the ones that belong in
    the archive.

    Which means a run packed after a refresh would have output/ and an empty
    docs/. Storing the station text is the fix, and it is a separate piece of
    work; until then this is where the notes live.
  */
  useEffect(() => {
    if (!runId || !done || repo || packing) return;
    setPacking(true);
    /* No station text passed in: `packageRun` reads both the deliverables and
       the notes back from R2, so the archive is the same whoever packs it and
       whenever — including after a resume. */
    void packageRun({
      runId,
      workflowId: workflow?.id ?? "",
      brief: brief.trim(),
    }).then((r) => {
      setPacking(false);
      if (!r.ok) { setError(r.message); return; }
      setRepo({ filename: r.filename, url: r.url, bytes: r.bytes });
    });
  }, [runId, done]);

  /* The bar is the only thing that says "still working" between stations —
     without it a slow step reads as a page that has stopped responding. */
  useEffect(() => {
    const el = barRef.current;
    if (!el) return;
    el.style.transition = "none";
    el.style.width = "0%";
    const id = requestAnimationFrame(() => {
      el.style.transition = `width ${STEP_MS}ms linear`;
      el.style.width = "100%";
    });
    return () => cancelAnimationFrame(id);
  }, [step, paused, halted, done]);

  function choose(id: string) {
    /* Refused before anything is inserted or spent. The action checks it too;
       this is so the reason appears beside the field rather than as a banner
       over a run that has already started. */
    if (nameBad) { setError(t("factoryV2.error.badFolderName")); return; }
    setError(null);
    setSelectedId(id);
    setStep(0);
    setRecorded({});
    setPaused(false);
    setRunId(null);
    setOutputs({});
    setSpend(0);
    setStoredFiles([]);
    setRepo(null);
    setPass(1);
    setCappedOut(false);
    setOpenItems([]);
    setExecuteDone(false);
    setStalled(false);
    setLaps(0);
    setSendBackOpen(false);
    setSendBackReason("");
    setAttached([]);
    setEditing(null);
    setDraft("");
    setAttaching(false);
    setReworking(false);
    setDefects(0);
    setChecked(null);
    setUncheckedKinds([]);

    /*
      The walk begins immediately and the insert races alongside it, rather than
      the page sitting on a spinner. If the insert is refused the run pauses and
      says so — but a person watching a demo should not stare at a dead card
      while a round trip completes.
    */
    startTransition(async () => {
      const r = await startRun({
        workflowId: id, projectId, brief, modelId: modelId || null,
        wantsClaudeMd: claudeMdRequested,
        outputName: trimmedName,
      });
      if (!r.ok) { setError(r.message); setPaused(true); return; }
      setRunId(r.runId);

      /*
        ONE AT A TIME, and the walk is held throughout.

        Sequential rather than parallel: each upload is a 4 MB PUT plus an
        extraction, and firing ten at once on a laptop is how this machine has
        been brought down before. Slower is fine — nothing can proceed until
        they are all in anyway.

        A failed attachment does NOT stop the run. The brief is still a brief;
        losing one file is reported and the rest continue, because discarding a
        started run over an upload would be the larger loss.
      */
      if (pending.length > 0) {
        setAttaching(true);
        for (const file of pending) {
          const form = new FormData();
          form.set("file", file);
          const res = await attachToRun(r.runId, form);
          setAttached((a) => [...a, {
            name: file.name,
            note: res.ok ? null : res.message,
          }]);
        }
        setPending([]);
        setAttaching(false);
      }
    });
  }

  function reset() {
    /* On a resumed run this would restart a row that already has spend and
       artifacts against it, and re-run stations that are already paid for. */
    if (resume) return;
    setStep(0);
    setRecorded({});
    setPaused(false);
    setOutputs({});
    setSpend(0);
    setStoredFiles([]);
    setRepo(null);
    setPass(1);
    setCappedOut(false);
    setOpenItems([]);
    setExecuteDone(false);
    setStalled(false);
    setLaps(0);
    setReworking(false);
    setDefects(0);
  }

  // ---------------------------------------------------------------- chooser
  if (!workflow) {
    return (
      <div className="space-y-8">
        <section>
          <h2 className="text-sm font-bold mb-1">{t("factoryV2.functionsHeading")}</h2>
          <div className="k-card k-scroll-x mt-2">
            <table className="w-full text-sm min-w-[34rem]">
              <tbody>
                {FUNCTION_IDS.map((id) => (
                  <tr key={id} style={{ borderTop: "1px solid var(--line)" }}>
                    <td className="px-4 py-2 k-mono text-xs w-10" style={{ color: "var(--verify)" }}>
                      {functionNumber(id)}
                    </td>
                    <td className="px-4 py-2 font-semibold text-xs whitespace-nowrap">
                      {t(functionLabelKey(id))}
                    </td>
                    <td className="px-4 py-2 k-muted text-xs">{t(functionDescKey(id))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <h2 className="text-sm font-bold mb-1">{t("factoryV2.briefLabel")}</h2>
          <p className="k-muted text-sm mb-2 leading-relaxed max-w-3xl">{t("factoryV2.briefHint")}</p>
          <textarea
            className="k-select w-full px-3 py-2.5 text-sm max-w-3xl"
            rows={2}
            value={brief}
            placeholder={t("factoryV2.briefPlaceholder")}
            onChange={(e) => setBrief(e.target.value)}
          />

          {/*
            ATTACHMENTS. Held here until the run exists, then uploaded — see
            the note on `pending`. They are context for THIS run and nothing
            else: never chunked, never embedded, never quotable as evidence.
          */}
          <div className="max-w-3xl mt-2">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="file"
                multiple
                className="hidden"
                onChange={(e) => {
                  const chosen = Array.from(e.target.files ?? []);
                  setPending((p) => [...p, ...chosen]);
                  /* Cleared so choosing the SAME file twice still fires a
                     change event — otherwise re-adding a file a person just
                     removed does nothing and looks broken. */
                  e.target.value = "";
                }}
              />
              <span className="k-btn-ghost text-xs px-3 py-1.5">{t("factoryV2.attachAdd")}</span>
            </label>
            <p className="k-muted text-[11px] mt-1 leading-relaxed">{t("factoryV2.attachHint")}</p>

            {pending.length > 0 && (
              <ul className="mt-2 space-y-1">
                {pending.map((f, i) => (
                  <li key={`${f.name}-${i}`} className="flex items-center gap-2 flex-wrap text-xs">
                    <span className="k-mono break-all">{f.name}</span>
                    <span className="k-muted k-tabular">
                      {t("factoryV2.attachSize", { kb: (f.size / 1024).toFixed(0) })}
                    </span>
                    <button
                      type="button"
                      className="k-btn-ghost text-[11px] px-2 py-0.5"
                      onClick={() => setPending((p) => p.filter((_, j) => j !== i))}
                    >
                      {t("factoryV2.attachRemove")}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="grid gap-4 sm:grid-cols-2 max-w-3xl">
          <label className="flex flex-col gap-1">
            <span className="text-sm font-bold">{t("factoryV2.projectLabel")}</span>
            <select
              className="k-select px-3 py-2 text-sm"
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              disabled={projects.length === 0}
            >
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <span className="k-muted text-[11px] leading-relaxed">
              {projects.length === 0 ? t("factoryV2.noProjects") : t("factoryV2.projectHint")}
            </span>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-sm font-bold">{t("factoryV2.outputNameLabel")}</span>
            <input
              type="text"
              className="k-select px-3 py-2 text-sm"
              value={outputName}
              placeholder={t("factoryV2.outputNamePlaceholder")}
              aria-invalid={nameBad || undefined}
              onChange={(e) => setOutputName(e.target.value)}
            />
            <span
              className="text-[11px] leading-relaxed"
              style={nameBad ? { color: "var(--crit)" } : undefined}
            >
              <span className={nameBad ? undefined : "k-muted"}>
                {t(nameBad ? "factoryV2.error.badFolderName" : "factoryV2.outputNameHint")}
              </span>
            </span>
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-sm font-bold">{t("factoryV2.modelLabel")}</span>
            <select
              className="k-select px-3 py-2 text-sm"
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
            <span className="k-muted text-[11px] leading-relaxed">{t("factoryV2.modelHint")}</span>

            <label
              className="flex items-start gap-2 mt-1.5"
              style={{ opacity: modelIsClaude ? 1 : 0.45, cursor: modelIsClaude ? "pointer" : "not-allowed" }}
            >
              <input
                type="checkbox"
                className="mt-0.5"
                checked={wantsClaudeMd}
                disabled={!modelIsClaude}
                onChange={(e) => setWantsClaudeMd(e.target.checked)}
              />
              <span className="text-xs leading-relaxed">
                {t("factoryV2.claudeMd")}
                <span className="k-muted block mt-0.5">
                  {t(modelIsClaude ? "factoryV2.claudeMdHint" : "factoryV2.claudeMdOnlyClaude")}
                </span>
              </span>
            </label>

            {/*
              GREYED, NOT HIDDEN — same reason as the CLAUDE.md checkbox above:
              a control that disappears when the model changes reads as a
              glitch. Kept whatever was picked; ignored while a non-Claude
              model is selected, same "computed once, at the call site" shape
              `runStation` above already applies.
            */}
            <label
              className="flex flex-col gap-1 mt-1.5"
              style={{ opacity: modelIsClaude ? 1 : 0.45, cursor: modelIsClaude ? "pointer" : "not-allowed" }}
            >
              <span className="text-xs font-bold">{t("factoryV2.effortLabel")}</span>
              <select
                className="k-select px-3 py-2 text-sm"
                value={effort}
                disabled={!modelIsClaude}
                onChange={(e) => setEffort(e.target.value as "" | "high" | "max")}
              >
                <option value="">{t("factoryV2.effort.standard")}</option>
                <option value="high">{t("factoryV2.effort.high")}</option>
                <option value="max">{t("factoryV2.effort.max")}</option>
              </select>
              <span className="k-muted text-[11px] leading-relaxed">
                {t(modelIsClaude ? "factoryV2.effortHint" : "factoryV2.effortOnlyClaude")}
              </span>
            </label>
          </label>
        </section>

        {/*
          The hold is printed, not hidden. `factory_v2` is `not_ready` in the
          catalogue because no station calls a model yet — the picker stores a
          choice and nothing spends it. Hiding that would make the next screen
          look like generation that failed.
        */}
        {modelHoldReason && (
          <p className="text-xs px-3 py-2 rounded leading-relaxed"
             style={{ background: "var(--stale-bg)", color: "var(--stale)" }}>
            {t("factoryV2.modelHeld", { reason: modelHoldReason })}
          </p>
        )}

        <section>
          <h2 className="text-sm font-bold mb-1">{t("factoryV2.chooseHeading")}</h2>
          <p className="k-muted text-sm mb-3 max-w-2xl">{t("factoryV2.chooseLede")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {WORKFLOW_TYPES.map((w) => (
              <button
                key={w.id}
                type="button"
                onClick={() => choose(w.id)}
                className="k-card k-card-pick p-4 text-left"
                style={{ borderLeft: `3px solid var(--${isKnownRow(w.id) ? "verify" : "stale"})` }}
              >
                <div className="flex items-baseline gap-2 flex-wrap mb-1">
                  <span className="font-bold text-sm">{t(workflowLabelKey(w.id))}</span>
                  {/*
                    DERIVED, not declared. `inFactory` was a hard-coded boolean
                    that went stale for four lines when 0055 widened the CHECK,
                    and four cards told people a line could not be run for months
                    after the database had accepted it. `isKnownRow` asks
                    WORKFLOW_ROWS — the copy of the CHECK — at render.
                  */}
                  <span className={`k-chip ${isKnownRow(w.id) ? "k-chip-verify" : "k-chip-quiet"}`}>
                    {t(isKnownRow(w.id) ? "factoryV2.inFactory" : "factoryV2.notInFactory")}
                  </span>
                </div>
                <p className="k-muted text-xs leading-relaxed mb-2.5">{t(workflowDescKey(w.id))}</p>
                <Ribbon uses={w.uses} />
                <div className="flex gap-2 flex-wrap mt-2.5">
                  <span className="k-chip">{t("factoryV2.usesCount", { n: w.uses.length })}</span>
                  {/*
                    STOPS, NOT DECISIONS — and they are not the same number.

                    This chip counted `w.decisions.length` and called it "human
                    decision point(s)". True to 0060's vocabulary, and it is not
                    what a person reads it as: they read "how many times will
                    this pull me back". Requirement Discovery and Customer
                    Support each put TWO decisions on `decide` (station 6), so
                    both cards promised three interruptions and deliver two.

                    Measured 2026-08-19 by chain-walk-checks, and visible on this
                    page before it was. Where the two differ the chip says both,
                    because the decision count is still the number 0060 carries
                    and dropping it would trade one wrong impression for another.
                  */}
                  <span className="k-chip k-chip-crit">
                    {(() => {
                      const stops = stopsFor({
                        stations: modelStations(w),
                        decisions: w.decisions.map((d) => ({ station: functionNumber(d.at), id: d.id })),
                      }).length;
                      return stops === w.decisions.length
                        ? t("factoryV2.stopCount", { n: stops })
                        : t("factoryV2.stopCountSplit", { n: stops, d: w.decisions.length });
                    })()}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  // ---------------------------------------------------------------- the run
  return (
    <div className="space-y-5">
      {error && (
        <p className="text-sm px-3 py-2.5 rounded leading-relaxed" role="alert"
           style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}>
          {error}
        </p>
      )}

      <div className="flex items-center gap-2 flex-wrap">
        <button type="button" className="k-btn-ghost text-xs px-3 py-1.5" onClick={() => setSelectedId(null)}>
          {t("factoryV2.back")}
        </button>
        <button type="button" className="k-btn-ghost text-xs px-3 py-1.5" onClick={reset}>
          {t("factoryV2.restart")}
        </button>
        {!done && (
          <button
            type="button"
            className="k-btn-ghost text-xs px-3 py-1.5"
            disabled={halted}
            onClick={() => setPaused((p) => !p)}
          >
            {t(paused ? "factoryV2.resume" : "factoryV2.pause")}
          </button>
        )}
        {spend > 0 && (
          <span className="k-chip">{t("factoryV2.spend", { usd: spend.toFixed(4) })}</span>
        )}
        <span className={`k-chip ${halted ? "k-chip-crit" : paused ? "k-chip-quiet" : "k-chip-verify"}`}>
          {t(halted ? "factoryV2.waiting" : paused ? "factoryV2.paused" : done ? "factoryV2.complete" : "factoryV2.running")}
        </span>
        {!isKnownRow(workflow.id) && (
          <span className="k-chip k-chip-quiet">{t("factoryV2.notInFactory")}</span>
        )}
      </div>

      <section className="k-card p-4">
        {/* labelOrRaw, not t(). `dictionary.ts` is server-only, so the same
            one-liner is restated here exactly as ConversationClient.tsx does:
            a workflow with no dictionary entry must print its raw id, not the
            literal `factoryV2.workflow.<id>.name`, as this page's headline. */}
        <h2 className="text-lg font-bold">
          {labelOrRaw(workflowLabelKey(workflow.id), workflow.id)}
        </h2>
        <p className="k-muted text-sm mt-1 leading-relaxed max-w-2xl">{t(workflowDescKey(workflow.id))}</p>
        {brief.trim() && (
          <div className="mt-3 p-3 rounded" style={{ background: "var(--paper)", border: "1px solid var(--line)" }}>
            <div className="k-mono text-[10px] tracking-wider uppercase k-muted mb-1">
              {t("factoryV2.briefHeading")}
            </div>
            <p className="text-sm leading-relaxed whitespace-pre-line">{brief.trim()}</p>
          </div>
        )}
        <div className="mt-3">
          <Ribbon uses={workflow.uses} at={done ? steps.length : step} large />
        </div>
        <p className="k-muted text-xs mt-2.5 leading-relaxed">
          {t("factoryV2.autoNote", { n: workflow.decisions.length, total: workflow.uses.length })}
        </p>
        {(attaching || attached.length > 0) && (
          <div className="mt-3 p-3 rounded" style={{ background: "var(--paper)", border: "1px solid var(--line)" }}>
            <div className="k-mono text-[10px] tracking-wider uppercase k-muted mb-1">
              {t("factoryV2.attachHeading")}
            </div>
            {attaching && (
              <>
                <div className="k-working h-1 rounded" role="progressbar" aria-busy="true" />
                <p className="k-muted text-[11px] mt-1.5">{t("factoryV2.attachWorking")}</p>
              </>
            )}
            <ul className="text-xs space-y-0.5 mt-1">
              {attached.map((a, i) => (
                <li key={i} className="break-all">
                  <span className="k-mono">{a.name}</span>
                  {a.note && (
                    <span className="ml-2" style={{ color: "var(--crit)" }}>{a.note}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {runId && (
          <div className="mt-3 p-3 rounded" style={{ background: "var(--verify-bg, var(--paper))", border: "1px solid var(--verify)" }}>
            <div className="text-xs font-bold" style={{ color: "var(--verify)" }}>{t("factoryV2.runLive")}</div>
            <p className="k-muted text-[11px] mt-1 leading-relaxed">{t("factoryV2.runLiveNote")}</p>
            {/* Link, not a bare anchor: this is an internal route, and a raw
                <a> throws away the client router — a full document reload while
                a run is live, on the one component driving it. */}
            <Link href="/agents" className="k-btn-ghost text-[11px] px-2.5 py-1 mt-2 inline-block">
              {t("factoryV2.viewAgents")}
            </Link>
          </div>
        )}
        {!isKnownRow(workflow.id) && (
          <p className="text-xs mt-3 px-3 py-2 rounded leading-relaxed"
             style={{ background: "var(--stale-bg)", color: "var(--stale)" }}>
            {t("factoryV2.notInFactoryNote")}
          </p>
        )}
      </section>

      {current ? (
        <section className="k-card p-5" style={{ borderLeft: "3px solid var(--verify)" }}>
          <div className="k-mono text-[11px] tracking-wider uppercase" style={{ color: "var(--verify)" }}>
            {t("factoryV2.stepOf", { i: step + 1, n: steps.length })}
          </div>
          <h3 className="text-xl font-bold mt-1">
            <span className="k-mono text-sm mr-2" style={{ color: "var(--muted)" }}>
              {current.n}
            </span>
            {t(functionLabelKey(current.fn))}
          </h3>
          <p className="k-muted text-sm mt-1.5 leading-relaxed">{t(functionDescKey(current.fn))}</p>

          {/*
            Guidance, never output. The page states it executes nothing, so a
            step that read like a produced answer would contradict the banner
            three inches above it — and that is the exact confusion a demo
            audience carries away.
          */}
          <div className="mt-3.5 p-3 rounded" style={{ background: "var(--paper)", border: "1px solid var(--line)" }}>
            <div className="k-mono text-[10px] tracking-wider uppercase k-muted mb-1">
              {t("factoryV2.askHeading")}
            </div>
            <p className="text-sm leading-relaxed">{t(functionAskKey(current.fn))}</p>
          </div>

          {needsModel && (
            <div className="mt-3.5">
              <div className="k-mono text-[10px] tracking-wider uppercase k-muted mb-1">
                {/*
                  `working`, not "there is no output yet". A station that FAILED
                  has no output either, and this read "Working…" over a paused
                  run with a red error banner above it — measured on a run where
                  the model returned unparseable JSON. Two contradictory claims
                  on one screen, and the wrong one is the reassuring one.
                */}
                {working
                  ? t("factoryV2.stationWorking")
                  : outputs[current.n] === undefined
                    ? t("factoryV2.stationQueued")
                    : t("factoryV2.stationOutput")}
              </div>
              {isExecuteStation && (
                <div className="flex items-center gap-2 flex-wrap mb-1.5">
                  <span className="k-chip">{t("factoryV2.iteration", { n: pass, max: 5 })}</span>
                  {executeDone && !stalled && !cappedOut && (
                    <span className="k-chip k-chip-verify">{t("factoryV2.loopDone")}</span>
                  )}
                  {cappedOut && (
                    <span className="k-chip k-chip-quiet">{t("factoryV2.loopCeiling", { n: MAX_EXECUTE_ITERATIONS })}</span>
                  )}
                  {reworking && (
                    <span className="k-chip k-chip-crit">
                      {t("factoryV2.reworkLap", { n: laps, max: lapCeiling })}
                    </span>
                  )}
                </div>
              )}
              {isExecuteStation && openItems.length > 0 && (
                <div className="mb-2 p-2.5 rounded" style={{ background: "var(--stale-bg)" }}>
                  <div className="k-mono text-[10px] tracking-wider uppercase mb-1" style={{ color: "var(--stale)" }}>
                    {t("factoryV2.openItems")}
                  </div>
                  <ul className="text-xs space-y-0.5" style={{ color: "var(--stale)" }}>
                    {openItems.map((o, i) => <li key={i}>· {o}</li>)}
                  </ul>
                </div>
              )}
              {reworking && (
                <p className="text-xs mb-2 px-3 py-2 rounded leading-relaxed"
                   style={{ background: "var(--crit-bg)", color: "var(--crit)" }}>
                  {t("factoryV2.reworkNote", { n: defects })}
                </p>
              )}
              {cappedOut && (
                <p className="text-xs mb-2 px-3 py-2 rounded leading-relaxed"
                   style={{ background: "var(--stale-bg)", color: "var(--stale)" }}>
                  {t("factoryV2.loopCeilingNote", { n: MAX_EXECUTE_ITERATIONS })}
                </p>
              )}
              {stalled && (
                <p className="text-xs mb-2 px-3 py-2 rounded leading-relaxed"
                   style={{ background: "var(--crit-bg)", color: "var(--crit)" }}>
                  {t("factoryV2.loopStalled")}
                </p>
              )}
              {/*
                THE BAR IS KEYED ON `working`, NOT ON THE ABSENCE OF OUTPUT.

                It used to render only when there was nothing to show, which is
                wrong for the one station that runs more than once: on pass 2
                the previous pass's text is already there, so the branch showing
                output won that condition and a 90-second call ran with no
                indication at all. Worse on a resumed run, where output is
                present from the very first render.

                So it is shown whenever a call is in flight, ABOVE whatever the
                last pass produced — which stays visible, because reading it is
                what a person does while waiting.
              */}
              {working && (
                <div className="mb-2.5">
                  <div className="k-working h-1 rounded" role="progressbar" aria-busy="true" />
                  <p className="k-muted text-[11px] mt-1.5 k-tabular">
                    {t("factoryV2.working", { seconds: elapsed })}
                  </p>
                </div>
              )}
              {/*
                OFFERED WHERE A CORRECTION CAN DO SOMETHING: a station that has
                produced something, that is not the last one, and that is not
                Execute — Execute has its own loop and its output is a file set,
                not prose a person edits in a textarea.
              */}
              {outputs[current.n] !== undefined && !isExecuteStation && step < steps.length - 1 && (
                editing === current.n ? (
                  <div className="mb-2.5 space-y-2">
                    <textarea
                      className="k-select w-full px-3 py-2 text-[12.5px] k-mono"
                      rows={12}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                    />
                    <p className="k-muted text-[11px] leading-relaxed">
                      {t("factoryV2.correctHint", {
                        back: t(functionLabelKey(steps[step - 1]?.fn ?? current.fn)),
                      })}
                    </p>
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        className="k-btn text-xs px-3 py-1.5"
                        disabled={!draft.trim() || saving}
                        onClick={() => {
                          if (!runId || !current) return;
                          const station = current.n;
                          const text = draft.trim();
                          setSaving(true);
                          void correctStation(runId, station, text).then((r) => {
                            setSaving(false);
                            if (!r.ok) { setError(r.message); return; }
                            setEditing(null);
                            /*
                              The correction is kept and everything AFTER it is
                              dropped, so the walk rebuilds from it. Clearing
                              this station too would re-run the model and throw
                              the person's words away.
                            */
                            setOutputs((o) => {
                              const next = { ...o, [station]: text };
                              for (const s of steps) if (s.n > station) delete next[s.n];
                              return next;
                            });
                            setRecorded((rec) => {
                              const next = { ...rec };
                              for (const s of steps) {
                                if (s.n <= station) continue;
                                for (const d of s.decisions) delete next[d];
                              }
                              return next;
                            });
                            setExecuteDone(false);
                            setDefects(0);
                            setChecked(null);
                            /* Back one station, so the corrected one is walked
                               through on the way forward rather than skipped. */
                            setStep(Math.max(0, step - 1));
                          });
                        }}
                      >
                        {t(saving ? "factoryV2.starting" : "factoryV2.correctSave")}
                      </button>
                      <button
                        type="button"
                        className="k-btn-ghost text-xs px-3 py-1.5"
                        onClick={() => { setEditing(null); setDraft(""); }}
                      >
                        {t("factoryV2.cancel")}
                      </button>
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    className="k-btn-ghost text-xs px-3 py-1.5 mb-2"
                    onClick={() => { setEditing(current.n); setDraft(outputs[current.n] ?? ""); }}
                  >
                    {t("factoryV2.correct")}
                  </button>
                )
              )}

              {outputs[current.n] !== undefined ? (
                <>
                  <pre
                    className="text-[12.5px] leading-relaxed whitespace-pre-wrap p-3 rounded overflow-x-auto"
                    style={{ background: "var(--paper)", border: "1px solid var(--line)", maxHeight: "26rem" }}
                  >{outputs[current.n]}</pre>
                  <p className="k-muted text-[11px] mt-1.5 leading-relaxed">{t("factoryV2.draftNote")}</p>
                </>
              ) : (
                /* Nothing produced yet and no call in flight — the station is
                   queued behind something. The bar above covers the working
                   case, so this is only the gap before it starts. */
                !working && <div className="h-1 rounded" style={{ background: "var(--line)" }} />
              )}
            </div>
          )}

          {current.decisions.length > 0 && (
            <div className="mt-4 p-3.5 rounded" style={{ background: "var(--crit-bg)", borderLeft: "2px solid var(--crit)" }}>
              <h4 className="text-sm font-bold" style={{ color: "var(--crit)" }}>
                {t("factoryV2.gateHeading")}
              </h4>
              <p className="text-xs mt-1 mb-2.5 leading-relaxed" style={{ color: "var(--crit)" }}>
                {t("factoryV2.gateLede")}
              </p>
              <ul className="space-y-1.5">
                {current.decisions.map((d) => (
                  <li key={d} className="flex items-center gap-2.5 flex-wrap">
                    <button
                      type="button"
                      className={recorded[d] ? "k-chip k-chip-verify" : "k-btn text-xs px-3 py-1.5"}
                      disabled={recorded[d]}
                      onClick={() => {
                        setRecorded((r) => ({ ...r, [d]: true }));
                        if (!runId) return;
                        void recordDecision(runId, d, current.n).then((res) => {
                          if (!res.ok) { setError(res.message); setPaused(true); }
                        });
                      }}
                    >
                      {recorded[d] ? t("factoryV2.complete") : t("factoryV2.decide")}
                    </button>
                    <span className="text-sm">{t(decisionLabelKey(d))}</span>
                  </li>
                ))}
              </ul>
              <p className="k-muted text-[11px] mt-2.5 leading-relaxed">{t("factoryV2.gateProposed")}</p>

              {/*
                ACCEPT, OR SEND IT BACK — and only where there is something to
                send back to. A line with no Execute has produced no artifact,
                so "send it back" would have nowhere to go.
              */}
              {isConfirmStation && hasExecute && (
                <div className="mt-3 pt-3" style={{ borderTop: "1px solid var(--line)" }}>
                  {laps >= lapCeiling ? (
                    <p className="k-muted text-[11px] leading-relaxed">
                      {t("factoryV2.sendBackSpent", { max: lapCeiling })}
                    </p>
                  ) : !sendBackOpen ? (
                    <button
                      type="button"
                      className="k-btn-ghost text-xs px-3 py-1.5"
                      style={{ color: "var(--crit)", borderColor: "var(--crit)" }}
                      onClick={() => setSendBackOpen(true)}
                    >
                      {t("factoryV2.sendBack")}
                    </button>
                  ) : (
                    <div className="space-y-2">
                      <label className="block">
                        <span className="text-xs font-bold">{t("factoryV2.sendBackReason")}</span>
                        <textarea
                          className="k-select w-full px-3 py-2 text-sm mt-1"
                          rows={2}
                          value={sendBackReason}
                          placeholder={t("factoryV2.sendBackPlaceholder")}
                          onChange={(e) => setSendBackReason(e.target.value)}
                        />
                        <span className="k-muted text-[11px] leading-relaxed">
                          {t("factoryV2.sendBackHint")}
                        </span>
                      </label>
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          className="k-btn text-xs px-3 py-1.5"
                          style={{ background: "var(--crit)", borderColor: "var(--crit)", color: "#fff" }}
                          disabled={!sendBackReason.trim() || sendingBack}
                          onClick={() => {
                            if (!runId || !current) return;
                            setSendingBack(true);
                            void sendBack(runId, current.n, sendBackReason.trim()).then((r) => {
                              setSendingBack(false);
                              if (!r.ok) { setError(r.message); return; }
                              /* Same route Verify takes, and the same ceiling.
                                 A human refusal and a checker finding both go
                                 back to Execute through one path, because two
                                 would be two things to keep in step. */
                              setLaps((l) => l + 1);
                              setReworking(true);
                              setExecuteDone(false);
                              setSendBackOpen(false);
                              setSendBackReason("");
                              setOutputs((o) => {
                                const next = { ...o };
                                for (const s of steps) if (s.n >= EXECUTE_STATION) delete next[s.n];
                                return next;
                              });
                              setRecorded((rec) => {
                                /* The decisions at and after Execute are being
                                   re-taken, so they are un-recorded. Leaving
                                   them ticked would walk the run straight past
                                   the gate the person just refused. */
                                const next = { ...rec };
                                for (const s of steps) {
                                  if (s.n < EXECUTE_STATION) continue;
                                  for (const d of s.decisions) delete next[d];
                                }
                                return next;
                              });
                              setStep(steps.findIndex((s) => s.n === EXECUTE_STATION));
                            });
                          }}
                        >
                          {t(sendingBack ? "factoryV2.starting" : "factoryV2.sendBackConfirm")}
                        </button>
                        <button
                          type="button"
                          className="k-btn-ghost text-xs px-3 py-1.5"
                          onClick={() => { setSendBackOpen(false); setSendBackReason(""); }}
                        >
                          {t("factoryV2.cancel")}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/*
            No Continue button. Nothing here is waiting on a click — the run
            advances itself, and the only control a person has is the decision
            above, which is the whole point. A button that merely repeated what
            the timer was about to do would put a human back at every station.
          */}
          {/*
            Two different bars, on purpose. This one fills over a KNOWN interval
            — the pause between stations — so it is a real percentage. The one
            above is indeterminate because a model call has no percentage. A
            single bar doing both jobs would be lying half the time.
          */}
          {!working && (
            <div className="mt-4 h-[3px] rounded overflow-hidden" style={{ background: "var(--line)" }}>
              <div
                ref={barRef}
                style={{ height: "100%", width: "0%", background: halted ? "var(--crit)" : "var(--verify)" }}
              />
            </div>
          )}
        </section>
      ) : (
        <section className="k-card p-5" style={{ borderLeft: "3px solid var(--ok, var(--verify))" }}>
          <h3 className="text-lg font-bold">{t("factoryV2.done")}</h3>
          <p className="k-muted text-sm mt-1.5 leading-relaxed">
            {t("factoryV2.doneLede", { n: steps.length, d: workflow.decisions.length })}
          </p>
          {/*
            THREE STATES, NOT TWO. Defects found · checked and nothing found ·
            not checked at all. The third used to render exactly like the
            second, which is this product's cardinal error committed by the one
            module written to prevent it.
          */}
          {checked === false ? (
            <p className="text-xs mt-3 px-3 py-2 rounded leading-relaxed"
               style={{ background: "var(--stale-bg)", color: "var(--stale)" }}>
              {t("factoryV2.notChecked")}
            </p>
          ) : defects > 0 ? (
            <p className="text-xs mt-3 px-3 py-2 rounded leading-relaxed"
               style={{ background: "var(--crit-bg)", color: "var(--crit)" }}>
              {t("factoryV2.defectsRemain", { n: defects })}
            </p>
          ) : checked === true ? (
            <p className="k-muted text-xs mt-3 px-3 py-2 rounded leading-relaxed"
               style={{ background: "var(--paper)" }}>
              {uncheckedKinds.length
                ? t("factoryV2.checkedPartly", { kinds: uncheckedKinds.join(", ") })
                : t("factoryV2.checkedClean")}
            </p>
          ) : null}
          <div className="mt-3">
            <div className="k-mono text-[11px] tracking-wider uppercase k-muted mb-1.5">
              {t("factoryV2.decisionsMade")}
            </div>
            <ul className="space-y-1">
              {workflow.decisions.map((d) => (
                <li key={d.id} className="text-sm flex items-center gap-2">
                  <span className="k-chip k-chip-verify">{functionNumber(d.at)}</span>
                  {t(decisionLabelKey(d.id))}
                </li>
              ))}
            </ul>
          </div>
          {(packing || repo) && (
            <div className="mt-4 p-3.5 rounded" style={{ background: "var(--paper)", border: "1px solid var(--verify)" }}>
              {repo ? (
                <>
                  <div className="text-sm font-bold" style={{ color: "var(--verify)" }}>
                    {t("factoryV2.repoReady", { kb: (repo.bytes / 1024).toFixed(1) })}
                  </div>
                  <p className="k-muted text-[11px] mt-1 leading-relaxed">{t("factoryV2.repoNote")}</p>
                  {storedFiles.length > 0 && (
                    <p className="k-muted text-[11px] mt-1">
                      {t("factoryV2.filesStored", { n: storedFiles.length })}
                    </p>
                  )}
                  <a href={repo.url} className="k-btn px-3.5 py-2 text-sm mt-2.5 inline-block">
                    {t("factoryV2.downloadRepo")}
                  </a>
                </>
              ) : (
                <>
                  <div className="text-sm">{t("factoryV2.packaging")}</div>
                  <div className="k-working h-1 rounded mt-2" role="progressbar" aria-busy="true" />
                  <p className="k-muted text-[11px] mt-1.5 k-tabular">
                    {t("factoryV2.working", { seconds: elapsed })}
                  </p>
                </>
              )}
            </div>
          )}

          {/*
            THE TERMINAL. It appears once a build has been queued, and says
            `queued` until a machine that is not Karant picks it up — which may
            be never, if nobody runs a daemon. That is the honest state and the
            panel prints it rather than spinning.
          */}
          {runId && (
            <div className="mt-4">
              <BuildPanel runId={runId} live />
            </div>
          )}

          <button type="button" className="k-btn-ghost px-4 py-2 text-sm mt-4" onClick={reset}>
            {t("factoryV2.restart")}
          </button>
        </section>
      )}
    </div>
  );
}
