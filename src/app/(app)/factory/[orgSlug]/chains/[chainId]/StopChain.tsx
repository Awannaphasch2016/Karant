"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { stopChain } from "./actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";

/**
 * Stop a live chain.
 *
 * The same control as `agents/StopButton.tsx`, red and confirmed first, for
 * the same reason: a chain holds spend and produced artifacts, and a misclick
 * should cost a dialog, not a chain.
 *
 * Shown only on a live chain — the same three states `AdvanceChain` renders
 * for, so the two controls appear and disappear together.
 *
 * -----------------------------------------------------------------------------
 * IT LIVES IN THE HEADER ROW NOW, AND THAT CHANGES ITS SHAPE
 * -----------------------------------------------------------------------------
 *
 * Moved 2026-09-14 from the foot of the page to the end of the roll-up —
 * engine, status, spend, position, stops planned, stop. The row is what the
 * chain IS at a glance, and the one thing you can do to the whole chain now
 * finishes that sentence rather than waiting three sections below it.
 *
 * Two consequences, and both are in the markup rather than in a wrapper:
 *
 *   A FRAGMENT, NOT A COLUMN. It used to own a `flex flex-col items-end` box,
 *   which inside a wrapping chip row would have been a column of one sitting on
 *   a baseline nothing else shares. The button is now a direct child of that
 *   row, and the error takes `w-full` so it forces its own line under it — a
 *   sentence wedged between two chips is unreadable.
 *
 *   IT MUST NOT READ AS A CHIP. Every other item in that row is a STATE; this
 *   one is an ACT, and the row already carries a crit-coloured chip ("5 stops
 *   planned"), so colour alone cannot separate them. The border does it: no
 *   chip in this product has one except `k-chip-quiet`, which is never red.
 */
export function StopChain({
  chainId, status, projectId,
}: { chainId: string; status: string; projectId: string }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  if (!["running", "blocked", "planning"].includes(status)) return null;

  return (
    <>
      <button
        type="button"
        /* Sized to sit ON the chips' line rather than above and below it. The
           dialog is what makes a small destructive control safe, and it has
           one. */
        className="k-btn-ghost text-[11px] px-2.5 py-1 shrink-0 ml-1"
        style={{ color: "var(--crit)", borderColor: "var(--crit)" }}
        disabled={pending}
        onClick={() => setAsking(true)}
      >
        {pending ? t("chains.stop.stopping") : t("chains.stop.label")}
      </button>
      <ConfirmDialog
        open={asking}
        tone="destructive"
        title={t("chains.stop.title")}
        body={t("chains.stop.confirm")}
        /* The trigger's own words, so there is something to check intent
           against. `confirm()` could only ever say OK. */
        confirmLabel={t("chains.stop.label")}
        busy={pending}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          start(async () => {
            setError(null);
            const r = await stopChain(chainId);
            if (!r.ok) { setError(r.message); return; }
            /* A stopped chain is done here -- the project's own page is
               where its remaining work lives, not this run's detail page. */
            router.push(`/projects/${projectId}`);
          });
        }}
      />
      {/* `w-full` so a refusal wraps onto its own line instead of being wedged
          between two chips at 11px. */}
      {error && (
        <p className="text-xs w-full" role="alert" style={{ color: "var(--crit)" }}>
          {error}
        </p>
      )}
    </>
  );
}
