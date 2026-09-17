import { workflowLabelKey } from "@/lib/factory/v2-model";
import type { Translate } from "@/lib/i18n/dictionary";

/**
 * The chain's workflows, in order, as a change-record stage bar.
 *
 * -----------------------------------------------------------------------------
 * WHY A BAR AND NOT THE CHIP THAT WAS ALREADY HERE
 * -----------------------------------------------------------------------------
 *
 * The header said `workflow 2 of 4`. That is the position and not the SHAPE: it
 * never named the four, never said which one had finished, and never said which
 * one is the one waiting. A reader had to scroll four cards to answer "where is
 * this", which is the first question anybody opening a chain has.
 *
 * The sections below are unchanged and remain the detail. This is the index.
 *
 * -----------------------------------------------------------------------------
 * WHAT A SEGMENT MAY AND MAY NOT CLAIM
 * -----------------------------------------------------------------------------
 *
 * `Done` here means the RUN reached its last stop. It does not mean the
 * obligation that workflow was chosen for was met — `ClosingReport` carries
 * that distinction in prose and it must not be quietly contradicted by a green
 * arrow four hundred pixels above it. So the word is the run's own status,
 * taken from the same `runs.status` vocabulary `0001` defines, and nothing is
 * derived that the row does not already say.
 *
 * The one derived state is `waiting`: a chain whose status is `blocked` is
 * waiting on a person AT ITS CURRENT WORKFLOW, and the segment says so rather
 * than leaving the reader to match a chip at the top against a card below.
 *
 * A workflow with no run at all is `not started` — never `0`, never blank. An
 * absent run and a run that produced nothing are different facts.
 */

/** One workflow in the plan, with whatever its run has said about itself. */
export type Stage = {
  /** The `workflow_row` id — `feature_development` and so on. */
  line: string;
  /** `runs.status`, or null when this workflow has no run yet. */
  runStatus: string | null;
};

/**
 * Fill and word for one segment.
 *
 * PURE, and deliberately a single function: fill and word must never be chosen
 * in two places, or a segment can end up amber and reading "Done".
 */
function stateOf(
  runStatus: string | null,
  here: boolean,
  chainStatus: string,
): { cls: string; labelKey: string } {
  if (!runStatus) return { cls: "", labelKey: "chains.notStarted" };
  if (runStatus === "done") return { cls: "k-stage-done", labelKey: "chains.status.done" };
  if (runStatus === "failed") return { cls: "k-stage-stopped", labelKey: "chains.status.failed" };
  if (runStatus === "abandoned") return { cls: "k-stage-stopped", labelKey: "chains.status.abandoned" };
  /* `blocked_ask` is the run saying it; `blocked` is the chain saying it. Both
     mean a person is the next thing that has to happen, and one word serves. */
  if (runStatus === "blocked_ask" || (here && chainStatus === "blocked")) {
    return { cls: "k-stage-waiting", labelKey: "chains.awaitingYou" };
  }
  /* "Current workflow" rather than "Running" when this is the one the chain sits
     on — so where-the-chain-is is carried by a WORD and not only by the verify
     underline. A reader who cannot separate the fills still gets the answer. */
  return { cls: "k-stage-running", labelKey: here ? "chains.currentLine" : "chains.status.running" };
}

export function StageBar({
  stages, position, chainStatus, t,
}: {
  stages: Stage[];
  position: number;
  chainStatus: string;
  t: Translate;
}) {
  if (stages.length === 0) return null;

  return (
    /*
      `overflow-x: auto` on the NAV, not on the page. Ten workflows at their
      floor width are wider than a laptop, and the rule is that wide content
      scrolls inside its own container — a page body that scrolls sideways moves
      every other element on the screen.
    */
    <nav aria-label={t("chains.stagesAria")} className="overflow-x-auto -mx-1 px-1 py-1 mb-4">
      <ol className="k-stage-bar">
        {stages.map((s, i) => {
          const here = i === position;
          const { cls, labelKey } = stateOf(s.runStatus, here, chainStatus);
          return (
            <li key={`${s.line}-${i}`} className="k-stage-item">
              {/*
                A link to that workflow's own section, which is the only place
                the stations, the notes and the controls live. A stage bar that
                showed state and went nowhere would make a reader scroll past
                three cards to reach the one it just pointed at.
              */}
              <a
                className="k-stage-link"
                href={`#line-${i}`}
                aria-current={here ? "step" : undefined}
              >
                <span className={`k-stage ${cls} ${here ? "k-stage-now" : ""}`}>
                  {/*
                    THE NUMBER SITS ON THE NAME'S BASELINE, not above it.

                    Stacked, the index read as its own line of content and the
                    segment became three rows deep for two facts. `1 Requirement
                    Discovery` is how a person says it aloud, so it is one line
                    with the state underneath — and the state is then the only
                    thing the eye has to drop to.
                  */}
                  <span className="k-stage-head">
                    <span className="k-stage-i">{i + 1}</span>
                    <span className="k-stage-name">{t(workflowLabelKey(s.line))}</span>
                  </span>
                  <span className="k-stage-state">{t(labelKey)}</span>
                </span>
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
