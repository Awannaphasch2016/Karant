"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { withdrawJoinRequest } from "./actions";
import type { PendingRequest as PendingRequestRow } from "@/lib/org/onboarding";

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
  askedFor = null,
  showCreateHint = true,
}: {
  requestId: string;
  slug: string;
  createdAt: string;
  onWithdrawn?: () => void;
  /* The position they asked for — advisory, and 0083 is explicit that the
     approver picks the role. Shown so a person can see what they requested,
     never as a promise about what they will get. */
  askedFor?: string | null;
  /* Suppressed on every card but the last when several are listed. */
  showCreateHint?: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div>
      <p className="k-muted text-sm leading-relaxed">
        {t("onboarding.pending.body", { slug })}
      </p>
      <p className="k-muted text-[11px] mt-2 leading-relaxed">
        {t("onboarding.pending.sameEitherWay")}
      </p>
      {askedFor && (
        <p className="k-muted text-[11px] mt-2">
          {t("onboarding.pending.askedFor", { role: askedFor })}
        </p>
      )}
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
      {showCreateHint && (
        <p className="k-muted text-[11px] mt-2">{t("onboarding.pending.orCreate")}</p>
      )}
    </div>
  );
}

/**
 * EVERY request in flight — 0087.
 *
 * -----------------------------------------------------------------------------
 * WHY THE PLURAL EXISTS AT ALL
 * -----------------------------------------------------------------------------
 *
 * 0045 allowed one pending request per PERSON, so a single card was the whole
 * truth. 0087 widened the index to one per ORGANISATION — a person may be waiting
 * on two clients at once — and a screen built on the singular would render one of
 * them and silently drop the rest. The dropped ones could not be withdrawn,
 * because nothing on screen said they were there.
 *
 * It is a list even when there is one item. A component that switches layout at
 * two is a component whose common case is never the one anybody looks at.
 *
 * EVERY CARD STILL SHOWS ONLY THE SLUG THE PERSON TYPED. The reasoning in
 * `PendingRequest` above is unchanged and is the reason `myPendingRequests` does
 * not return `org_id`: a real slug resolving and a nonsense one not resolving is
 * the one-step oracle 0045 withheld and 0083 closed at the grant level.
 */
export function PendingRequests({ requests }: { requests: PendingRequestRow[] }) {
  const t = useT();

  if (requests.length === 0) return null;

  return (
    <div>
      <h1 className="text-xl font-bold mb-2">
        {requests.length === 1
          ? t("onboarding.pending.heading")
          : t("onboarding.pending.headingMany", { count: requests.length })}
      </h1>

      <ul className="flex flex-col gap-4">
        {requests.map((r, i) => (
          <li
            key={r.id}
            /* A rule BETWEEN cards rather than around each: several bordered
               boxes inside a bordered card is three nested frames for one list. */
            className={i > 0 ? "pt-4 border-t" : undefined}
            style={i > 0 ? { borderColor: "var(--line)" } : undefined}
          >
            <PendingRequest
              requestId={r.id}
              slug={r.requestedSlug}
              createdAt={r.createdAt}
              askedFor={r.requestedRole}
              /* The "or create one instead" line belongs to the SCREEN, not to
                 each row — repeated under every card it reads as an instruction
                 to create one organisation per pending request. */
              showCreateHint={i === requests.length - 1}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
