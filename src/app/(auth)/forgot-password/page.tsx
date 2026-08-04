import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ForgotPasswordForm } from "./ForgotPasswordForm";

export const dynamic = "force-dynamic";

/**
 * Ask for a password reset link.
 *
 * A signed-in visitor is sent away, for the same reason the login page does it:
 * they do not need this, and if they want to change a password they can do it
 * while authenticated. Landing here with a session and getting an email would be
 * a confusing detour.
 */
export default async function ForgotPasswordPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) redirect("/projects");

  return (
    <ForgotPasswordForm
      /*
        Read on the SERVER and passed down — Next.js only inlines
        `process.env.X` for a full static member expression, and a client
        component reading it any other way gets `undefined` silently.
      */
      turnstileSiteKey={process.env.TURNSTILE_SITE_KEY?.trim() || null}
    />
  );
}
