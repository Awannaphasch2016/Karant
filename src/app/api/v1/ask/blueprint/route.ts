import { apiCtx, readJson, asResponse } from "@/lib/api/ctx";
import { buildBlueprint } from "@/lib/answer/build-blueprint";

/**
 * POST /api/v1/ask/blueprint — the "what has to be built, 0 to 100" document.
 * Calls a model and is metered to usage_ledger; it costs real money. Every
 * requirement it renders carries a quote validated against the passages sent.
 */
export async function POST(request: Request) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;

  const parsed = await readJson<{ projectIds?: string[] }>(request);
  if (!parsed.ok) return parsed.response;

  const ids = Array.isArray(parsed.body.projectIds) ? parsed.body.projectIds.map(String) : [];
  return asResponse(await buildBlueprint(auth.ctx, ids));
}
