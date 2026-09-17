import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";
import { safeNext } from "@/lib/auth/safe-next";
import { AuthForm } from "../AuthForm";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  const t = await getT();

  // The middleware already redirects a signed-in user away from here, but the
  // page must hold on its own: middleware can be bypassed by a direct render
  // path, and this page is the one place an unauthenticated visitor lands.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect(safeNext(next));

  return (
    <AuthForm
      mode="signin"
      next={safeNext(next)}
      initialError={error}
      footer={
        <>
          <Link href="/forgot-password" style={{ color: "var(--verify)" }}>
            {t("auth.signIn.forgot")}
          </Link>
          <br />
          {t("auth.signIn.noAccount")}{" "}
          <Link href="/signup" style={{ color: "var(--verify)" }}>
            {t("auth.signIn.createOne")}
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
