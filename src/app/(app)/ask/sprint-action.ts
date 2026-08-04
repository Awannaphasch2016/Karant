"use server";

import { createHash } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { callModel } from "@/lib/ai/client";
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

export async function buildSprintPlan(projectIds: string[]): Promise<SprintPlanResult> {
  if (!projectIds.length) return { ok: false, message: "Choose at least one project." };

  const supabase = await createClient();
  const { data: settings } = await supabase
    .from("ai_settings").select("component_id, model_id").in("component_id", ["answer"]);
  const picked = resolveModel("answer", settings?.[0]?.model_id ?? null);
  if (!picked) return { ok: false, message: "No model is configured for the answer step." };
  if (picked.readiness === "not_ready") {
    return { ok: false, message: `${picked.model.label} is on hold. ${picked.holdReason ?? ""}` };
  }

  const { data: projects } = await supabase
    .from("projects").select("id, name").in("id", projectIds);

  const sweep = await sweepEvidence({ supabase, projectIds });
  if (sweep.searchError) {
    return { ok: false, message: `Retrieval failed, so no plan was built: ${sweep.searchError}` };
  }
  if (!sweep.chunks.length) {
    return { ok: false, message: "Nothing was retrieved from these projects, so there is nothing to plan from." };
  }

  /* ---------------------------------------------------- call one: requirements */
  const extraction = await callModel({
    modelId: picked.model.id,
    system: REQUIREMENTS_SYSTEM,
    maxTokens: MAX_TOKENS,
    messages: [{ role: "user", content: `SOURCE PASSAGES\n\n${sourceBlock(sweep.sent)}` }] as never,
  });
  if (!extraction.ok) {
    return { ok: false, message: `The requirements could not be read: ${extraction.error}` };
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
        ? `Reading the requirements was cut off at ${extraction.outputTokens} tokens. Narrow the scope to fewer projects and try again.`
        : "The model did not return usable JSON when reading the requirements.",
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
        `No requirement could be traced to a quoted clause in these documents` +
        (dropped ? `, and ${dropped} proposed quote(s) were not found in any passage` : "") +
        `. A sprint plan built on nothing would be a schedule for work nobody asked for.`,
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

  const sequence = await callModel({
    modelId: picked.model.id,
    system: SEQUENCE_SYSTEM,
    maxTokens: MAX_TOKENS,
    messages: [{ role: "user", content: `REQUIREMENTS\n\n${refList}${decisionList}` }] as never,
  });
  if (!sequence.ok) return { ok: false, message: `The sprint plan could not be generated: ${sequence.error}` };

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
        ? `The sprint plan was longer than one reply: cut off at ${sequence.outputTokens} tokens. Narrow the scope and try again.`
        : "The model did not return usable JSON for the sprints.",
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
