import { buildCtx, bearerToken, ctxErrorResponse, asResponse, type Ctx } from "@/lib/api/ctx";
import { loadDecisionInbox } from "@/lib/decisions/inbox";

/**
 * GET /api/v1/org/decisions — the caller's decision inbox: everything waiting
 * on a person in their org, split into what THEIR clearance can clear
 * (`yours`) and what needs a higher rank (`others`). Same module as the
 * `/decisions` page (ADR-0006); RLS as the token's user decides every row,
 * so an agent token hits the same cage it hits everywhere.
 */
export async function GET(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }

  return asResponse(await loadDecisionInbox(ctx));
}
