/**
 * LINE Messaging API — the thin client, and NOTHING that decides to send.
 *
 * ---------------------------------------------------------------------------
 * GATE DISCIPLINE
 * ---------------------------------------------------------------------------
 * `pushText` and `replyText` EXIST here, and no module under `src/lib/line/`
 * ever calls them. Outbound sends are governed by the same per-send gate that
 * governs every other paid or user-visible emission from Karant: a caller must
 * arrive through a gated flow that a person approved. The Phase-1 webhook
 * route records inbound events and sends NOTHING — not even an auto-reply to
 * a follow. A future flow that wants to send comes through its own gate and
 * calls these functions; nothing in this folder will ever make that decision.
 *
 * Plain `fetch`, no SDK: `@line/bot-sdk` is not in package.json and the two
 * endpoints needed are one POST each. Adding a dependency for that would be
 * the wrong trade (checked 2026-09-07).
 *
 * Credentials come from the environment at CALL time — `LINE_CHANNEL_ACCESS_TOKEN`
 * (this module) and `LINE_CHANNEL_SECRET` (the webhook verifier). They are
 * never hardcoded and NEVER LOGGED; no error string in this file interpolates
 * an env value.
 *
 * Every function returns a Result shape and never throws to its caller — a
 * throw inside a server action is a crash page, not a message (CLAUDE.md).
 * A missing token is a REPORTED refusal: `{ ok: false, status: 0, error }`.
 */

const API_BASE = "https://api.line.me";

/** Result of one LINE API call. `status: 0` means the call was never made
 *  (missing credential) or the network itself failed — no HTTP status exists. */
export type LineResult<T = undefined> =
  | { ok: true; status: number; data?: T }
  | { ok: false; status: number; error: string };

export type BotInfo = {
  userId: string;
  basicId: string;
  displayName: string;
  pictureUrl?: string;
};

/** Injectable for the stubbed checks in scripts/line-checks.mts — production
 *  callers pass nothing and get the real fetch. */
export type FetchLike = (url: string, init: RequestInit) => Promise<Response>;

function token(): string | undefined {
  const v = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  return v && v.length > 0 ? v : undefined;
}

/** The one refusal sentence. It names the VARIABLE, never its value. */
const NO_TOKEN: LineResult<never> = {
  ok: false,
  status: 0,
  error: "LINE_CHANNEL_ACCESS_TOKEN is not set — refusing to call the LINE API. Set it in the environment (Doppler ai-pilot/dev holds it); nothing was sent.",
};

async function call<T>(
  path: string,
  init: { method: "GET" | "POST"; body?: unknown },
  fetchImpl: FetchLike,
  parse: boolean,
): Promise<LineResult<T>> {
  const t = token();
  if (!t) return NO_TOKEN;
  try {
    const res = await fetchImpl(`${API_BASE}${path}`, {
      method: init.method,
      headers: {
        Authorization: `Bearer ${t}`,
        ...(init.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    });
    if (!res.ok) {
      // The response body is LINE's error prose (safe); the token never appears in it.
      let detail = "";
      try {
        detail = (await res.text()).slice(0, 500);
      } catch {
        /* an unreadable error body is still an error */
      }
      return { ok: false, status: res.status, error: `LINE API ${init.method} ${path} answered ${res.status}${detail ? `: ${detail}` : ""}` };
    }
    if (!parse) return { ok: true, status: res.status };
    const data = (await res.json()) as T;
    return { ok: true, status: res.status, data };
  } catch (e) {
    return { ok: false, status: 0, error: `LINE API ${init.method} ${path} did not answer: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/**
 * Push one text message to a userId. GATED — see the header: nothing in this
 * folder calls this; only a gated flow may.
 */
export function pushText(to: string, text: string, fetchImpl: FetchLike = fetch): Promise<LineResult> {
  return call("/v2/bot/message/push", { method: "POST", body: { to, messages: [{ type: "text", text }] } }, fetchImpl, false);
}

/**
 * Reply with one text message using a replyToken (valid once, ~1 minute).
 * GATED the same way — the Phase-1 webhook never calls this.
 */
export function replyText(replyToken: string, text: string, fetchImpl: FetchLike = fetch): Promise<LineResult> {
  return call("/v2/bot/message/reply", { method: "POST", body: { replyToken, messages: [{ type: "text", text }] } }, fetchImpl, false);
}

/** GET /v2/bot/info — the OA's own identity. Read-only; useful as a liveness
 *  probe for the credential without sending anyone anything. */
export function getBotInfo(fetchImpl: FetchLike = fetch): Promise<LineResult<BotInfo>> {
  return call<BotInfo>("/v2/bot/info", { method: "GET" }, fetchImpl, true);
}
