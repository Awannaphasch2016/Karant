import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { acceptInvite, peekInvite } from "@/lib/org/invites";

/**
 * POST /api/v1/org/invites/accept — take up an invitation. 0086.
 *
 * `?peek=1` reads what the invitation is FOR without accepting it, which is what
 * the accept screen renders before anybody presses anything. Both take the raw
 * token; only its sha256 crosses to Postgres.
 */
export async function POST(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const parsed = await readJson<{ token?: string; peek?: boolean }>(request);
  if (!parsed.ok) return parsed.response;
  const { token = "", peek = false } = parsed.body;

  if (peek) return Response.json(await peekInvite(ctx, token));
  const result = await acceptInvite(ctx, token);
  return result.ok
    ? Response.json({ ok: true, orgSlug: result.orgSlug })
    : asResponse(result);
}
