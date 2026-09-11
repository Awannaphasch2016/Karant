import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { linkTelegram } from "@/lib/telegram/link";
import type { TtlDays } from "@/lib/mcp/ttl";

/**
 * POST /api/v1/telegram/link — pair this Telegram account, and issue its credential.
 *
 * The body carries the caller's PASSWORD, for the same reason
 * `/api/v1/mcp/connections` does: the connection gets its own Supabase session
 * family, so revoking the phone later does not sign the person out of the web
 * app. The `token` in the 200 is the ONLY time it is returned — the column
 * behind it is unreadable (0041) and there is no GET for it.
 *
 * The Telegram user id is NOT in the body. It comes out of the verified
 * `initData` and nowhere else: a body field naming the account would be the
 * browser answering the one question this endpoint exists to decide.
 */
export async function POST(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const parsed = await readJson<{
    initData?: string;
    password?: string;
    ttlDays?: TtlDays;
  }>(request);
  if (!parsed.ok) return parsed.response;
  const { initData = "", password = "", ttlDays } = parsed.body;
  return asResponse(await linkTelegram(ctx, initData, password, ttlDays));
}
