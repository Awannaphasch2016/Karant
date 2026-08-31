import { createHash } from "node:crypto";
import { callModel } from "@/lib/ai/client";
import { authorizeGeneration } from "../usage/authorize.ts";
import { recordUsage } from "../usage/ledger.ts";
import { resolveModel } from "@/lib/ai/catalogue";
import {
  sweepEvidence,
  sourceBlock,
  validateRequirements,
  extractJsonObject,
  REQUIREMENTS_SYSTEM,
  type RequirementsShape,
} from "@/lib/answer/plan-core";
import { loadMermaid } from "@/lib/answer/mermaid-asset";
import {
  renderBlueprintHtml,
  blueprintPayload,
  type BlueprintPhase,
} from "@/lib/answer/blueprint";
import type { Ctx } from "@/lib/api/ctx";

/**
 * Build the "what has to be built, 0 to 100" document.
 *
 * ---------------------------------------------------------------------------
 * THE MODEL PROPOSES; THE CORPUS DECIDES
 * ---------------------------------------------------------------------------
 *
 * The model is asked for structure — which requirements exist, how they group,
 * what order to build them in, and what the documents fail to settle. It is NOT
 * trusted for the requirements themselves: every one must carry a quote, and
 * every quote is checked against the passages actually shown to it. One that
 * cannot be found is dropped, not shown.
 *
 * That is the difference between a plan and a plausible plan. A build document
 * containing an obligation nobody wrote down is worse than no document, because
 * someone will build to it and invoice for it.
 *
 * The sweep, the prompt and the validation live in `plan-core.ts` because the
 * sprint plan uses the same three — two documents that disagreed about what the
 * client asked for would discredit both.
 *
 * ONE DOOR (docs/adr/0006-one-door.md): called by `blueprint-action.ts` for
 * the browser and by POST /api/v1/ask/blueprint for a bearer caller.
 */

export type BlueprintResult =
  | {
      ok: true;
      html: string;
      requirements: number;
      dropped: number;
      openDecisions: number;
      usd: number | null;
      /*
        REPORTED BECAUSE AN EMPTY PLAN HAS TWO CAUSES AND THEY NEED OPPOSITE FIXES.

        "0 requirements traced" on its own is unreadable: it is the same sentence
        whether the model proposed nothing at all, or proposed twelve and every
        quote failed validation. The first is a retrieval or model problem; the
        second means the model is inventing clauses, which is the failure this
        whole operation is built to catch. Measured on 2026-08-03: 0 traced, 0
        dropped — and only these two numbers said which.
      */
      evidence: number;
      /** Retrieved before the character budget; `evidence` is what was sent. */
      retrieved: number;
      proposed: number;
      /** How many probes reached the dense leg. English probes, Thai corpus. */
      denseProbes: number;
      probes: number;
      embedError?: string;
    }
  | { ok: false; message: string };

const MAX_TOKENS = 8000;

export async function buildBlueprint(ctx: Ctx, projectIds: string[]): Promise<BlueprintResult> {
  const { t, supabase } = ctx;
  if (!projectIds?.length) return { ok: false, message: t("act.plan.noProject") };

  const { data: settings } = await supabase
    .from("ai_settings").select("component_id, model_id").in("component_id", ["answer"]);
  const picked = resolveModel("answer", settings?.[0]?.model_id ?? null);
  if (!picked) return { ok: false, message: t("act.plan.noModel") };
  if (picked.readiness === "not_ready") {
    return {
      ok: false,
      message: t("act.plan.onHold", { model: picked.model.label, reason: picked.holdReason ?? "" }),
    };
  }

  const { data: projects } = await supabase
    .from("projects").select("id, name").in("id", projectIds);

  const sweep = await sweepEvidence({ supabase, projectIds });
  if (sweep.searchError) {
    /*
      A search that ERRORED is not a project with nothing in it, and saying so
      would blame the corpus for a fault in the code.
    */
    return { ok: false, message: t("act.plan.retrievalFailed", { error: sweep.searchError }) };
  }
  if (!sweep.chunks.length) {
    return { ok: false, message: t("act.plan.nothingRetrieved") };
  }

  /*
    ---------------------------------------------------------------------------
    THE GATE, BEFORE THE VENDOR. 0074, closing #93.
    ---------------------------------------------------------------------------

    This path called a paid model and wrote NO LEDGER ROW at all. Because
    `spend_gate` computes headroom by summing `usage_ledger`, that did not
    merely under-count once — it made every org's `generation` cap read HIGH
    for every other caller, permanently and in the permissive direction.
  */
  const orgId = await ctx.getOrgId();
  if (!orgId) return { ok: false, message: t("act.plan.noProject") };
  const userContent = `SOURCE PASSAGES\n\n${sourceBlock(sweep.sent)}`;
  const auth = await authorizeGeneration({
    client: supabase,
    orgId,
    /* One cap for a multi-project sweep is not a thing that exists: bill the
       org-wide line unless exactly one project is in scope. */
    projectId: projectIds.length === 1 ? projectIds[0] : null,
    promptChars: REQUIREMENTS_SYSTEM.length + userContent.length,
    maxTokens: MAX_TOKENS,
    pricing: picked.model.pricing,
    step: "blueprint.requirements",
  });
  if (!auth.ok) return { ok: false, message: auth.message };

  const result = await callModel({
    modelId: picked.model.id,
    system: REQUIREMENTS_SYSTEM,
    maxTokens: MAX_TOKENS,
    messages: [{ role: "user", content: userContent }] as never,
    authorizationId: auth.authorizationId,
  });
  if (!result.ok) return { ok: false, message: t("act.plan.generateFailed", { error: result.error }) };

  /*
    METERED IMMEDIATELY, and reported rather than fatal. 0020: the alternative
    to recording a spend is a ledger that drifts below the invoice, and
    refusing a document already paid for does not unspend it.
  */
  const metered = await recordUsage({
    client: supabase, orgId, kind: "generation",
    vendor: result.provider, model: result.model,
    units: result.inputTokens + result.outputTokens,
    usd: result.vendorCostUsd ?? 0,
    idempotencyKey: auth.idempotencyKey,
    authorizationId: auth.authorizationId,
    projectId: projectIds.length === 1 ? projectIds[0] : null,
  });
  if (!metered.ok) {
    console.error("[karant] blueprint ledger write failed — spend is UNDER-recorded: " + metered.message);
  }

  let parsed: RequirementsShape;
  try {
    const body = extractJsonObject(result.text);
    if (!body) throw new Error("no object");
    parsed = JSON.parse(body) as RequirementsShape;
  } catch {
    /*
      Truncation and malformed output need different responses — one is "ask for
      less", the other is "the model cannot follow the format" — and they used to
      share a sentence. Output at the ceiling is truncation: the JSON is not bad,
      it is unfinished.
    */
    const truncated = result.outputTokens >= MAX_TOKENS - 32;
    return {
      ok: false,
      message: truncated
        ? t("act.plan.truncated", { tokens: result.outputTokens })
        : t("act.plan.badJson"),
    };
  }

  const { requirements, keptIndex, dropped } = validateRequirements({
    proposed: parsed.requirements ?? [],
    sent: sweep.sent,
  });

  const phases: BlueprintPhase[] = (parsed.phases ?? []).map((p) => ({
    name: (p.name ?? "Phase").slice(0, 80),
    goal: (p.goal ?? "").slice(0, 300),
    /* Only refs that survived validation — a phase cannot cover a dropped requirement. */
    covers: (p.covers ?? []).map((n) => keptIndex.get(n)).filter((x): x is string => Boolean(x)),
    ...(p.exit ? { exit: p.exit.slice(0, 300) } : {}),
  }));

  const base = {
    projects: (projects ?? []).map((p) => ({ id: p.id as string, name: p.name as string })),
    requirements,
    openDecisions: (parsed.openDecisions ?? []).slice(0, 25),
    phases,
    diagrams: (parsed.diagrams ?? [])
      .filter((d) => d.mermaid)
      .map((d) => ({ title: d.title ?? "Flow", basedOn: d.basedOn ?? "—", mermaid: d.mermaid! })),
    ...(parsed.brief ? { brief: parsed.brief.slice(0, 700) } : {}),
    model: picked.model.label,
    modelApiName: picked.model.apiName,
    evidenceCount: sweep.sent.length,
    droppedQuotes: dropped,
    generatedAt: new Date().toISOString(),
  };

  /*
    The digest covers the PLAN, not the renderer shipped alongside it — see
    `blueprintPayload`. Inlining 3.5 MB of mermaid must not change the hash of a
    document whose content is identical.
  */
  const digest = createHash("sha256").update(blueprintPayload(base), "utf8").digest("hex").slice(0, 32);

  return {
    ok: true,
    html: renderBlueprintHtml({ ...base, digest, mermaidJs: await loadMermaid() }),
    requirements: requirements.length,
    dropped,
    openDecisions: base.openDecisions.length,
    usd: result.vendorCostUsd ?? null,
    evidence: sweep.sent.length,
    retrieved: sweep.chunks.length,
    proposed: (parsed.requirements ?? []).length,
    denseProbes: sweep.denseProbes,
    probes: sweep.probes,
    ...(sweep.embedError ? { embedError: sweep.embedError } : {}),
  };
}
