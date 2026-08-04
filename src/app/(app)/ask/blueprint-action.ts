"use server";

import { createHash } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { callModel } from "@/lib/ai/client";
import { retrieve } from "@/lib/answer/retrieve";
import { resolveModel } from "@/lib/ai/catalogue";
import { nfc } from "@/lib/ingest/normalise";
import {
  renderBlueprintHtml,
  blueprintPayload,
  type BlueprintRequirement,
  type OpenDecision,
  type BlueprintPhase,
} from "@/lib/answer/blueprint";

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
 * every quote is checked against the passages actually retrieved. One that
 * cannot be found is dropped, not shown.
 *
 * That is the difference between a plan and a plausible plan. A build document
 * containing an obligation nobody wrote down is worse than no document, because
 * someone will build to it and invoice for it.
 */

const SYSTEM = [
  "You are reading a client's own delivery documents to produce a build plan.",
  "",
  "Return ONLY a JSON object with these keys:",
  '  brief: string',
  '  requirements: [{ "title": string, "quote": string, "area": string }]',
  '  openDecisions: [{ "question": string, "whyItMatters": string, "suggestion"?: string }]',
  '  phases: [{ "name": string, "goal": string, "exit": string, "covers": [requirement index numbers] }]',
  '  diagrams: [{ "title": string, "basedOn": string, "mermaid": string }]',
  "",
  "RULES, and the first is absolute:",
  "1. Every `quote` MUST be copied character for character from the SOURCE PASSAGES",
  "   below. Do not translate it, tidy it, or join two passages. A quote that is not",
  "   present verbatim is discarded along with its requirement.",
  "2. `title` is yours to write, in English, summarising the quote.",
  "3. `area` GROUPS requirements, so reuse a small set of broad headings — aim for",
  "   five to eight across the whole plan, and never one area per requirement. Good:",
  "   Architecture, Security, Data, Interface, Operations, Delivery. Bad: a separate",
  "   area for each of password policy, audit trail and database access, which are",
  "   all Security.",
  "4. openDecisions are things a team must decide that the passages DO NOT state —",
  "   technology, hosting, authentication mechanism, data retention, environments.",
  "   Never put a requirement here, and never present a suggestion as a finding.",
  "5. diagrams: mermaid source for a flow the passages actually describe. `basedOn`",
  "   names the clause. Use `flowchart TD` or `sequenceDiagram`. Keep node labels",
  "   ENGLISH and short, and put no parentheses, quotes or semicolons inside a label —",
  "   they break the parser and the diagram silently fails to draw. If no passage",
  "   describes a flow, return an empty array rather than inventing one.",
  "6. `brief` is two or three sentences orienting a reader who has not seen these",
  "   documents: what is being built and for whom. It is rendered as YOUR summary,",
  "   not as evidence, so do not put an obligation in it.",
  "7. `exit` on a phase is how a team knows that phase is finished — an observable",
  "   condition, not a restatement of the goal.",
  "8. Prefer fewer, well-sourced requirements over many vague ones. Aim to cover every",
  "   distinct area the passages address rather than several quotes from one clause.",
].join("\n");

type ModelShape = {
  brief?: string;
  requirements?: { title?: string; quote?: string; area?: string }[];
  openDecisions?: OpenDecision[];
  phases?: { name?: string; goal?: string; exit?: string; covers?: number[] }[];
  diagrams?: { title?: string; basedOn?: string; mermaid?: string }[];
};

/**
 * The mermaid bundle, read once and kept.
 *
 * The plan is a file someone saves and opens from `file://`, often on a machine
 * that is not this one, so the renderer travels with it — the same decision
 * `tools/build-flow-doc.mjs` made for the hand-written documents, and for the
 * same measured reason: without it the diagrams appeared as text.
 *
 * Read lazily and cached: 3.5 MB has no business being loaded by a request that
 * is not building a plan. A failure is not fatal — the document degrades to
 * labelled source and says on its face that it did.
 */
let mermaidJs: string | null | undefined;
async function loadMermaid(): Promise<string | undefined> {
  if (mermaidJs !== undefined) return mermaidJs ?? undefined;
  try {
    const [{ readFile }, path] = await Promise.all([import("node:fs/promises"), import("node:path")]);
    mermaidJs = await readFile(path.join(process.cwd(), "tools", "mermaid.min.js"), "utf8");
  } catch {
    mermaidJs = null;
  }
  return mermaidJs ?? undefined;
}

const flatten = (s: string) => nfc(s).replace(/\s+/g, " ").trim();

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
        whole action is built to catch. Measured on 2026-08-03: 0 traced, 0
        dropped — and only these two numbers said which.
      */
      evidence: number;
      /** Retrieved before the character budget; `evidence` is what was sent. */
      retrieved: number;
      proposed: number;
      /** How many of the probes reached the dense leg — see the probe loop. */
      denseProbes: number;
      probes: number;
      embedError?: string;
    }
  | { ok: false; message: string };

export async function buildBlueprint(projectIds: string[]): Promise<BlueprintResult> {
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

  /*
    A WIDE SWEEP, not one question. A build plan has to see scope, deliverables,
    features and constraints at once, so several probes are merged and
    de-duplicated rather than one query being asked to cover everything.
  */
  const probes = [
    "scope of work deliverables",
    "system requirements features",
    "security authentication access control",
    "data migration integration reporting",
  ];
  const seen = new Map<string, Awaited<ReturnType<typeof retrieve>>["chunks"][number]>();
  /*
    THE PROBES ARE ENGLISH AND THE CORPUS IS THAI, so the dense leg is not an
    optimisation here — it is the only bridge between them. `search_chunks`
    accepts a null embedding and runs lexical-only, which is right for a Thai
    question and near-useless for an English one: an English probe shares no
    lexeme with a Thai clause, so a failed embedding does not degrade this plan,
    it empties it.

    retrieve() already reports that; this used to discard it and hand the model
    whatever survived. Recorded per probe and carried into the result, because a
    plan built on half a retrieval must say so on its face.
  */
  let denseProbes = 0;
  let embedError: string | undefined;
  let searchError: string | undefined;
  for (const p of probes) {
    const ev = await retrieve({ supabase, projectIds, question: p, limit: 12, perDocCap: 3 });
    if (ev.dense) denseProbes++;
    if (ev.embedError && !embedError) embedError = ev.embedError;
    if (ev.searchError && !searchError) searchError = ev.searchError;
    for (const c of ev.chunks) seen.set(c.id, c);
  }
  const chunks = [...seen.values()];
  if (searchError) {
    /*
      A search that ERRORED is not a project with nothing in it, and saying so
      would blame the corpus for a fault in the code. Reported as a failure, with
      the reason, rather than as an empty plan.
    */
    return { ok: false, message: `Retrieval failed, so no plan was built: ${searchError}` };
  }
  if (!chunks.length) {
    return { ok: false, message: "Nothing was retrieved from these projects, so there is nothing to plan from." };
  }

  /*
    BOUNDED, AND THE BOUND IS REPORTED.

    Retrieval fixed itself into a new problem: with all four probes landing, the
    prompt carries tens of thousands of characters of Thai and the reply ran past
    its token ceiling mid-object, which surfaced as "the model did not return
    usable JSON" — a message that blames the model for a limit we set.

    So the input is capped by characters, and `sent` is carried into the result.
    CLAUDE.md: a workflow that silently drops coverage reads as having covered
    everything.
  */
  const CHAR_BUDGET = 60_000;
  const sent: typeof chunks = [];
  let used = 0;
  for (const c of chunks) {
    const size = (c.text ?? "").length;
    if (used + size > CHAR_BUDGET && sent.length) break;
    sent.push(c);
    used += size;
  }

  const sources = sent
    .map((c, i) => `[${i}] ${c.filename}${c.page_index === null ? "" : ` p${(c.page_index ?? 0) + 1}`}\n${c.text}`)
    .join("\n\n");

  const MAX_TOKENS = 8000;
  const result = await callModel({
    modelId: picked.model.id,
    system: SYSTEM,
    maxTokens: MAX_TOKENS,
    messages: [{ role: "user", content: `SOURCE PASSAGES\n\n${sources}` }] as never,
  });
  if (!result.ok) return { ok: false, message: `The plan could not be generated: ${result.error}` };

  let parsed: ModelShape;
  try {
    const m = result.text.match(/\{[\s\S]*\}/);
    parsed = JSON.parse(m ? m[0] : result.text) as ModelShape;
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
        ? `The plan was longer than one reply: the model was cut off at ${result.outputTokens} tokens. ` +
          `Narrow the scope to fewer projects and try again.`
        : "The model did not return usable JSON.",
    };
  }

  /*
    VALIDATION. Each requirement must quote a passage that was actually
    retrieved. Matched by containment on flattened text, the same rule the
    citation fallback uses, so a difference in whitespace does not silently
    discard a good quote — and a quote that is simply not there is dropped.
  */
  /* Validated against what was SENT, not what was retrieved — a quote can only
     be honest about a passage the model was actually shown. */
  const flatChunks = sent.map((c) => flatten(c.text));
  const requirements: BlueprintRequirement[] = [];
  const keptIndex = new Map<number, string>();
  let dropped = 0;

  (parsed.requirements ?? []).forEach((r, i) => {
    const quote = (r.quote ?? "").trim();
    if (!quote) { dropped++; return; }
    const key = flatten(quote);
    const at = flatChunks.findIndex((t) => t.includes(key));
    if (at < 0) { dropped++; return; }
    const c = sent[at];
    const ref = `R-${String(requirements.length + 1).padStart(2, "0")}`;
    keptIndex.set(i, ref);
    requirements.push({
      ref,
      title: (r.title ?? "Requirement").slice(0, 160),
      quote,
      area: (r.area ?? "General").slice(0, 60),
      filename: c.filename,
      documentId: c.document_id,
      chunkId: String(c.id),
      page: c.page_index ?? null,
      citable: c.citable !== false,
    });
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
    evidenceCount: sent.length,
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
    evidence: sent.length,
    retrieved: chunks.length,
    proposed: (parsed.requirements ?? []).length,
    denseProbes,
    probes: probes.length,
    ...(embedError ? { embedError } : {}),
  };
}
