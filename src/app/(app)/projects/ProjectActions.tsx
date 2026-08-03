"use client";

import { useState, useTransition } from "react";
import { archiveProject, unarchiveProject, deleteProject } from "./project-actions";

/**
 * Archive and delete, side by side, with the cheaper one first.
 *
 * Archiving is offered before deleting on purpose. Most people reaching for
 * "delete a project" want it out of the way, not destroyed — and the delete
 * panel says so explicitly, because the moment to learn that archiving exists
 * is while you are deciding, not afterwards.
 */
export function ProjectActions({
  projectId,
  projectName,
  status,
  documentCount,
  chunkCount,
  compact = false,
}: {
  projectId: string;
  projectName: string;
  status: string;
  documentCount: number;
  /**
   * Optional: the list page knows how many documents a project has but not how
   * many chunks. Omitted rather than guessed — a confirmation that invents a
   * number is worse than one that names only what it knows.
   */
  chunkCount?: number;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const archived = status === "archived";

  function toggleArchive() {
    setError(null);
    startTransition(async () => {
      const r = archived ? await unarchiveProject(projectId) : await archiveProject(projectId);
      if (!r.ok) setError(r.message);
    });
  }

  function confirmDelete() {
    setError(null);
    startTransition(async () => {
      const r = await deleteProject(projectId, typed);
      // On success the action redirects, so reaching here means it refused.
      if (!r.ok) setError(r.message);
    });
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={toggleArchive}
        disabled={pending}
        className={`k-btn-ghost ${compact ? "text-[11px] px-2 py-1" : "text-xs px-3 py-1.5"}`}
        title={archived ? "Make this project active again" : "Hide this project without destroying anything"}
      >
        {archived ? "Unarchive" : "Archive"}
      </button>

      <button
        type="button"
        onClick={() => { setError(null); setTyped(""); setOpen(true); }}
        className={`k-btn-ghost ${compact ? "text-[11px] px-2 py-1" : "text-xs px-3 py-1.5"}`}
        style={{ color: "var(--crit)" }}
      >
        {compact ? "Delete" : "Delete project"}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4"
          style={{ background: "rgba(0,0,0,0.45)" }}
          role="dialog"
          aria-modal="true"
        >
          <div className="k-card my-8 max-w-lg w-full p-6">
            <h2 className="text-base font-bold">Delete this project?</h2>

            <p className="k-muted text-sm mt-3 leading-relaxed">
              This destroys <b>{documentCount} document{documentCount === 1 ? "" : "s"}</b>
              {chunkCount != null && (
                <> and <b>{chunkCount.toLocaleString("en-GB")} chunk{chunkCount === 1 ? "" : "s"}</b></>
              )}
              , along with every risk, defect, test case, traceability row, decision and ask
              belonging to it — fifteen tables in one cascade. Anything read by OCR is bought again
              if you re-upload.
            </p>

            <div className="mt-4 p-3 text-xs leading-relaxed" style={{ background: "var(--ink2, #f4f6f4)", borderRadius: 6 }}>
              <b>Archiving is probably what you want.</b> It hides the project and destroys nothing,
              needs a lower clearance, and can be undone by anyone who can edit the project. The
              usage ledger survives a delete either way — that record is what reconciles against a
              vendor invoice, so tidying a project away must not shrink it.
            </div>

            <label className="block text-xs mt-4">
              <span className="k-muted">
                Type the project name to confirm:
              </span>
              <span className="k-mono block mt-1 mb-1.5 text-xs break-all" lang="th">{projectName}</span>
              <input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                className="k-select px-3 py-2 w-full text-sm"
                autoComplete="off"
                spellCheck={false}
                aria-label="Project name confirmation"
              />
            </label>

            {error && (
              <p className="text-sm mt-3" style={{ color: "var(--crit)" }}>{error}</p>
            )}

            <div className="flex gap-2 justify-end mt-5">
              <button
                type="button"
                className="k-btn-ghost text-sm px-3 py-1.5"
                onClick={() => setOpen(false)}
                disabled={pending}
              >
                Cancel
              </button>
              <button
                type="button"
                className="k-btn text-sm px-3 py-1.5"
                style={{ background: "var(--crit)", color: "#fff", opacity: typed === projectName ? 1 : 0.5 }}
                onClick={confirmDelete}
                disabled={pending || typed !== projectName}
              >
                {pending ? "Deleting…" : "Delete permanently"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
