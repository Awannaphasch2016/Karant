import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { permissionMatrix, savePermissions, addRole, type Change } from "@/lib/admin/permissions";

/**
 * GET  /api/v1/admin/permissions            — the whole matrix
 * POST /api/v1/admin/permissions            — { op: "save", changes: [...] }
 *                                             { op: "add-role", label }
 *
 * The same module functions `/admin`'s thin actions call. RLS decides
 * everything: `0076`'s policies gate the writes on the `manage_permissions`
 * capability, which is itself a row in the table being written.
 */

export async function GET(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const url = new URL(request.url);
  const orgId = url.searchParams.get("orgId") ?? (await ctx.getOrgId()) ?? "";
  return asResponse(await permissionMatrix(ctx, orgId));
}

export async function POST(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const parsed = await readJson<{ op?: string; orgId?: string; changes?: Change[]; label?: string }>(request);
  if (!parsed.ok) return parsed.response;
  const b = parsed.body;
  const orgId = b.orgId ?? (await ctx.getOrgId()) ?? "";

  switch (b.op) {
    case "save":
      return asResponse(await savePermissions(ctx, orgId, b.changes ?? []));
    case "add-role":
      return asResponse(await addRole(ctx, orgId, b.label ?? ""));
    default:
      return asResponse({ ok: false, message: "unknown op: " + String(b.op) } as { ok: boolean; message: string });
  }
}
