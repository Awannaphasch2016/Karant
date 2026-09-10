import Link from "next/link";
import { getT } from "@/lib/i18n/dictionary";
import { workflowLabelKey } from "@/lib/factory/v2-model";
import { STATE_LABEL_KEY, type WorkflowSummary, type AttentionState } from "@/lib/workflow/attention";

/**
 * The left rail: the project's workflows, each with its attention state, the
 * current one highlighted. Switching between them is one click and the project
 * never leaves the screen (plan.html, "The workflow conversation").
 *
 * The state comes from `attentionOf` — ONE definition of "waiting on you",
 * shared with the project page and the sidebar badge — and is drawn as a glyph
 * a reader can tell apart without colour: ● waiting · ○ in progress ·
 * ✓ completed · × stopped.
 */
const GLYPH: Record<AttentionState, string> = {
  waiting: "●",
  in_progress: "○",
  completed: "✓",
  stopped: "×",
};

const TONE: Record<AttentionState, string> = {
  waiting: "var(--stale)",
  in_progress: "var(--verify)",
  completed: "var(--muted)",
  stopped: "var(--crit)",
};

export async function WorkflowRail({
  projectId,
  projectName,
  workflows,
  currentRunId,
}: {
  projectId: string;
  projectName: string;
  workflows: WorkflowSummary[];
  currentRunId: string;
}) {
  const t = await getT();
  return (
    <nav
      aria-label={t("thread.rail.heading")}
      className="w-full md:w-60 shrink-0 md:border-r px-3 py-4 flex flex-col gap-3"
      style={{ borderColor: "var(--line)" }}
    >
      <Link href={`/projects/${projectId}`} className="font-bold text-sm hover:underline leading-snug">
        {projectName}
      </Link>

      <div className="k-mono text-[10px] tracking-wider uppercase k-muted">{t("thread.rail.heading")}</div>

      {workflows.length === 0 ? (
        <p className="text-xs k-muted">{t("thread.rail.none")}</p>
      ) : (
        <ul className="space-y-0.5">
          {workflows.map((w) => {
            const current = w.runId === currentRunId;
            return (
              <li key={w.runId}>
                <Link
                  href={w.href}
                  aria-current={current ? "page" : undefined}
                  className="block rounded px-2 py-1.5 text-sm leading-snug"
                  style={current ? { background: "var(--paper)", border: "1px solid var(--line)" } : undefined}
                >
                  <span className="flex items-baseline gap-2">
                    <span className="k-mono text-xs shrink-0" style={{ color: TONE[w.state] }}>{GLYPH[w.state]}</span>
                    <span className="truncate">
                      {t(workflowLabelKey(w.workflowRow))}
                      {w.outputName ? <span className="k-muted"> · {w.outputName}</span> : null}
                    </span>
                  </span>
                  <span className="block pl-5 text-[11px] k-muted">
                    {t(STATE_LABEL_KEY[w.state])}
                    {w.station !== null && w.state !== "completed" ? ` · ${t("thread.rail.station", { n: w.station })}` : ""}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      <Link href={`/projects/${projectId}?tab=workflows#start`} className="k-btn-ghost text-xs px-2.5 py-1.5 self-start">
        + {t("thread.rail.start")}
      </Link>
    </nav>
  );
}
