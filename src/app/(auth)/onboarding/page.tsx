import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { OnboardingForm } from "./OnboardingForm";

export const dynamic = "force-dynamic";

/**
 * Deliberately outside the `(app)` route group. That layout redirects a user
 * with no org to this page — putting this page inside it would be a redirect
 * loop, and Next.js would return a 500 rather than anything a user could read.
 */
export default async function OnboardingPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/onboarding");

  // Already in an org — there is nothing to onboard. Sending them through the
  // form again would create a second org and orphan the first.
  const { data: whoami } = await supabase.rpc("karant_whoami");
  if (whoami?.[0]) redirect("/projects");

  return <OnboardingForm email={user.email ?? ""} />;
}
