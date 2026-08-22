import { NextResponse } from "next/server";
import { buildCtx, bearerToken, ctxErrorResponse, apiT, readJson, asResponse, type Ctx } from "@/lib/api/ctx";
import { runStation } from "@/lib/factory/v2-run";
import { STATION_NOTE_PREFIX, stationOfNote } from "@/lib/factory/v2-model";
import { downloadUrl } from "@/lib/factory/engine";

/**
 * POST /api/factory-v2/runs/{runId}/station — run one station.
 *
 * THE BRIEF AND THE LINE COME OFF THE RUN ROW, NOT THE REQUEST BODY. The page
 * passes them from memory because it has them; a headless caller passing them
 * would be a caller able to run station 8 against a different brief than the
 * run was started with. The body carries only what a person at the page could
 * choose per call: which station, and a per-call model override.
 *
 * PRIOR CONTEXT IS REBUILT FROM STORAGE — the station notes in R2 — which is
 * the resume path, not a new one: a run reopened in a fresh tab reconstructs
 * itself the same way. `runStation` itself only reads the last two.
 */
export async function POST(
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

  const parsed = await readJson<{ station?: number; modelId?: string | null }>(request);
  if (!parsed.ok) return parsed.response;

  const { data: run, error } = await supabase
    .from("runs")
    .select("prompt, workflow_row, current_function")
    .eq("id", runId)
    .maybeSingle();
  if (error) return NextResponse.json({ ok: false, message: error.message }, { status: 400 });
  if (!run) {
    return NextResponse.json({ ok: false, message: apiT("factoryV2.api.runGone") }, { status: 404 });
  }

  const station = parsed.body.station ?? Number(run.current_function);

  const { data: noteRows } = await supabase
    .from("workflow_artifacts")
    .select("filename, r2_key")
    .eq("run_id", runId)
    .like("filename", `${STATION_NOTE_PREFIX}%`);

  const priorNotes = (noteRows ?? [])
    .map((row) => ({ station: stationOfNote(row.filename as string), r2Key: row.r2_key as string, filename: row.filename as string }))
    .filter((n) => n.station > 0 && n.station < station)
    .sort((a, b) => a.station - b.station)
    .slice(-2);

  const prior: { station: number; text: string }[] = [];
  for (const note of priorNotes) {
    const res = await fetch(downloadUrl(note.r2Key, note.filename, "text/plain"));
    if (res.ok) prior.push({ station: note.station, text: await res.text() });
  }

  const result = await runStation(ctx, {
    runId,
    workflowId: (run.workflow_row as string) ?? "",
    station,
    brief: (run.prompt as string) ?? "",
    modelId: parsed.body.modelId ?? null,
    prior,
  });
  return asResponse(result);
}
