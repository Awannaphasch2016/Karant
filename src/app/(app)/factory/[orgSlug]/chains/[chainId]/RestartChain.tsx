"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { restartChain } from "./actions";
import { ConfirmDialog } from "@/components/ConfirmDialog";

/**
 * Run the same request again, from the first workflow.
 *
 * -----------------------------------------------------------------------------
 * IT MAKES A NEW CHAIN, AND THE COPY HAS TO SAY SO
 * -----------------------------------------------------------------------------
 *
 * `restartChain` in `chains/ops.ts` carries the reasoning: a reset in place
 * would destroy this chain's runs — the notes, the artifacts, the per-station
 * spend — and would inherit its own spend against the same ceiling, so it could
 * refuse to move on the first press. A new row has neither problem.
 *
 * That makes the address change, which is the one thing a person pressing
 * "restart" does not expect. So the dialog says it before anything is written,
 * in the two terms that actually matter to them: this chain KEEPS what it
 * produced, and the new one spends from zero.
 *
 * -----------------------------------------------------------------------------
 * AMBER, NOT RED
 * -----------------------------------------------------------------------------
 *
 * It sits beside Stop, which is `--crit`. Two red buttons side by side is a
 * misclick waiting to happen, and they are not the same kind of act: Stop ends
 * a chain and cannot be undone, restart spends money and destroys nothing.
 * `--stale` is the token this product already uses for "this costs" — the same
 * one on `chains.advanceCosts` beside Run to the next stop.
 */
export function RestartChain({
  chainId, status,
}: { chainId: string; status: string }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);

  /*
    OFFERED ON A CHAIN THAT HAS RUN, WHICH IS NOT THE SAME SET AS STOP'S.

    `planning` is excluded — the module refuses it, because a chain that never
    ran has no validated plan and "restart" would mean "start", which already
    has its own control. Everything else is fair: a `done` chain is the most
    ordinary thing to want to run again, and a `failed` one the second most.
  */
  if (status === "planning") return null;

  return (
    <>
      <button
        type="button"
        className="k-btn-ghost text-[11px] px-2.5 py-1 shrink-0"
        style={{ color: "var(--stale)", borderColor: "var(--stale)" }}
        disabled={pending}
        onClick={() => setAsking(true)}
      >
        {pending ? t("chains.restart.restarting") : t("chains.restart.label")}
      </button>
      {/* SPEND, not destructive: it starts a new chain and stands the old one
          down whole. Nothing is deleted, so red would overstate it. */}
      <ConfirmDialog
        open={asking}
        tone="spend"
        title={t("chains.restart.title")}
        body={t("chains.restart.confirm")}
        confirmLabel={t("chains.restart.label")}
        busy={pending}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          start(async () => {
            setError(null);
            const r = await restartChain(chainId);
            if (!r.ok) { setError(r.message); return; }
            /*
              STRAIGHT TO THE NEW CHAIN. Leaving the reader on the old one —
              now abandoned, still showing its stations — would be the same
              silence as a control that reports success and changes nothing.

              `orgSlug` comes back from the module because a bearer caller has
              no URL to read it from. It is null only if the project's org could
              not be read, and a refresh of this page is then the honest
              fallback: the new chain exists and the chains list will show it.
            */
            if (r.orgSlug) router.push(`/factory/${r.orgSlug}/chains/${r.chainId}`);
            else router.refresh();
          });
        }}
      />
      {/* Its own line, like StopChain's — a sentence wedged between two chips
          at 11px is unreadable. */}
      {error && (
        <p className="text-xs w-full" role="alert" style={{ color: "var(--crit)" }}>
          {error}
        </p>
      )}
    </>
  );
}
