import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";
import { AuthForm } from "../AuthForm";

export const dynamic = "force-dynamic";

export default async function SignupPage() {
  const t = await getT();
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
      turnstileSiteKey={process.env.TURNSTILE_SITE_KEY?.trim() || null}
      footer={
        <>
          {t("auth.signUp.haveAccount")}{" "}
          <Link href="/login" style={{ color: "var(--verify)" }}>
            {t("auth.signUp.signInInstead")}
          </Link>
        </>
      }
    />
  );
}
