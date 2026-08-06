"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { withdrawJoinRequest } from "./actions";

/**
 * What someone sees between asking and being let in.
 *
 * ---------------------------------------------------------------------------
 * IT SHOWS THE SLUG THEY TYPED, AND NEVER THE ORGANISATION'S NAME
 * ---------------------------------------------------------------------------
 *
 * An earlier version tried to name the organisation and could not: `orgs` is
 * readable only by members (0001) and a pending requester is not one, so the
 * embedded join returned NULL every time — measured, not reasoned about.
 *
 * Fetching it with a definer function would have worked and would have been
 * wrong. This screen renders for a slug that matched nothing exactly as it does
 * for one that matched (0045), and naming the organisation would break that by
 * confirming a guess resolved to something real. The slug is what the person
 * typed, it is the only thing they can check against a colleague, and it tells
 * nobody anything they did not already supply.
 *
 * Withdrawing is offered because the alternative is a dead end. 0045 permits one
 * pending request PER PERSON, so a mistyped slug would otherwise leave someone
 * waiting forever on nothing, with no way to ask again — and no way to tell,
 * because a wrong slug renders this exact screen.
 */
export function PendingRequest({
  requestId,
  slug,
  createdAt,
  onWithdrawn,
}: {
  requestId: string;
  slug: string;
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
        {t("onboarding.pending.body", { slug })}
      </p>
      <p className="k-muted text-[11px] mt-2 leading-relaxed">
        {t("onboarding.pending.sameEitherWay")}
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
