import Link from "next/link";
import { notFound } from "next/navigation";
import { getT } from "@/lib/i18n/dictionary";
import { createClient } from "@/lib/supabase/server";
import { COMPONENTS_BY_ID, modelsFor, resolveModel } from "@/lib/ai/catalogue";
import { downloadUrl } from "@/lib/factory/engine";
import { WORKFLOW_TYPES, STATION_NOTE_PREFIX } from "@/lib/factory/v2-model";
import { FactoryV2 } from "../FactoryV2";

export const dynamic = "force-dynamic";

/**
 * Pick a run back up.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS PAGE HAD TO EXIST
 * -----------------------------------------------------------------------------
 *
 * A run's progress lived in the browser tab that started it. Navigate away and
 * the row stayed `running` for ever: `/factory-v2` always began a NEW run, so
 * there was no way back in and no way to finish. One was found stuck at station
 * 8 with an open item and money spent against it, visible on /agents and
 * unreachable from anywhere.
 *
 * Nothing about that was recoverable by the user. The run was live, the page
 * offered no way to it, and the only fix was a database client.
 *
 * -----------------------------------------------------------------------------
 * THE STATE COMES FROM THE DATABASE AND R2, NOT FROM MEMORY
 * -----------------------------------------------------------------------------
 *
 *   which station    `runs.current_function`
 *   which pass       `runs.segment_no`
 *   what is open     `runs.open_items`
 *   what was said    the `docs/` artifacts, read back from R2
 *
 * All four were already being written. The station notes were the last piece —
 * they used to live only in the tab, which is exactly why a resumed run would
 * have had no context to give the next station.
 */
export default async function ResumeRunPage({ params }: { params: Promise<{ runId: string }> }) {
  const { runId } = await params;
  const t = await getT();
  const supabase = await createClient();

  /* RLS decides whether this run is visible. A run somebody may not see returns
     no row and this 404s — there is no org filter here on purpose. */
  const { data: run } = await supabase
    .from("runs")
    .select("id, workflow_row, prompt, status, current_function, segment_no, open_items, project_id, spend_usd")
    .eq("id", runId)
    .maybeSingle();

  if (!run) notFound();

  const workflow = WORKFLOW_TYPES.find((w) => w.id === run.workflow_row);
  if (!workflow) notFound();

  /* The notes, in station order. A missing one is not fatal — the station ran
     and was billed; the resume simply has less context to hand on. */
  const { data: noteRows } = await supabase
    .from("workflow_artifacts")
    .select("filename, r2_key")
    .eq("run_id", runId)
    .like("filename", `${STATION_NOTE_PREFIX}%`)
    .order("filename");

  const outputs: Record<number, string> = {};
  for (const n of noteRows ?? []) {
    const station = Number((n.filename as string).slice(STATION_NOTE_PREFIX.length, STATION_NOTE_PREFIX.length + 2));
    if (!Number.isFinite(station)) continue;
    const res = await fetch(downloadUrl(n.r2_key as string, n.filename as string, "text/plain"));
    if (res.ok) outputs[station] = await res.text();
  }

  const { data: projectRows } = await supabase.from("projects").select("id, name, status").order("name");
  const { data: aiRows } = await supabase
    .from("ai_settings").select("component_id, model_id").in("component_id", ["factory_v2"]);

  const resolved = resolveModel("factory_v2", aiRows?.[0]?.model_id ?? null);
  const component = COMPONENTS_BY_ID.get("factory_v2");
  const modelOptions = modelsFor("factory_v2")
    .filter((m) => m.readiness !== "not_ready" && !component?.heldModels?.[m.id])
    .map((m) => ({ id: m.id, label: m.label }));

  const openItems = Array.isArray(run.open_items)
    ? (run.open_items as { id: string; text: string }[]).map((o) => o.text)
    : [];

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 max-w-5xl mx-auto w-full">
      <p className="text-sm mb-4">
        <Link href="/factory-v2" className="underline">{t("factoryV2.backToStart")}</Link>
      </p>

      <header className="mb-5">
        <div className="k-mono text-[11px] tracking-wider uppercase" style={{ color: "var(--verify)" }}>
          {t("factoryV2.resuming")}
        </div>
        <h1 className="text-2xl font-bold mt-1 leading-snug">{run.prompt as string}</h1>
        <p className="k-muted text-sm mt-2">
          <Link href={`/agents/${runId}`} className="underline">{t("factoryV2.viewAgents")}</Link>
        </p>
      </header>

      <div
        className="text-xs px-3 py-2.5 rounded mb-6 leading-relaxed"
        style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}
      >
        {t("factoryV2.notRun")}
      </div>

      <FactoryV2
        projects={(projectRows ?? []).map((p) => ({
          id: p.id as string, name: p.name as string, status: p.status as string,
        }))}
        models={modelOptions}
        defaultModelId={resolved?.model.id ?? null}
        modelHoldReason={resolved?.readiness === "not_ready" ? (resolved.holdReason ?? null) : null}
        resume={{
          runId,
          workflowId: run.workflow_row as string,
          brief: run.prompt as string,
          projectId: run.project_id as string,
          station: Number(run.current_function ?? workflow.uses[0]),
          pass: Number(run.segment_no ?? 1),
          openItems,
          outputs,
          spend: Number(run.spend_usd ?? 0),
        }}
      />
    </div>
  );
}
