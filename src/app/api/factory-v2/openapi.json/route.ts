import { NextResponse } from "next/server";
import { V2_OPENAPI } from "@/lib/factory/v2-openapi";

/**
 * GET /api/factory-v2/openapi.json — the spec, unauthenticated.
 *
 * It describes shapes, not data; everything in it is already in this
 * repository. Serving it without a token is what lets a client generator or a
 * person with Swagger UI read it before they have signed in.
 */
export async function GET() {
  return NextResponse.json(V2_OPENAPI);
}
