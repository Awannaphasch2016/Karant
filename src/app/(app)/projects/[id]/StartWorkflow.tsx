"use client";

import { useEffect, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { workflowLabelKey, workflowDescKey } from "@/lib/factory/v2-model";
import { isSafeFolderName } from "@/lib/factory/key";
import { startRun } from "../../factory-v2/actions";

/**
 * "Start work" — the foot of the project Overview, and the two ways in.
 *
 * A CHAIN FIRST, ONE WORKFLOW SECOND. They used to be two unrelated controls: a
 * collapsed "+ Start a workflow" disclosure and, a section further down, a
 * "Start a chain" link, with nothing saying how they differ. A person who did not
 * already know the vocabulary had to guess. Now they sit side by side, each
 * saying in a sentence what it does, and the chain — the one that plans the
 * steps for you — is the primary button.
 *
 * The single-workflow form starts a SOFTWARE-machine run (Factory V2) through
 * the same `startRun` the factory floor uses, with the project already chosen
 * because the person is standing in it. The brief is the request; the folder
 * name is optional and VALIDATED rather than repaired (CLAUDE.md: validate what
 * a person typed), with the same predicate the action and 0058 run again.
 *
 * No spinner between the press and the answer (FACTORY.md §12): the button
 * disables, and either the page moves to the new conversation or a sentence
 * appears beside the button. A throw is a crash page; the action returns.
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
    A LINK THAT NAMES THE WORKFLOW FORM OPENS IT.

    The run conversation's rail links to `#start-workflow` to start another
    workflow. Landing on a closed form delivers the reader to the right place and
    nothing else, so the fragment opens it. `#start-work` — the header's "Start
    work" — only scrolls: it lands on the choice between a chain and one
    workflow, which is the decision that link is for.

    Read on mount AND on `hashchange`, because the header link and this section
    are on the same page, and a same-page fragment fires no mount.
  */
  useEffect(() => {
    const openIfNamed = () => {
      if (window.location.hash !== "#start-workflow") return;
      setOpen(true);
      /* After the form is in the DOM, so the scroll shows the fields it opened. */
      requestAnimationFrame(() =>
        document.getElementById("start-workflow")?.scrollIntoView({ block: "start" }),
      );
    };
    openIfNamed();
    window.addEventListener("hashchange", openIfNamed);
    return () => window.removeEventListener("hashchange", openIfNamed);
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
    <section id="start-work" aria-labelledby="start-work-title" className="scroll-mt-4">
      <h2 id="start-work-title" className="text-base font-bold">{t("workspace.start.title")}</h2>
      <p className="k-muted text-sm mt-1 max-w-2xl">{t("workspace.start.lede")}</p>

      <div className="grid gap-3 md:grid-cols-2 mt-3">
        <div className="k-card p-4 flex flex-col gap-2">
          <h3 className="font-bold text-sm">{t("workspace.start.chainTitle")}</h3>
          <p className="text-sm k-muted max-w-prose">{t("workspace.start.chainBody")}</p>
          <div className="mt-auto pt-2">
            {/*
              THE PROJECT TRAVELS WITH THE LINK. Without it `/chains/new`
              defaulted to `projects[0]` — the alphabetically first project this
              person can see, not the one they are standing in — so a chain
              started from project B could plan, quote and spend against project
              A's corpus. Preselecting the wrong thing is worse than asking,
              because it looks answered.
            */}
            <Link href={`/chains/new?project=${projectId}`} className="k-btn px-4 py-2 text-sm inline-block">
              {t("workspace.start.chainAction")}
            </Link>
          </div>
        </div>

        <div id="start-workflow" className="k-card p-4 flex flex-col gap-2 scroll-mt-4">
          <h3 className="font-bold text-sm">{t("workspace.start.oneTitle")}</h3>
          <p className="text-sm k-muted max-w-prose">{t("workspace.start.oneBody")}</p>
          <div className="mt-auto pt-2">
            <button
              type="button"
              className="k-btn-ghost text-sm px-4 py-2"
              aria-expanded={open}
              /* The PANEL, which only exists while open — `aria-controls` naming
                 a missing element describes a relationship that is not there. */
              aria-controls={open ? "start-workflow-panel" : undefined}
              onClick={() => setOpen((v) => !v)}
            >
              {open ? t("workspace.start.close") : t("workspace.start.oneAction")}
            </button>
          </div>
        </div>
      </div>

      {open && (
        <div id="start-workflow-panel" className="k-card p-4 sm:p-5 mt-3 space-y-5">
          <fieldset>
            <legend className="text-sm font-medium mb-2">{t("workspace.start.line")}</legend>
            <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {lines.map((id) => (
                <li key={id}>
                  <label
                    className="k-card k-card-pick block p-3 cursor-pointer h-full"
                    style={line === id ? { borderColor: "var(--verify)", boxShadow: "inset 0 0 0 1px var(--verify)" } : undefined}
                  >
                    <input
                      type="radio"
                      name="line"
                      value={id}
                      checked={line === id}
                      onChange={() => setLine(id)}
                      className="mr-2"
                    />
                    <span className="text-sm font-medium">{t(workflowLabelKey(id))}</span>
                    <span className="block k-muted text-xs mt-1">{t(workflowDescKey(id))}</span>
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
              className="k-input w-full mt-1 text-sm max-w-3xl block"
              placeholder={t("workspace.start.briefPlaceholder")}
            />
          </div>

          <div>
            <label htmlFor="start-output" className="text-sm font-medium">{t("workspace.start.outputName")}</label>
            <input
              id="start-output"
              value={outputName}
              onChange={(e) => setOutputName(e.target.value)}
              className="k-input w-full mt-1 text-sm k-mono max-w-md block"
              style={nameBad ? { borderColor: "var(--crit)" } : undefined}
              placeholder={t("workspace.start.outputNamePlaceholder")}
              aria-invalid={nameBad}
              aria-describedby="start-output-help"
            />
            <p id="start-output-help" className="k-muted text-xs mt-1">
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
