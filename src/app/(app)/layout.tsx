import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getCurrentOrg } from "@/lib/org/current";
import { SidebarNav } from "@/components/SidebarNav";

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
    SCOPED TO ONE ORG, and it was not before.

    RLS already limits this to orgs the reader belongs to, so the old count was
    never a leak — it was a SUM across every membership. The badge said "3" and
    the `/asks` page it points at shows the current org's questions, so a
    two-org reader could open it and find fewer than the badge promised, or none.
  */
  const { count: openAsks } = await supabase
    .from("asks")
    .select("id", { count: "exact", head: true })
    .eq("state", "open")
    .eq("org_id", current.org_id);

  return (
    <div className="flex flex-col md:flex-row min-h-screen">
      <SidebarNav
        userEmail={user.email ?? ""}
        canAnswerAsks={current.can_answer_asks}
        canSeeCosts={current.can_see_costs}
        canManagePeople={current.can_manage_people}
        openAsks={openAsks ?? 0}
        memberships={memberships}
        currentOrgId={current.org_id}
      />
      <main className="flex-1 min-w-0">{children}</main>
    </div>
  );
}
