import { FUNCTION_IDS, functionNumber, stationOfNote, type WorkflowType } from "@/lib/factory/v2-model";
import type { Translate } from "@/lib/i18n/dictionary";

/**
 * ONE RUN'S ELEVEN STATIONS, AS A TABLE — the rows `StationRows` renders.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS IS A MODULE AND NOT SIXTY LINES INSIDE A PAGE
 * -----------------------------------------------------------------------------
 *
 * It was sixty lines inside `factory/[orgSlug]/chains/[chainId]/page.tsx`, and
 * it was the only place a person could see what a station cost, which model
 * answered, and what it wrote. The workflow page — `projects/[id]/workflows/
 * [runId]` — drew the same eleven stations as coloured DOTS and nothing else:
 * it never read `usage_ledger` at all.
 *
 * Copying the sixty lines across would have put four decisions in two places:
 * that Execute bills once per MODEL CALL and its rows must be summed rather
 * than `.find()`-ed (#87 F1/F11), that `corrected: true` distinguishes an edit
 * from a send-back, that a station "ran" only if the line uses it AND it calls
 * a model AND the run reached it, and what the gap between two stations means.
 * Each is the kind of rule that gets fixed in one copy and not the other.
 *
 * So: one builder, two callers. Pure — no client, no fetch — so a check can
 * drive it across every line and every shape of run without a database.
 */

export type StationViewRow = {
  station: number;
  id: string;
  corrected: boolean;
  inLine: boolean;
  callsModel: boolean;
  ran: boolean;
  decisions: string[];
  recorded: string[];
  model: string | null;
  usd: number | null;
  units: number | null;
  gap: string | null;
  noteUrl: string | null;
};

export type UsageRow = { function_id: number | null; model: string | null; usd: number | string | null; units: number | string | null };
export type EventRow = { function_id: number | null; type: string; ts: string; payload?: unknown };
export type NoteRow = { run_id?: string; filename: string; r2_key: string };

export type BuildStationViewsInput = {
  /** The line this run walks, or null when it is not one of the ten. */
  workflow: WorkflowType | null | undefined;
  /** The station numbers on this line that call a model, ascending. */
  modelStations: readonly number[];
  /** How far the run got — `runs.current_function` as a number. */
  reached: number;
  usage: readonly UsageRow[];
  events: readonly EventRow[];
  notes: readonly NoteRow[];
  /** Decision ids already recorded, so a chip can show which were opened. */
  opened: ReadonlySet<string>;
  /** Presigns a note. Injected so this module stays free of R2 and testable. */
  noteUrl: (r2Key: string, filename: string) => string;
  /** Renders the gap between two timestamps in the reader's language. */
  gapLabel: (fromIso: string, toIso: string) => string;
};

export function buildStationViews(input: BuildStationViewsInput): StationViewRow[] {
  const {
    workflow, modelStations, reached, usage, events, notes, opened, noteUrl, gapLabel,
  } = input;

  const usesStation = new Set(workflow?.uses ?? []);
  const modelStation = new Set(modelStations);

  return FUNCTION_IDS.map((fnId, zero) => {
    const st = zero + 1;

    /*
      EVERY ledger row for this station, not the first — #87 F1/F11. Execute
      bills once per model call and makes several per pass, so `.find()`
      reported a looping station's FIRST call as its whole cost. `model` still
      names one model because a station's calls share it; the COST is the sum.
    */
    const uRows = usage.filter((x) => Number(x.function_id) === st);
    const u = uRows[0];

    const here = (workflow?.decisions ?? [])
      .filter((d) => functionNumber(d.at) === st)
      .map((d) => d.id);

    const finishedAt = events
      .filter((e) => Number(e.function_id) === st && e.type === "segment.done")
      .at(-1);

    /* The station BEFORE this one ON THIS LINE — not st-1, which may not be on
       the line at all. A gap measured against a station that never ran would
       be a duration between unrelated moments. */
    const mIdx = modelStations.indexOf(st);
    const prev = mIdx > 0
      ? events.filter((e) =>
          Number(e.function_id) === modelStations[mIdx - 1] && e.type === "segment.done").at(-1)
      : undefined;

    const note = notes.find((n) => stationOfNote(n.filename) === st);

    /*
      WAS THIS STATION EDITED BY A PERSON? `correctStation` writes
      `gate.reopened` with `corrected: true`; a send-back writes the same event
      type WITHOUT it. The two are the same act at different grains and must not
      read the same on screen.
    */
    const corrected = events.some((e) =>
      Number(e.function_id) === st
      && e.type === "gate.reopened"
      && (e.payload as { corrected?: boolean } | null)?.corrected === true,
    );

    return {
      station: st,
      id: fnId,
      corrected,
      inLine: usesStation.has(st),
      callsModel: modelStation.has(st),
      ran: usesStation.has(st) && modelStation.has(st) && st <= reached,
      decisions: here,
      recorded: here.filter((d) => opened.has(d)),
      model: (u?.model as string | null) ?? null,
      /*
        NULL where nothing was recorded, never 0. A zero would say "it ran and
        was free"; null says "nothing is recorded here", and on a station that
        calls no model those are different facts.
      */
      usd: uRows.length ? uRows.reduce((n, x) => n + Number(x.usd ?? 0), 0) : null,
      units: uRows.length ? uRows.reduce((n, x) => n + Number(x.units ?? 0), 0) : null,
      gap: finishedAt && prev ? gapLabel(String(prev.ts), String(finishedAt.ts)) : null,
      noteUrl: note ? noteUrl(note.r2_key, note.filename) : null,
    };
  });
}

/**
 * Elapsed between two finishes. NOT a duration — see the file header.
 *
 * A GAP, not a timestamp, and the words have to be different. This first reused
 * the list page's `chains.since.*` keys and rendered "26m ago" in a column
 * headed "Since previous" — which reads as WHEN the station finished rather
 * than how long after the one before. `chains.gap.*` says "26m".
 */
export function gapLabel(from: string, to: string, t: Translate): string {
  const mins = Math.max(0, Math.round((new Date(to).getTime() - new Date(from).getTime()) / 60_000));
  if (mins < 60) return t("chains.gap.minutes", { n: mins });
  const hours = Math.floor(mins / 60);
  if (hours < 48) return t("chains.gap.hours", { n: hours });
  return t("chains.gap.days", { n: Math.floor(hours / 24) });
}
