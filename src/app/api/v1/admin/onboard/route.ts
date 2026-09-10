import { NextResponse } from "next/server";
import { buildCtx, bearerToken, ctxErrorResponse, readJson, type Ctx } from "@/lib/api/ctx";
import { onboardMember } from "@/lib/admin/onboard";

/**
 * POST /api/v1/admin/onboard — add a person through 0040 and get back the
 * DRAFTED welcome email (both languages) plus the list of steps that stay
 * manual. Nothing here sends mail; sending is the caller's decision, behind a
 * human gate. `not_available` keeps 0040's three-in-one answer, so this route
 * is not an account oracle either.
 */
export async function POST(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const parsed = await readJson<{ orgId?: string; email?: string; role?: string }>(request);
  if (!parsed.ok) return parsed.response;
  const { orgId, email = "", role = "" } = parsed.body;
  const result = await onboardMember(ctx, { orgId, email, role });
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
