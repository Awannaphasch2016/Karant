import { NextResponse } from "next/server";
import { buildCtx, bearerToken, ctxErrorResponse, apiT, type Ctx } from "@/lib/api/ctx";
import { WORKFLOW_TYPES, modelStations, functionNumber } from "@/lib/factory/v2-model";

/**
 * GET /api/factory-v2/runs/{runId} — everything a headless driver needs to
 * decide its next move, in one read.
 *
 * The line definition rides along so a caller does not have to hold a copy of
 * `v2-model.ts` to know which stations exist, where the decision points sit,
 * and which stations spend money (`modelStations`) — the same facts the page
 * derives for its ribbon. A run the caller may not see is a 404, not a 403:
 * RLS returns no row, and this route does not know more than RLS told it.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ runId: string }> },
) {
  let ctx: Ctx;
  try {
    ctx = await buildCtx({ kind: "bearer", token: bearerToken(request) });
  } catch (e) {
    return ctxErrorResponse(e) ?? Promise.reject(e);
  }
  const { runId } = await params;
  const { supabase } = ctx;

  const { data: run, error } = await supabase
    .from("runs")
    .select(
      "id, status, workflow_row, current_function, prompt, output_name, wants_claude_md, spend_usd, budget_usd, open_items, segment_no, no_progress_iterations, ended_at",
    )
    .eq("id", runId)
    .maybeSingle();

  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  if (!run) {
    return NextResponse.json({ ok: false, message: apiT("factoryV2.api.runGone") }, { status: 404 });
  }

  const line = WORKFLOW_TYPES.find((w) => w.id === run.workflow_row) ?? null;

  const { data: events } = await supabase
    .from("run_events")
    .select("type, function_id, payload, ts")
    .eq("run_id", runId)
    .order("ts", { ascending: false })
    .limit(50);

  const { data: artifacts } = await supabase
    .from("workflow_artifacts")
    .select("filename, stage, byte_size")
    .eq("run_id", runId)
    .order("filename");

  return NextResponse.json({
    ok: true,
    run,
    line: line
      ? {
          id: line.id,
          uses: line.uses,
          /* `at` is a station NAME in the model; the number rides along so a
             headless caller does not need its own copy of the station list. */
          decisions: line.decisions.map((d) => ({ ...d, station: functionNumber(d.at) })),
          modelStations: modelStations(line),
        }
      : null,
    events: events ?? [],
    artifacts: artifacts ?? [],
  });
}
