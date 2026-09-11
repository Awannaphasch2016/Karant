import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { linkedState } from "@/lib/telegram/link";

/**
 * POST /api/v1/telegram/state — is this Telegram account already paired with me?
 *
 * A POST rather than a GET because `initData` is a signed credential: a query
 * string lands in access logs, in `Referer`, and in anything that proxies the
 * request. It is short-lived, but "short-lived" and "fine in a URL" are
 * different properties.
 *
 * The answer is scoped by RLS to the caller, so this cannot be used to ask
 * whether SOMEBODY ELSE has paired a given Telegram id — an unpaired account
 * and one paired to another person return the same `linked: false`.
 */
export async function POST(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const parsed = await readJson<{ initData?: string }>(request);
  if (!parsed.ok) return parsed.response;
  return asResponse(await linkedState(ctx, parsed.body.initData ?? ""));
}
