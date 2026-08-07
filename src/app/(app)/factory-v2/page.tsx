import { getT } from "@/lib/i18n/dictionary";
import { getCurrentOrg } from "@/lib/org/current";
import { createClient } from "@/lib/supabase/server";
import { COMPONENTS_BY_ID, modelsFor, resolveModel } from "@/lib/ai/catalogue";
import { FactoryV2 } from "./FactoryV2";

export const dynamic = "force-dynamic";

/**
 * Factory V2 — the Grand Unified Human Work Model, walkable.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS PAGE HAS NO CLEARANCE CHECK AND NO QUERY
 * ---------------------------------------------------------------------------
 *
 * It reads nothing and writes nothing. There is no row to scope, so there is
 * nothing for RLS to narrow and nothing a role could reveal — the model is a
 * compile-time constant in `src/lib/factory/v2-model.ts`.
 *
 * The org is read only to print which organisation the reader is looking at, so
 * the header matches every other page. If that lookup fails the page still
 * renders, because nothing on it depends on the answer.
 *
 * ---------------------------------------------------------------------------
 * IT SAYS IT STORED NOTHING, ABOVE THE FOLD
 * ---------------------------------------------------------------------------
 *
 * A page that walks a workflow and shows a completion card looks exactly like a
 * page that ran one. Somebody will demo this to a client. So the notice sits at
 * the top rather than in a footer nobody scrolls to.
 */
export default async function FactoryV2Page() {
  const t = await getT();
  const { current: me } = await getCurrentOrg();
  const supabase = await createClient();

  /*
    Only the projects RLS already lets this person see. No `org_id` filter and
    no clearance test here — `visible_project_ids()` decides it in the database,
    and a second copy of that rule in TypeScript would be the one that drifts.
  */
  const { data: projectRows } = await supabase
    .from("projects")
    .select("id, name, status")
    .order("name");

  /*
    THE SAME SOURCE /admin USES, not a second list.

    `ai_settings` holds the org's choice per component and `resolveModel` falls
    back to the catalogue default, so what this page offers is exactly what
    "Which AI runs at each step" offers. A hard-coded model list here would be a
    second place a model id lives, and catalogue.ts says there is no third place.
  */
  const { data: aiRows } = await supabase
    .from("ai_settings")
    .select("component_id, model_id")
    .in("component_id", ["factory_v2"]);

  const resolved = resolveModel("factory_v2", aiRows?.[0]?.model_id ?? null);
  const component = COMPONENTS_BY_ID.get("factory_v2");
  const modelOptions = modelsFor("factory_v2")
    .filter((m) => m.readiness !== "not_ready" && !component?.heldModels?.[m.id])
    .map((m) => ({ id: m.id, label: m.label }));

  return (
    <div className="px-4 sm:px-6 lg:px-10 py-6 sm:py-8 max-w-5xl mx-auto w-full">
      <header className="mb-5">
        <div className="k-mono text-[11px] tracking-wider uppercase" style={{ color: "var(--verify)" }}>
          {(me?.org_name as string) ?? t("factoryV2.eyebrow")}
        </div>
        <h1 className="text-2xl font-bold mt-1">{t("factoryV2.title")}</h1>
        <p className="k-muted text-sm max-w-3xl mt-2 leading-relaxed">{t("factoryV2.lede")}</p>
      </header>

      <div
        className="text-xs px-3 py-2.5 rounded mb-6 leading-relaxed"
        style={{ background: "var(--crit-bg)", color: "var(--crit)", borderLeft: "2px solid var(--crit)" }}
      >
        {t("factoryV2.notRun")}
      </div>

      <FactoryV2
        projects={(projectRows ?? []).map((p) => ({
          id: p.id as string,
          name: p.name as string,
          status: p.status as string,
        }))}
        models={modelOptions}
        defaultModelId={resolved?.model.id ?? null}
        modelHoldReason={resolved?.readiness === "not_ready" ? (resolved.holdReason ?? null) : null}
      />
    </div>
  );
}
