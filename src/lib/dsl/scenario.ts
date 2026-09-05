/*
  The #71 showcase, derived from the organization model WHERE THE MODEL CAN
  SPEAK — and the measuring instrument for where it cannot.

  This file is the dogfood. Every field the showcase needs is sorted into one
  of two places:

    DERIVED here, from the DslLine        — organization layer
    SUPPLIED by the caller, in AskInstance — a layer below, and each field
                                             says WHICH layer it leaks from

  What the org model derives for the showcase:
    · the decision-point id (0060's `<line>.<decision>` format)
    · that a named decision EXISTS on this line (a wrong id throws — the same
      refusal 0060's CHECK gives an INSERT)
    · the station a decision sits at, its number, and its org-vocabulary name
    · the default judgment shape, when the line declares one

  What it measurably CANNOT derive — the below-org inputs:
    · THE ASK SEQUENCE. The org model orders decisions by station; a real run
      orders asks by execution. The #71 scenario asks design_tradeoffs
      (station 6, decide) twice, and asks it again AFTER requirements_scope
      (station 3, interpret) has already been answered late — execution
      revisits and reorders in ways station order cannot express. findings[]
      reports every such divergence rather than refusing it.
    · INTERRUPTIONS. The incident surface resolves an ask the vocabulary has
      no decision for — 0056's loop-raised ask carries reason='loop' and
      decision_point NULL. AskInstance models it as decision: null.
    · SHAPE PER ASK. design_tradeoffs is a comparison in one ask and a
      selection in another, so the instance may override the declared default
      — the shape finally belongs to the ask (execution), not the decision.
    · PAYLOADS AND NARRATION. Questions, choices, findings, evidence, status
      wording — presentation content over execution facts. The org model
      knows a station's NAME; everything after the em-dash is not its to say.
    · PACING. When turns arrive is infrastructure (run_events polling here,
      timeouts in the prototype driver).
*/

import { type DslLine, type JudgmentShape, type Station, decisionPointId, stationNumber } from "./core.ts";

/** One ask as it actually occurs in a run — the execution-layer record. */
export type AskInstance<Payload> = {
  /**
   * The decision this ask resolves, by id on the line — or null for an
   * interruption the org vocabulary has no word for (0056's loop ask).
   */
  decision: string | null;
  /** Instance override of the judgment shape (execution layer). */
  shape?: JudgmentShape;
  /** What the surface shows — presentation content, opaque to the org model. */
  payload: Payload;
  /** Status lines before this ask — execution narration, opaque here. */
  narration: string[];
};

export type ShowcaseSurface<Payload> = {
  surfaceId: string;
  /** Derived: `<line>.<decision>`, or null for an interruption. */
  decisionPoint: string | null;
  /** Derived from the line unless the instance overrode it. */
  shape: JudgmentShape;
  /** Derived: the station the decision sits at; null for an interruption. */
  station: Station | null;
  payload: Payload;
};

export type ShowcaseStep<Payload> = {
  statuses: string[];
  surface?: ShowcaseSurface<Payload>;
};

export type Showcase<Payload> = {
  steps: ShowcaseStep<Payload>[];
  /**
   * Every place the ask sequence diverged from what the org model could have
   * derived — the gap, measured on this very scenario and shown in the UI
   * rather than buried in a comment.
   */
  findings: string[];
};

export function showcaseFor<Payload>(
  line: DslLine,
  opts: {
    asks: AskInstance<Payload>[];
    /** Interruptions need a shape too, and the org model has none to offer. */
    interruptionShape: JudgmentShape;
    closing: string[];
  },
): Showcase<Payload> {
  const steps: ShowcaseStep<Payload>[] = [];
  const findings: string[] = [];
  const seen = new Map<string, number>();
  let lastStationNo = 0;

  opts.asks.forEach((ask, index) => {
    const surfaceId = `s${index + 1}`;

    if (ask.decision === null) {
      findings.push(
        `${surfaceId} is an interruption: it resolves an ask with no decision_point ` +
          `(0056's loop ask carries reason='loop' and NULL) — the organization vocabulary has no word for it.`,
      );
      steps.push({
        statuses: ask.narration,
        surface: {
          surfaceId,
          decisionPoint: null,
          shape: ask.shape ?? opts.interruptionShape,
          station: null,
          payload: ask.payload,
        },
      });
      return;
    }

    const decl = line.decisions.find((d) => d.id === ask.decision);
    if (!decl) {
      /* The same refusal 0060's CHECK gives an INSERT, one layer earlier. */
      throw new Error(`${line.id} has no decision "${ask.decision}" — the showcase may not invent vocabulary`);
    }

    const point = decisionPointId(line.id, decl.id);
    const count = (seen.get(point) ?? 0) + 1;
    seen.set(point, count);
    if (count === 2) {
      findings.push(
        `${point} is asked more than once — the org model declares the decision ONCE; ` +
          `multiplicity is an execution fact it cannot express.`,
      );
    }

    const no = stationNumber(decl.at);
    if (no < lastStationNo) {
      findings.push(
        `${point} (station ${no}, ${decl.at}) is asked after station ${lastStationNo} — ` +
          `ask order is an execution trace, not the line's station order.`,
      );
    }
    lastStationNo = Math.max(lastStationNo, no);

    const shape = ask.shape ?? decl.surface;
    if (!shape) {
      throw new Error(`${point} declares no judgment shape and the ask supplies none`);
    }
    if (ask.shape && decl.surface && ask.shape !== decl.surface) {
      findings.push(
        `${point} is declared as "${decl.surface}" and asked as "${ask.shape}" — ` +
          `the shape finally belongs to the ask instance, so the line's field is a default, not a law.`,
      );
    }

    steps.push({
      statuses: [
        ...ask.narration,
        /* Derived: the org model DOES know where this judgment sits. */
        `Station ${no} · ${decl.at} — ${point} raised`,
      ],
      surface: { surfaceId, decisionPoint: point, shape, station: decl.at, payload: ask.payload },
    });
  });

  steps.push({ statuses: opts.closing });
  return { steps, findings };
}
