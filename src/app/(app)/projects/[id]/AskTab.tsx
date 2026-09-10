import { createClient } from "@/lib/supabase/server";
import { resolveModel, modelsFor, COMPONENTS_BY_ID } from "@/lib/ai/catalogue";
import { AskForm } from "../../ask/AskForm";
import { demoModeAllowed } from "../../ask/ask-action";

/**
 * The Ask tab: `/ask`, pinned to this one project.
 *
 * Same form, same action, same model resolution as `/ask` — the only thing that
 * differs is the scope list, which holds exactly this project, so the picker
 * cannot widen the question to another client. `karant_search` still refuses a
 * mixed-client selection server-side; the single entry here is a convenience,
 * not the boundary.
 */
export async function AskTab({
  projectId,
  projectName,
  clientName,
}: {
  projectId: string;
  projectName: string;
  clientName: string | null;
}) {
  const supabase = await createClient();

  const [{ data: aiRows }, { data: typeRows }] = await Promise.all([
    supabase.from("ai_settings").select("component_id, model_id").in("component_id", ["answer"]),
    /* Only documents that produced CHUNKS can support a suggested question. */
    supabase
      .from("documents")
      .select("doc_type, status")
      .eq("project_id", projectId)
      .in("status", ["chunked", "embedded"])
      .not("doc_type", "is", null),
  ]);

  const resolved = resolveModel("answer", aiRows?.[0]?.model_id ?? null);
  const answerComponent = COMPONENTS_BY_ID.get("answer");
  const models = {
    resolvedId: resolved?.model.id ?? null,
    resolvedLabel: resolved?.model.label ?? "none configured",
    resolvedApiName: resolved?.model.apiName ?? "",
    held: resolved?.readiness === "not_ready",
    holdReason: resolved?.holdReason ?? null,
    options: modelsFor("answer")
      .filter((m) => m.readiness !== "not_ready" && !answerComponent?.heldModels?.[m.id])
      .map((m) => ({ id: m.id, label: m.label, apiName: m.apiName })),
  };

  const counts = new Map<string, number>();
  for (const r of typeRows ?? []) {
    const dt = (r as { doc_type?: string | null }).doc_type;
    if (dt) counts.set(dt, (counts.get(dt) ?? 0) + 1);
  }
  const docTypes = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => k);

  return (
    <AskForm
      projects={[{ id: projectId, name: projectName, client: clientName, docTypes }]}
      models={models}
      demoAllowed={await demoModeAllowed()}
    />
  );
}
