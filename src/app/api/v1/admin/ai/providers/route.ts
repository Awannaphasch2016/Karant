import { NextResponse } from "next/server";
import { apiCtx } from "@/lib/api/ctx";
import { providerEnvStatus } from "@/lib/admin/ai-models";

/**
 * GET /api/v1/admin/ai/providers — which providers have credentials on this
 * deployment. Presence only: never the value, a prefix, or a length.
 */
export async function GET(request: Request) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  return NextResponse.json({ ok: true, providers: providerEnvStatus() });
}
