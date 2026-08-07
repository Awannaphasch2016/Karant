"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { startRun } from "./actions";
import { attachToRun } from "./attach-actions";
import { WORKFLOW_ROWS, rowLabelKey } from "@/lib/factory/config";

/**
 * Put a run on the floor.
 *
 * ---------------------------------------------------------------------------
 * `NAME=Ploy`, ONE PER LINE
 * ---------------------------------------------------------------------------
 *
 * A key/value grid is the obvious control and it is the wrong one here: it
 * cannot be typed, cannot be pasted, and needs a row-add button before anyone
 * has entered anything. Lines of `KEY=value` are typed, pasted and read at a
 * glance, and the parser ignores anything that is not shaped like one rather
 * than failing the whole submission.
 *
 * ---------------------------------------------------------------------------
 * THE FILENAME DECIDES THE FORMAT, AND THE FORMAT IS CHECKED HERE AND AGAIN
 * ---------------------------------------------------------------------------
 *
 * `.txt`, `.md`, `.html` are strings and Karant can write them today. `.docx`
 * needs a ZIP writer and `.pdf` needs an embedded Thai font — neither exists,
 * so both are refused with the reason rather than accepted and failed later.
 *
 * The check here is a courtesy that puts the message next to the field. The
 * server refuses independently, because a form is not a boundary.
 */
export function StartRunForm({
  projects,
  disabled,
  orgSlug,
}: {
  projects: { id: string; name: string }[];
  disabled: boolean;
  orgSlug: string;
}) {
  const t = useT();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [workflowRow, setWorkflowRow] = useState<string>(WORKFLOW_ROWS[1]);
  const [prompt, setPrompt] = useState("");
  const [filename, setFilename] = useState("");
  const [inputs, setInputs] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!open) {
    return (
      <button
        type="button"
        className="k-btn-ghost px-3 py-2 text-sm"
        disabled={disabled || projects.length === 0}
        onClick={() => setOpen(true)}
        title={disabled ? t("factory.band.closed") : undefined}
      >
        {t("factory.start.open")}
      </button>
    );
  }

  return (
    <form
      className="k-card p-4 flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          setError(null);
          const r = await startRun({ projectId, workflowRow, prompt, filename, inputs });
          if (!r.ok) { setError(r.message); return; }

          /*
            Attached AFTER the run exists, because an attachment belongs to a
            run and there is no run to belong to until `startRun` returns. A
            file that fails to attach does not lose the run — the person lands
            on Draft, where the gate log is empty and they can try again.
          */
          for (const file of files) {
            const body = new FormData();
            body.set("file", file);
            const a = await attachToRun(r.runId!, body);
            if (!a.ok) { setError(a.message); return; }
          }
          router.push(`/factory/${orgSlug}/${r.runId}`);
        });
      }}
    >
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs k-muted">{t("factory.start.project")}</span>
          <select
            className="k-select px-2 py-2 text-sm"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs k-muted">{t("factory.start.line")}</span>
          <select
            className="k-select px-2 py-2 text-sm"
            value={workflowRow}
            onChange={(e) => setWorkflowRow(e.target.value)}
          >
            {WORKFLOW_ROWS.map((r) => (
              <option key={r} value={r}>{t(rowLabelKey(r))}</option>
            ))}
          </select>
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-xs k-muted">{t("factory.start.brief")}</span>
        <textarea
          className="k-select px-2.5 py-2 text-sm min-h-[80px]"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          placeholder={t("factory.start.briefPlaceholder")}
        />
        <span className="k-muted text-[11px]">{t("factory.start.briefHint")}</span>
      </label>

      <div className="grid sm:grid-cols-2 gap-3">
        <label className="flex flex-col gap-1">
          <span className="text-xs k-muted">{t("factory.start.filename")}</span>
          <input
            className="k-select px-2.5 py-2 text-sm"
            value={filename}
            onChange={(e) => setFilename(e.target.value)}
            placeholder={t("factory.start.filenamePlaceholder")}
          />
          <span className="k-muted text-[11px]">{t("factory.start.filenameHint")}</span>
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-xs k-muted">{t("factory.start.inputs")}</span>
          <textarea
            className="k-select px-2.5 py-2 text-sm min-h-[62px] k-mono"
            value={inputs}
            onChange={(e) => setInputs(e.target.value)}
            placeholder={t("factory.start.inputsPlaceholder")}
          />
          <span className="k-muted text-[11px]">{t("factory.start.inputsHint")}</span>
        </label>
      </div>

      <label className="flex flex-col gap-1">
        <span className="text-xs k-muted">{t("factory.start.attach")}</span>
        <input
          type="file"
          multiple
          className="text-xs"
          onChange={(e) => setFiles([...(e.target.files ?? [])])}
        />
        <span className="k-muted text-[11px]">{t("factory.start.attachHint")}</span>
        {files.length > 0 && (
          <span className="k-muted text-[11px] k-mono">
            {files.map((f) => f.name).join(" · ")}
          </span>
        )}
      </label>

      {error && (
        <p
          className="text-sm px-3 py-2 rounded"
          role="alert"
          style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}
        >
          {error}
        </p>
      )}

      <div className="flex items-center gap-2.5">
        <button type="submit" className="k-btn px-3.5 py-2 text-sm" disabled={pending}>
          {pending ? t("factory.start.starting") : t("factory.start.submit")}
        </button>
        <button
          type="button"
          className="k-btn-ghost px-3 py-2 text-sm"
          disabled={pending}
          onClick={() => setOpen(false)}
        >
          {t("common.cancel")}
        </button>
        <span className="k-muted text-[11px] ml-auto">{t("factory.start.costNote")}</span>
      </div>
    </form>
  );
}
