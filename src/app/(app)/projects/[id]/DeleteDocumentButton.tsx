"use client";

import { useState, useTransition } from "react";
import { deleteDocument } from "./document-actions";
import { useT } from "@/lib/i18n/provider";

/**
 * Delete a document, behind a typed confirmation.
 *
 * ---------------------------------------------------------------------------
 * WHY A CONFIRMATION AND NOT A ONE-CLICK BUTTON
 * ---------------------------------------------------------------------------
 *
 * This removes the document AND everything derived from it — chunks, extracted
 * test cases, risks, defects, traceability rows — through nine cascading foreign
 * keys. On a document that took an OCR pass to read, that is a lot of work
 * disappearing behind one misplaced click in a dense table row.
 *
 * The panel says what actually survives, because "delete" reads as more final
 * than it is: the bytes stay in storage and the usage ledger keeps its record of
 * what was paid, so re-uploading the same file works and costs nothing to
 * re-read. Someone deciding whether to click should know that.
 *
 * ---------------------------------------------------------------------------
 * THE BUTTON IS SHOWN TO EVERYONE
 * ---------------------------------------------------------------------------
 *
 * Not because everyone may delete — RLS requires clearance — but because hiding
 * it would mean restating the threshold the database owns, in TypeScript, where
 * it would drift. The server action asks the database and reports the refusal in
 * words. Presentation is not the boundary.
 */
export function DeleteDocumentButton({
  documentId,
  projectId,
  filename,
  chunkCount,
}: {
  documentId: string;
  projectId: string;
  filename: string;
  chunkCount: number;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onConfirm() {
    setError(null);
    startTransition(async () => {
      const r = await deleteDocument(documentId, projectId);
      if (r.ok) setOpen(false);
      else setError(r.message);
    });
  }

  return (
    <>
      <button
        type="button"
        onClick={() => { setError(null); setOpen(true); }}
        aria-label={t("deleteDoc.aria", { filename })}
        title={t("deleteDoc.title")}
        className="k-btn-ghost text-xs px-2 py-1"
        style={{ color: "var(--muted)" }}
      >
        {t("deleteDoc.button")}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4"
          style={{ background: "rgba(0,0,0,0.45)" }}
          role="dialog"
          aria-modal="true"
        >
          <div className="k-card my-8 max-w-lg w-full p-6">
            <h2 className="text-base font-bold">{t("deleteDoc.heading")}</h2>
            <p className="k-mono text-xs mt-2 break-all" lang="th">
              {filename}
            </p>

            <p className="k-muted text-sm mt-4 leading-relaxed">
              {chunkCount > 0
                ? t("deleteDoc.bodyWithChunks", { count: chunkCount })
                : t("deleteDoc.bodyNoChunks")}
            </p>

            <div className="mt-4 p-3 text-xs leading-relaxed" style={{ background: "var(--paper)", border: "1px solid var(--line)", borderRadius: 6 }}>
              <b>{t("deleteDoc.keptStrong")}</b> {t("deleteDoc.keptRest")}
            </div>

            {error && (
              <p className="text-sm mt-4" style={{ color: "var(--crit)" }}>
                {error}
              </p>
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
                style={{ background: "var(--crit)", color: "#fff" }}
                onClick={onConfirm}
                disabled={pending}
              >
                {pending ? t("deleteDoc.deleting") : t("deleteDoc.confirm")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
