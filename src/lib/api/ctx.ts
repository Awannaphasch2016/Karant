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
import { resolveStationProvider } from "@/lib/factory/v2-virtual";

/**
 * The ONE DOOR context — docs/adr/0006-one-door.md.
 *
 * Every operation lives in a caller-agnostic module under `src/lib/` and takes
 * a `Ctx`: `{ supabase, t, revalidate, getOrgId }`. ONE thing builds one —
 * `buildCtx(credential)` — and the parameter names the only thing that differs
 * between callers: the credential is a COOKIE (a thin server action, the
 * browser's session) or a BEARER token (`app/api/v1/...`, a headless caller).
 * Until 2026-08-21 these were two builders (cookie and bearer, named apart), whose
 * four differences all stem from that one cause; two unrelated names hid it.
 * The module cannot tell which it was handed, which is the point: one copy of
 * the logic, two transports, nothing that exists for the browser and silently
 * not for the API. The shape was born as `V2Ctx` in `src/lib/factory/v2-run.ts`
 * and is re-exported under the caller-agnostic name rather than duplicated.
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

/** What the caller presented. The ONE cause behind every field difference below. */
export type Credential = { kind: "cookie" } | { kind: "bearer"; token: string };

export const apiT: Translate = (key, vars) => translateWith("en", key, vars);

/** A bearer credential that names nobody. Status 401; the message is the dictionary sentence. */
export class CtxError extends Error {
  readonly status = 401 as const;
  constructor() {
    super(apiT("factoryV2.api.unauthorized"));
    this.name = "CtxError";
  }
}

/** The token from an `Authorization: Bearer …` header, or "" when absent. */
export function bearerToken(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  return header.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
}

/** The 401 JSON for a `CtxError`; null for anything else, so a real fault still throws. */
export function ctxErrorResponse(e: unknown): NextResponse | null {
  if (!(e instanceof CtxError)) return null;
  return NextResponse.json({ ok: false, message: e.message }, { status: e.status });
}

/**
 * Build the context for one caller. Throws `CtxError` on a missing or
 * unverifiable bearer token — BEFORE any query, so a bad token is "who are
 * you" and never "no rows". A cookie caller never throws here: the SSR client
 * carries whatever session the browser has, and RLS answers for it.
 */
export async function buildCtx(credential: Credential): Promise<Ctx> {
  const bearer = credential.kind === "bearer";

  let supabase: Ctx["supabase"];
  if (bearer) {
    if (!credential.token) throw new CtxError();
    const client = createBearerClient<Database>(SUPABASE_URL(), SUPABASE_PUBLIC_KEY(), {
      global: { headers: { Authorization: `Bearer ${credential.token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await client.auth.getUser(credential.token);
    if (error || !data?.user) throw new CtxError();
    supabase = client;
  } else {
    supabase = await createCookieClient();
  }

  /* Every field below differs between the two kinds for the SAME reason — the
     credential — and each line says how:
     - supabase: a bearer client carrying the token on every request, or the
       SSR cookie client; RLS as the signed-in user either way.
     - t: a machine caller has no locale cookie, so the API answers in English;
       a browser reader gets the dictionary in the language they chose.
     - revalidate: a thin action invalidates the Next page cache for real; a
       headless caller has no page cache, so a no-op — deliberate, not forgotten.
     - getOrgId: the browser's `karant-org` cookie narrows to one org; a bearer
       caller has no cookie, so Postgres answers with the membership it sees. */
  return {
    supabase,
    t: bearer ? apiT : await getT(),
    revalidate: bearer ? () => {} : revalidatePath,
    /* #74 — the station provider is an ENVIRONMENT fact, resolved here for
       both transports alike (which is how scripts/v2-drive.mjs gets the
       virtual provider for free), and never an argument: a browser or a
       bearer caller that could choose it could choose it on anybody's run.
       Outside development a set flag resolves to `virtual_refused`, which
       runStation turns into a refusal rather than either path. */
    stationProvider: resolveStationProvider(),
    getOrgId: bearer
      ? async () => {
          const { data: rows } = await supabase.from("org_members").select("org_id").limit(1);
          return (rows?.[0]?.org_id as string | undefined) ?? null;
        }
      : async () => (await getCurrentOrg()).current?.org_id ?? null,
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
