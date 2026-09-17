"use client";

import { useState, useTransition } from "react";
import { archiveProject, unarchiveProject, deleteProject } from "./project-actions";
import { useT } from "@/lib/i18n/provider";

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
  stacked = false,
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
  /**
   * One above the other, full width — inside the workspace's options menu. An
   * archive refusal is then shown under the buttons, because in that position
   * there is no delete dialog open to carry it.
   */
  stacked?: boolean;
}) {
  const t = useT();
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
    <div className={stacked ? "flex flex-col items-stretch gap-1.5" : "flex items-center gap-2"}>
      <button
        type="button"
        onClick={toggleArchive}
        disabled={pending}
        className={`k-btn-ghost ${compact ? "text-[11px] px-2 py-1" : "text-xs px-3 py-1.5"} ${stacked ? "text-left" : ""}`}
        title={archived ? t("projects.unarchiveTitle") : t("projects.archiveTitle")}
      >
        {archived ? t("projects.unarchive") : t("projects.archive")}
      </button>

      <button
        type="button"
        onClick={() => { setError(null); setTyped(""); setOpen(true); }}
        className={`k-btn-ghost ${compact ? "text-[11px] px-2 py-1" : "text-xs px-3 py-1.5"} ${stacked ? "text-left" : ""}`}
        style={{ color: "var(--crit)" }}
      >
        {compact ? t("projects.delete") : t("projects.deleteProject")}
      </button>

      {stacked && error && !open && (
        <p className="text-xs max-w-[14rem]" style={{ color: "var(--crit)" }}>{error}</p>
      )}

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4"
          style={{ background: "rgba(0,0,0,0.45)" }}
          role="dialog"
          aria-modal="true"
        >
          <div className="k-card my-8 max-w-lg w-full p-6">
            <h2 className="text-base font-bold">{t("projects.deleteHeading")}</h2>

            <p className="k-muted text-sm mt-3 leading-relaxed max-w-2xl">
              {t("projects.destroysLead")}{" "}
              <b>{t("projects.destroysDocs", { count: documentCount })}</b>
              {chunkCount != null && (
                <>
                  {" "}
                  {t("projects.destroysAnd")}{" "}
                  <b>
                    {t("projects.destroysChunks", {
                      count: chunkCount.toLocaleString("en-GB"),
                    })}
                  </b>
                </>
              )}
              {t("projects.destroysRest")}
            </p>

            <div className="mt-4 p-3 text-xs leading-relaxed" style={{ background: "var(--paper)", border: "1px solid var(--line)", borderRadius: 6 }}>
              <b>{t("projects.archiveInstead")}</b> {t("projects.archiveInsteadRest")}
            </div>

            <label className="block text-xs mt-4">
              <span className="k-muted">{t("projects.typeToConfirm")}</span>
              <span className="k-mono block mt-1 mb-1.5 text-xs break-all" lang="th">{projectName}</span>
              <input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                className="k-select px-3 py-2 w-full text-sm"
                autoComplete="off"
                spellCheck={false}
                aria-label={t("projects.confirmAria")}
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
                {t("common.cancel")}
              </button>
              <button
                type="button"
                className="k-btn text-sm px-3 py-1.5"
                style={{ background: "var(--crit)", color: "#fff", opacity: typed === projectName ? 1 : 0.5 }}
                onClick={confirmDelete}
                disabled={pending || typed !== projectName}
              >
                {pending ? t("projects.deleting") : t("projects.deletePermanently")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
