"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { workflowLabelKey, workflowDescKey } from "@/lib/factory/v2-model";
import { isSafeFolderName } from "@/lib/factory/key";
import { startRun } from "../../factory-v2/actions";

/**
 * "Start a workflow" — a disclosure at the foot of the Workflows tab.
 *
 * It starts a SOFTWARE-machine run (Factory V2) through the same `startRun`
 * the factory floor uses, with the project already chosen because the person
 * is standing in it. The brief is the request; the output name is optional and
 * VALIDATED rather than repaired (CLAUDE.md: validate what a person typed),
 * with the same predicate the action and 0058 run again.
 *
 * No spinner between the press and the answer (FACTORY.md §12): the button
 * disables, and either the page moves to the new conversation or a sentence
 * appears beside the button. A throw is a crash page; the action returns.
 *
 * The documents-machine starter (the Factory's eight gates, started from
 * `src/app/(app)/factory/[orgSlug]/actions.ts`) is NOT here yet. When it is,
 * it belongs beside the line picker as a second choice of machine, not as a
 * second form.
 */
export function StartWorkflow({
  projectId,
  lines,
  defaultModelId,
  modelHoldReason,
}: {
  projectId: string;
  lines: string[];
  defaultModelId: string | null;
  modelHoldReason: string | null;
}) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [line, setLine] = useState<string>(lines[0] ?? "");
  const [brief, setBrief] = useState("");
  const [outputName, setOutputName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, startTransition] = useTransition();

  /*
    A LINK THAT NAMES THIS SECTION OPENS IT.

    The rail's "+ Start" sends a person here from a run's conversation. Landing
    them on a collapsed disclosure means the link delivered them to the right
    scroll position and nothing else — they still have to find the control and
    press it, which is the whole thing the link was for.

    The id is on the SECTION rather than on the panel, so the fragment resolves
    whether or not the disclosure is open; the panel carries its own id for
    `aria-controls`, which must name an element that exists. Read once, on
    mount: a hash is how somebody ARRIVED, not a control they keep using, and
    re-reading it would fight a person who then closed the form by hand.
  */
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.location.hash !== "#start-workflow") return;
    setOpen(true);
    /* After the panel is in the DOM — the browser already tried to scroll to a
       collapsed section and got the section's own top, which is close but hides
       the fields it just opened. */
    requestAnimationFrame(() =>
      document.getElementById("start-workflow")?.scrollIntoView({ block: "start" }),
    );
  }, []);

  const trimmedName = outputName.trim();
  const nameBad = trimmedName.length > 0 && !isSafeFolderName(trimmedName);
  const canSubmit = Boolean(line) && brief.trim().length > 0 && !nameBad && !busy && !modelHoldReason;

  function submit() {
    setError(null);
    startTransition(async () => {
      try {
        const r = await startRun({
          workflowId: line,
          projectId,
          brief,
          modelId: defaultModelId,
          outputName: trimmedName,
        });
        if (!r.ok) { setError(r.message); return; }
        router.push(`/projects/${projectId}/workflows/${r.runId}`);
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      }
    });
  }

  return (
    <section id="start-workflow" className="k-card p-4">
      <button
        type="button"
        className="k-btn-ghost text-sm px-3 py-1.5"
        aria-expanded={open}
        /* The PANEL, which only exists while open — `aria-controls` naming a
           missing element tells a screen reader about a relationship that is
           not there. */
        aria-controls={open ? "start-workflow-panel" : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        {open ? "−" : "+"} {t("workspace.start.toggle")}
      </button>

      {open && (
        <div id="start-workflow-panel" className="mt-4 space-y-4">
          <fieldset>
            <legend className="text-xs font-bold uppercase tracking-wide k-muted mb-2">
              {t("workspace.start.line")}
            </legend>
            <ul className="grid gap-2 sm:grid-cols-2">
              {lines.map((id) => (
                <li key={id}>
                  <label className={`k-card k-card-pick block p-3 cursor-pointer ${line === id ? "font-bold" : ""}`}>
                    <input
                      type="radio"
                      name="line"
                      value={id}
                      checked={line === id}
                      onChange={() => setLine(id)}
                      className="mr-2"
                    />
                    <span className="text-sm">{t(workflowLabelKey(id))}</span>
                    <span className="k-mono text-[11px] k-muted"> · {id}</span>
                    <p className="k-muted text-xs mt-1 font-normal">{t(workflowDescKey(id))}</p>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>

          <div>
            <label htmlFor="start-brief" className="text-sm font-medium">{t("workspace.start.brief")}</label>
            <textarea
              id="start-brief"
              value={brief}
              onChange={(e) => setBrief(e.target.value)}
              rows={5}
              className="w-full mt-1 text-sm p-2 rounded"
              style={{ border: "1px solid var(--line)", background: "transparent" }}
              placeholder={t("workspace.start.briefPlaceholder")}
            />
          </div>

          <div>
            <label htmlFor="start-output" className="text-sm font-medium">{t("workspace.start.outputName")}</label>
            <input
              id="start-output"
              value={outputName}
              onChange={(e) => setOutputName(e.target.value)}
              className="w-full mt-1 text-sm p-2 rounded k-mono"
              style={{ border: `1px solid var(${nameBad ? "--crit" : "--line"})`, background: "transparent" }}
              placeholder={t("workspace.start.outputNamePlaceholder")}
              aria-invalid={nameBad}
            />
            <p className="k-muted text-xs mt-1">
              {nameBad ? t("workspace.start.outputNameBad") : t("workspace.start.outputNameHelp")}
            </p>
          </div>

          {modelHoldReason && (
            <p className="text-xs" style={{ color: "var(--crit)" }}>
              {t("workspace.start.modelHeld", { reason: modelHoldReason })}
            </p>
          )}

          <div className="flex items-center gap-3 flex-wrap">
            <button type="button" className="k-btn text-sm px-4 py-2" disabled={!canSubmit} onClick={submit}>
              {t("workspace.start.submit")}
            </button>
            {error && <p className="text-sm" style={{ color: "var(--crit)" }}>{error}</p>}
          </div>
        </div>
      )}
    </section>
  );
}
