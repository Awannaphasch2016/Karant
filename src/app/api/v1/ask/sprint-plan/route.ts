import { apiCtx, readJson, asResponse } from "@/lib/api/ctx";
import { buildSprintPlan } from "@/lib/answer/build-sprint-plan";

/**
 * POST /api/v1/ask/sprint-plan — the "how this gets built, sprint by sprint"
 * document. Two model calls, both metered to usage_ledger; the second cannot
 * see the corpus and so cannot invent an obligation.
 */
export async function POST(request: Request) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;

  const parsed = await readJson<{ projectIds?: string[] }>(request);
  if (!parsed.ok) return parsed.response;

  const ids = Array.isArray(parsed.body.projectIds) ? parsed.body.projectIds.map(String) : [];
  return asResponse(await buildSprintPlan(auth.ctx, ids));
}
