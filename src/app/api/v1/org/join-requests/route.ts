import { apiCtx, readJson, asResponse } from "@/lib/api/ctx";
import { requestJoin, withdrawJoinRequest } from "@/lib/org/onboarding";

/**
 * POST /api/v1/org/join-requests — `{ slug, note? }`. Ask to join an
 * organisation. The answer is the same whether or not that slug exists
 * (0042/0045): the RPC decides, the module passes it through, and this route
 * adds nothing a caller could use to enumerate customers.
 */
export async function POST(request: Request) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;

  const parsed = await readJson<{ slug?: string; note?: string }>(request);
  if (!parsed.ok) return parsed.response;

  return asResponse(await requestJoin(auth.ctx, parsed.body.slug ?? "", parsed.body.note ?? ""));
}

/**
 * DELETE /api/v1/org/join-requests — `{ requestId }`. Withdraw your own
 * request; the only write RLS allows on that table.
 */
export async function DELETE(request: Request) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;

  const parsed = await readJson<{ requestId?: string }>(request);
  if (!parsed.ok) return parsed.response;

  return asResponse(await withdrawJoinRequest(auth.ctx, parsed.body.requestId ?? ""));
}
