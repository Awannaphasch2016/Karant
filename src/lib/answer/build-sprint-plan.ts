import { createHash } from "node:crypto";
import { callModel } from "@/lib/ai/client";
import { authorizeGeneration } from "../usage/authorize.ts";
import { recordUsage } from "../usage/ledger.ts";
import { resolveModel } from "@/lib/ai/catalogue";
import {
  sweepEvidence,
  sourceBlock,
  validateRequirements,
  flattenQuote,
  extractJsonObject,
  REQUIREMENTS_SYSTEM,
  type RequirementsShape,
} from "@/lib/answer/plan-core";
import { renderSprintPlanHtml, sprintPlanPayload, type Sprint, type SprintCriterion } from "@/lib/answer/sprint-plan";
import { loadMermaid } from "@/lib/answer/mermaid-asset";
import type { Ctx } from "@/lib/api/ctx";

/**
 * Build the "how this gets built, sprint by sprint" document.
 *
 * ---------------------------------------------------------------------------
 * TWO CALLS, AND THE SECOND ONE CANNOT SEE THE CORPUS
 * ---------------------------------------------------------------------------
 *
 * Call one extracts requirements from the passages and validates every quote —
 * the same extraction the build plan uses, so the two documents cannot disagree
 * about what the client asked for.
 *
 * Call two receives ONLY the surviving refs and titles. It has no passages, so
 * it cannot quote, so it cannot invent an obligation: the worst it can do is
 * sequence real requirements badly, which a person can see. It is also a small
 * prompt, so it does not compete with the corpus for the token ceiling.
 *
 * A criterion may still claim a quote, and those are re-validated against the
 * passages from call one. One that cannot be found loses its quote and is
 * rendered `proposed` — and counted, because a model attaching a source that
 * does not exist is exactly what these documents are built to catch.
 *
 * ONE DOOR (docs/adr/0006-one-door.md): called by `sprint-action.ts` for the
 * browser and by POST /api/v1/ask/sprint-plan for a bearer caller.
 */

const SEQUENCE_SYSTEM = [
  "You are sequencing an already-agreed list of requirements into delivery sprints.",
  "",
  "Return ONLY a JSON object with these keys:",
  '  brief: string',
  '  sprints: [{ "name": string, "estimateDays": number, "ships": string, "why": string,',
  '              "do": [string], "doneWhen": [{ "text": string, "quote"?: string }],',
  '              "cutFirst"?: string, "stopIf"?: string, "covers": [ref strings] }]',
  '  standingRules: [string]',
  '  decisionBlocks: [{ "decision": number, "sprint": number }]',
  "",
  "RULES:",
  "1. `covers` may contain ONLY refs from the REQUIREMENTS list given below, copied",
  "   exactly. Any other value is discarded. Between them, the sprints must cover",
  "   EVERY ref — an uncovered requirement is rendered in red as a defect in this plan.",
  "2. Do NOT invent requirements. You are given no source passages precisely so that",
  "   you cannot. If something necessary is missing, put it in `doneWhen` as an",
  "   unquoted criterion, which is rendered as a proposal.",
  "3. `quote` on a criterion is optional and rarely correct. Include one only if you",
  "   are repeating a requirement's quote verbatim from the list below. An unverifiable",
  "   quote is stripped and counted against this document.",
  "4. `estimateDays` is a whole number of working days. Be realistic and consistent —",
  "   the numbers are used to draw a chart, and their only honest use is relative size.",
  "5. `ships` is one line naming what exists at the end that did not exist at the start.",
  "   Not a restatement of the sprint name.",
  "6. `doneWhen` is observable: something a person can check. Never 'X is implemented'.",
  "7. `cutFirst` names the stretch item to drop if the sprint runs late. Never an",
  "   acceptance criterion — the bar does not drop, the sprint gets longer.",
  "8. `stopIf` is rare: a result that should stop the project rather than continue it.",
  "   Most sprints have none. Omit rather than invent one.",
  "9. Order sprints so each is finishable and checkable before the next depends on it.",
  "   Aim for four to seven sprints.",
  "10. `standingRules` are three to six rules that apply to every sprint.",
  "11. `decisionBlocks` links the OPEN DECISIONS listed below to the sprints that",
  "    cannot start until each is answered. `decision` is the 0-based index in that",
  "    list; `sprint` is the 0-based index in the `sprints` array you are returning.",
  "    Give each decision the EARLIEST sprint that genuinely depends on it, and omit",
  "    it entirely if no sprint does. Do not link every decision to sprint 0 —",
  "    marking everything blocked is the same as marking nothing.",
].join("\n");

type SequenceShape = {
  brief?: string;
  sprints?: {
    name?: string;
    estimateDays?: number;
    ships?: string;
    why?: string;
    do?: string[];
    doneWhen?: { text?: string; quote?: string }[];
    cutFirst?: string;
    stopIf?: string;
    covers?: string[];
  }[];
  standingRules?: string[];
  decisionBlocks?: { decision?: number; sprint?: number }[];
};

export type SprintPlanResult =
  | {
      ok: true;
      html: string;
      sprints: number;
      requirements: number;
      criteria: number;
      tracedCriteria: number;
      uncovered: number;
      /** Sprints with at least one unanswered decision standing in front of them. */
      blockedSprints: number;
      openDecisions: number;
      dropped: number;
      evidence: number;
      retrieved: number;
      usd: number | null;
      denseProbes: number;
      probes: number;
    }
  | { ok: false; message: string };

const MAX_TOKENS = 8000;

export async function buildSprintPlan(ctx: Ctx, projectIds: string[]): Promise<SprintPlanResult> {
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
    return { ok: false, message: t("act.plan.retrievalFailed", { error: sweep.searchError }) };
  }
  if (!sweep.chunks.length) {
    return { ok: false, message: t("act.plan.nothingRetrieved") };
  }

  /*
    ---------------------------------------------------------------------------
    THE GATE, BEFORE THE VENDOR — AND ONCE PER CALL. 0074, closing #93.
    ---------------------------------------------------------------------------

    This operation makes TWO billed calls and used to gate and meter NEITHER.
    Each gets its own authorisation rather than sharing one, because #93's
    third finding was exactly a verdict consulted once and spent three times:
    the estimate for the first call says nothing about the second.
  */
  const orgId = await ctx.getOrgId();
  if (!orgId) return { ok: false, message: t("act.plan.noProject") };
  /* One cap for a multi-project sweep is not a thing that exists: bill the
     org-wide line unless exactly one project is in scope. */
  const capProjectId = projectIds.length === 1 ? projectIds[0] : null;

  /* ---------------------------------------------------- call one: requirements */
  const reqContent = `SOURCE PASSAGES\n\n${sourceBlock(sweep.sent)}`;
  const reqAuth = await authorizeGeneration({
    client: supabase, orgId, projectId: capProjectId,
    promptChars: REQUIREMENTS_SYSTEM.length + reqContent.length,
    maxTokens: MAX_TOKENS, pricing: picked.model.pricing,
    step: "sprintplan.requirements",
  });
  if (!reqAuth.ok) return { ok: false, message: reqAuth.message };

  const extraction = await callModel({
    modelId: picked.model.id,
    system: REQUIREMENTS_SYSTEM,
    maxTokens: MAX_TOKENS,
    messages: [{ role: "user", content: reqContent }] as never,
    authorizationId: reqAuth.authorizationId,
  });
  if (!extraction.ok) {
    return { ok: false, message: t("act.plan.reqFailed", { error: extraction.error }) };
  }
  const reqMetered = await recordUsage({
    client: supabase, orgId, kind: "generation",
    vendor: extraction.provider, model: extraction.model,
    units: extraction.inputTokens + extraction.outputTokens,
    usd: extraction.vendorCostUsd ?? 0,
    idempotencyKey: reqAuth.idempotencyKey,
    authorizationId: reqAuth.authorizationId,
    projectId: capProjectId,
  });
  if (!reqMetered.ok) {
    console.error("[karant] sprint-plan ledger write failed — spend is UNDER-recorded: " + reqMetered.message);
  }

  let extracted: RequirementsShape;
  try {
    const body = extractJsonObject(extraction.text);
    if (!body) throw new Error("no object");
    extracted = JSON.parse(body) as RequirementsShape;
  } catch {
    const truncated = extraction.outputTokens >= MAX_TOKENS - 32;
    return {
      ok: false,
      message: truncated
        ? t("act.plan.reqTruncated", { tokens: extraction.outputTokens })
        : t("act.plan.reqBadJson"),
    };
  }

  const { requirements, dropped } = validateRequirements({
    proposed: extracted.requirements ?? [],
    sent: sweep.sent,
  });

  if (!requirements.length) {
    /*
      Refused rather than rendered. A sprint plan over zero requirements is a
      schedule for work nobody asked for — the most confident-looking wrong
      document this product could produce.
    */
    return {
      ok: false,
      message:
        t("act.plan.noTraced") +
        (dropped ? t("act.plan.noTracedDropped", { dropped }) : "") +
        t("act.plan.noTracedRest"),
    };
  }

  /* -------------------------------------------------------- call two: sequence */
  /*
    Refs and titles only. No passages, so no quotation is possible, so no
    requirement can be introduced here that a document does not state.
  */
  const refList = requirements
    .map((r) => `${r.ref} [${r.area}] ${r.title}\n     quote: ${r.quote}`)
    .join("\n");

  /*
    The open decisions travel with the refs so one call can do the sequencing AND
    say which sprint each decision stops. Splitting it would mean a third call
    that has to be shown the sprints it is reasoning about anyway.
  */
  const openDecisions = (extracted.openDecisions ?? []).slice(0, 25);
  const decisionList = openDecisions.length
    ? `\n\nOPEN DECISIONS (0-based)\n\n` +
      openDecisions.map((d, i) => `${i}. ${d.question} — ${d.whyItMatters}`).join("\n")
    : "";

  const seqContent = `REQUIREMENTS\n\n${refList}${decisionList}`;
  const seqAuth = await authorizeGeneration({
    client: supabase, orgId, projectId: capProjectId,
    promptChars: SEQUENCE_SYSTEM.length + seqContent.length,
    maxTokens: MAX_TOKENS, pricing: picked.model.pricing,
    step: "sprintplan.sequence",
  });
  if (!seqAuth.ok) return { ok: false, message: seqAuth.message };

  const sequence = await callModel({
    modelId: picked.model.id,
    system: SEQUENCE_SYSTEM,
    maxTokens: MAX_TOKENS,
    messages: [{ role: "user", content: seqContent }] as never,
    authorizationId: seqAuth.authorizationId,
  });
  if (!sequence.ok)
    return { ok: false, message: t("act.plan.sprintFailed", { error: sequence.error }) };
  const seqMetered = await recordUsage({
    client: supabase, orgId, kind: "generation",
    vendor: sequence.provider, model: sequence.model,
    units: sequence.inputTokens + sequence.outputTokens,
    usd: sequence.vendorCostUsd ?? 0,
    idempotencyKey: seqAuth.idempotencyKey,
    authorizationId: seqAuth.authorizationId,
    projectId: capProjectId,
  });
  if (!seqMetered.ok) {
    console.error("[karant] sprint-plan ledger write failed — spend is UNDER-recorded: " + seqMetered.message);
  }

  let parsed: SequenceShape;
  try {
    const body = extractJsonObject(sequence.text);
    if (!body) throw new Error("no object");
    parsed = JSON.parse(body) as SequenceShape;
  } catch {
    const truncated = sequence.outputTokens >= MAX_TOKENS - 32;
    return {
      ok: false,
      message: truncated
        ? t("act.plan.sprintTruncated", { tokens: sequence.outputTokens })
        : t("act.plan.sprintBadJson"),
    };
  }

  /* ------------------------------------------------------------- validation --- */
  const validRefs = new Set(requirements.map((r) => r.ref));
  const flatChunks = sweep.sent.map((c) => flattenQuote(c.text));
  let criterionQuotesDropped = 0;

  const sprints: Sprint[] = (parsed.sprints ?? []).slice(0, 12).map((s, i) => {
    const doneWhen: SprintCriterion[] = (s.doneWhen ?? []).slice(0, 12).map((c) => {
      const text = (c.text ?? "").slice(0, 400);
      const quote = (c.quote ?? "").trim();
      if (!quote) return { text };
      /*
        Re-validated against the SAME passages call one saw. A criterion that
        attaches a quote nobody wrote is the failure this document exists to
        catch, so the quote is stripped, the criterion survives as a proposal,
        and the attempt is counted where a reader can see it.
      */
      const at = flatChunks.findIndex((t) => t.includes(flattenQuote(quote)));
      if (at < 0) {
        criterionQuotesDropped++;
        return { text };
      }
      const chunk = sweep.sent[at];
      return { text, quote, filename: chunk.filename, page: chunk.page_index ?? null };
    });

    return {
      id: `S${i + 1}`,
      name: (s.name ?? "Sprint").slice(0, 80),
      /* Clamped: a model occasionally returns 0 or a quarter, and the gantt needs whole days. */
      estimateDays: Math.max(1, Math.min(60, Math.round(Number(s.estimateDays) || 5))),
      ships: (s.ships ?? "").slice(0, 300),
      why: (s.why ?? "").slice(0, 500),
      do: (s.do ?? []).slice(0, 12).map((d) => String(d).slice(0, 300)),
      doneWhen,
      /* Only refs that survived extraction — a sprint cannot cover a dropped requirement. */
      covers: [...new Set((s.covers ?? []).filter((r) => validRefs.has(r)))],
      ...(s.cutFirst ? { cutFirst: s.cutFirst.slice(0, 300) } : {}),
      ...(s.stopIf ? { stopIf: s.stopIf.slice(0, 300) } : {}),
    };
  });

  const covered = new Set(sprints.flatMap((s) => s.covers));
  const uncovered = requirements.filter((r) => !covered.has(r.ref)).length;
  const allCriteria = sprints.flatMap((s) => s.doneWhen);

  /*
    THE LINK IS RESOLVED HERE, AGAINST INDICES THAT EXIST.

    Both sides are 0-based indices the model returned, and either can be out of
    range, a duplicate, or a string. An unresolvable link is dropped rather than
    rendered as a block against a sprint that is not there — a plan that reports
    a phantom blocker teaches people to ignore the real ones. First link wins, so
    a decision is attached to one sprint rather than several.
  */
  const blocksFor = new Map<number, string>();
  for (const b of parsed.decisionBlocks ?? []) {
    const d = Number(b?.decision);
    const s = Number(b?.sprint);
    if (!Number.isInteger(d) || !Number.isInteger(s)) continue;
    if (d < 0 || d >= openDecisions.length) continue;
    if (s < 0 || s >= sprints.length) continue;
    if (blocksFor.has(d)) continue;
    blocksFor.set(d, sprints[s].id);
  }

  const decisions = openDecisions.map((d, i) => ({
    ...d,
    ...(blocksFor.has(i) ? { blocks: blocksFor.get(i)! } : {}),
  }));
  const blockedSprints = new Set([...blocksFor.values()]).size;

  const base = {
    projects: (projects ?? []).map((p) => ({ id: p.id as string, name: p.name as string })),
    sprints,
    requirements,
    openDecisions: decisions,
    standingRules: (parsed.standingRules ?? []).slice(0, 10).map((r) => String(r).slice(0, 300)),
    ...(parsed.brief ? { brief: parsed.brief.slice(0, 700) } : {}),
    droppedQuotes: dropped + criterionQuotesDropped,
    model: picked.model.label,
    modelApiName: picked.model.apiName,
    evidenceCount: sweep.sent.length,
    generatedAt: new Date().toISOString(),
    startDate: new Date().toISOString(),
  };

  const digest = createHash("sha256").update(sprintPlanPayload(base), "utf8").digest("hex").slice(0, 32);

  const usd =
    typeof extraction.vendorCostUsd === "number" || typeof sequence.vendorCostUsd === "number"
      ? (extraction.vendorCostUsd ?? 0) + (sequence.vendorCostUsd ?? 0)
      : null;

  return {
    ok: true,
    html: renderSprintPlanHtml({ ...base, digest, mermaidJs: await loadMermaid() }),
    sprints: sprints.length,
    requirements: requirements.length,
    criteria: allCriteria.length,
    tracedCriteria: allCriteria.filter((c) => c.quote).length,
    uncovered,
    blockedSprints,
    openDecisions: decisions.length,
    dropped: dropped + criterionQuotesDropped,
    evidence: sweep.sent.length,
    retrieved: sweep.chunks.length,
    usd,
    denseProbes: sweep.denseProbes,
    probes: sweep.probes,
  };
}
