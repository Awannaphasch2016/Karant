import { NextResponse } from "next/server";
import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, apiT, type Ctx } from "@/lib/api/ctx";
import { renameProject, archiveProject, unarchiveProject, deleteProject } from "@/lib/projects/manage";

type Params = { params: Promise<{ id: string }> };

/**
 * PATCH /api/v1/projects/{id} — `{ action: "rename", name }`, `{ action: "archive" }`
 * or `{ action: "unarchive" }`. Three operations the page offers as three
 * buttons, one verb here; the body field names which.
 */
export async function PATCH(request: Request, { params }: Params) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { id } = await params;

  const parsed = await readJson<{ action?: string; name?: string }>(request);
  if (!parsed.ok) return parsed.response;

  switch (parsed.body.action) {
    case "rename":
      return asResponse(await renameProject(ctx, id, parsed.body.name ?? ""));
    case "archive":
      return asResponse(await archiveProject(ctx, id));
    case "unarchive":
      return asResponse(await unarchiveProject(ctx, id));
    default:
      return NextResponse.json({ ok: false, message: apiT("api.badPatchAction") }, { status: 400 });
  }
}

/**
 * DELETE /api/v1/projects/{id} — body `{ expectedName }`. The typed name is
 * the confirmation, for a machine caller exactly as for a person: the most
 * destructive operation in the product should not be one request with an id.
 */
export async function DELETE(request: Request, { params }: Params) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { id } = await params;

  const parsed = await readJson<{ expectedName?: string }>(request);
  if (!parsed.ok) return parsed.response;

  return asResponse(await deleteProject(ctx, id, parsed.body.expectedName ?? ""));
}
