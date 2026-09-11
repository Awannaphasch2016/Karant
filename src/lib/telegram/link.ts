import type { Ctx } from "@/lib/api/ctx";
import { createConnection } from "@/lib/mcp/connections";
import { verifyInitData, type TelegramIdentity } from "@/lib/telegram/verify";
import type { TtlDays } from "@/lib/mcp/ttl";

/**
 * Pairing a Telegram account with a Karant user.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS DOES NOT DO, WHICH IS THE WHOLE DESIGN
 * ---------------------------------------------------------------------------
 *
 * It never mints a session for anybody. `linkTelegram` runs as the caller —
 * somebody who has just signed in inside the Mini App — and issues them a
 * connection through the SAME `createConnection` the `/mcp` page uses. The
 * `krnt_v1` token comes back once, the page puts it in Telegram's
 * `CloudStorage`, and every later open refreshes it client-side.
 *
 * So Karant reads no other user's `refresh_token`, and needs neither the
 * service-role key nor `JWT_SECRET` — the two credentials CLAUDE.md bans from
 * `src/` because either turns off every policy including the agent cage. A
 * "seamless Telegram login", where the server swaps a Telegram id for a
 * session, cannot be built without one of them. This is why it is not that.
 *
 * ---------------------------------------------------------------------------
 * `initData` IS EVIDENCE, EVERYTHING ELSE IN THE REQUEST IS A CLAIM
 * ---------------------------------------------------------------------------
 *
 * The Telegram user id is taken ONLY from the verified payload — never from a
 * field the page sent beside it. A body carrying `telegramUserId` would be a
 * browser naming who it is, and this table is the answer to exactly that
 * question.
 */

export type LinkResult =
  | { ok: true; token: string; connectionId: string; telegramUserId: string }
  | { ok: false; message: string };

export type LinkedState =
  | { ok: true; linked: false }
  | { ok: true; linked: true; connectionId: string; username: string | null }
  | { ok: false; message: string };

/** The bot token, read at the edge so `verify.ts` stays pure and testable. */
function botToken(): string {
  return process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "";
}

/**
 * Turn a raw `initData` string into a trusted identity, or a message.
 *
 * Every reason `verify.ts` can return is mapped to its own key. A single
 * "invalid" would tell somebody in a WebView nothing about whether to retry,
 * re-open from Telegram, or tell an administrator the bot is unconfigured —
 * and `no-token` is a fact about the DEPLOYMENT, not about them.
 */
export function identify(ctx: Ctx, initData: string):
  | { ok: true; identity: TelegramIdentity }
  | { ok: false; message: string } {
  const { t } = ctx;
  const res = verifyInitData(initData, botToken());
  if (res.ok) return { ok: true, identity: res.identity };
  const key = {
    "no-token": "telegram.error.notConfigured",
    "stale": "telegram.error.stale",
    "bad-hash": "telegram.error.badSignature",
    "no-hash": "telegram.error.badSignature",
    "malformed": "telegram.error.malformed",
  }[res.reason];
  return { ok: false, message: t(key) };
}

/**
 * Is this Telegram account already paired, for the CALLER?
 *
 * RLS answers this, not a filter written here: `telegram_links_sel` is
 * `user_id = auth.uid()`, so a row belonging to somebody else is not "found
 * and rejected" — it is not visible at all. A query that returns nothing and a
 * query that was refused are the same shape, and that is correct here.
 */
export async function linkedState(ctx: Ctx, initData: string): Promise<LinkedState> {
  const who = identify(ctx, initData);
  if (!who.ok) return { ok: false, message: who.message };

  const { data, error } = await ctx.supabase
    .from("telegram_links")
    .select("connection_id, username")
    .eq("telegram_user_id", who.identity.telegramUserId)
    .maybeSingle();

  if (error) {
    return { ok: false, message: ctx.t("telegram.error.lookupFailed", { error: error.message }) };
  }
  if (!data) return { ok: true, linked: false };
  return {
    ok: true,
    linked: true,
    connectionId: data.connection_id as string,
    username: (data.username as string | null) ?? null,
  };
}

/**
 * Pair this Telegram account with the caller, and hand back the credential.
 *
 * The password is the caller's own and is spent on `createConnection`, which
 * signs in on a throwaway client so the new session family is independent of
 * the browser's. Revoking Telegram later on `/mcp` therefore does not sign
 * them out of the web app — and losing the phone does not require it.
 */
export async function linkTelegram(
  ctx: Ctx,
  initData: string,
  password: string,
  ttlDays?: TtlDays,
): Promise<LinkResult> {
  const { t, supabase } = ctx;

  const who = identify(ctx, initData);
  if (!who.ok) return { ok: false, message: who.message };
  const { telegramUserId, username, firstName } = who.identity;

  const orgId = await ctx.getOrgId();
  if (!orgId) return { ok: false, message: t("telegram.error.noOrg") };

  const { data: auth } = await supabase.auth.getUser();
  const userId = auth?.user?.id;
  if (!userId) return { ok: false, message: t("telegram.error.notSignedIn") };

  /*
    RE-LINKING REPLACES. `unique (telegram_user_id)` means a second row cannot
    exist, and the person doing it is the only one who can delete the first —
    the DELETE policy is `user_id = auth.uid()`. Deleting a row belonging to
    somebody ELSE silently affects zero rows, which is the honest outcome:
    they may not pair a Telegram account that is not theirs, and they learn
    nothing about whose it is.
  */
  await supabase.from("telegram_links").delete().eq("telegram_user_id", telegramUserId);

  const label = firstName ? `Telegram — ${firstName}` : "Telegram";
  const issued = await createConnection(ctx, label.slice(0, 60), password, ttlDays);
  if (!issued.ok) return { ok: false, message: issued.message };

  const { data: inserted, error } = await supabase
    .from("telegram_links")
    .insert({
      user_id: userId,
      org_id: orgId,
      telegram_user_id: telegramUserId,
      username: username ?? null,
      connection_id: issued.connection.id,
    })
    .select("id")
    .single();

  /*
    PostgREST reports an RLS refusal as a success affecting zero rows, so the
    row count is checked rather than only the error. A link that silently did
    not store leaves a live connection nothing points at — the person would be
    asked to sign in again on every open, with no clue why.
  */
  if (error || !inserted) {
    return { ok: false, message: t("telegram.error.linkFailed", { error: error?.message ?? "" }) };
  }

  ctx.revalidate("/mcp");
  return {
    ok: true,
    token: issued.token,
    connectionId: issued.connection.id,
    telegramUserId,
  };
}

/** Record that this Telegram account opened the app. Display only — a failure
 *  here must never stop somebody getting in, so it is deliberately unchecked. */
export async function touchLink(ctx: Ctx, telegramUserId: string, username?: string): Promise<void> {
  await ctx.supabase
    .from("telegram_links")
    .update({ last_seen_at: new Date().toISOString(), username: username ?? null })
    .eq("telegram_user_id", telegramUserId);
}
