"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import {
  COMPONENTS_BY_ID,
  MODELS_BY_ID,
  PROVIDERS,
  modelsFor,
  type ComponentId,
  type ProviderId,
} from "@/lib/ai/catalogue";

type Result = { ok: boolean; message: string };

/**
 * No clearance check in here — deliberately, and for the same reason as
 * `actions.ts`. These run with the caller's session, so 0006's policies decide
 * the outcome: a manager invoking this updates zero rows. Re-implementing the
 * rule here would create a second copy that drifts from the one that also
 * protects the MCP server and PostgREST.
 *
 * What these DO add is validation against the catalogue and a readable error.
 * RLS refuses by returning no rows, which on its own tells the user nothing.
 */

function validate(componentId: string, modelId: string): Result | null {
  const component = COMPONENTS_BY_ID.get(componentId as ComponentId);
  if (!component) {
    return { ok: false, message: `Unknown component "${componentId}".` };
  }

  const model = MODELS_BY_ID.get(modelId);
  if (!model) {
    return { ok: false, message: `Unknown model "${modelId}".` };
  }

  // Capability is the real constraint: an embedding model must never be
  // selectable for the answer path. The UI filters the options, but the UI is
  // not the boundary — a hand-crafted POST has to be refused here too.
  if (!model.capabilities.includes(component.capability)) {
    return {
      ok: false,
      message: `${model.label} cannot do "${component.capability}", so it cannot run ${component.label}.`,
    };
  }

  return null;
}

export async function setComponentModel(
  componentId: string,
  modelId: string,
): Promise<Result> {
  const invalid = validate(componentId, modelId);
  if (invalid) return invalid;

  const supabase = await createClient();

  const { data: whoami } = await supabase.rpc("karant_whoami");
  const orgId = whoami?.[0]?.org_id;
  if (!orgId) return { ok: false, message: "Could not find your organisation." };

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data, error } = await supabase
    .from("ai_settings")
    .upsert(
      {
        org_id: orgId,
        component_id: componentId,
        model_id: modelId,
        updated_by: user?.id ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "org_id,component_id" },
    )
    .select("component_id");

  if (error) {
    return { ok: false, message: `Save failed: ${error.message}` };
  }
  if (!data?.length) {
    return {
      ok: false,
      message: "You do not have permission to change this — admin and owner only.",
    };
  }

  revalidatePath("/admin");
  return { ok: true, message: "Saved." };
}

/**
 * Clearing is not the same as saving the default. An absent row follows the
 * catalogue default forever; a stored default freezes today's choice and stops
 * tracking it. Both are legitimate, so both are offered — but they are
 * different facts and the UI must not conflate them.
 */
export async function clearComponentModel(componentId: string): Promise<Result> {
  if (!COMPONENTS_BY_ID.has(componentId as ComponentId)) {
    return { ok: false, message: `Unknown component "${componentId}".` };
  }

  const supabase = await createClient();
  const { data: whoami } = await supabase.rpc("karant_whoami");
  const orgId = whoami?.[0]?.org_id;
  if (!orgId) return { ok: false, message: "Could not find your organisation." };

  const { error } = await supabase
    .from("ai_settings")
    .delete()
    .eq("org_id", orgId)
    .eq("component_id", componentId);

  if (error) return { ok: false, message: `Reset failed: ${error.message}` };

  revalidatePath("/admin");
  return { ok: true, message: "Reverted to the system default." };
}

/**
 * Which providers actually have credentials on this deployment.
 *
 * Presence only — never the value, never a prefix, never a length. An admin
 * needs to know *why* a component cannot run; they do not need the key, and a
 * key fragment in a server-rendered payload is a key fragment in a browser
 * cache.
 */
export async function providerEnvStatus(): Promise<Record<ProviderId, boolean>> {
  const out = {} as Record<ProviderId, boolean>;
  for (const provider of Object.values(PROVIDERS)) {
    out[provider.id] = provider.requiredEnv.every((name) => {
      const v = process.env[name];
      return typeof v === "string" && v.trim().length > 0;
    });
  }
  return out;
}

/** Options for one component, resolved from the catalogue on the server. */
export async function optionsForComponent(componentId: string) {
  return modelsFor(componentId as ComponentId).map((m) => ({
    id: m.id,
    label: m.label,
    provider: m.provider,
    note: m.note,
    readiness: m.readiness,
  }));
}
