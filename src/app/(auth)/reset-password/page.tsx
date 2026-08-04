import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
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
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <AuthCard>
        <AuthCardMark />
        <h1 className="text-xl font-bold mb-1">This link cannot be used</h1>
        <p className="k-muted text-sm">
          A reset link works once, expires after about an hour, and only in the browser that
          requested it. This one is past one of those.
        </p>
        <p className="text-sm mt-5">
          <Link href="/forgot-password" style={{ color: "var(--verify)" }}>
            Request a new link
          </Link>
        </p>
      </AuthCard>
    );
  }

  return <ResetPasswordForm email={user.email ?? ""} />;
}
