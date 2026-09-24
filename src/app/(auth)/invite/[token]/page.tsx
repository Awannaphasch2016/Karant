import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { buildCtx } from "@/lib/api/ctx";
import { peekInvite } from "@/lib/org/invites";
import { parseInviteToken } from "@/lib/org/invite-shape";
import { getT } from "@/lib/i18n/dictionary";
import { AcceptInvite } from "./AcceptInvite";

export const dynamic = "force-dynamic";

/**
 * TAKING UP AN INVITATION — 0086.
 *
 * -----------------------------------------------------------------------------
 * PUBLIC, AND IT SAYS WHAT IT IS WITHOUT SAYING WHOSE
 * -----------------------------------------------------------------------------
 *
 * In the `(auth)` group and listed in `PUBLIC_PATHS`, because a link from a
 * mailbox opens in whatever browser is nearest and a bare redirect to
 * `/login?next=/invite/krnt_inv_…` gives a person no idea what they are being
 * asked to sign in FOR. That is indistinguishable from phishing, and the right
 * response to phishing is not to sign in.
 *
 * SO THE SIGNED-OUT PAGE NAMES KARANT AND NOT THE CLIENT. `org_invite_peek` is
 * granted to `authenticated` only — 0086's header records that the first version
 * granted `anon` too, and that `karant_lock_down_routines()` (0011) revoked it on
 * the next line because anon holds no routine grants on this database. Rather
 * than step over that invariant, the signed-out state says "you have been invited
 * to an organisation on Karant; sign in to see which one" — which is not a
 * mystery, and reveals less than the original design did: a stranger who
 * intercepts a link learns nothing about which client it belongs to.
 *
 * ONCE SIGNED IN it names the organisation and the position, and NEVER the
 * invited address — a forwarded link would otherwise disclose a third party's
 * mailbox. A wrong account is told so in its own word (`wrong_account`) rather
 * than being told the invitation does not exist.
 */
export default async function InvitePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const t = await getT();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  /*
    ONLY ASKED WHEN THERE IS SOMEBODY TO ASK FOR. `org_invite_peek` is
    authenticated-only, so calling it signed-out would return `not_found` for a
    perfectly good invitation — and that is the one sentence this page must never
    show for a valid link, because it sends the person to ask somebody to
    investigate a non-bug.
  */
  const peek = user ? await peekInvite(await buildCtx({ kind: "cookie" }), token) : null;

  /*
    THE TOKEN IS VALIDATED LOCALLY EVEN WHEN SIGNED OUT, so a mangled paste is
    told it is mangled rather than being invited to sign in and find out. Shape
    only — this says nothing about whether the invitation exists.
  */
  const wellFormed = parseInviteToken(token) !== null;

  if (!user) {
    return (
      <main className="min-h-screen px-4 py-10 flex items-start justify-center">
        <div className="k-card p-6 max-w-lg w-full">
          {!wellFormed ? (
            <>
              <h1 className="text-xl font-bold mb-2">{t("invites.accept.problemHeading")}</h1>
              <p className="k-muted text-sm leading-relaxed">{t("invites.accept.notFound")}</p>
            </>
          ) : (
            <>
              <h1 className="text-xl font-bold mb-1">{t("invites.accept.signedOutHeading")}</h1>
              <p className="k-muted text-sm leading-relaxed">{t("invites.accept.signedOutBody")}</p>
              <div className="mt-4 flex gap-2 flex-wrap">
                <Link
                  href={`/login?next=${encodeURIComponent(`/invite/${token}`)}`}
                  className="k-btn text-sm px-3 py-2"
                >
                  {t("invites.accept.signIn")}
                </Link>
                <Link
                  href={`/signup?next=${encodeURIComponent(`/invite/${token}`)}`}
                  className="k-btn-ghost text-sm px-3 py-2"
                >
                  {t("invites.accept.register")}
                </Link>
              </div>
              <p className="k-muted text-[11px] mt-3 leading-relaxed">
                {t("invites.accept.mustMatch")}
              </p>
            </>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen px-4 py-10 flex items-start justify-center">
      <div className="k-card p-6 max-w-lg w-full">
        {!peek?.ok ? (
          <>
            <h1 className="text-xl font-bold mb-2">{t("invites.accept.problemHeading")}</h1>
            <p className="k-muted text-sm leading-relaxed">{peek?.message}</p>
            {/*
              A LAPSED LINK IS NOT A DEAD END. The person was invited by somebody
              who wanted them here; telling them only "this expired" leaves them
              with nothing to do. Asking to join is the door that is still open,
              and a private organisation still takes a request from somebody who
              knows the slug (0083).
            */}
            <div className="mt-4 flex gap-2 flex-wrap">
              <Link href="/onboarding" className="k-btn text-sm px-3 py-2">
                {t("invites.accept.askInstead")}
              </Link>
              <Link href="/login" className="k-btn-ghost text-sm px-3 py-2">
                {t("invites.accept.signIn")}
              </Link>
            </div>
          </>
        ) : (
          <>
            <h1 className="text-xl font-bold mb-1">
              {t("invites.accept.heading", { org: peek.orgName })}
            </h1>
            <p className="k-muted text-sm leading-relaxed">
              {t("invites.accept.body", { org: peek.orgName, role: peek.roleLabel })}
            </p>
            <p className="k-muted text-[11px] mt-2 k-tabular">
              {t("invites.accept.expires", {
                when: new Date(peek.expiresAt).toLocaleString("en-GB", {
                  dateStyle: "medium",
                  timeStyle: "short",
                }),
              })}
            </p>

            <AcceptInvite token={token} />
          </>
        )}
      </div>
    </main>
  );
}
