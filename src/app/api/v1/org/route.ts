import { apiCtx, readJson, asResponse } from "@/lib/api/ctx";
import { bootstrapOrg } from "@/lib/org/onboarding";

/**
 * POST /api/v1/org — `{ name }`. Create the caller's organisation, or return
 * the one they already belong to (bootstrap_org is idempotent).
 */
export async function POST(request: Request) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;

  const parsed = await readJson<{ name?: string }>(request);
  if (!parsed.ok) return parsed.response;

  return asResponse(await bootstrapOrg(auth.ctx, parsed.body.name ?? ""));
}
