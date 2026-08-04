import { createClient } from "@/lib/supabase/server";
import { resolveModel, modelsFor, COMPONENTS_BY_ID } from "@/lib/ai/catalogue";
import { AskForm } from "./AskForm";
import { demoModeAllowed } from "./ask-action";

export const dynamic = "force-dynamic";

/**
 * Ask the corpus a question.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS PAGE IS THIN
 * ---------------------------------------------------------------------------
 *
 * Everything that decides an answer lives behind `answerQuestion`: the coverage
 * gate runs before retrieval, the question router works out which document types
 * the question rests on, and every citation is validated against the passages
 * actually retrieved. This page chooses a scope and renders three outcomes.
 *
 * The scope list comes from `projects`, which RLS already filters to what this
 * user may see — so there is no clearance check here, and a project the caller
 * cannot see simply is not offered. `karant_search` then refuses a mixed-client
 * selection server-side, which is why the picker does not try to prevent one:
 * the database is the boundary, and the picker is a convenience.
 */
export default async function AskPage() {
  const supabase = await createClient();

  const { data: rows } = await supabase
    .from("projects")
    .select("id, name, clients(name)")
    .order("name");

  /*
    WHICH MODEL WILL ANSWER, named on the page rather than left implicit.

    An answer's provenance is not only which documents it quoted — it is also
    which model read them. Two models given the same passages do not produce the
    same answer, and a reader comparing two answers a week apart has no way to
    know which changed unless the page says.

    Only READY models are offered. A held one would be refused by the action
    anyway; listing it here would just move the refusal later.
  */
  const { data: aiRows } = await supabase
    .from("ai_settings")
    .select("component_id, model_id")
    .in("component_id", ["answer"]);
  const resolved = resolveModel("answer", aiRows?.[0]?.model_id ?? null);
  const answerComponent = COMPONENTS_BY_ID.get("answer");
  const modelOptions = modelsFor("answer")
    .filter((m) => m.readiness !== "not_ready" && !answerComponent?.heldModels?.[m.id])
    .map((m) => ({ id: m.id, label: m.label, apiName: m.apiName }));

  const models = {
    resolvedId: resolved?.model.id ?? null,
    resolvedLabel: resolved?.model.label ?? "none configured",
    resolvedApiName: resolved?.model.apiName ?? "",
    held: resolved?.readiness === "not_ready",
    holdReason: resolved?.holdReason ?? null,
    options: modelOptions,
  };

  /*
    WHICH DOCUMENT TYPES EACH PROJECT ACTUALLY HOLDS, so the suggested questions
    can be derived rather than guessed. Only documents that produced CHUNKS
    count — judged by STATUS, since `chunked` and `embedded` are exactly the
    states a document reaches by writing chunks, while `document_chunk_counts`
    is a per-project function that would cost one call per project.
    A file that failed extraction is in the project and cannot answer
    anything, and suggesting a question on its behalf would earn a refusal.

    RLS scopes this to what the caller may see, so a project they cannot read
    contributes nothing — no separate check needed here.
  */
  const { data: typeRows } = await supabase
    .from("documents")
    .select("project_id, doc_type, status")
    .in("status", ["chunked", "embedded"])
    .not("doc_type", "is", null);

  const typeCounts = new Map<string, Map<string, number>>();
  for (const r of typeRows ?? []) {
    const pid = (r as { project_id?: string }).project_id;
    const dt = (r as { doc_type?: string }).doc_type;
    if (!pid || !dt) continue;
    const m = typeCounts.get(pid) ?? new Map<string, number>();
    m.set(dt, (m.get(dt) ?? 0) + 1);
    typeCounts.set(pid, m);
  }

  const projects = (rows ?? []).map((p) => ({
    id: p.id as string,
    name: p.name as string,
    client: (p as { clients?: { name?: string } | null }).clients?.name ?? null,
    /* Most-held type first, so the best-supported suggestions surface first. */
    docTypes: [...(typeCounts.get(p.id as string) ?? new Map<string, number>()).entries()]
      .sort((a, b) => b[1] - a[1])
      .map(([t]) => t),
  }));

  return (
    <main className="mx-auto w-full max-w-3xl px-4 py-8">
      {/*
        The heading moved into AskForm so the Demo Mode switch can sit beside
        it. The empty state keeps its own, because there is no form to carry one
        and a page with no title reads as a failure to load.
      */}
      {projects.length === 0 ? (
        <>
          <h1 className="text-xl sm:text-2xl font-bold">Ask KarantAI</h1>
          <p className="k-card p-4 text-sm k-muted mt-6">
            There are no projects you can search yet.
          </p>
        </>
      ) : (
        <AskForm projects={projects} models={models} demoAllowed={await demoModeAllowed()} />
      )}
    </main>
  );
}
