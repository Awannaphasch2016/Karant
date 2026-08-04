import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/auth/safe-next";

/**
 * Where an emailed Supabase link lands.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS ROUTE HAS TO EXIST
 * ---------------------------------------------------------------------------
 *
 * A recovery or confirmation mail does not carry a session. It carries a
 * single-use `code`, and something has to trade that code for cookies before
 * any page can act as the user. `@supabase/ssr` does that with
 * `exchangeCodeForSession`, and it must happen on the SERVER: the PKCE verifier
 * lives in an httpOnly cookie the browser cannot read.
 *
 * Until now nothing did. `/auth` was already listed as public in the middleware
 * and there was no route under it — so a confirmation link had nowhere to land
 * either. Password reset is simply the first flow that could not work without
 * it.
 *
 * ---------------------------------------------------------------------------
 * `next` IS VALIDATED, AND THAT IS NOT OPTIONAL HERE
 * ---------------------------------------------------------------------------
 *
 * This route redirects, and the target arrives in a query parameter of a URL
 * that WE put in an email. An unvalidated `next` turns a message signed by our
 * domain into an open redirect — the most credible phishing link a person could
 * receive, because the first hop is genuinely ours.
 *
 * `safeNext` is shared with the sign-in page rather than copied. See it for the
 * cases and why they are the cases.
 */

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const next = safeNext(url.searchParams.get("next"));

  /*
    Supabase reports a refused link in the query string rather than by failing
    the request — an expired recovery code arrives here as `error=access_denied`
    with `error_code=otp_expired`. Forwarded to the sign-in page as a sentence
    the person can act on, because the alternative is a redirect to a form that
    silently does nothing.
  */
  const error = url.searchParams.get("error_description") ?? url.searchParams.get("error");
  if (error) {
    const back = new URL("/login", url.origin);
    back.searchParams.set("error", readable(error));
    return NextResponse.redirect(back);
  }

  if (!code) {
    const back = new URL("/login", url.origin);
    back.searchParams.set("error", "That link is incomplete. Request a new one.");
    return NextResponse.redirect(back);
  }

  const supabase = await createClient();
  const { error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);

  if (exchangeError) {
    const back = new URL("/login", url.origin);
    /*
      The overwhelmingly common cause is a link opened in a DIFFERENT browser
      from the one that requested it: the PKCE verifier cookie is not there, so
      the code cannot be redeemed. Saying "invalid" would send someone hunting
      for a typo in an email they cannot edit.
    */
    back.searchParams.set(
      "error",
      "That link could not be used. It may have expired, been used already, or been opened in a different browser than the one that requested it.",
    );
    return NextResponse.redirect(back);
  }

  return NextResponse.redirect(new URL(next, url.origin));
}

/** Supabase's machine phrasing, in words someone can act on. */
function readable(raw: string): string {
  const m = raw.toLowerCase();
  if (m.includes("expired")) return "That link has expired. Request a new one.";
  if (m.includes("access_denied") || m.includes("denied")) {
    return "That link is no longer valid. Request a new one.";
  }
  return "That link could not be used. Request a new one.";
}
