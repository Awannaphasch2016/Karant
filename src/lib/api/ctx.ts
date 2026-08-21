import "server-only";
import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createClient as createBearerClient } from "@supabase/supabase-js";
import { createClient as createCookieClient } from "@/lib/supabase/server";
import { getCurrentOrg } from "@/lib/org/current";
import { SUPABASE_URL, SUPABASE_PUBLIC_KEY } from "@/lib/supabase/public-env";
import type { Database } from "@/lib/supabase/database.types";
import { getT, translateWith, type Translate } from "@/lib/i18n/dictionary";
import type { V2Ctx } from "@/lib/factory/v2-run";

/**
 * The ONE DOOR context — docs/adr/0006-one-door.md.
 *
 * Every operation lives in a caller-agnostic module under `src/lib/` and takes
 * a `Ctx`: `{ supabase, t, revalidate, getOrgId }`. Two things build one —
 * `apiCtx(request)` from a bearer token for `app/api/v1/...`, and
 * `actionCtx()` from the cookie session for a thin server action. The module
 * cannot tell which it was handed, which is the point: one copy of the logic,
 * two transports, nothing that exists for the browser and silently not for
 * the API. The shape was born as `V2Ctx` in `src/lib/factory/v2-run.ts` and
 * is re-exported under the caller-agnostic name rather than duplicated.
 *
 * -----------------------------------------------------------------------------
 * THE TOKEN IS A SIGNED-IN USER'S ACCESS TOKEN, AND RLS IS THE AUTHORITY
 * -----------------------------------------------------------------------------
 *
 * The bearer client carries the caller's `Authorization: Bearer <access_token>`
 * on every PostgREST request and is built with the PUBLIC key — so these routes
 * grant nothing the same token could not already do against PostgREST directly.
 * A junior who cannot advance a run in the browser cannot advance one here; an
 * agent token minted by 0010 hits the same cage here it hits everywhere. No new
 * authority, a second transport.
 *
 * The token is VERIFIED before any query — `auth.getUser(token)` asks the auth
 * server — because an unverified JWT would still be sent to PostgREST and fail
 * only where a policy reads `auth.uid()`, which reads as "no rows" rather than
 * "who are you". A 401 with a sentence beats an empty list that looks like an
 * empty factory (the KARANT_MCP_ACCESS_TOKEN lesson, from the other direction).
 *
 * -----------------------------------------------------------------------------
 * WHY MIDDLEWARE DOES NOT COVER THESE ROUTES
 * -----------------------------------------------------------------------------
 *
 * The middleware matcher excludes `api/v1` and `api/factory-v2` the same way it
 * excludes `api/ingest`: a headless caller carries no session cookie, so
 * middleware would redirect it to /login with the token unread. These routes
 * fail closed on their own instead — no header, no user, no query.
 *
 * The API answers in English. The interface's two languages are a reader
 * choice carried by a cookie, and a machine caller has no cookie; every
 * message still comes from the dictionary, so nothing here hardcodes a string.
 */

export type Ctx = V2Ctx;

export const apiT: Translate = (key, vars) => translateWith("en", key, vars);

export type ApiAuth =
  | { ok: true; ctx: Ctx; userId: string }
  | { ok: false; response: NextResponse };

function unauthorized(): NextResponse {
  return NextResponse.json(
    { ok: false, message: apiT("factoryV2.api.unauthorized") },
    { status: 401 },
  );
}

export async function apiCtx(request: Request): Promise<ApiAuth> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
  if (!token) return { ok: false, response: unauthorized() };

  const supabase = createBearerClient<Database>(SUPABASE_URL(), SUPABASE_PUBLIC_KEY(), {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user) return { ok: false, response: unauthorized() };

  const ctx: Ctx = {
    supabase,
    t: apiT,
    /* There is no Next page cache to invalidate for a headless caller; the app
       re-reads on navigation. Deliberately a no-op, not a forgotten hook. */
    revalidate: () => {},
    getOrgId: async () => {
      const { data: rows } = await supabase.from("org_members").select("org_id").limit(1);
      return (rows?.[0]?.org_id as string | undefined) ?? null;
    },
  };
  return { ok: true, ctx, userId: data.user.id };
}

/**
 * The cookie-session context for a thin server action. The same shape as
 * `apiCtx` builds, assembled from what the browser already carries: the SSR
 * Supabase client (RLS as the signed-in user), the reader's dictionary, the
 * real `revalidatePath`, and the org the `karant-org` cookie narrows to.
 * Lifted from `app/(app)/factory-v2/actions.ts`, where it was `cookieCtx`.
 */
export async function actionCtx(): Promise<Ctx> {
  return {
    supabase: await createCookieClient(),
    t: await getT(),
    revalidate: revalidatePath,
    getOrgId: async () => (await getCurrentOrg()).current?.org_id ?? null,
  };
}

/** Parse a JSON body, or answer 400 — a bad body must be a sentence, not a 500. */
export async function readJson<T>(
  request: Request,
): Promise<{ ok: true; body: T } | { ok: false; response: NextResponse }> {
  try {
    return { ok: true, body: (await request.json()) as T };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { ok: false, message: apiT("factoryV2.api.badJson") },
        { status: 400 },
      ),
    };
  }
}

/** Lib results carry ok/message; map refusals to 400 so curl -f and drivers can branch. */
export function asResponse(result: { ok: boolean }): NextResponse {
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
