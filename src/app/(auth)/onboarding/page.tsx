import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { OnboardingForm } from "./OnboardingForm";
import { SignOutButton } from "./SignOutButton";
import { PendingRequest } from "./PendingRequest";
import { getT } from "@/lib/i18n/dictionary";

export const dynamic = "force-dynamic";

/**
 * Deliberately outside the `(app)` route group. That layout redirects a user
 * with no org to this page — putting this page inside it would be a redirect
 * loop, and Next.js returns a 500 rather than anything a user could read.
 */
export default async function OnboardingPage() {
  const supabase = await createClient();
  const t = await getT();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/onboarding");

  /*
    `my_org_list()` from 0007, not `karant_whoami()`.

    whoami returns at most ONE org — it is `select ... from org_members where
    user_id = auth.uid()` with no aggregation, so a user in two orgs gets an
    arbitrary one. That is fine for the app shell, which is single-org today,
    and wrong for a page whose job is to show you what you already have.
  */
  const { data: orgs, error } = await supabase.rpc("my_org_list");
  const memberships = orgs ?? [];

  // Already in an org: nothing to onboard. Sending them through the form again
  // would create a second one and orphan the first.
  if (memberships.length > 0 && !error) redirect("/projects");

  /*
    A request already in flight. Shown INSTEAD of the form, because offering
    "create an organisation" to someone waiting on one is how a second, empty
    tenant gets made by a person who thinks nothing happened.

    `orgs` is readable here: the pending row exists only when the slug resolved,
    so the name is already theirs to know. A wrong slug creates no row, this
    branch never runs, and the two cases stay indistinguishable at the moment of
    asking — which is the whole point of 0042.
  */
  const { data: pendingRows } = await supabase
    .from("org_join_requests")
    .select("id, created_at, org_id, orgs(name)")
    .eq("state", "pending")
    .order("created_at", { ascending: false })
    .limit(1);
  const waiting = pendingRows?.[0];

  return (
    <main className="min-h-screen px-4 py-6">
      <div className="max-w-md mx-auto">
        {/* Sign out, top right — the way out for anyone who lands here on the
            wrong account. Without it this page is a trap: no nav, and the app
            shell redirects you straight back. */}
        <div className="flex items-center justify-between mb-6">
          <span className="k-mono text-[11px] k-muted truncate">{user.email}</span>
          <SignOutButton />
        </div>

        {waiting ? (
          <div className="k-card p-7">
            <PendingRequest
              requestId={waiting.id as string}
              orgName={
                (waiting as { orgs?: { name?: string } | null }).orgs?.name ?? null
              }
              createdAt={waiting.created_at as string}
            />
          </div>
        ) : (
          <OnboardingForm email={user.email ?? ""} />
        )}

        {error && (
          <p className="k-muted text-xs mt-4 text-center">
            {t("onboarding.orgCheckFailed", { error: error.message })}
          </p>
        )}

        {/*
          Unreachable while the redirect above is in place, and kept because the
          redirect is the thing most likely to be relaxed later — an invite flow
          lands a user here already belonging somewhere.
        */}
        {memberships.length > 0 && (
          <section className="k-card p-5 mt-6">
            <h2 className="text-sm font-bold mb-2">
              {memberships.length === 1
                ? t("onboarding.alreadyOne")
                : t("onboarding.alreadyMany", { count: memberships.length })}
            </h2>
            <ul className="flex flex-col gap-2">
              {memberships.map((o) => (
                <li key={o.org_id} className="flex items-baseline justify-between gap-3">
                  <span>
                    <span className="font-medium">{o.name}</span>{" "}
                    <span className="k-mono text-[11px] k-muted">{o.slug}</span>
                  </span>
                  <span className="k-chip k-chip-quiet">{o.role}</span>
                </li>
              ))}
            </ul>
            <Link href="/projects" className="k-btn px-4 py-2 text-sm mt-4 inline-block">
              {t("onboarding.goToProjects")}
            </Link>
          </section>
        )}
      </div>
    </main>
  );
}
