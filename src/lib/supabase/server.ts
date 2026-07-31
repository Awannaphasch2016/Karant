import "server-only";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";
import { SUPABASE_URL, SUPABASE_PUBLIC_KEY } from "./public-env";
import type { Database } from "./database.types";

/**
 * The shape `setAll` receives. Declared explicitly because the `cookies` option
 * is a union of the current and deprecated method sets, so TypeScript cannot
 * infer the callback parameter and silently falls back to `any` under
 * `noImplicitAny` — which is an error, not a warning, in this project.
 *
 * Taken from @supabase/ssr's own `SetAllCookies`; if that signature changes,
 * this fails to compile rather than drifting.
 */
type CookiesToSet = { name: string; value: string; options: CookieOptions }[];

/**
 * Server-side Supabase client bound to the caller's session cookie.
 *
 * Always the PUBLIC key — anon or publishable, never service-role and never a
 * direct Postgres connection. The service-role key bypasses every RLS policy,
 * which in this product means one client's engineering IP rendered into another
 * client's screen. Server work that genuinely needs to act outside a user
 * session belongs in the ingest worker, not in a route handler.
 */
export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    SUPABASE_URL(),
    SUPABASE_PUBLIC_KEY(),
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet: CookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // Called from a Server Component, where cookies are read-only.
            // Middleware refreshes the session, so this is safe to swallow.
          }
        },
      },
    },
  );
}
