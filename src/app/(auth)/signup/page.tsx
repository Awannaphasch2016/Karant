import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AuthForm } from "../AuthForm";

export const dynamic = "force-dynamic";

export default async function SignupPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/projects");

  return (
    <AuthForm
      mode="signup"
      // A brand-new account has no org yet, so send it to onboarding rather
      // than to /projects, which would render an empty shell with no
      // explanation of why.
      next="/onboarding"
      turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || null}
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" style={{ color: "var(--verify)" }}>
            Sign in
          </Link>
        </>
      }
    />
  );
}
