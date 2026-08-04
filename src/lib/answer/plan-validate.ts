import { nfc } from "../ingest/normalise.ts";
import type { BlueprintRequirement } from "./blueprint.ts";
import type { RetrievedChunk } from "./cite.ts";

/**
 * The parts of planning that are pure — and therefore testable.
 *
 * ---------------------------------------------------------------------------
 * WHY THESE ARE NOT IN `plan-core.ts`
 * ---------------------------------------------------------------------------
 *
 * `plan-core.ts` is `server-only`, because the evidence sweep reaches Postgres
 * and an embedder. That marker is right for the sweep and wrong for everything
 * else in this file: quote validation and JSON extraction touch nothing, and
 * `server-only` throws the moment a plain `node` script imports the module —
 * which is exactly what `scripts/s6-plan-checks.mts` needs to do.
 *
 * The rule the split encodes: **a function that decides whether a client sees a
 * quotation must be runnable by a test.** It was not, and the two failures it
 * guards against — an invented clause reaching a build plan, and a truncated
 * reply being reported as malformed JSON — are both silent.
 *
 * `plan-core.ts` re-exports all of it, so callers still have one door.
 */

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
  sent: RetrievedChunk[];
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
    /*
      The ref is assigned HERE, never by the model. It numbers the survivors, so
      `R-02` always means "the second requirement that passed validation" — if
      the model supplied refs, a dropped one would leave a hole and the coverage
      matrix would reference something no reader can find.
    */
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
 *
 * String-aware, because a brace inside a quoted value is not structure. Measured
 * in `s6-plan-checks`: the greedy regex it replaced does mis-handle a truncated
 * requirements reply, and that check reproduces the bug rather than asserting it.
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
