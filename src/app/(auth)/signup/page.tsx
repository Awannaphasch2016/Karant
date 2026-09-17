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
      footer={
        <>
          {t("auth.signUp.haveAccount")}{" "}
          <Link href="/login" style={{ color: "var(--verify)" }}>
            {t("auth.signUp.signInInstead")}
          </Link>
          <br />
          {/* THE WAY IN FOR SOMEBODY WHO HAS NOTHING.

              `/tutorial` (#116) is the zero-credential onboarding page, and it
              is public for exactly this reader. It linked OUT to sign-up and
              sign-in and nothing anywhere linked back, so it only ever opened
              for a person somebody had already sent the URL to — which is the
              one person who did not need it. */}
          <Link href="/tutorial" style={{ color: "var(--verify)" }}>
            {t("tutorial.linkFromAuth")}
          </Link>
        </>
      }
    />
  );
}
