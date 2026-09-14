"use client";

import { useState, useTransition } from "react";
import { useT } from "@/lib/i18n/provider";
import { stopRun } from "./actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";

/**
 * Stop a live run.
 *
 * Red, and it asks first. A run holds spend and produced artifacts, and the
 * button sits in a list where the row above and the row below look identical —
 * a misclick should cost a dialog, not a run.
 *
 * It appears ONLY on a live run. Rendering it disabled on a finished one would
 * invite the question "why can I not stop this", which has a boring answer
 * nobody needs to ask.
 */
export function StopButton({ runId, status }: { runId: string; status: string }) {
  const t = useT();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  if (!["queued", "running", "blocked_ask"].includes(status)) return null;

  return (
    <>
      <button
        type="button"
        className="k-btn-ghost text-xs px-3 py-1.5 shrink-0"
        style={{ color: "var(--crit)", borderColor: "var(--crit)" }}
        disabled={pending}
        onClick={() => setAsking(true)}
      >
        {pending ? t("agents.stop.stopping") : t("agents.stop.label")}
      </button>
      <ConfirmDialog
        open={asking}
        tone="destructive"
        title={t("agents.stop.title")}
        body={t("agents.stop.confirm")}
        confirmLabel={t("agents.stop.label")}
        busy={pending}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          start(async () => {
            setError(null);
            const r = await stopRun(runId);
            if (!r.ok) setError(r.message);
          });
        }}
      />
      {error && (
        <p className="text-xs mt-1 w-full" role="alert" style={{ color: "var(--crit)" }}>
          {error}
        </p>
      )}
    </>
  );
}
