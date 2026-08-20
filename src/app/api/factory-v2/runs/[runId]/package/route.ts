import { NextResponse } from "next/server";
import { apiCtx, apiT, asResponse } from "@/lib/factory/v2-api";
import { packageRun } from "@/lib/factory/v2-run";

/**
 * POST /api/factory-v2/runs/{runId}/package — the git-ready archive.
 *
 * Brief and line are read off the run row for the same reason the station
 * route reads them: a caller must not package a run against words the run was
 * not started with.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ runId: string }> },
) {
  const auth = await apiCtx(request);
  if (!auth.ok) return auth.response;
  const { runId } = await params;
  const { supabase } = auth.ctx;

  const { data: run, error } = await supabase
    .from("runs")
    .select("prompt, workflow_row")
    .eq("id", runId)
    .maybeSingle();
  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  if (!run) {
    return NextResponse.json({ ok: false, message: apiT("factoryV2.api.runGone") }, { status: 404 });
  }

  const result = await packageRun(auth.ctx, {
    runId,
    workflowId: (run.workflow_row as string) ?? "",
    brief: (run.prompt as string) ?? "",
  });
  return asResponse(result);
}
