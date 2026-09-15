import { buildCtx, bearerToken, ctxErrorResponse, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { startChain, stopChain, restartChain, updateChainPrompt, setReworkLaps } from "@/lib/chains/ops";

/**
 * POST  /api/v1/chains/[chainId] — { op: "start", plan, outputName? } ·
 *                                  { op: "stop" } · { op: "restart" } ·
 *                                  { op: "prompt", prompt } ·
 *                                  { op: "rework-laps", laps } (org admin).
 * One route per resource, ops in the body — each op is the same module
 * function the browser's thin action calls; RLS decides everything.
 */
export async function POST(request: Request, segment: { params: Promise<{ chainId: string }> }) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { chainId } = await segment.params;
  const parsed = await readJson<{ op?: string; plan?: { line: string; quote: string; model?: string | null; effort?: "high" | "max" | null }[]; outputName?: string; prompt?: string; laps?: number }>(request);
  if (!parsed.ok) return parsed.response;
  const b = parsed.body;
  switch (b.op) {
    case "start":
      return asResponse(await startChain(ctx, { chainId, plan: b.plan ?? [], outputName: b.outputName }));
    case "stop":
      return asResponse(await stopChain(ctx, chainId));
    /* Returns the NEW chain's id — a restart is a new row, not a reset. */
    case "restart":
      return asResponse(await restartChain(ctx, chainId));
    case "prompt":
      return asResponse(await updateChainPrompt(ctx, { chainId, prompt: b.prompt ?? "" }));
    case "rework-laps":
      return asResponse(await setReworkLaps(ctx, Number(b.laps)));
    default:
      return asResponse({ ok: false, message: "unknown op: " + String(b.op) } as { ok: boolean; message: string });
  }
}
