"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/lib/i18n/provider";
import { acceptInvite } from "@/app/(app)/admin/invite-actions";

/**
 * The one button that joins — 0086.
 *
 * A BUTTON, NOT AN AUTOMATIC ACCEPT ON PAGE LOAD. 0084 kept consent as the
 * virtue of doing multi-org by asking rather than by being added: nobody lands in
 * another company's organisation without having pressed something. A page that
 * joined on render would throw that away, and would also mean a link preview
 * fetcher could accept an invitation on somebody's behalf.
 */
export function AcceptInvite({ token }: { token: string }) {
  const t = useT();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  return (
    <div className="mt-4">
      {error && (
        <p
          className="text-sm px-3 py-2 rounded mb-3"
          role="alert"
          style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}
        >
          {error}
        </p>
      )}
      <button
        type="button"
        className="k-btn text-sm px-4 py-2"
        disabled={pending}
        onClick={() =>
          start(async () => {
            setError(null);
            const r = await acceptInvite(token);
            if (!r.ok) { setError(r.message); return; }
            /*
              `router.refresh()` BEFORE the push, so the app shell re-reads the
              membership it is about to need. Without it the destination renders
              against a cached layout that still believes this person has no
              organisation, and redirects them straight back to /onboarding.
            */
            router.refresh();
            router.push("/projects");
          })
        }
      >
        {pending ? t("invites.accept.joining") : t("invites.accept.join")}
      </button>
    </div>
  );
}
