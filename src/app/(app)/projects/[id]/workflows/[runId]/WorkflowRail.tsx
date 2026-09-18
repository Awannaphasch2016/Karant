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
    /*
      ON A PHONE THIS GOES BELOW THE CONVERSATION — `order-last md:order-none`.

      The page root is `flex-col md:flex-row`, so without an order the rail was
      the FIRST thing on a narrow screen: somebody following a link to one
      workflow got a full-width list of every OTHER workflow in the project, and
      had to scroll past all of them to reach the one they asked for. The list
      grows with the project, so the defect gets worse the more the product is
      used.

      Ordering rather than hiding, because nothing here is redundant: the rail
      is how you move between sibling workflows. Below the thread it reads as
      "the others in this project", which is what it is. The way UP is not lost
      by the move — `Breadcrumbs` in the header already carries
      Projects › project › this line.

      `border-t` on mobile for the same reason `md:border-r` exists on desktop:
      a stacked block with no rule above it reads as part of the thread.
    */
    <nav
      aria-label={t("thread.rail.heading")}
      className="w-full md:w-60 shrink-0 order-last md:order-none border-t md:border-t-0 md:border-r px-3 py-4 flex flex-col gap-3"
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
                  /* `--card`, not `--paper`. The rail sits ON `--paper`, so the
                     row saying "you are here" was painted the same colour as the
                     page behind it and only its 1px border showed. */
                  style={current
                    ? { background: "var(--card)", border: "1px solid var(--line)", borderLeft: "3px solid var(--verify)" }
                    : undefined}
                >
                  <span className="flex items-baseline gap-2">
                    <span className="k-mono text-xs shrink-0" style={{ color: TONE[w.state] }}>{GLYPH[w.state]}</span>
                    {/* `min-w-0` is what makes `truncate` work here. A flex item
                        defaults to `min-width: auto`, so it refuses to shrink
                        below its content and the ellipsis never appears — a long
                        `outputName` simply ran out of the 240px rail instead. */}
                    <span className="truncate min-w-0">
                      {t(workflowLabelKey(w.workflowRow))}
                      {w.outputName ? <span className="k-muted"> · {w.outputName}</span> : null}
                    </span>
                  </span>
                  {/* WITH THE DATE, because a project runs the same line more
                      than once and `output_name` is optional: three rows read
                      "Requirement Discovery / Stopped" and nothing told them
                      apart. en-GB in both languages, as dates are everywhere. */}
                  <span className="block pl-5 text-[11px] k-muted">
                    {[
                      t(STATE_LABEL_KEY[w.state]),
                      w.station !== null && w.state !== "completed" ? t("thread.rail.station", { n: w.station }) : null,
                      new Date(w.updatedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" }),
                    ].filter(Boolean).join(" · ")}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}

      {/*
        `#start-workflow`, and `?tab=workflows` dropped.

        This said `#start`, which is an id nothing on the workspace has ever
        carried — the fragment resolved to nothing and the button dropped the
        reader at the top of the page with the starter still collapsed several
        screens below. The anchor now sits on StartWorkflow's own section, which
        renders whether the disclosure is open or shut, and that component opens
        itself when the fragment names it.

        `?tab=workflows` is the DEFAULT tab, and `tabHref` on the workspace
        deliberately omits it — a link that spells it out hands back a URL that
        does not match the one the tabs themselves produce.
      */}
      <Link href={`/projects/${projectId}#start-workflow`} className="k-btn-ghost text-xs px-2.5 py-1.5 self-start">
        + {t("thread.rail.start")}
      </Link>
    </nav>
  );
}
