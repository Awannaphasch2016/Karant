import { createClient as createBrowserlessClient } from "@supabase/supabase-js";
import type { Ctx } from "@/lib/api/ctx";
import { SUPABASE_URL, SUPABASE_PUBLIC_KEY } from "@/lib/supabase/public-env";
import { expiresAtFor, type TtlDays } from "@/lib/mcp/ttl";

/**
 * Issue and revoke MCP connections.
 *
 * Lifted from `app/(app)/mcp/actions.ts` under docs/adr/0006-one-door.md: the
 * thin actions there and `app/api/v1/mcp/connections` both call these with a
 * `Ctx`. The token is returned ONCE, in the creation result, by either
 * transport — the column it came from is unreadable afterwards (0041, proved
 * by connect-checks), so there is no second place to fetch it from.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS ASKS FOR THE PASSWORD AGAIN
 * ---------------------------------------------------------------------------
 *
 * Two reasons, and the second is the one that makes it unavoidable.
 *
 * 1. STEP-UP. This hands out a credential that outlives the browser session by
 *    design. Re-authenticating before issuing one is the same courtesy a bank
 *    extends before adding a payee, and it costs the honest user four seconds.
 *
 * 2. A SEPARATE SESSION IS THE ONLY CORRECT ONE. Supabase rotates a refresh
 *    token on every grant, within a session family. Handing the MCP server the
 *    BROWSER's refresh token would put two processes in one family, rotating
 *    against each other — and the visible symptom is the person being signed
 *    out of the web app at random, an hour after pairing a laptop. A fresh
 *    `signInWithPassword` opens its own family, so the two never meet.
 *
 * The password is read, passed straight to Supabase, and never stored, logged
 * or returned. There is no code path here that writes it anywhere.
 *
 * ---------------------------------------------------------------------------
 * WHY THE CLIENT ON THIS PATH IS NOT THE COOKIE CLIENT
 * ---------------------------------------------------------------------------
 *
 * `@/lib/supabase/server` is backed by `@supabase/ssr` and writes the session
 * into cookies. Calling `signInWithPassword` through it would OVERWRITE the
 * caller's browser session with the new one — which is precisely the collision
 * this is avoiding. `persistSession: false` on a plain client keeps the new
 * session in memory, where it is read once and dropped.
 */

export type IssueResult =
  | { ok: true; connection: { id: string; label: string }; token: string }
  | { ok: false; message: string };

export type RevokeResult = { ok: true } | { ok: false; message: string };

/**
 * The one-line credential a person pastes into their AI client.
 *
 * `krnt_v1.` then base64url of `{r, c}` — the refresh token and the connection
 * id. It is a container, not an encryption: everything inside is a secret the
 * holder is entitled to, and pretending otherwise with a reversible cipher
 * would only make it look safer to leave lying around than it is.
 *
 * One string rather than three environment variables because the number of
 * fields someone has to copy correctly is the number of ways pairing fails at
 * 11pm. The project URL and publishable key are NOT in here — they are not
 * secret, they differ per deployment, and the config block on the page carries
 * them beside this.
 */
function packToken(refreshToken: string, connectionId: string): string {
  const body = JSON.stringify({ r: refreshToken, c: connectionId });
  return `krnt_v1.${Buffer.from(body, "utf8").toString("base64url")}`;
}

/**
 * Who is calling, as the connection row needs it: id and the address the
 * password will be checked against.
 *
 * The cookie client carries a session, so `auth.getUser()` answers. The bearer
 * client built by `buildCtx({ kind: "bearer" })` holds NO session (`persistSession: false`) and
 * `getUser()` with no argument answers "session missing" — not because the
 * caller is unknown but because the SDK looks in storage. So the fallback asks
 * Postgres, which knows exactly who `auth.uid()` is: `karant_whoami()` for the
 * id and the caller's own `profiles` row (0007, `sel_self`) for the address.
 */
async function callerIdentity(ctx: Ctx): Promise<{ id: string; email: string } | null> {
  const { data: { user } } = await ctx.supabase.auth.getUser();
  if (user?.email) return { id: user.id, email: user.email };

  const { data: who } = await ctx.supabase.rpc("karant_whoami");
  const id = (who as { user_id: string }[] | null)?.[0]?.user_id;
  if (!id) return null;
  const { data: profile } = await ctx.supabase
    .from("profiles")
    .select("email")
    .eq("id", id)
    .maybeSingle();
  const email = (profile as { email?: string } | null)?.email;
  return email ? { id, email } : null;
}

export async function createConnection(
  ctx: Ctx,
  label: string,
  password: string,
  captchaToken?: string,
  ttlDays?: TtlDays,
): Promise<IssueResult> {
  const { t, supabase } = ctx;
  const name = label.trim();
  if (name.length < 1) return { ok: false, message: t("mcp.error.labelRequired") };

  /* Row zero until 2026-08-06 — see src/lib/org/config.ts. A connection stores
     the org it was issued for (0039), so aiming it by an arbitrary membership
     row would pair a client with an org the reader was not looking at. */
  const orgId = await ctx.getOrgId();
  if (!orgId) return { ok: false, message: t("mcp.error.noOrg") };

  const user = await callerIdentity(ctx);
  if (!user) return { ok: false, message: t("mcp.error.noOrg") };

  /*
    A throwaway client, so the new session lands in memory and not in the
    caller's cookies. See the header — this is the whole reason it exists.
  */
  const fresh = createBrowserlessClient(SUPABASE_URL(), SUPABASE_PUBLIC_KEY(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  /*
    THE CAPTCHA TOKEN IS NOT OPTIONAL ON THIS PROJECT.

    `security_captcha_enabled` is true with Turnstile, which applies to
    `signInWithPassword` and not only to signup. A server-side sign-in with no
    token is refused with `captcha_failed` — and until 2026-08-07 that landed in
    the same branch as a wrong password, so the page said "That password was not
    accepted" to somebody typing the correct one. Forever.
  */
  const { data: signIn, error: signInError } = await fresh.auth.signInWithPassword({
    email: user.email,
    password,
    ...(captchaToken ? { options: { captchaToken } } : {}),
  });

  /*
    Deliberately one message for every rejection. Distinguishing "wrong
    password" from anything else here would turn a form only the account owner
    can reach into a password oracle for whoever is sitting at their unlocked
    desk.
  */
  /*
    A CAPTCHA FAILURE IS NOT A STATEMENT ABOUT THE PASSWORD.

    The one-message rule below is right for a CREDENTIAL rejection: this form is
    reachable by whoever is sitting at an unlocked desk, and distinguishing
    "wrong password" from "no such user" would make it an oracle.

    It is wrong for a captcha refusal, which reveals nothing about the password
    because the password was never checked. Reporting it as a bad password is
    the same shape of error as reporting absence of a clause as absence of an
    obligation — a fact about the system, told as a fact about the user.
  */
  if (signInError && /captcha/i.test(signInError.message)) {
    return { ok: false, message: t("mcp.error.captcha") };
  }
  if (signInError || !signIn.session?.refresh_token) {
    return { ok: false, message: t("mcp.error.badPassword") };
  }

  const { data: inserted, error } = await supabase
    .from("mcp_connections")
    .insert({
      user_id: user.id,
      org_id: orgId,
      label: name,
      refresh_token: signIn.session.refresh_token,
      /* Null is never — 0054. The column is granted on INSERT and deliberately
         NOT on UPDATE, so this is the only moment the value can be set. */
      expires_at: expiresAtFor(ttlDays),
    })
    .select("id, label")
    .single();

  if (error || !inserted) {
    return { ok: false, message: t("mcp.error.createFailed", { error: error?.message ?? "" }) };
  }

  ctx.revalidate("/mcp");
  return {
    ok: true,
    connection: { id: inserted.id as string, label: inserted.label as string },
    token: packToken(signIn.session.refresh_token, inserted.id as string),
  };
}

/**
 * Revoke, and mean it.
 *
 * Marking the row is not enough on its own: the refresh token would keep
 * minting access tokens against Supabase directly, and Karant would never see
 * the request to refuse it. So `mcp_revoke()` marks the row AND hands back the
 * stored token once, and this ends that Supabase session for real.
 *
 * The order matters. The row is marked first — inside the function, in the same
 * statement that reveals the token — so a failure to reach Supabase afterwards
 * leaves a revoked row rather than a live connection the user believes is dead.
 */
export async function revokeConnection(ctx: Ctx, connectionId: string): Promise<RevokeResult> {
  const { t, supabase } = ctx;

  const { data, error } = await supabase.rpc("mcp_revoke", { p_connection_id: connectionId });
  if (error) return { ok: false, message: t("mcp.error.revokeFailed", { error: error.message }) };

  const row = (data as { refresh_token: string }[] | null)?.[0];
  if (!row) return { ok: false, message: t("mcp.error.revokeGone") };

  await endSupabaseSession(row.refresh_token);

  ctx.revalidate("/mcp");
  return { ok: true };
}

/**
 * End the Supabase session a stored refresh token belongs to.
 *
 * Best effort, and a failure is deliberately not reported as one. By the time
 * this is called the row is already marked, so the heartbeat stops that client
 * within the hour whatever Supabase says here; a network blip must not leave
 * somebody believing a revoke did not take when it did.
 *
 * Shared by the button and by the expiry sweep below, which is the point of
 * lifting it out: the two paths must end a session the SAME way, or "expired"
 * would quietly be a weaker state than "revoked" while reading like a stronger
 * one.
 */
async function endSupabaseSession(refreshToken: string): Promise<void> {
  try {
    const url = SUPABASE_URL();
    const key = SUPABASE_PUBLIC_KEY();
    const res = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
      cache: "no-store",
    });
    if (!res.ok) return;
    const session = (await res.json()) as { access_token?: string };
    if (!session.access_token) return;
    await fetch(`${url}/auth/v1/logout?scope=local`, {
      method: "POST",
      headers: { apikey: key, Authorization: `Bearer ${session.access_token}` },
      cache: "no-store",
    });
  } catch {
    /* See above: the row is already marked. */
  }
}

/**
 * Retire the caller's own connections that have run out.
 *
 * ---------------------------------------------------------------------------
 * WHY A SWEEP AND NOT A SCHEDULER
 * ---------------------------------------------------------------------------
 *
 * `mcp_heartbeat()` already refuses an expired connection, so the CLIENT stops
 * within the hour. What it cannot do is reach Supabase: the refresh token in
 * the pasted credential keeps minting access tokens directly, and ending that
 * session needs the token, which only `mcp_revoke()` hands back — to the owner,
 * once, and to nobody else.
 *
 * Revocation has a person present to receive it. A timer does not. So the
 * person is picked up the next time they are here anyway: this runs when the
 * owner opens /mcp, over their own rows only, using the ordinary revoke path.
 *
 * No scheduler, no service-role key, no new privilege — and late by exactly as
 * long as the owner stays away. That is the honest cost and the page states it
 * rather than implying the gap is closed.
 *
 * ---------------------------------------------------------------------------
 * IT NEVER THROWS
 * ---------------------------------------------------------------------------
 *
 * A throw inside a server action is a crash page, not a message. This one runs
 * unbidden on page load, so a throw would replace a working page with a stack
 * trace for a piece of housekeeping nobody asked for. One row failing must not
 * take the others with it either — hence the loop rather than a Promise.all
 * that rejects.
 */
export async function sweepExpiredConnections(ctx: Ctx): Promise<{ swept: number }> {
  try {
    const { supabase } = ctx;

    /* RLS scopes this to the caller's own rows (0039) — there is no filter here
       for user_id because there is no way to ask for anybody else's. */
    const { data, error } = await supabase
      .from("mcp_connections")
      .select("id")
      .is("revoked_at", null)
      .not("expires_at", "is", null)
      .lte("expires_at", new Date().toISOString());

    if (error || !data?.length) return { swept: 0 };

    let swept = 0;
    for (const row of data) {
      const id = row.id as string;
      const { data: revoked, error: revokeError } = await supabase.rpc("mcp_revoke", {
        p_connection_id: id,
      });
      /* `mcp_revoke` returns no row if it was already revoked — a race with the
         button, or with another tab running the same sweep. Not an error. */
      if (revokeError) continue;
      const token = (revoked as { refresh_token: string }[] | null)?.[0]?.refresh_token;
      if (!token) continue;
      await endSupabaseSession(token);
      swept += 1;
    }

    if (swept > 0) ctx.revalidate("/mcp");
    return { swept };
  } catch {
    return { swept: 0 };
  }
}
