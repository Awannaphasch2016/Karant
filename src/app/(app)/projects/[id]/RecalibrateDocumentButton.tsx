"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { recalibrateDocument } from "./recalibrate-action";
import { useT } from "@/lib/i18n/provider";

/**
 * Re-calibrate ONE document, from its own row.
 *
 * ---------------------------------------------------------------------------
 * WHY PER-ROW AND NOT JUST THE PROJECT BUTTON
 * ---------------------------------------------------------------------------
 *
 * The project-wide button is bounded at 600 chunks a press, and it works through
 * the backlog in id order. So the one file someone has just re-uploaded can sit
 * behind several hundred chunks belonging to files they did not touch — measured
 * on this corpus, four presses to clear 1,825. Pressing a button repeatedly and
 * watching a number to find out whether it has reached your file yet is not a
 * workflow. This goes straight at the row.
 *
 * ---------------------------------------------------------------------------
 * THE RESULT REPLACES THE LABEL, IT DOES NOT SIT BESIDE IT
 * ---------------------------------------------------------------------------
 *
 * A table row has no room for a sentence, and 52 rows each holding a stale
 * outcome would be unreadable. The outcome appears under the button, for this
 * row only, and an error is shown in the critical colour rather than folded into
 * the same grey as a success — the whole reason this control exists is that its
 * predecessor reported success it had not earned.
 *
 * Shown on every row, including rows with nothing to embed: re-running the
 * pre-upload gates after a re-upload is a legitimate reason to press it, and a
 * button that appears only when work is outstanding cannot be used to check
 * that none is.
 */
export function RecalibrateDocumentButton({
  documentId,
  filename,
}: {
  documentId: string;
  filename: string;
}) {
  const t = useT();
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        aria-label={t("recalibrate.docAria", { filename })}
        title={t("recalibrate.docTitle")}
        className="k-btn-ghost text-xs px-2 py-1 whitespace-nowrap"
        style={{ color: "var(--muted)" }}
        disabled={pending}
        onClick={() =>
          start(async () => {
            setNote(null);
            const r = await recalibrateDocument(documentId);
            setNote({ ok: r.ok, text: r.message });
            if (r.ok) router.refresh();
          })
        }
      >
        {pending ? t("recalibrate.working") : t("recalibrate.label")}
      </button>

      {note && (
        <span
          className="text-[11px] leading-snug text-right max-w-[13rem]"
          style={note.ok ? { color: "var(--muted)" } : { color: "var(--crit)" }}
        >
          {note.text}
        </span>
      )}
    </div>
  );
}
