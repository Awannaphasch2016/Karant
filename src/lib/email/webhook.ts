import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verifying what Resend sends back — #175.
 *
 * -----------------------------------------------------------------------------
 * THE SCHEME, FROM THE SENDER'S OWN DOCUMENTATION
 * -----------------------------------------------------------------------------
 *
 * Resend delivers webhooks through Svix. Each request carries three headers —
 * `svix-id`, `svix-timestamp` (seconds since the epoch) and `svix-signature` —
 * and is signed with a per-webhook secret shaped `whsec_<base64>`, shown once
 * when the webhook is created in Resend. Read 2026-09-18 from
 * docs.svix.com/receiving/verifying-payloads/how-manual:
 *
 *   signed content  `${svix-id}.${svix-timestamp}.${raw body}`
 *   key             base64-DECODE of everything after `whsec_`
 *   signature       base64 of HMAC-SHA256(key, signed content)
 *   header          space-separated `v1,<signature>` entries — a list, because
 *                   a secret being rotated signs with both old and new
 *
 * `scripts/resend-checks.mts` tests this against the WORKED EXAMPLE on that page,
 * not against a signature this file computed. The classic mistake — key and
 * message swapped, or the secret used as text instead of decoded — produces a
 * digest that agrees with itself forever and never matches the sender; only a
 * vector from outside the code can catch that.
 *
 * -----------------------------------------------------------------------------
 * WHY THE TIMESTAMP IS CHECKED AT ALL
 * -----------------------------------------------------------------------------
 *
 * A valid signature proves Resend signed THIS body once. Without a window, a
 * captured request could be replayed forever and would verify every time. Five
 * minutes is Svix's own default tolerance.
 *
 * No dependency: `node:crypto` only, so the pure suite can import this file
 * directly and nothing here can reach the database.
 */

export const TOLERANCE_SECONDS = 5 * 60;

export type WebhookHeaders = {
  id: string | null;
  timestamp: string | null;
  signature: string | null;
};

/** Why a request was refused. Logged by the route; never sent back to the caller. */
export type VerifyRefusal = "missing-headers" | "bad-secret" | "bad-timestamp" | "stale" | "bad-signature";

export type VerifyResult = { ok: true } | { ok: false; reason: VerifyRefusal };

/** The signing key: everything after `whsec_`, base64-decoded. Null when the secret is not that shape. */
function keyFrom(secret: string): Buffer | null {
  if (!secret.startsWith("whsec_")) return null;
  const raw = secret.slice("whsec_".length);
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) return null;
  const key = Buffer.from(raw, "base64");
  return key.length > 0 ? key : null;
}

export function verifyWebhook(
  rawBody: string,
  headers: WebhookHeaders,
  secret: string,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): VerifyResult {
  const { id, timestamp, signature } = headers;
  if (!id || !timestamp || !signature) return { ok: false, reason: "missing-headers" };

  const key = keyFrom(secret);
  if (!key) return { ok: false, reason: "bad-secret" };

  if (!/^\d{1,12}$/.test(timestamp)) return { ok: false, reason: "bad-timestamp" };
  if (Math.abs(nowSeconds - Number(timestamp)) > TOLERANCE_SECONDS) return { ok: false, reason: "stale" };

  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${rawBody}`, "utf8").digest();

  /*
    ANY `v1` ENTRY MAY MATCH. Other versions are skipped rather than refused, so
    a scheme Resend adds later does not break delivery. Compared as bytes in
    constant time; a length mismatch is checked first because timingSafeEqual
    throws on unequal lengths.
  */
  for (const entry of signature.split(" ")) {
    const comma = entry.indexOf(",");
    if (comma < 0 || entry.slice(0, comma) !== "v1") continue;
    const given = Buffer.from(entry.slice(comma + 1), "base64");
    if (given.length === expected.length && timingSafeEqual(given, expected)) return { ok: true };
  }
  return { ok: false, reason: "bad-signature" };
}

/**
 * One event, mapped field by field — a cast is a promise, not a check.
 *
 * Deliberately SMALL, and deliberately without the recipient's address or the
 * subject: this lands in a process log, and an email address is personal data.
 * `emailId` is what joins an event back to the send that caused it.
 */
export type EmailEvent = {
  type: string;
  createdAt: string | null;
  emailId: string | null;
  recipientCount: number;
  /** Only on `email.bounced`: Resend's classification of the bounce. */
  bounceType: string | null;
};

const str = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);

export function parseEvent(body: unknown): EmailEvent | null {
  if (typeof body !== "object" || body === null) return null;
  const b = body as Record<string, unknown>;
  const type = str(b.type);
  if (!type) return null;
  const data = typeof b.data === "object" && b.data !== null ? (b.data as Record<string, unknown>) : {};
  const bounce = typeof data.bounce === "object" && data.bounce !== null ? (data.bounce as Record<string, unknown>) : null;
  return {
    type,
    createdAt: str(b.created_at),
    emailId: str(data.email_id),
    recipientCount: Array.isArray(data.to) ? data.to.length : 0,
    bounceType: bounce ? str(bounce.type) : null,
  };
}
