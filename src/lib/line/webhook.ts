/**
 * LINE webhook processing — PURE. No I/O, no env reads, no fetch.
 *
 * Two functions: `verifySignature` (HMAC-SHA256 over the RAW body, base64,
 * compared constant-time) and `parseEvents` (the three event kinds Phase 1
 * records). Both take everything they need as arguments so the checks in
 * scripts/line-checks.mts exercise them with fixtures and no token.
 *
 * The signature MUST be computed over the raw request body exactly as LINE
 * sent it — re-serialising parsed JSON reorders nothing in theory and
 * everything in practice. The route reads `request.text()` first, verifies,
 * and only then parses.
 */

import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * True iff `signatureHeader` is the base64 HMAC-SHA256 of `rawBody` under
 * `channelSecret` (LINE's `x-line-signature` scheme). Constant-time compare;
 * a missing header, empty secret, or malformed base64 is simply false —
 * the route fails closed on false.
 */
export function verifySignature(
  rawBody: string,
  signatureHeader: string | null | undefined,
  channelSecret: string,
): boolean {
  if (!signatureHeader || !channelSecret) return false;
  const expected = createHmac("sha256", channelSecret).update(rawBody, "utf8").digest();
  let given: Buffer;
  try {
    given = Buffer.from(signatureHeader, "base64");
  } catch {
    return false;
  }
  if (given.length !== expected.length) return false;
  return timingSafeEqual(given, expected);
}

/** The Phase-1 event projection. `userId` can be absent on some sources
 *  (e.g. a group message from an unlinked user) — kept optional and honest. */
export type LineEvent = {
  type: "message" | "follow" | "unfollow";
  userId?: string;
  replyToken?: string;
  /** Present only for text messages. Non-text messages keep type "message" with no text. */
  text?: string;
  timestamp?: number;
};

type RawEvent = {
  type?: unknown;
  timestamp?: unknown;
  replyToken?: unknown;
  source?: { userId?: unknown };
  message?: { type?: unknown; text?: unknown };
};

const KEPT = new Set(["message", "follow", "unfollow"]);

/**
 * Extract the events Phase 1 records from a parsed webhook body. Unknown
 * event types are DROPPED, not guessed at — an unlisted type is LINE moving,
 * and inventing a projection for it would hide that. Returns [] for any body
 * that is not `{ events: [...] }`.
 */
export function parseEvents(body: unknown): LineEvent[] {
  if (typeof body !== "object" || body === null) return [];
  const events = (body as { events?: unknown }).events;
  if (!Array.isArray(events)) return [];
  const out: LineEvent[] = [];
  for (const raw of events) {
    if (typeof raw !== "object" || raw === null) continue;
    const e = raw as RawEvent;
    if (typeof e.type !== "string" || !KEPT.has(e.type)) continue;
    const ev: LineEvent = { type: e.type as LineEvent["type"] };
    if (typeof e.source?.userId === "string") ev.userId = e.source.userId;
    if (typeof e.replyToken === "string") ev.replyToken = e.replyToken;
    if (typeof e.timestamp === "number") ev.timestamp = e.timestamp;
    if (e.type === "message" && e.message?.type === "text" && typeof e.message.text === "string") {
      ev.text = e.message.text;
    }
    out.push(ev);
  }
  return out;
}
