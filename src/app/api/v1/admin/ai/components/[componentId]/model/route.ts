import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { setComponentModel, clearComponentModel } from "@/lib/admin/ai-models";

/**
 * /api/v1/admin/ai/components/{componentId}/model — the org's model choice
 * for one AI component. PUT sets it (through `set_ai_model_acknowledged`,
 * which refuses a provider notice that was not acknowledged); DELETE reverts
 * to the catalogue default. The org is the first one this token belongs to
 * (`ctx.getOrgId`); 0006's policies decide whether the write lands.
 */
type Params = { params: Promise<{ componentId: string }> };

export async function PUT(request: Request, { params }: Params) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const parsed = await readJson<{ modelId?: string; acknowledgedNoticeVersion?: string }>(request);
  if (!parsed.ok) return parsed.response;
  const { componentId } = await params;
  const { modelId = "", acknowledgedNoticeVersion } = parsed.body;
  return asResponse(await setComponentModel(ctx, componentId, modelId, acknowledgedNoticeVersion));
}

export async function DELETE(request: Request, { params }: Params) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { componentId } = await params;
  return asResponse(await clearComponentModel(ctx, componentId));
}
