import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/dictionary";
import { AuthCard, AuthCardMark } from "../AuthCard";
import { ResetPasswordForm } from "./ResetPasswordForm";

export const dynamic = "force-dynamic";

/**
 * Set a new password.
 *
 * ---------------------------------------------------------------------------
 * REACHED ONLY THROUGH `/auth/callback`, AND IT SAYS SO WHEN IT IS NOT
 * ---------------------------------------------------------------------------
 *
 * The recovery link goes to `/auth/callback`, which exchanges its single-use
 * code for a session and forwards here. So by the time this renders there is a
 * user — and if there is not, the link expired, was already spent, or was opened
 * in a different browser than the one that asked for it.
 *
 * Rendering the form anyway would be the wrong failure: someone types a new
 * password twice, presses the button, and only then learns it was never going to
 * work. The check below is not the security boundary — `updateUser` refuses
 * without a session regardless — it is the difference between an explanation and
 * a dead end.
 *
 * This page is PUBLIC in the middleware for the same reason. Left private, an
 * expired link would bounce to `/login` with no hint of what happened.
 */
export default async function ResetPasswordPage() {
  const t = await getT();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <AuthCard>
        <AuthCardMark />
        <h1 className="text-xl font-bold mb-1">{t("auth.reset.deadTitle")}</h1>
        <p className="k-muted text-sm">
          {t("auth.reset.deadBody")}
        </p>
        <p className="text-sm mt-5">
          <Link href="/forgot-password" style={{ color: "var(--verify)" }}>
            {t("auth.reset.requestNew")}
          </Link>
        </p>
      </AuthCard>
    );
  }

  return <ResetPasswordForm email={user.email ?? ""} />;
}
