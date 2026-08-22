import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { bootstrapOrg } from "@/lib/org/onboarding";

/**
 * POST /api/v1/org — `{ name }`. Create the caller's organisation, or return
 * the one they already belong to (bootstrap_org is idempotent).
 */
export async function POST(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }

  const parsed = await readJson<{ name?: string }>(request);
  if (!parsed.ok) return parsed.response;

  return asResponse(await bootstrapOrg(ctx, parsed.body.name ?? ""));
}
