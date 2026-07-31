import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AuthForm } from "../AuthForm";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;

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
      // Read on the SERVER and passed down. It is public by design — Cloudflare
      // shows it in the widget markup — but reading it here keeps the client
      // component free of `process.env`, which Next.js only inlines for a
      // full static member expression and silently leaves undefined otherwise.
      turnstileSiteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || null}
      footer={
        <>
          No account yet?{" "}
          <Link href="/signup" style={{ color: "var(--verify)" }}>
            Create one
          </Link>
        </>
      }
    />
  );
}

/**
 * Only same-site absolute paths are honoured. `next=https://evil.example` or
 * `next=//evil.example` would otherwise turn sign-in into an open redirect that
 * looks like it came from us.
 */
function safeNext(next: string | undefined): string {
  if (!next) return "/projects";
  if (!next.startsWith("/") || next.startsWith("//")) return "/projects";
  return next;
}
