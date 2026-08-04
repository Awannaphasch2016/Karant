import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { retrieve } from "./retrieve";
import { nfc } from "../ingest/normalise";
import type { BlueprintRequirement } from "./blueprint";

/**
 * The evidence sweep and the requirement extraction, shared by every planning
 * document.
 *
 * ---------------------------------------------------------------------------
 * WHY THE SPRINT PLAN DOES NOT RE-DERIVE REQUIREMENTS
 * ---------------------------------------------------------------------------
 *
 * A build plan and a sprint plan asked the same corpus the same questions would
 * produce two slightly different sets of requirements, and a client holding both
 * would be right to trust neither. Worse, the sprint plan would have its own
 * chance to invent an obligation.
 *
 * So there is one extraction. The sprint plan takes its VALIDATED output — refs,
 * titles, areas — and sequences it. The second model call never sees the corpus
 * and never emits a quote, so it cannot introduce a requirement that no document
 * states: the worst it can do is order the real ones badly, which a person can
 * see and fix.
 */

/* ---------------------------------------------------------- the extraction */

/*
  Lives here rather than beside either action because BOTH documents use it, and
  because a `"use server"` module may export nothing but async functions — a
  prompt string exported from one would fail the build.
*/
export const REQUIREMENTS_SYSTEM = [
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

export type RequirementsShape = {
  brief?: string;
  requirements?: { title?: string; quote?: string; area?: string }[];
  openDecisions?: { question: string; whyItMatters: string; suggestion?: string }[];
  phases?: { name?: string; goal?: string; exit?: string; covers?: number[] }[];
  diagrams?: { title?: string; basedOn?: string; mermaid?: string }[];
};

/* ------------------------------------------------------------------- sweep */

/*
  A WIDE SWEEP, not one question. A plan has to see scope, deliverables,
  features and constraints at once, so several probes are merged and
  de-duplicated rather than one query being asked to cover everything.
*/
export const PROBES = [
  "scope of work deliverables",
  "system requirements features",
  "security authentication access control",
  "data migration integration reporting",
] as const;

/*
  Bounded by characters, and the bound is reported.

  With all four probes landing, the prompt carries tens of thousands of
  characters of Thai and a reply can run past its token ceiling mid-object. The
  cap is here rather than in a caller so both documents read the same amount.
  CLAUDE.md: a workflow that silently drops coverage reads as having covered
  everything.
*/
const CHAR_BUDGET = 60_000;

export type Sweep = {
  /** Everything retrieval returned, de-duplicated across probes. */
  chunks: Awaited<ReturnType<typeof retrieve>>["chunks"];
  /** The prefix of `chunks` that fits the character budget — what a model sees. */
  sent: Awaited<ReturnType<typeof retrieve>>["chunks"];
  denseProbes: number;
  probes: number;
  embedError?: string;
  searchError?: string;
};

export async function sweepEvidence(args: {
  supabase: SupabaseClient;
  projectIds: string[];
}): Promise<Sweep> {
  const seen = new Map<string, Awaited<ReturnType<typeof retrieve>>["chunks"][number]>();

  /*
    THE PROBES ARE ENGLISH AND THE CORPUS IS THAI, so the dense leg is not an
    optimisation here — it is the only bridge between them. `search_chunks`
    accepts a null embedding and runs lexical-only, which is right for a Thai
    question and near-useless for an English one: an English probe shares no
    lexeme with a Thai clause, so a failed embedding does not degrade a plan, it
    empties it. Recorded per probe and carried into the result.
  */
  let denseProbes = 0;
  let embedError: string | undefined;
  let searchError: string | undefined;

  for (const p of PROBES) {
    const ev = await retrieve({
      supabase: args.supabase,
      projectIds: args.projectIds,
      question: p,
      limit: 12,
      perDocCap: 3,
    });
    if (ev.dense) denseProbes++;
    if (ev.embedError && !embedError) embedError = ev.embedError;
    if (ev.searchError && !searchError) searchError = ev.searchError;
    for (const c of ev.chunks) seen.set(c.id, c);
  }

  const chunks = [...seen.values()];
  const sent: typeof chunks = [];
  let used = 0;
  for (const c of chunks) {
    const size = (c.text ?? "").length;
    if (used + size > CHAR_BUDGET && sent.length) break;
    sent.push(c);
    used += size;
  }

  return {
    chunks,
    sent,
    denseProbes,
    probes: PROBES.length,
    ...(embedError ? { embedError } : {}),
    ...(searchError ? { searchError } : {}),
  };
}

/** The passages, numbered, as a model reads them. */
export function sourceBlock(sent: Sweep["sent"]): string {
  return sent
    .map(
      (c, i) =>
        `[${i}] ${c.filename}${c.page_index === null ? "" : ` p${(c.page_index ?? 0) + 1}`}\n${c.text}`,
    )
    .join("\n\n");
}

/* -------------------------------------------------------------- validation */

/**
 * Containment on flattened text — the same rule the citation fallback uses, so a
 * difference in whitespace does not silently discard a good quote, and a quote
 * that is simply not there is dropped.
 */
export const flattenQuote = (s: string) => nfc(s).replace(/\s+/g, " ").trim();

export type ValidatedRequirements = {
  requirements: BlueprintRequirement[];
  /** Model index → assigned ref, for mapping `covers` arrays afterwards. */
  keptIndex: Map<number, string>;
  dropped: number;
};

/**
 * Keep only the requirements whose quote is present in what the model was shown.
 *
 * Validated against what was SENT, not what was retrieved: a quote can only be
 * honest about a passage the model actually saw.
 */
export function validateRequirements(args: {
  proposed: { title?: string; quote?: string; area?: string }[];
  sent: Sweep["sent"];
}): ValidatedRequirements {
  const flatChunks = args.sent.map((c) => flattenQuote(c.text));
  const requirements: BlueprintRequirement[] = [];
  const keptIndex = new Map<number, string>();
  let dropped = 0;

  args.proposed.forEach((r, i) => {
    const quote = (r.quote ?? "").trim();
    if (!quote) {
      dropped++;
      return;
    }
    const at = flatChunks.findIndex((t) => t.includes(flattenQuote(quote)));
    if (at < 0) {
      dropped++;
      return;
    }
    const c = args.sent[at];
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

  return { requirements, keptIndex, dropped };
}

/**
 * Pull the first balanced JSON object out of a reply.
 *
 * A greedy `/\{[\s\S]*\}/` matches from the first brace to the LAST one in the
 * whole reply, which on a truncated response is a brace belonging to some inner
 * object — producing invalid JSON that reads like a model failure rather than
 * the token limit it actually is. Counting braces stops at the right place, and
 * returning null lets the caller distinguish truncation from malformed output.
 */
export function extractJsonObject(text: string): string | null {
  const start = text.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return text.slice(start, i + 1);
    }
  }
  return null;
}
