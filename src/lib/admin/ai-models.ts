import type { Ctx } from "@/lib/api/ctx";
import {
  COMPONENTS_BY_ID,
  MODELS_BY_ID,
  PROVIDERS,
  modelsFor,
  modelAccepted,
  acceptedCapabilities,
  type ComponentId,
  type ProviderId,
} from "@/lib/ai/catalogue";
import { PROVIDER_NOTICE_VERSION, noticeFor } from "@/lib/ai/provider-notice";
import type { Translate } from "@/lib/i18n/dictionary";

/**
 * Per-org model choice for each AI component. Lifted from
 * `app/(app)/admin/ai-actions.ts` under docs/adr/0006-one-door.md; the thin
 * actions there and `app/api/v1/admin/ai/` both call these with a `Ctx`.
 *
 * No clearance check in here — deliberately, and for the same reason as
 * `members.ts`. These run with the caller's session, so 0006's policies decide
 * the outcome: a manager invoking this updates zero rows. Re-implementing the
 * rule here would create a second copy that drifts from the one that also
 * protects the MCP server and PostgREST.
 *
 * What these DO add is validation against the catalogue and a readable error.
 * RLS refuses by returning no rows, which on its own tells the user nothing.
 */

export type Result = { ok: boolean; message: string };

function validate(t: Translate, componentId: string, modelId: string): Result | null {
  const component = COMPONENTS_BY_ID.get(componentId as ComponentId);
  if (!component) {
    return { ok: false, message: t("act.ai.unknownComponent", { id: componentId }) };
  }

  const model = MODELS_BY_ID.get(modelId);
  if (!model) {
    return { ok: false, message: t("act.ai.unknownModel", { id: modelId }) };
  }

  /*
    Capability is the real constraint: an embedding model must never be
    selectable for the answer path. The UI filters the options, but the UI is not
    the boundary — a hand-crafted POST has to be refused here too.

    `modelAccepted` rather than a second copy of the rule. This read
    `model.capabilities.includes(component.capability)`, which was the same test
    until step 7 gained `accepts: ["ocr", "vision"]`. After that the picker
    offered every vision model for OCR Reader and this refused all of them —
    "Claude Haiku 4.5 cannot do ocr" — for a step whose default IS a vision
    model. The screen argued with itself and nothing could be saved.
  */
  if (!modelAccepted(component, model)) {
    const accepted = acceptedCapabilities(component).join(" or ");
    return {
      ok: false,
      message: t("act.ai.cannotDo", {
        model: model.label,
        capability: accepted,
        component: component.label,
      }),
    };
  }

  /*
    A HELD MODEL CANNOT BE SAVED.

    Capability was the only constraint here, so a model marked
    `readiness: "not_ready"` could be selected and stored, and only the RUNNER
    would refuse it — after the fact, per document, with "step 7 is set to X,
    which is on hold — skipped". The setting looked applied and quietly did
    nothing.

    Found 2026-08-03 while trying to switch OCR to `openrouter-qwen3-vl-32b`,
    which the catalogue had ALREADY disqualified on measurement: it collapsed on
    two of seven pages, producing fluent text that is a different document, and
    "the failure is silent and nothing downstream can tell it apart from a good
    page". A picker that offers a model with that written against it is a trap.

    Reported with the model's OWN reason, following `resolveModel`: a
    component/model pairing hold is more specific than the model's own, so it
    wins where both exist.
  */
  const pairHold = component.heldModels?.[model.id];
  if (model.readiness === "not_ready" || pairHold) {
    const why = (pairHold ?? model.holdReason ?? "").trim();
    return {
      ok: false,
      message: t("act.ai.onHold", { model: model.label }) + (why ? ` ${why.slice(0, 240)}` : ""),
    };
  }

  return null;
}

export async function setComponentModel(
  ctx: Ctx,
  componentId: string,
  modelId: string,
  /**
   * The notice version the administrator was shown, when the chosen provider
   * adds a sub-processor.
   *
   * Optional in the signature and MANDATORY in the database — and, until
   * 2026-09-14, only half true. 0023's `set_ai_model_acknowledged()` refused
   * the write when the provider needed one and this was absent, but it refused
   * only writes that went THROUGH it: `authenticated` holds INSERT and UPDATE
   * on `ai_settings`, so a hand-written upsert skipped the notice, and a write
   * from outside the app on 2026-09-02 never passed the function at all.
   *
   * 0080 put the rule on the table, as a trigger that fires for every role. The
   * sentence above is true now. The reasoning it gave is the reason it was not:
   * a check that lives only in one door is bypassed by the next door.
   */
  acknowledgedNoticeVersion?: string,
): Promise<Result> {
  const { t, supabase } = ctx;
  const invalid = validate(t, componentId, modelId);
  if (invalid) return invalid;

  const model = MODELS_BY_ID.get(modelId)!;
  const provider = PROVIDERS[model.provider];

  /*
    Refused here as well as in the database, so the administrator gets a
    sentence instead of a constraint violation. The database remains the
    boundary; this is courtesy.
  */
  if (provider.needsAcknowledgement && !acknowledgedNoticeVersion) {
    return {
      ok: false,
      message: t("act.ai.needsAck", { provider: provider.label }),
    };
  }

  /*
    A provider with no key configured is refused BEFORE the setting is written.

    Saving it anyway would leave every ingest failing at the vendor call with a
    message about a missing environment variable, long after the person who
    changed the setting has gone — and the document would look broken rather
    than the configuration.
  */
  if (provider.needsAcknowledgement) {
    const notice = noticeFor(model.provider);
    if (!notice) {
      return { ok: false, message: t("act.ai.noNotice", { provider: provider.label }) };
    }
    if (acknowledgedNoticeVersion !== PROVIDER_NOTICE_VERSION) {
      return {
        ok: false,
        message: t("act.ai.noticeChanged"),
      };
    }
  }

  /*
    `whoami?.[0]?.org_id` until 2026-08-06, and this was the worst of the six
    sites that read it. `karant_whoami()` returns one row per membership and had
    no ORDER BY, so an owner of three orgs could change the model here and have
    it land on whichever row Postgres returned first — while 0006's append-only
    audit recorded it faithfully as a deliberate act on that org.

    The cookie (or, for a bearer caller, ctx.getOrgId) decides which org the
    reader is looking at; it decides nothing about whether they may change it.
    `set_ai_model_acknowledged` enforces that itself, and refuses below if they
    may not.
  */
  const orgId = await ctx.getOrgId();
  if (!orgId) return { ok: false, message: t("act.ai.noOrg") };

  /*
    ONE WRITE PATH, THROUGH THE FUNCTION THAT CANNOT SEPARATE THE
    ACKNOWLEDGEMENT FROM THE SETTING.

    The previous direct `upsert` on ai_settings is gone rather than kept as a
    fast path for providers that need no acknowledgement. Two write paths means
    the safe one is the one nobody uses by accident.
  */
  const { error } = await supabase.rpc("set_ai_model_acknowledged", {
    p_org_id: orgId,
    p_component_id: componentId,
    p_model_id: modelId,
    p_provider: model.provider,
    p_notice_version: acknowledgedNoticeVersion ?? undefined,
  });

  if (error) {
    // RLS refuses by writing nothing; 0023 refuses loudly. Both surface here.
    if (/permission denied|row-level security/i.test(error.message)) {
      return { ok: false, message: t("act.ai.noPermission") };
    }
    return { ok: false, message: t("act.ai.saveFailed", { error: error.message }) };
  }

  ctx.revalidate("/admin");
  return { ok: true, message: t("act.ai.saved") };
}

export async function clearComponentModel(ctx: Ctx, componentId: string): Promise<Result> {
  const { t, supabase } = ctx;
  if (!COMPONENTS_BY_ID.has(componentId as ComponentId)) {
    return { ok: false, message: t("act.ai.unknownComponent", { id: componentId }) };
  }

  /* Same reason as setComponentModel above — a delete aimed by row zero would
     clear a setting on an org the reader was not looking at. */
  const orgId = await ctx.getOrgId();
  if (!orgId) return { ok: false, message: t("act.ai.noOrg") };

  const { error } = await supabase
    .from("ai_settings")
    .delete()
    .eq("org_id", orgId)
    .eq("component_id", componentId);

  if (error) return { ok: false, message: t("act.ai.resetFailed", { error: error.message }) };

  ctx.revalidate("/admin");
  return { ok: true, message: t("act.ai.reverted") };
}

/**
 * Which providers actually have credentials on this deployment.
 *
 * Presence only — never the value, never a prefix, never a length. An admin
 * needs to know *why* a component cannot run; they do not need the key, and a
 * key fragment in a server-rendered payload is a key fragment in a browser
 * cache.
 */
export function providerEnvStatus(): Record<ProviderId, boolean> {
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
export function optionsForComponent(componentId: string) {
  return modelsFor(componentId as ComponentId).map((m) => ({
    id: m.id,
    label: m.label,
    provider: m.provider,
    note: m.note,
    readiness: m.readiness,
  }));
}
