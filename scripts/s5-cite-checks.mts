import pg from "pg";
import { validateCitations, type RetrievedChunk, type RawCitation } from "../src/lib/answer/cite.ts";
import { nfc, foldThaiDigits, segmentThai, prepareChunkText } from "../src/lib/ingest/normalise.ts";
import { summary } from "./lib/summary.mjs";

/**
 * S5 box 8: "A fabricated `document_index` is DROPPED, not rendered."
 *
 * Plus the query-preparation invariant retrieval depends on, because both fail
 * the same way: silently, producing a worse answer rather than an error.
 *
 * The citation validator is pure, so most of this needs no database. Two live
 * checks at the end confirm the corpus still contains what the rules are about
 * — a non-citable chunk to refuse, and a real passage to quote.
 */

let passed = 0, failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const chunk = (over: Partial<RetrievedChunk>): RetrievedChunk => ({
  id: "c1", document_id: "d1", filename: "contract.pdf",
  text: "The contractor shall pay a penalty of 0.1 percent of the contract value per day of delay.",
  citable: true, anchor_kind: "pdf_text", page_index: 3, ...over,
});

const cite = (over: Partial<RawCitation>): RawCitation =>
  ({ document_index: 0, cited_text: "a penalty of 0.1 percent", ...over });

console.log("\nKarant — citation validator\n");

// --- 1. the honest case -----------------------------------------------------
{
  const sent = [chunk({})];
  const r = validateCitations({ citations: [cite({})], sent });
  check("a citation whose quote is in its chunk survives", r.valid.length === 1 && !r.dropped.length);
}

// --- 2. out of range --------------------------------------------------------
for (const idx of [1, -1, 99, 1.5, NaN]) {
  const r = validateCitations({ citations: [cite({ document_index: idx })], sent: [chunk({})] });
  check(`document_index ${idx} is dropped as out of range`,
    r.valid.length === 0 && r.dropped[0]?.reason === "out_of_range", r.dropped[0]?.reason);
}

// --- 3. a fabricated quote --------------------------------------------------
{
  const r = validateCitations({
    citations: [cite({ cited_text: "a penalty of 5 percent" })],
    sent: [chunk({})],
  });
  check("a quote that is NOT in the cited passage is dropped",
    r.valid.length === 0 && r.dropped[0]?.reason === "quote_not_found", r.dropped[0]?.detail);
}

// --- 4. re-wrapped whitespace is not fabrication ----------------------------
{
  const r = validateCitations({
    citations: [cite({ cited_text: "a penalty   of 0.1\n  percent" })],
    sent: [chunk({})],
  });
  check("the same quote re-wrapped across lines still resolves", r.valid.length === 1,
    r.dropped[0]?.detail ?? "kept");
}

// --- 5. the citable rule ----------------------------------------------------
{
  for (const [kind, label] of [["pdf_ocr", "transcription"], ["image", "image caption"]] as const) {
    const r = validateCitations({
      citations: [cite({})],
      sent: [chunk({ citable: false, anchor_kind: kind })],
    });
    check(`a ${label} is refused as a quotation even when the text matches`,
      r.valid.length === 0 && r.dropped[0]?.reason === "not_citable", r.dropped[0]?.detail?.slice(-46));
  }
}

// --- 6. a citation with nothing to verify -----------------------------------
{
  const r = validateCitations({ citations: [cite({ cited_text: "" })], sent: [chunk({})] });
  check("a citation carrying no quoted text is dropped, not trusted",
    r.valid.length === 0 && r.dropped[0]?.reason === "quote_not_found");
}

// --- 7. drops are reported, one per failure ---------------------------------
{
  const sent = [chunk({}), chunk({ id: "c2", citable: false, anchor_kind: "image" })];
  const r = validateCitations({
    citations: [cite({}), cite({ document_index: 1 }), cite({ document_index: 7 })],
    sent,
  });
  check("each citation is judged on its own", r.valid.length === 1 && r.dropped.length === 2,
    `${r.valid.length} kept, ${r.dropped.length} dropped`);
  check("every drop carries a distinct reason",
    new Set(r.dropped.map((d) => d.reason)).size === 2,
    r.dropped.map((d) => d.reason).join(", "));
}

/*
  --- 8. THE CANARY --------------------------------------------------------

  Everything above shows drops happening. This shows the validator is what
  causes them: the same citations, against evidence where each one is legitimate,
  must ALL survive. If they do not, the rules are rejecting honest citations and
  the pass rate above means nothing.
*/
{
  const sent = [chunk({}), chunk({ id: "c2", document_id: "d2", filename: "sow.pdf", text: "Delivery is due within thirty days of provisional acceptance." })];
  const r = validateCitations({
    citations: [cite({}), cite({ document_index: 1, cited_text: "within thirty days" })],
    sent,
  });
  check("CANARY: legitimate citations are NOT dropped", r.valid.length === 2 && r.dropped.length === 0,
    `${r.valid.length} kept, ${r.dropped.length} dropped`);
}

// --- 9. the query is prepared exactly as the chunks were --------------------
{
  const samples = [
    "buoy drift limit",
    // guard-allow:no-thai-in-ui — corpus fixture: the clause this product exists to find
    "ทุ่นต้องไม่เคลื่อนที่เกิน ๕๐๐ เมตร",
  ];
  for (const s of samples) {
    const asChunk = prepareChunkText(s).textSeg;
    const asQuery = foldThaiDigits(segmentThai(nfc(s)));
    check(`query preparation matches ingest for "${s.slice(0, 26)}"`, asChunk === asQuery,
      asChunk === asQuery ? "identical" : `chunk=${asChunk.slice(0, 30)} query=${asQuery.slice(0, 30)}`);
  }
  // The folding actually does something, or the check above is vacuous.
  // guard-allow:no-thai-in-ui — Thai numerals, asserting they fold
  check("Thai numerals really do fold to Arabic", foldThaiDigits("๕๐๐") === "500",
    foldThaiDigits("๕๐๐"));
}

// --- 10. the corpus still contains what these rules are about ---------------
const URL_ = process.env.DIRECT_URL;
if (!URL_) {
  console.log("\n  \x1b[33mSKIP\x1b[0m  live checks — DIRECT_URL is not set");
} else {
  const c = new pg.Client({ connectionString: URL_ });
  await c.connect();
  const { rows: [n] } = await c.query(
    "select count(*) filter (where citable) yes, count(*) filter (where not citable) no from chunks");
  check("the corpus holds citable AND non-citable chunks, so both rules matter",
    Number(n.yes) > 0 && Number(n.no) > 0, `${n.yes} citable, ${n.no} not`);
  await c.end();
}

if (failed) { console.log("\nProblems:"); for (const p of problems) console.log(`  · ${p}`); }
summary({ name: "cite-checks", passed, failed });
