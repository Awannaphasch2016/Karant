"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { InfoPopover } from "@/components/InfoPopover";
import { recalibrate } from "./recalibrate-action";

/**
 * Re-run the work that goes stale without failing.
 *
 * Reports what it DID, not what it attempted. The button this sits beside
 * reported success for work that never ran — five documents left with every
 * chunk unembedded and no error anywhere — so the result line here is always
 * counted after the write, and an error replaces the result rather than
 * appearing next to it.
 */
export function RecalibrateButton({ projectId }: { projectId: string }) {
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  return (
    <div className="flex items-center gap-2 flex-wrap">
      <button
        type="button"
        className="k-btn-ghost text-sm px-3 py-1.5"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setNote(null);
            const r = await recalibrate(projectId);
            setNote({ ok: r.ok, text: r.message });
            if (r.ok) router.refresh();
          })
        }
      >
        {pending ? "Re-calibrating…" : "Re-calibrate"}
      </button>

      <InfoPopover title="What re-calibrate does" ariaLabel="What re-calibrate does">
        <p>Re-runs the work that quietly goes out of date, for this project only:</p>
        <ul className="mt-1 list-disc pl-4 space-y-1">
          <li>
            <strong>Embeds anything unembedded.</strong> A chunk without a vector is findable by
            keyword and invisible to meaning — so an answer can miss it without anything looking
            broken.
          </li>
          <li>
            <strong>Re-runs the pre-upload checks</strong> — another client&apos;s material,
            infrastructure secrets, live share links. A re-uploaded file can introduce these, and
            findings are replaced rather than added to, so a problem you have fixed stops being
            reported.
          </li>
        </ul>
        <p className="mt-2">
          Press it after re-uploading a document, or after an administrator changes a model. It is
          bounded per press and tells you what is left, so a second press is a decision rather than
          a guess.
        </p>
        <p className="mt-2">
          It does <strong>not</strong> re-extract or re-transcribe. Those cost money and re-running
          them silently is not something a button should do.
        </p>
      </InfoPopover>

      {note && (
        <span
          className="text-xs"
          style={note.ok ? undefined : { color: "var(--crit)" }}
        >
          {note.text}
        </span>
      )}
    </div>
  );
}
