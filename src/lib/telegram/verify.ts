/**
 * Telegram Mini App `initData` verification — PURE. No I/O, no env reads, no fetch.
 *
 * Telegram opens a Mini App in a WebView and hands the page an `initData`
 * string: a URL-encoded query string carrying `user`, `auth_date`, `hash` and
 * whatever else the launch surface supplied. The `hash` is what makes it
 * evidence rather than a claim — anything else in there is a value the client
 * sent, and a client is whoever is holding the phone.
 *
 * ---------------------------------------------------------------------------
 * THE SECRET IS DERIVED, AND THE DERIVATION IS THE PART PEOPLE GET WRONG
 * ---------------------------------------------------------------------------
 *
 *     secret  = HMAC_SHA256(key = "WebAppData", message = bot_token)
 *     check   = the fields except `hash`, as `k=v`, sorted by k, joined by \n
 *     valid  <=> HMAC_SHA256(key = secret, message = check) == hash
 *
 * Note the key and the message are the other way round from every other HMAC
 * in this repository: the literal string "WebAppData" is the KEY and the bot
 * token is the MESSAGE. Swapping them produces a stable, plausible-looking
 * digest that never matches, and the failure reads as "Telegram sent us a bad
 * hash" rather than "we computed the wrong secret".
 *
 * ---------------------------------------------------------------------------
 * WHY `auth_date` IS CHECKED AND NOT MERELY PARSED
 * ---------------------------------------------------------------------------
 *
 * The hash never expires. An `initData` string copied out of a WebView stays
 * valid for ever unless freshness is enforced, so a signature check alone
 * authenticates the STRING, not the session. `maxAgeSeconds` is what makes it
 * authenticate the moment.
 *
 * Everything is taken as an argument — the token included — so the checks in
 * `scripts/s22-telegram-checks.mts` exercise this against a known vector with
 * no environment and no bot.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

/** What a caller may rely on AFTER the hash checked out. Never before. */
export type TelegramIdentity = {
  /** Telegram's own user id. Stable per user, per bot-independent. */
  telegramUserId: string;
  username?: string;
  firstName?: string;
  languageCode?: string;
  /** Seconds since the epoch, as Telegram signed it. */
  authDate: number;
};

export type VerifyResult =
  | { ok: true; identity: TelegramIdentity }
  /*
    A REASON, not a boolean. The route reports it and the page shows it; a bare
    `false` here would surface to somebody in a WebView as a blank screen, and
    "expired" and "forged" want different responses from a person.
  */
  | { ok: false; reason: "malformed" | "no-hash" | "bad-hash" | "stale" | "no-token" };

/** The default freshness window. Telegram's own guidance is "a few hours"; a
 *  Mini App session that has been open longer than this re-verifies, which is
 *  one `WebApp.initData` read and costs the reader nothing. */
export const DEFAULT_MAX_AGE_SECONDS = 24 * 60 * 60;

/**
 * Verify `initData` against a bot token.
 *
 * `nowSeconds` is injected so freshness is testable without waiting or
 * stubbing the clock — a check that cannot reach the stale branch is not a
 * check of it.
 */
export function verifyInitData(
  initData: string,
  botToken: string,
  opts?: { maxAgeSeconds?: number; nowSeconds?: number },
): VerifyResult {
  if (!botToken) return { ok: false, reason: "no-token" };
  if (!initData) return { ok: false, reason: "malformed" };

  let params: URLSearchParams;
  try {
    params = new URLSearchParams(initData);
  } catch {
    return { ok: false, reason: "malformed" };
  }

  const hash = params.get("hash");
  if (!hash) return { ok: false, reason: "no-hash" };

  /*
    Sorted by key, `hash` removed, joined by newline. `URLSearchParams` has
    already percent-DECODED each value, which is what Telegram signs — signing
    the encoded form produces a digest that never matches and looks like a
    secret problem.
  */
  const check = [...params.entries()]
    .filter(([k]) => k !== "hash")
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("\n");

  const secret = createHmac("sha256", "WebAppData").update(botToken, "utf8").digest();
  const expected = createHmac("sha256", secret).update(check, "utf8").digest();

  let given: Buffer;
  try {
    given = Buffer.from(hash, "hex");
  } catch {
    return { ok: false, reason: "bad-hash" };
  }
  if (given.length !== expected.length) return { ok: false, reason: "bad-hash" };
  if (!timingSafeEqual(given, expected)) return { ok: false, reason: "bad-hash" };

  /*
    ORDER MATTERS: freshness is checked only AFTER the hash. `auth_date` is a
    field the client sent, so reading it before the signature would be trusting
    an unverified value to decide whether to trust the value.
  */
  const authDate = Number(params.get("auth_date") ?? "");
  if (!Number.isFinite(authDate) || authDate <= 0) return { ok: false, reason: "malformed" };

  const now = opts?.nowSeconds ?? Math.floor(Date.now() / 1000);
  const maxAge = opts?.maxAgeSeconds ?? DEFAULT_MAX_AGE_SECONDS;
  if (now - authDate > maxAge) return { ok: false, reason: "stale" };

  /*
    `user` is JSON inside the query string. It is INSIDE the signed check
    string, so by this point it is Telegram's word rather than the client's —
    but it still has to parse, and a Mini App launched from an inline query
    carries no `user` at all.
  */
  let user: Record<string, unknown> | null = null;
  const raw = params.get("user");
  if (raw) {
    try {
      const parsed: unknown = JSON.parse(raw);
      if (parsed && typeof parsed === "object") user = parsed as Record<string, unknown>;
    } catch {
      return { ok: false, reason: "malformed" };
    }
  }
  const id = user?.id;
  if (typeof id !== "number" && typeof id !== "string") return { ok: false, reason: "malformed" };

  return {
    ok: true,
    identity: {
      telegramUserId: String(id),
      username: typeof user?.username === "string" ? user.username : undefined,
      firstName: typeof user?.first_name === "string" ? user.first_name : undefined,
      languageCode: typeof user?.language_code === "string" ? user.language_code : undefined,
      authDate,
    },
  };
}
