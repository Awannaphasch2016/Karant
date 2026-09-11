"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { stopChain } from "./actions";

/**
 * Stop a live chain.
 *
 * The same control as `agents/StopButton.tsx`, red and confirmed first, for
 * the same reason: a chain holds spend and produced artifacts, and it sits
 * beside Advance where a misclick should cost a dialog, not a chain.
 *
 * Shown only on a live chain — the same three states `AdvanceChain` renders
 * for, so the two buttons appear and disappear together.
 */
export function StopChain({
  chainId, status, projectId,
}: { chainId: string; status: string; projectId: string }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  if (!["running", "blocked", "planning"].includes(status)) return null;

  return (
    <div className="flex flex-col items-end gap-1.5">
      <button
        type="button"
        className="k-btn-ghost text-xs px-3 py-1.5 shrink-0"
        style={{ color: "var(--crit)", borderColor: "var(--crit)" }}
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            if (!window.confirm(t("chains.stop.confirm"))) return;
            const r = await stopChain(chainId);
            if (!r.ok) { setError(r.message); return; }
            /* A stopped chain is done here -- the project's own page is
               where its remaining work lives, not this run's detail page. */
            router.push(`/projects/${projectId}`);
          })
        }
      >
        {pending ? t("chains.stop.stopping") : t("chains.stop.label")}
      </button>
      {error && (
        <p className="text-xs max-w-sm text-right" role="alert" style={{ color: "var(--crit)" }}>
          {error}
        </p>
      )}
    </div>
  );
}
