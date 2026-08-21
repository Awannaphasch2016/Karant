import { apiCtx } from "@/lib/api/ctx";
import { NextResponse } from "next/server";
import { demoModeAvailable } from "@/lib/answer/ask";

/**
 * GET /api/v1/ask/demo-mode — whether this deployment will grant demo mode.
 * Decided from the server's own environment; a caller's request for demo mode
 * is a request, never a grant.
 */
export async function GET(request: Request) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  return NextResponse.json({ ok: true, allowed: demoModeAvailable() });
}
