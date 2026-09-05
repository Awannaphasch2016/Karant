import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { createChain } from "@/lib/chains/ops";

/** POST /api/v1/chains — open station 0 on a request. Same operation as the
    /chains/new form; run_chains' INSERT policy decides, the route decides
    nothing. */
export async function POST(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const parsed = await readJson<{ projectId?: string; prompt?: string; outputName?: string }>(request);
  if (!parsed.ok) return parsed.response;
  return asResponse(await createChain(ctx, {
    projectId: parsed.body.projectId ?? "",
    prompt: parsed.body.prompt ?? "",
    outputName: parsed.body.outputName,
  }));
}
