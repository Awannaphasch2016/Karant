"use server";

import { createClient as createBrowserlessClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentOrg } from "@/lib/org/current";
import { getT } from "@/lib/i18n/dictionary";
import { SUPABASE_URL, SUPABASE_PUBLIC_KEY } from "@/lib/supabase/public-env";

/**
 * Issue and revoke MCP connections.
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

export async function createConnection(
  label: string,
  password: string,
  captchaToken?: string,
): Promise<IssueResult> {
  const t = await getT();
  const name = label.trim();
  if (name.length < 1) return { ok: false, message: t("mcp.error.labelRequired") };

  const supabase = await createClient();
  /* Row zero until 2026-08-06 — see src/lib/org/config.ts. A connection stores
     the org it was issued for (0039), so aiming it by an arbitrary membership
     row would pair a client with an org the reader was not looking at. */
  const { current: me } = await getCurrentOrg();
  if (!me?.org_id) return { ok: false, message: t("mcp.error.noOrg") };

  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) return { ok: false, message: t("mcp.error.noOrg") };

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
      org_id: me.org_id,
      label: name,
      refresh_token: signIn.session.refresh_token,
    })
    .select("id, label")
    .single();

  if (error || !inserted) {
    return { ok: false, message: t("mcp.error.createFailed", { error: error?.message ?? "" }) };
  }

  revalidatePath("/mcp");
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
export async function revokeConnection(connectionId: string): Promise<RevokeResult> {
  const t = await getT();
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("mcp_revoke", { p_connection_id: connectionId });
  if (error) return { ok: false, message: t("mcp.error.revokeFailed", { error: error.message }) };

  const row = (data as { refresh_token: string }[] | null)?.[0];
  if (!row) return { ok: false, message: t("mcp.error.revokeGone") };

  /*
    Best effort, and the failure is not reported as one. The row is already
    revoked, so the heartbeat will stop this client within the hour whatever
    Supabase says here; a network blip must not leave the user thinking the
    revoke did not take.
  */
  try {
    const url = SUPABASE_URL();
    const key = SUPABASE_PUBLIC_KEY();
    const res = await fetch(`${url}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: { apikey: key, "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: row.refresh_token }),
      cache: "no-store",
    });
    if (res.ok) {
      const session = (await res.json()) as { access_token?: string };
      if (session.access_token) {
        await fetch(`${url}/auth/v1/logout?scope=local`, {
          method: "POST",
          headers: { apikey: key, Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
        });
      }
    }
  } catch {
    /* See above: the row is already revoked. */
  }

  revalidatePath("/mcp");
  return { ok: true };
}
