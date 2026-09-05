import { renderExport, verifyExport, type ExportInput } from "../src/lib/answer/export.ts";
import { AI_DRAFT_BANNER } from "../src/lib/ai/draft-banner.ts";
import { summary } from "./lib/summary.mjs";

/**
 * Exports carry provenance, and tampering is detectable.
 *
 * S6: *"Exports embed the provenance appendix and it cannot be removed."*
 * Nothing can stop someone editing a downloaded file, so the claim under test
 * is the achievable one: the product cannot produce an export without the
 * appendix, and a file that loses or contradicts it stops verifying.
 */

let pass = 0, fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { pass++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { fail++; console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
}

console.log("\nKarant — exports and provenance\n");

// guard-allow:no-thai-in-ui — corpus fixtures, not UI strings
const THAI_CLAUSE = "ทุ่นต้องไม่เคลื่อนที่เกิน ๕๐๐ เมตร";

const input: ExportInput = {
  question: "How far may a buoy drift?",
  prose: "A moored buoy may not move more than 500 metres from its installed position.",
  citations: [
    { filename: "TOR.pdf", page: 11, quote: THAI_CLAUSE, documentId: "d1", chunkId: "c1", citable: true },
    { filename: "scan.pdf", page: 2, quote: "transcribed text", documentId: "d2", chunkId: "c2", citable: false },
  ],
  uncited: ["This paragraph summarises the above."],
  dropped: [{ reason: "quote_not_found", detail: "\"900 metres\" is not in the retrieved passages" }],
  model: "Claude Haiku 4.5 · via OpenRouter",
  modelApiName: "anthropic/claude-haiku-4-5",
  citationSource: "quoted-spans",
  projects: [{ id: "p1", name: "ทุ่นทะเล" }],
  evidenceCount: 8,
  generatedAt: "2026-08-03T00:00:00.000Z",
};

const md = renderExport(input);

// --- 1. the things every export must carry ---------------------------------
check("the AI-draft banner is present, verbatim from CLAUDE.md's constant",
  md.includes(AI_DRAFT_BANNER));
check("the provenance appendix is present", md.includes("## Provenance"));
check("the model and its exact API name are named",
  md.includes("anthropic/claude-haiku-4-5"));
check("every citation appears with its source",
  md.includes("TOR.pdf, page 12") && md.includes(THAI_CLAUSE),
  "page rendered one-based");
check("a non-quotable passage is labelled as such",
  md.includes("not quotable, shown for context only"));
check("discarded quotations are listed with their reason",
  md.includes("quote_not_found"));
check("citation precision is described honestly for this transport",
  md.includes("no character offsets"));

// --- 2. an untouched export verifies ---------------------------------------
{
  const v = verifyExport(md, input);
  check("an untouched export verifies", v.ok, v.ok ? v.digest : v.detail);
}

/*
  --- 3. THE CANARIES -------------------------------------------------------

  Each removes or edits one thing. Without these, "it verifies" passes for an
  implementation that returns true unconditionally, which is the version of this
  check that would be worse than none.
*/
{
  const stripped = md.slice(0, md.indexOf("<!-- karant:provenance -->"));
  const v = verifyExport(stripped, input);
  check("CANARY: deleting the appendix is detected",
    !v.ok && v.reason === "no_appendix", v.ok ? "verified anyway" : v.reason);
}
{
  const noBanner = md.replace(AI_DRAFT_BANNER, "Summary");
  const v = verifyExport(noBanner, input);
  check("CANARY: deleting the AI-draft banner is detected",
    !v.ok && v.reason === "no_banner", v.ok ? "verified anyway" : v.reason);
}
{
  const noDigest = md.replace(/provenance-digest: [0-9a-f]{32}/, "provenance-digest: removed");
  const v = verifyExport(noDigest, input);
  check("CANARY: deleting the digest is detected",
    !v.ok && v.reason === "no_digest", v.ok ? "verified anyway" : v.reason);
}
{
  /* The file is untouched; the ANSWER it claims to describe was edited. */
  const edited: ExportInput = { ...input, prose: "A moored buoy may not move more than 900 metres." };
  const v = verifyExport(md, edited);
  check("CANARY: editing the answer under a valid appendix is detected",
    !v.ok && v.reason === "digest_mismatch", v.ok ? "verified anyway" : v.reason);
}
{
  /* And the reverse: rewriting a citation's source must not still verify. */
  const relabelled: ExportInput = {
    ...input,
    citations: [{ ...input.citations[0], filename: "Contract.pdf" }, input.citations[1]],
  };
  const v = verifyExport(md, relabelled);
  check("CANARY: rewriting which file a quotation came from is detected",
    !v.ok && v.reason === "digest_mismatch", v.ok ? "verified anyway" : v.reason);
}

// --- 4. reproducible ---------------------------------------------------------
check("the same answer exports identically twice",
  renderExport(input) === md,
  "no clock is read during rendering — `generatedAt` is supplied");

/*
  --- 5. THERE IS NO WAY TO ASK FOR IT WITHOUT THE APPENDIX -----------------

  The strongest form of "cannot be removed" available in code: the renderer
  takes no option that could omit it. Asserted against the source so that adding
  such an option later has to break this test on purpose.
*/
{
  const src = await import("node:fs").then((fs) =>
    fs.readFileSync("src/lib/answer/export.ts", "utf8"));
  const hasToggle = /(skipAppendix|withoutProvenance|includeAppendix|omitProvenance)/.test(src);
  check("the renderer exposes no option to omit provenance", !hasToggle);
}

summary({ name: "export-checks", passed: pass, failed: fail });
