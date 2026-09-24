import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { OnboardingForm } from "./OnboardingForm";
import { SignOutButton } from "./SignOutButton";
import { PendingRequests } from "./PendingRequest";
import { myPendingRequests } from "@/lib/org/onboarding";
import { buildCtx } from "@/lib/api/ctx";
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

  /*
    0083 — the organisations that chose to be findable, and the positions a
    person may ASK for.

    Both are read here rather than in the client component: this page is a
    server component with the caller's session, and the directory is gated by
    RLS on `orgs` plus `org_public_directory()`'s own check. Fetching from the
    browser would need a route for something the page already has.

    OWNER IS EXCLUDED from the list on purpose. A stranger asking to own the
    company is not a request anybody wants in a queue, and 0083 refuses owner
    as a secondary role for the neighbouring reason.
  */
  const { data: directoryRows } = await supabase.rpc("org_public_directory");
  const directory = (directoryRows ?? []) as Array<{ id: string; slug: string; name: string }>;

  const { data: roleRows } = directory.length
    ? await supabase.from("org_roles").select("key, label").neq("key", "owner").order("sort")
    : { data: [] as { key: string; label: string }[] };
  /* Deduplicated by key: `org_roles` is per-organisation, so the same nine
     builtins appear once per org and a raw list would repeat them. */
  const roles = [...new Map(
    (roleRows ?? []).map((r) => [r.key as string, { value: r.key as string, label: r.label as string }]),
  ).values()];
  const memberships = orgs ?? [];

  // Already in an org: nothing to onboard. Sending them through the form again
  // would create a second one and orphan the first.
  if (memberships.length > 0 && !error) redirect("/projects");

  /*
    A request already in flight. Shown INSTEAD of the form, because offering
    "create an organisation" to someone waiting on one is how a second, empty
    tenant gets made by a person who thinks nothing happened.

    `org_my_join_request()` rather than a table read with a join to `orgs`: that
    join returned NULL every time, because `orgs` is readable only by members and
    a pending requester is not one. The function returns the slug they typed and
    deliberately does NOT return `org_id` — whether it resolved is the fact 0045
    withholds.
  */
  /*
    EVERY request in flight, not the newest — 0087.

    This was `org_my_join_request()` (singular, `limit 1`), correct while 0045
    allowed one pending request per PERSON. 0087 widened the index to one per
    ORGANISATION, so a person may reasonably be waiting on two clients at once —
    and the singular read would show one of them while silently dropping the
    other, leaving no way to withdraw a request they cannot see. That is the dead
    end 0045 added withdrawal to avoid, reintroduced from the other direction.
  */
  const waiting = await myPendingRequests(await buildCtx({ kind: "cookie" }));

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

        {/*
          THE REQUESTS AND THE FORM, BOTH — not one or the other.

          It used to be a choice: waiting on something meant the form vanished.
          Under 0087 a person may ask several organisations, so hiding the form
          while one request is outstanding would make the second ask impossible —
          and they would have no way to tell that, because the form simply is not
          there.

          The form still carries 0083's reasoning about what it may reveal; what
          changed is only that having asked once no longer ends the conversation.
        */}
        {waiting.length > 0 && (
          <div className="k-card p-7 mb-4">
            <PendingRequests requests={waiting} />
          </div>
        )}
        <OnboardingForm email={user.email ?? ""} directory={directory} roles={roles} />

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
