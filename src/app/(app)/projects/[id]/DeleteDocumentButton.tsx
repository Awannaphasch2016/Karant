"use client";

import { useState, useTransition } from "react";
import { deleteDocument } from "./document-actions";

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
        aria-label={`Delete ${filename}`}
        title="Delete this document"
        className="k-btn-ghost text-xs px-2 py-1"
        style={{ color: "var(--muted)" }}
      >
        Delete
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto p-4"
          style={{ background: "rgba(0,0,0,0.45)" }}
          role="dialog"
          aria-modal="true"
        >
          <div className="k-card my-8 max-w-lg w-full p-6">
            <h2 className="text-base font-bold">Delete this document?</h2>
            <p className="k-mono text-xs mt-2 break-all" lang="th">
              {filename}
            </p>

            <p className="k-muted text-sm mt-4 leading-relaxed">
              This removes the document and everything extracted from it —
              {chunkCount > 0 ? ` its ${chunkCount} searchable chunk${chunkCount === 1 ? "" : "s"}, ` : " "}
              plus any test cases, risks, defects and traceability rows derived from it. Answers
              will no longer be able to cite it.
            </p>

            <div className="mt-4 p-3 text-xs leading-relaxed" style={{ background: "var(--ink2, #f4f6f4)", borderRadius: 6 }}>
              <b>What this does not do.</b> The stored file itself is kept, and so is the usage
              ledger’s record of what was paid to read it. Uploading the same file again works and
              costs nothing to re-process, because the extraction cache is keyed by the file’s
              content rather than by this row.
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
                Cancel
              </button>
              <button
                type="button"
                className="k-btn text-sm px-3 py-1.5"
                style={{ background: "var(--crit)", color: "#fff" }}
                onClick={onConfirm}
                disabled={pending}
              >
                {pending ? "Deleting…" : "Delete document"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
