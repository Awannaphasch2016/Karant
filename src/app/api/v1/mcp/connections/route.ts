import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { createConnection } from "@/lib/mcp/connections";
import type { TtlDays } from "@/lib/mcp/ttl";

/**
 * POST /api/v1/mcp/connections — issue an MCP connection.
 *
 * The body carries the caller's PASSWORD: the module re-authenticates to open a
 * separate Supabase session family (see the module header), and the project's
 * captcha applies to that sign-in too. The `token` in the 200 response is the
 * ONLY time it is ever returned — the column behind it is unreadable (0041)
 * and there is no GET for it. There is no list route here either: the MCP
 * page's list is a read the token's holder can already make through PostgREST.
 */
export async function POST(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const parsed = await readJson<{
    label?: string;
    password?: string;
    captchaToken?: string;
    ttlDays?: TtlDays;
  }>(request);
  if (!parsed.ok) return parsed.response;
  const { label = "", password = "", captchaToken, ttlDays } = parsed.body;
  return asResponse(await createConnection(ctx, label, password, captchaToken, ttlDays));
}
