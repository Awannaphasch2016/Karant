/**
 * The workflow conversation — one run's persisted rows, rebuilt as turns.
 *
 * -----------------------------------------------------------------------------
 * NOTHING HERE IS REMEMBERED. IT IS RE-DERIVED ON EVERY LOAD
 * -----------------------------------------------------------------------------
 *
 * `solver-live`'s transcript lived in the browser tab that drove the run: close
 * it and the conversation was gone, while the run itself stayed `running` in
 * the database. This module is the inverse. It takes what was PERSISTED —
 * the `runs` row, its `run_events`, its `asks`, its `run_gates` and its
 * `workflow_artifacts` — and produces the turns a person reads. Open the same
 * run in a fresh tab a week later and the thread is where it was, because it
 * was never in the browser.
 *
 * PURE. No PostgREST, no R2, no `@/` import: it is exercised by
 * `scripts/thread-checks.mts` under plain Node, which is also why the one
 * import is a relative `.ts` path. The page resolves download URLs and fetches
 * the station notes out of R2; this file only ever reads the arguments.
 *
 * -----------------------------------------------------------------------------
 * TWO MACHINES, ONE ROUTE — AND v1 OF THIS BUILDS THE SOFTWARE ONE
 * -----------------------------------------------------------------------------
 *
 * A run with at least one `run_gates` row belongs to the DOCUMENTS machine (the
 * Factory: eight gates, opened by a person, FACTORY.md §5). Everything else is
 * the SOFTWARE machine (Factory V2: eleven stations, `run_events`, §17). For a
 * documents run `buildThread` returns only the brief and a terminal status,
 * and `threadMeta().machine === "documents"` tells the page to render a short
 * card linking to the existing `/factory/[orgSlug]/[runId]` page, which
 * already knows how to draw eight gates. Rendering those gates as turns here
 * is the documented next step (plan.html, "The workflow conversation"), not
 * something this version pretends to do.
 *
 * -----------------------------------------------------------------------------
 * THE STATIONS COME FROM THE LINE, NOT FROM WHAT WAS STORED
 * -----------------------------------------------------------------------------
 *
 * RunTranscript's rule, kept: a station the line USES appears even when it
 * stored nothing, saying so. Iterating over the notes instead would draw a
 * tidy five-station walk out of a run that died at station six. For a run
 * that is over, every station in `uses` appears; for a live run, every station
 * up to and including `current_function` — the ones ahead are not history yet
 * and the header's "station N of M" is where they are counted.
 *
 * -----------------------------------------------------------------------------
 * THE VOCABULARY IS "YOU DECIDED", NEVER "GATE OPENED"
 * -----------------------------------------------------------------------------
 *
 * `recordDecision` writes a `gate.opened` event because that is the type the
 * live CHECK accepts — but nothing on the software machine opens a gate
 * (FACTORY.md §17; `run_gates` is untouched). So the event becomes a
 * `decision` turn and the word "gate" does not appear in any label key this
 * module hands out. A `gate.reopened` event is a PERSON sending the run
 * backwards — a correction or a send-back — and is a `user` turn for the same
 * reason: anybody counting approvals must not find it among them.
 */
import { WORKFLOW_TYPES, FUNCTION_IDS, functionNumber, STATION_NOTE_PREFIX, ARCHIVE_STAGE } from "../factory/v2-model.ts";

// ---------------------------------------------------------------- input rows

export type ThreadRun = {
  id: string;
  /**
   * Which machine produced this run — `runs.engine`, added by 0069 precisely
   * so nothing has to infer it. NOT NULL with a two-value CHECK, so an unknown
   * string here is a schema change, not a case to handle politely.
   */
  engine: string;
  workflow_row: string | null;
  prompt: string;
  status: string;
  current_function: number | null;
  output_name: string | null;
  created_at: string;
  ended_at: string | null;
  spend_usd: number;
  open_items: unknown;
  pending_ask_id: string | null;
};

export type ThreadEvent = {
  id: number;
  type: string;
  ts: string;
  function_id: number | null;
  payload: unknown;
};

export type ThreadAsk = {
  id: string;
  headline: string;
  reason: string;
  decision_point: string | null;
  options: unknown;
  recommended_option_id: string | null;
  state: string;
  answer: unknown;
  answered_at: string | null;
  created_at: string;
};

export type ThreadGate = { stage: number; opened_at: string };

export type ThreadArtifact = {
  id: string;
  filename: string;
  byte_size: number;
  stage: number;
  media_type: string;
  created_at: string;
};

export type ThreadRows = {
  run: ThreadRun;
  /** Ordered by `ts` ascending. The builder re-sorts defensively. */
  events: ThreadEvent[];
  asks: ThreadAsk[];
  gates: ThreadGate[];
  artifacts: ThreadArtifact[];
  /**
   * Station notes read back from R2 by the page, keyed by station number.
   * Absent when the page did not fetch them; a station then renders as
   * "stored nothing", which is what is actually known here.
   */
  notes?: Record<number, string>;
};

// --------------------------------------------------------------------- turns

export type AskOption = { id: string; title: string; detail: string | null; cost: string | null; risk: string | null };

export type Turn =
  | {
      kind: "user";
      at: string;
      /** brief — the prompt · correction — a station rewritten in the person's words ·
          send_back — a refusal with a reason · answer — an ask answered */
      source: "brief" | "correction" | "send_back" | "answer";
      text: string | null;
      station: number | null;
      askId: string | null;
    }
  | {
      kind: "station";
      at: string;
      station: number;
      fn: string;
      /** The first sentence of the note, for the collapsed row. Null when no note. */
      summary: string | null;
      text: string | null;
      /** How many `segment.done` events named this station — Execute runs in passes. */
      passes: number;
      /** True when the station's note was replaced by a person (`correctStation`). */
      corrected: boolean;
    }
  | {
      kind: "decision";
      at: string;
      station: number | null;
      /** The bare id, e.g. `design_tradeoffs` — `decisionLabelKey()` takes this form. */
      decisionId: string;
      /** The qualified `<line>.<decision>` form, as `asks.decision_point` (0060) spells it. */
      decisionPoint: string;
    }
  | {
      kind: "problem";
      at: string;
      askId: string;
      headline: string;
      reason: string;
      decisionPoint: string | null;
      options: AskOption[];
      recommendedOptionId: string | null;
      state: string;
    }
  | {
      kind: "result";
      at: string;
      artifactId: string;
      filename: string;
      bytes: number;
      mediaType: string;
      stage: number;
      /** The handed-over folder — `workflow_artifacts.stage === 7`. */
      archive: boolean;
    }
  | {
      kind: "status";
      at: string;
      /** `run.ended` · `run.failed` · `budget.warning`, or the run's terminal status
          when no event recorded the ending. */
      type: "run.ended" | "run.failed" | "budget.warning" | "abandoned";
      detail: string | null;
      crit: boolean;
    };

export type Machine = "documents" | "software";

export type ThreadMeta = {
  machine: Machine;
  workflowRow: string;
  /** Station numbers the line walks, in order. Empty for an unknown line. */
  uses: number[];
  /** The station the run is at. Null when the line is unknown or the column is null. */
  station: number | null;
  /** 1-based position of `station` within `uses`, for "station N of M". */
  stationIndex: number | null;
  total: number;
  /** The decision the current station expects and nobody has recorded. */
  pendingDecision: { id: string; decisionPoint: string } | null;
  /** Bare decision ids recorded on this run, in event order. */
  recordedDecisionIds: string[];
  /** `runs.status` in {done, failed, abandoned}. */
  terminal: boolean;
  live: boolean;
  openItems: string[];
};

/** `runs.status` CHECK in 0001. The three that mean the run is over. */
const TERMINAL = new Set(["done", "failed", "abandoned"]);
const LIVE = new Set(["queued", "running", "blocked_ask"]);

const asRecord = (x: unknown): Record<string, unknown> =>
  x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {};

const str = (x: unknown): string | null => (typeof x === "string" ? x : null);

/** The first sentence, or the first line, or the first 160 characters. */
export function firstSentence(text: string): string {
  const line = text.split(/\r?\n/).map((l) => l.trim()).find((l) => l.length > 0 && !l.startsWith("#")) ?? "";
  const m = line.match(/^(.{1,160}?[.!?])(\s|$)/);
  const out = m ? m[1] : line.slice(0, 160);
  return out.length < line.length && !m ? `${out}…` : out;
}

function parseOptions(raw: unknown): AskOption[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((o, i) => {
    const r = asRecord(o);
    return {
      id: str(r.id) ?? String(i + 1),
      title: str(r.title) ?? str(r.label) ?? str(r.id) ?? String(i + 1),
      detail: str(r.detail),
      cost: str(r.cost),
      risk: str(r.risk),
    };
  });
}

function parseOpenItems(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((o) => str(asRecord(o).text)).filter((x): x is string => x !== null);
}

/** `<line>.<decision>` as 0060 spells it; the live event carries the bare id. */
function qualify(workflowRow: string, decisionPoint: string): { id: string; point: string } {
  const prefix = `${workflowRow}.`;
  const id = decisionPoint.startsWith(prefix) ? decisionPoint.slice(prefix.length) : decisionPoint;
  return { id, point: `${workflowRow}.${id}` };
}

export function threadMeta(rows: ThreadRows): ThreadMeta {
  const { run } = rows;
  /*
    READ THE FACT, DO NOT INFER IT. Until 2026-08-30 this line asked whether
    the run had any `run_gates` rows. Migration 0069 had already replaced that
    inference with `runs.engine`, calling the old way "correct and it is
    unusable" for two stated reasons: it needs a side table, and it is
    AMBIGUOUS AT THE START, because a Factory run that has not opened gate 1
    has no gate rows and therefore reads as V2 — "the exact moment somebody is
    watching". Five surfaces adopted the column on day one; this module did
    not, and carried the stale inference for ten days.

    'factory' is now history-only: the eight-gate machine was deleted in
    change/cut-v1-factory, so no new run can ever carry it. Existing rows
    still can, and still render as the documents machine.
  */
  const machine: Machine = run.engine === "factory" ? "documents" : "software";
  const workflowRow = run.workflow_row ?? "";
  const line = WORKFLOW_TYPES.find((w) => w.id === workflowRow);
  const uses = line?.uses ?? [];
  const terminal = TERMINAL.has(run.status);
  const live = LIVE.has(run.status);

  const recordedDecisionIds: string[] = [];
  for (const e of sortedEvents(rows.events)) {
    if (e.type !== "gate.opened") continue;
    const dp = str(asRecord(e.payload).decision_point);
    if (dp) recordedDecisionIds.push(qualify(workflowRow, dp).id);
  }

  const station = line && run.current_function !== null && uses.includes(run.current_function)
    ? run.current_function
    : null;
  const stationIndex = station === null ? null : uses.indexOf(station) + 1;

  let pendingDecision: ThreadMeta["pendingDecision"] = null;
  if (line && station !== null && live && machine === "software") {
    const d = line.decisions.find((x) => functionNumber(x.at) === station);
    if (d && !recordedDecisionIds.includes(d.id)) {
      pendingDecision = { id: d.id, decisionPoint: `${line.id}.${d.id}` };
    }
  }

  return {
    machine,
    workflowRow,
    uses,
    station,
    stationIndex,
    total: uses.length,
    pendingDecision,
    recordedDecisionIds,
    terminal,
    live,
    openItems: parseOpenItems(run.open_items),
  };
}

function sortedEvents(events: ThreadEvent[]): ThreadEvent[] {
  return [...events].sort((a, b) => a.ts.localeCompare(b.ts) || a.id - b.id);
}

/**
 * The thread. Ordered by time; the brief is always first.
 *
 * Each turn carries its own `at`. Sorting is by that timestamp and, for equal
 * timestamps, by insertion order — which is: brief, then stations in line
 * order, then everything else in event order. A synthesised station (one the
 * run reached but that wrote no event) borrows the `at` of the latest turn
 * before it, so it sits where the walk actually passed through it.
 */
export function buildThread(rows: ThreadRows): Turn[] {
  const { run } = rows;
  const meta = threadMeta(rows);
  const notes = rows.notes ?? {};
  const events = sortedEvents(rows.events);
  const out: Turn[] = [];

  out.push({ kind: "user", at: run.created_at, source: "brief", text: run.prompt, station: null, askId: null });

  if (meta.machine === "documents") {
    pushTerminal(out, rows, events);
    return out;
  }

  // ---- stations, in line order
  const segmentsByStation = new Map<number, ThreadEvent[]>();
  for (const e of events) {
    if (e.type === "segment.done" && e.function_id !== null) {
      const list = segmentsByStation.get(e.function_id) ?? [];
      list.push(e);
      segmentsByStation.set(e.function_id, list);
    }
  }
  const correctedStations = new Set<number>();
  for (const e of events) {
    if (e.type === "gate.reopened" && asRecord(e.payload).corrected === true && e.function_id !== null) {
      correctedStations.add(e.function_id);
    }
  }

  const reachedCount = meta.terminal
    ? meta.uses.length
    : meta.stationIndex ?? 0;

  /* A station that wrote no event borrows the time of the last thing that
     happened at an EARLIER station — so it sits after that station's
     decision, where the walk actually passed through it. */
  const synthesised = new Set<Turn>();
  meta.uses.slice(0, reachedCount).forEach((n) => {
    const segs = segmentsByStation.get(n) ?? [];
    const before = events.filter((e) => e.function_id !== null && e.function_id < n).map((e) => e.ts);
    const cursor = before.reduce((a, b) => (b > a ? b : a), run.created_at);
    const at = segs.length ? segs[segs.length - 1].ts : cursor;
    const text = notes[n] ?? null;
    out.push({
      kind: "station",
      at,
      station: n,
      fn: FUNCTION_IDS[n - 1] ?? String(n),
      summary: text ? firstSentence(text) : null,
      text,
      passes: segs.length,
      corrected: correctedStations.has(n),
    });
    if (!segs.length) synthesised.add(out[out.length - 1]);
  });

  // ---- events: decisions, corrections, send-backs, status
  for (const e of events) {
    const p = asRecord(e.payload);
    if (e.type === "gate.opened") {
      const dp = str(p.decision_point);
      if (!dp) continue;
      const q = qualify(meta.workflowRow, dp);
      out.push({ kind: "decision", at: e.ts, station: e.function_id, decisionId: q.id, decisionPoint: q.point });
    } else if (e.type === "gate.reopened") {
      if (p.corrected === true) {
        out.push({
          kind: "user", at: e.ts, source: "correction",
          text: e.function_id !== null ? notes[e.function_id] ?? null : null,
          station: e.function_id, askId: null,
        });
      } else {
        out.push({ kind: "user", at: e.ts, source: "send_back", text: str(p.reason), station: e.function_id, askId: null });
      }
    } else if (e.type === "budget.warning") {
      out.push({ kind: "status", at: e.ts, type: "budget.warning", detail: str(p.message) ?? str(p.reason), crit: false });
    } else if (e.type === "run.ended") {
      out.push({ kind: "status", at: e.ts, type: "run.ended", detail: str(p.message) ?? null, crit: false });
    } else if (e.type === "run.failed") {
      out.push({ kind: "status", at: e.ts, type: "run.failed", detail: str(p.message) ?? str(p.error), crit: true });
    }
    /* `ask.raised` / `ask.answered` are carried by the `asks` rows themselves,
       which hold the options and the answer; the events would duplicate them. */
  }

  // ---- asks: the problem, and the answer when there is one
  for (const a of rows.asks) {
    out.push({
      kind: "problem",
      at: a.created_at,
      askId: a.id,
      headline: a.headline,
      reason: a.reason,
      decisionPoint: a.decision_point,
      options: parseOptions(a.options),
      recommendedOptionId: a.recommended_option_id,
      state: a.state,
    });
    if (a.state === "answered" && a.answered_at) {
      const ans = a.answer;
      const text = typeof ans === "string" ? ans : str(asRecord(ans).text) ?? str(asRecord(ans).option_id) ?? (ans === null ? null : JSON.stringify(ans));
      out.push({ kind: "user", at: a.answered_at, source: "answer", text, station: null, askId: a.id });
    }
  }

  // ---- artifacts: deliverables and the archive. Station notes are stations.
  for (const f of rows.artifacts) {
    if (f.filename.startsWith(STATION_NOTE_PREFIX)) continue;
    out.push({
      kind: "result",
      at: f.created_at,
      artifactId: f.id,
      filename: f.filename,
      bytes: Number(f.byte_size),
      mediaType: f.media_type,
      stage: f.stage,
      archive: f.stage === ARCHIVE_STAGE,
    });
  }

  pushTerminal(out, rows, events);

  /* Stable: equal `at` keeps insertion order. The brief cannot be displaced —
     nothing on the run predates `created_at`, and it was inserted first. */
  const rank = (x: Turn) => (synthesised.has(x) ? 1 : 0);
  return out
    .map((t, i) => ({ t, i }))
    .sort((a, b) => a.t.at.localeCompare(b.t.at) || rank(a.t) - rank(b.t) || a.i - b.i)
    .map((x) => x.t);
}

/** A terminal status with no event behind it still ends the thread. */
function pushTerminal(out: Turn[], rows: ThreadRows, events: ThreadEvent[]) {
  const { run } = rows;
  if (!TERMINAL.has(run.status)) return;
  const recorded = events.some((e) => e.type === "run.ended" || e.type === "run.failed");
  if (recorded) return;
  const at = run.ended_at ?? events[events.length - 1]?.ts ?? run.created_at;
  if (run.status === "done") out.push({ kind: "status", at, type: "run.ended", detail: null, crit: false });
  else if (run.status === "failed") out.push({ kind: "status", at, type: "run.failed", detail: null, crit: true });
  else out.push({ kind: "status", at, type: "abandoned", detail: null, crit: true });
}
