"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { withdrawJoinRequest } from "./actions";

/**
 * What someone sees between asking and being let in.
 *
 * ---------------------------------------------------------------------------
 * THE ORGANISATION IS NAMED ONLY IF THEY GOT THE SLUG RIGHT
 * ---------------------------------------------------------------------------
 *
 * A pending row exists only when the slug resolved, so by the time this screen
 * renders the name is theirs to know — they successfully addressed it. When
 * there is no row (a wrong slug), `JoinOrgForm` shows the same "request sent"
 * confirmation and this screen never appears, which is what keeps the two cases
 * indistinguishable at the moment of asking.
 *
 * Withdrawing is offered because the alternative is a dead end: without it, a
 * person who typed the wrong slug and got no response has no way to try again —
 * 0042 permits one pending request per organisation, and they cannot see which
 * one they are waiting on.
 */
export function PendingRequest({
  requestId,
  orgName,
  createdAt,
  onWithdrawn,
}: {
  requestId: string;
  orgName: string | null;
  createdAt: string;
  onWithdrawn?: () => void;
}) {
  const t = useT();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div>
      <h1 className="text-xl font-bold mb-2">{t("onboarding.pending.heading")}</h1>
      <p className="k-muted text-sm leading-relaxed">
        {orgName
          ? t("onboarding.pending.body", { org: orgName })
          : t("onboarding.pending.bodyUnknown")}
      </p>
      <p className="k-muted text-[11px] mt-2 k-tabular">
        {t("onboarding.pending.sentAt", {
          when: new Date(createdAt).toLocaleString("en-GB", {
            dateStyle: "short",
            timeStyle: "short",
          }),
        })}
      </p>

      {error && (
        <p
          className="text-sm px-3 py-2 rounded mt-3"
          role="alert"
          style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}
        >
          {error}
        </p>
      )}

      <button
        type="button"
        className="k-btn-ghost px-3 py-2 text-xs mt-4"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await withdrawJoinRequest(requestId);
            if (!r.ok) { setError(r.message); return; }
            onWithdrawn?.();
            router.refresh();
          })
        }
      >
        {pending ? t("onboarding.pending.withdrawing") : t("onboarding.pending.withdraw")}
      </button>
      <p className="k-muted text-[11px] mt-2">{t("onboarding.pending.orCreate")}</p>
    </div>
  );
}
