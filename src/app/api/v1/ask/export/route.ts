import { buildCtx, bearerToken, ctxErrorResponse, readJson, type Ctx } from "@/lib/api/ctx";
import { NextResponse } from "next/server";
import { exportAnswer } from "@/lib/answer/ask";

/**
 * POST /api/v1/ask/export — render an answer as Markdown with its provenance
 * appendix. Pure over its input apart from `generatedAt`; the sha256 digest is
 * computed here, server-side, so the thing that proves an export genuine is
 * never shipped to the page that displays it.
 */
export async function POST(request: Request) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }

  const parsed = await readJson<Parameters<typeof exportAnswer>[0]>(request);
  if (!parsed.ok) return parsed.response;

  const markdown = await exportAnswer(parsed.body);
  return NextResponse.json({ ok: true, markdown });
}
