import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { SUPABASE_URL, SUPABASE_PUBLIC_KEY } from "@/lib/supabase/public-env";
import type { Database } from "@/lib/supabase/database.types";

/**
 * See `src/lib/supabase/server.ts` — the `cookies` option is a union of the
 * current and deprecated method sets, so this callback's parameter cannot be
 * inferred and would be an implicit `any` under strict mode.
 */
type CookiesToSet = { name: string; value: string; options: CookieOptions }[];

export async function middleware(request: NextRequest) {
  /*
    A RECOVERY CODE THAT LANDED ON THE WRONG PATH IS RESCUED HERE.

    ---------------------------------------------------------------------------
    WHY THIS IS NEEDED WHEN `/auth/callback` ALREADY EXISTS
    ---------------------------------------------------------------------------

    Supabase does not fail a `redirect_to` it dislikes — it SUBSTITUTES the
    project's Site URL and sends the mail anyway. Two ordinary mistakes trigger
    that: a relative redirect URL, and a callback path that is not on the
    project's Redirect URLs allow-list.

    Measured 2026-08-04 in production. The emailed link carried
    `redirect_to=https://karant-ai.vercel.app` — the bare origin — so the code
    arrived at `/`, this middleware sent an unauthenticated `/` to `/login`, and
    the code was never exchanged. The person saw a sign-in page, no error, and no
    way to set a password.

    So a `code` on any path other than the callback is forwarded to the callback
    with its `next` preserved. This does not excuse the misconfiguration — the
    allow-list still wants fixing, and `requestPasswordReset` now derives an
    absolute origin from the request — but it means one dashboard field cannot
    silently break password reset for everyone.

    Checked BEFORE `getUser()` on purpose: the whole point is that there is no
    session yet, and the redirect below would otherwise eat the code first.
  */
  const incomingCode = request.nextUrl.searchParams.get("code");
  if (incomingCode && request.nextUrl.pathname !== "/auth/callback") {
    const url = request.nextUrl.clone();
    const next = url.searchParams.get("next");
    url.pathname = "/auth/callback";
    url.search = "";
    url.searchParams.set("code", incomingCode);
    /*
      A recovery code has no other destination, and guessing "/projects" would
      drop someone into the app without ever letting them set the password they
      asked to set.
    */
    url.searchParams.set("next", next && next.startsWith("/") ? next : "/reset-password");
    return NextResponse.redirect(url);
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    SUPABASE_URL(),
    SUPABASE_PUBLIC_KEY(),
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: CookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  // getUser(), never getSession(): getSession reads the cookie without
  // verifying it, so a forged cookie passes.
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`),
  );

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    // Preserve where they were going so sign-in can return them to it.
    // Only the path — never the full URL, which would make this an open
    // redirect that an attacker could point at their own host.
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  // A signed-in user on a sign-in page is stuck otherwise: the page renders,
  // they submit, Supabase says "already authenticated", and nothing moves.
  if (user && (pathname === "/login" || pathname === "/signup")) {
    const url = request.nextUrl.clone();
    url.pathname = "/projects";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}

/**
 * Paths reachable without a session.
 *
 * `/login` alone is not enough — `/signup` would be redirected to `/login`,
 * which is a sign-up flow that cannot be reached. Kept as an explicit list so
 * adding a public page is a deliberate edit rather than a prefix that
 * accidentally widens.
 */
/*
  `/forgot-password` must be public for the obvious reason. `/reset-password`
  must be public for a less obvious one: a link that has expired or was opened
  in the wrong browser arrives with NO session, and a private page would bounce
  it to `/login` with nothing said. Public, it explains itself. The page still
  refuses to render the form without a user, and `updateUser` refuses without a
  session — neither of which is this list's job.

  `/tutorial` is public because it is the page a person is sent BEFORE they
  have an account — it explains how to get one. Private, it would bounce the
  new user to `/login`, which is the one screen the tutorial exists to get
  them past. It renders nothing but static prose in the reader's language and
  performs no operation, so being public costs no authority: there is nothing
  on it to protect and nothing on it to abuse.
*/
/*
  `/tg` is public because the Telegram Mini App authenticates ITSELF: it holds a
  `krnt_v1` connection in Telegram CloudStorage and exchanges it for a session
  in the browser. Redirecting a WebView to `/login` would show a sign-in page
  for a session it is one fetch away from establishing — and `/tg` still
  refuses to do anything without one, the same way `/reset-password` does.
*/
/* guard-allow:no-dead-internal-link  These are PREFIXES, not addresses.
 * `/auth` has no page of its own; it covers `/auth/callback`, and the test
 * above is `pathname === p || pathname.startsWith(`${p}/`)`. A route-table
 * lookup is the wrong question to ask of this list. */
/*
 * `/invite` IS PUBLIC, AND IT HAS TO BE — 0086.
 *
 * The link arrives in a mailbox and opens in whatever browser is nearest, which
 * is usually one with no session. Behind the auth wall the person would meet a
 * sign-in page with `?next=/invite/krnt_inv_…` and no idea what they were being
 * asked to sign in FOR — which is how an invitation gets mistaken for phishing
 * and reported rather than accepted.
 *
 * The page itself renders what the invitation is for (`org_invite_peek`, granted
 * to `anon`) and then requires a session to ACCEPT it. Reading is public;
 * joining never is.
 */
const PUBLIC_PATHS = ["/login", "/signup", "/auth", "/forgot-password", "/reset-password", "/tutorial", "/tg", "/invite"] as const;

export const config = {
  matcher: [
    /*
     * Everything except static assets AND the two machine-to-machine callbacks.
     *
     * api/ingest/* is excluded deliberately: an OCR vendor's webhook carries no
     * session cookie, so middleware would redirect it to /login and the
     * document would sit in `extracting` until the reaper failed it. Those
     * routes authenticate by HMAC over the raw body instead.
     *
     * api/factory-v2/* is excluded for the same shape of reason: a headless
     * driver carries a bearer token and no cookie, so middleware would redirect
     * it to /login with the token unread. Every route there verifies the token
     * itself and fails closed — see src/lib/api/ctx.ts.
     *
     * api/v1/* is excluded because it is the ONE prefix every bearer route
     * lives under from now on (docs/adr/0006-one-door.md): one matcher edit,
     * made once, instead of a new exclusion per feature that somebody forgets
     * and discovers as a 307 to /login. Each route there authenticates through
     * src/lib/api/ctx.ts buildCtx() and fails closed the same way.
     *
* api/inngest is excluded for the same reason and is NOT the same word.
     * Inngest calls this app to run a step; it carries no session cookie and
     * authenticates by a signature over the request, which `serve` verifies
     * against INNGEST_SIGNING_KEY. Without this exclusion middleware answers
     * every one of those calls with a redirect to /login: the post-deploy sync
     * fails, no function is ever registered, and NOTHING REPORTS IT. That is
     * the fourth failure mode of this integration that presents as silence —
     * .env.example lists the other three.
     *
     * READ THE TWO PATHS AGAIN. `api/ingest` and `api/inngest` differ by one
     * letter and mean different vendors. A reader who sees the first and
     * assumes the second is covered is wrong, which is why both are spelled
     * out rather than folded into one pattern.
     */
    "/((?!_next/static|_next/image|favicon.ico|api/ingest|api/inngest|api/factory-v2|api/v1|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
