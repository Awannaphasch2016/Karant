import Link from "next/link";
import { getT, getLocale } from "@/lib/i18n/dictionary";
import {
  STATE_LABEL_KEY,
  REASON_LABEL_KEY,
  type WorkflowSummary,
} from "@/lib/workflow/attention";
import { WORKFLOW_TYPES, workflowLabelKey, decisionLabelKey } from "@/lib/factory/v2-model";

/**
 * One workflow, one card, the whole card a link to its conversation.
 *
 * No ribbon here. The ribbon is the conversation page's instrument; on a list
 * it would draw eleven dots per row and say less than "station 6 of 9" does.
 *
 * Two machines share the ten line ids (FACTORY.md §17). A documents-machine run
 * counts GATES of eight; a software-machine run counts STATIONS, and the
 * denominator is how many stations THAT line uses — so "station 3 of 9" on
 * bug_fixing and "station 3 of 11" on feature_development both mean the third
 * stop. Neither wording says "gate opened" for the software machine.
 */

const STATE_CHIP: Record<WorkflowSummary["state"], string> = {
  waiting: "k-chip-crit",
  in_progress: "k-chip-ink",
  completed: "k-chip-verify",
  stopped: "k-chip-stale",
};

const DOCUMENTS_GATES = 8;

function relative(iso: string, locale: string, t: (k: string) => string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return iso;
  const sec = Math.round((ms - Date.now()) / 1000);
  const abs = Math.abs(sec);
  if (abs < 45) return t("workspace.justNow");
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (abs < 3600) return rtf.format(Math.round(sec / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(sec / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(sec / 86400), "day");
  return new Date(ms).toLocaleDateString("en-GB");
}

export async function WorkflowCard({
  summary: w,
  context,
}: {
  summary: WorkflowSummary;
  /** A line under the title naming what this run belongs to — the chain it is a step of. */
  context?: string;
}) {
  const t = await getT();
  const locale = await getLocale();

  const line = WORKFLOW_TYPES.find((x) => x.id === w.workflowRow);
  let progress: string | null = null;
  if (w.machine === "documents") {
    if (w.stage !== null) progress = t("workspace.gateOf", { n: w.stage, total: DOCUMENTS_GATES });
  } else if (w.station !== null && line) {
    /* Position within the line's sequence, not the absolute station number. */
    const pos = line.uses.indexOf(w.station);
    progress = t("workspace.stationOf", { n: pos >= 0 ? pos + 1 : w.station, total: line.uses.length });
  }

  return (
    <Link
      href={w.href}
      className="k-card block p-4 hover:underline-offset-2"
      style={w.state === "waiting" ? { borderLeft: "3px solid var(--crit)" } : undefined}
    >
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <div className="font-bold text-sm">
            {t(workflowLabelKey(w.workflowRow))}
            {w.outputName && (
              <span className="k-mono font-normal k-muted"> · {w.outputName}</span>
            )}
          </div>
          <div className="flex items-center gap-2 flex-wrap mt-1.5 text-xs">
            <span className={`k-chip ${STATE_CHIP[w.state]}`}>{t(STATE_LABEL_KEY[w.state])}</span>
            {w.state === "waiting" && w.waitingReason && (
              <span>
                {t(REASON_LABEL_KEY[w.waitingReason])}
                {w.waitingReason === "decision" && w.decisionPoint && (
                  <>{" · "}{t(decisionLabelKey(w.decisionPoint.split(".").pop() ?? w.decisionPoint))}</>
                )}
              </span>
            )}
            {progress && <span className="k-muted k-tabular">{progress}</span>}
          </div>
          {context && <p className="k-muted text-xs mt-1.5 truncate">{context}</p>}
        </div>
        <div className="k-muted text-xs shrink-0 flex items-center gap-3">
          <time dateTime={w.updatedAt}>{relative(w.updatedAt, locale, t)}</time>
          <span aria-hidden="true">→</span>
        </div>
      </div>
    </Link>
  );
}
