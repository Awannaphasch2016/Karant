import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SidebarNav } from "@/components/SidebarNav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: whoami } = await supabase.rpc("karant_whoami");
  const me = whoami?.[0];

  // Signed in but attached to no org. Sending them to the app shell would show
  // an empty product with no explanation of why.
  if (!me) redirect("/onboarding");

  const { count: openAsks } = await supabase
    .from("asks")
    .select("id", { count: "exact", head: true })
    .eq("state", "open");

  return (
    <div className="flex flex-col md:flex-row min-h-screen">
      <SidebarNav
        userEmail={user.email ?? ""}
        canAnswerAsks={me.can_answer_asks}
        canSeeCosts={me.can_see_costs}
        canManagePeople={me.can_manage_people}
        openAsks={openAsks ?? 0}
      />
      <main className="flex-1 min-w-0">{children}</main>
    </div>
  );
}
