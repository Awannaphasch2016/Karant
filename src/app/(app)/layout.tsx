import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentOrg } from "@/lib/org/current";
import { SidebarNav } from "@/components/SidebarNav";
import { GetStartedPanel } from "@/components/GetStartedPanel";
import { countWaiting } from "@/lib/workflow/attention";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  /*
    `whoami?.[0]` until 2026-08-06. `karant_whoami()` returns one row per
    membership and had no ORDER BY, so with more than one org "row zero" was
    whatever Postgres returned and could differ between two requests in the same
    session — the nav's permissions with it. 0046 ordered the function;
    `getCurrentOrg` resolves the `karant-org` cookie against those rows.
  */
  const { current, memberships } = await getCurrentOrg();

  // Signed in but attached to no org. Sending them to the app shell would show
  // an empty product with no explanation of why.
  if (!current) redirect("/onboarding");

  /*
    SCOPED TO ONE ORG, and it was not before — the old count was a SUM across
    every membership. It counted `asks` rows; it now counts WORKFLOWS waiting
    on a person (an open ask, an unopened gate, a pending decision), which is
    what `/waiting` lists, so the chip and the page agree.
  */
  const waiting = await countWaiting(supabase, current.org_id);

  return (
    <div className="flex flex-col md:flex-row min-h-screen">
      <SidebarNav
        userEmail={user.email ?? ""}
        canAnswerAsks={current.can_answer_asks}
        canSeeCosts={current.can_see_costs}
        canManagePeople={current.can_manage_people}
        openAsks={waiting}
        memberships={memberships}
        currentOrgId={current.org_id}
      />
      <main className="flex-1 min-w-0">
        {/* The onboarding checklist rides ABOVE every signed-in page,
           because the run it describes crosses four surfaces and nothing
           on a single route can hold a place across them. It renders
           nothing once dismissed. */}
        <GetStartedPanel />
        {children}
      </main>
    </div>
  );
}
