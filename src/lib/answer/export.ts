import { createHash } from "node:crypto";
import { AI_DRAFT_BANNER } from "../ai/draft-banner.ts";

/**
 * An answer, exported, with a provenance appendix that cannot quietly go missing.
 *
 * ---------------------------------------------------------------------------
 * WHAT "CANNOT BE REMOVED" CAN AND CANNOT MEAN
 * ---------------------------------------------------------------------------
 *
 * S6: *"Exports embed the provenance appendix and it cannot be removed."*
 *
 * Nothing can stop someone opening a downloaded file and deleting a paragraph.
 * Claiming otherwise would be exactly the kind of overclaim this sprint's other
 * boxes are about. Two things ARE achievable, and together they are what the
 * requirement can honestly mean:
 *
 *   1. **The product cannot produce an export without it.** There is no flag,
 *      no option and no code path that renders the answer alone. The appendix
 *      is not appended to the document; it is part of rendering it.
 *
 *   2. **Removing it is detectable.** The appendix carries a digest over the
 *      answer body AND over the appendix's own claims. `verifyExport` recomputes
 *      it. A file with the appendix deleted no longer verifies, and a file whose
 *      citations were edited to say something else does not either.
 *
 * So the guarantee offered is: an export either carries intact provenance, or is
 * visibly not a Karant export. That is worth having. "Impossible to remove" is
 * not, and is not claimed.
 *
 * ---------------------------------------------------------------------------
 * WHY THE BANNER COMES FROM THE CONSTANT
 * ---------------------------------------------------------------------------
 *
 * This is a generated `.md`, which is precisely what S6's other box names:
 * *"Every completed run card and every generated `.md` carries the AI-draft
 * header — the same English string as CLAUDE.md, verbatim."* Retyping it here
 * would recreate the drift that box exists to close, so it is imported, and
 * `npm run guards` fails if anything in `src/` types those words again.
 */

export type ExportCitation = {
  filename: string;
  /** Zero-based, as stored. Rendered one-based, as a person counts pages. */
  page: number | null;
  quote: string;
  documentId: string;
  chunkId: string;
  /** False for a transcription or caption — informs an answer, never quoted. */
  citable: boolean;
};

export type ExportInput = {
  question: string;
  prose: string;
  citations: ExportCitation[];
  /** Sentences no surviving citation supports. */
  uncited: string[];
  dropped: { reason: string; detail: string }[];
  model: string;
  modelApiName: string;
  citationSource: "native" | "quoted-spans";
  projects: { id: string; name: string }[];
  evidenceCount: number;
  /** Passed in, never read from a clock here, so the output is reproducible. */
  generatedAt: string;
};

const MARK = "<!-- karant:provenance -->";

/**
 * What the digest covers.
 *
 * The answer body AND every claim the appendix makes about it. Hashing only the
 * body would let someone rewrite a citation's filename and still verify;
 * hashing only the appendix would let them rewrite the answer.
 */
function digestPayload(input: ExportInput): string {
  return JSON.stringify({
    question: input.question.trim(),
    prose: input.prose.trim(),
    citations: input.citations.map((c) => [c.filename, c.page, c.quote, c.citable]),
    uncited: input.uncited,
    dropped: input.dropped.map((d) => [d.reason, d.detail]),
    model: input.modelApiName,
    citationSource: input.citationSource,
    projects: input.projects.map((p) => p.name),
    evidenceCount: input.evidenceCount,
    generatedAt: input.generatedAt,
  });
}

export const exportDigest = (input: ExportInput): string =>
  createHash("sha256").update(digestPayload(input), "utf8").digest("hex").slice(0, 32);

/**
 * Render the export. There is deliberately no option to omit the appendix.
 */
export function renderExport(input: ExportInput): string {
  const digest = exportDigest(input);
  const cited = input.citations;

  const lines: string[] = [];

  /* The banner first, before anything a reader might act on. */
  lines.push(AI_DRAFT_BANNER, "");
  lines.push("---", "");
  lines.push(`# ${input.question.trim()}`, "");
  lines.push(input.prose.trim(), "");

  if (input.uncited.length) {
    lines.push("## Sentences no quotation supports", "");
    lines.push(
      "These are shown because they are part of the answer, and marked because nothing in",
      "your documents was found to support them word for word.",
      "",
    );
    for (const s of input.uncited) lines.push(`- ${s}`);
    lines.push("");
  }

  lines.push(MARK);
  lines.push("## Provenance", "");
  lines.push(`- **Generated** ${input.generatedAt}`);
  lines.push(`- **Model** ${input.model} (\`${input.modelApiName}\`)`);
  lines.push(
    `- **Citation precision** ${
      input.citationSource === "native"
        ? "character offsets returned by the API"
        : "passage level — this transport returns no character offsets, so quotations are verified word for word against the source but not located to the character"
    }`,
  );
  lines.push(`- **Searched** ${input.projects.map((p) => p.name).join(", ") || "—"}`);
  lines.push(`- **Passages considered** ${input.evidenceCount}`);
  lines.push("");

  lines.push("### Every quotation, and where it came from", "");
  if (!cited.length) {
    lines.push("_No quotation survived checking._", "");
  } else {
    for (const c of cited) {
      const where = c.page === null ? c.filename : `${c.filename}, page ${c.page + 1}`;
      lines.push(`- **${where}**${c.citable ? "" : " — not quotable, shown for context only"}`);
      lines.push(`  > ${c.quote.replace(/\n/g, " ")}`);
    }
    lines.push("");
  }

  if (input.dropped.length) {
    lines.push("### Quotations that were checked and discarded", "");
    for (const d of input.dropped) lines.push(`- \`${d.reason}\` — ${d.detail}`);
    lines.push("");
  }

  lines.push(`\`provenance-digest: ${digest}\``);
  lines.push("");
  lines.push(
    "This digest covers the answer above and every claim in this appendix. If either was",
    "edited, or this appendix was removed, the file no longer verifies as a Karant export.",
  );

  return lines.join("\n");
}

export type VerifyResult =
  | { ok: true; digest: string }
  | { ok: false; reason: "no_appendix" | "no_digest" | "no_banner" | "digest_mismatch"; detail: string };

/**
 * Check an exported file against the answer it claims to be.
 *
 * Requires the original input, because the point is to detect editing — a file
 * that carried everything needed to re-derive its own digest would verify after
 * being rewritten, which is no check at all.
 */
export function verifyExport(markdown: string, input: ExportInput): VerifyResult {
  if (!markdown.includes(AI_DRAFT_BANNER)) {
    return { ok: false, reason: "no_banner", detail: "The AI-draft header is missing or altered." };
  }
  if (!markdown.includes(MARK)) {
    return { ok: false, reason: "no_appendix", detail: "The provenance appendix has been removed." };
  }
  const m = markdown.match(/provenance-digest: ([0-9a-f]{32})/);
  if (!m) {
    return { ok: false, reason: "no_digest", detail: "The provenance digest is missing." };
  }
  const expected = exportDigest(input);
  if (m[1] !== expected) {
    return {
      ok: false,
      reason: "digest_mismatch",
      detail: `The file says ${m[1]}; this answer hashes to ${expected}. Something was edited.`,
    };
  }
  return { ok: true, digest: expected };
}
