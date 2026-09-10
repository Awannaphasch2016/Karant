import { NextResponse } from "next/server";
import { V1_OPENAPI } from "@/lib/api/openapi";

/**
 * GET /api/v1/openapi.json — the merged spec, unauthenticated.
 *
 * Same reasoning as /api/factory-v2/openapi.json: it describes shapes, not
 * data; everything in it is already in this repository. Serving it without a
 * token is what lets a client generator or a person with Swagger UI read it
 * before they have signed in.
 */
export async function GET() {
  return NextResponse.json(V1_OPENAPI);
}
