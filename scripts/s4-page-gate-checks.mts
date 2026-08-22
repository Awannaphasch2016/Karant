import pg from "pg";
import { summary } from "./lib/summary.mjs";

/**
 * Did the cost gate actually hold? Reconcile pages BILLED against pages that
 * were eligible to be billed.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS SETTLES, AND WHAT IT CANNOT
 * ---------------------------------------------------------------------------
 *
 * S4's box reads: *"Only text-layer-absent pages reach Azure. Reconcile the page
 * count against the actual bill — expect ~81 of 551, not ~500."*
 *
 * Two claims wear one sentence. The first — that only text-layer-absent pages
 * reach the PAID OCR ROUTE — is an invariant of this system and is settled here,
 * against real rows, because the vision route has run and billed. The second —
 * that the count agrees with the ACTUAL BILL — needs an invoice, and no invoice
 * exists while Azure is unconfigured. It stays open, and this suite does not
 * pretend otherwise.
 *
 * Read-only. No interlocks, because it writes nothing.
 *
 * ---------------------------------------------------------------------------
 * THE VACUITY TRAP
 * ---------------------------------------------------------------------------
 *
 * "No billed page belongs to a text-layer document" is TRUE of an empty ledger,
 * and would print green on a database where OCR had never run — reporting that
 * the gate held when nothing had ever tested it. So the row counts are asserted
 * to be non-zero FIRST, and the join is proven able to see rows before its
 * verdict is believed. Several checks in this repo reported confidently on
 * databases they were reading wrong.
 */

let passed = 0, failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const URL_ = process.env.DIRECT_URL;
if (!URL_) { console.error("DIRECT_URL is not set — this suite reads the live corpus."); process.exit(1); }

const c = new pg.Client({ connectionString: URL_ });
await c.connect();
const q = async <T = any>(sql: string, params: any[] = []): Promise<T[]> =>
  (await c.query(sql, params)).rows as T[];

console.log("\nKarant — page gate reconciliation\n");

// --- the corpus, as it actually is -----------------------------------------
const [corpus] = await q(`
  select
    count(*)                                                        as documents,
    coalesce(sum(page_count), 0)                                    as pages,
    coalesce(sum(page_count) filter (where has_text_layer), 0)      as text_layer_pages,
    coalesce(sum(page_count) filter (where has_text_layer = false), 0) as scan_pages,
    count(*) filter (where has_text_layer = false)                  as scan_documents,
    count(*) filter (where has_text_layer is null)                  as unclassified
  from documents`);

console.log(`  corpus: ${corpus.documents} document(s), ${corpus.pages} page(s)`);
console.log(`          ${corpus.text_layer_pages} with a text layer · ${corpus.scan_pages} scan-only ` +
  `(${corpus.scan_documents} document(s)) · ${corpus.unclassified} unclassified\n`);

// --- what was actually bought ----------------------------------------------
const [billed] = await q(`
  select
    count(*)                       as rows,
    count(distinct document_id)    as documents,
    coalesce(sum(usd), 0)::float8  as usd
  from usage_ledger
  where kind = 'ocr_page'`);

/*
  ANTI-VACUITY, and it comes first on purpose. Every assertion below is trivially
  satisfied by an empty ledger. If this fails, nothing underneath it means
  anything — which is why it is a check and not a comment.
*/
check("the ledger contains ocr_page rows at all", Number(billed.rows) > 0,
  `${billed.rows} row(s) across ${billed.documents} document(s), $${Number(billed.usd).toFixed(4)}`);

// --- 1. THE INVARIANT ------------------------------------------------------
const violations = await q(`
  select d.filename, d.has_text_layer, count(*) as pages
    from usage_ledger u
    join documents d on d.id = u.document_id
   where u.kind = 'ocr_page'
     and d.has_text_layer is distinct from false
   group by d.filename, d.has_text_layer
   order by pages desc`);

check("no billed OCR page belongs to a document that had a text layer",
  violations.length === 0,
  violations.length
    ? violations.map((v) => `${v.filename} (has_text_layer=${v.has_text_layer}, ${v.pages}p)`).join(" · ")
    : "0 violations");

/*
  The complement of the same join. If this returns zero while the ledger is
  non-empty, the join is broken and the check above passed by failing to match
  anything at all — the exact way a reconciliation lies.
*/
const [matched] = await q(`
  select count(*) as pages
    from usage_ledger u
    join documents d on d.id = u.document_id
   where u.kind = 'ocr_page' and d.has_text_layer = false`);

check("the join resolves — billed pages do land on scan-only documents",
  Number(matched.pages) > 0 && Number(matched.pages) === Number(billed.rows),
  `${matched.pages} of ${billed.rows} billed row(s) matched`);

// --- 2. the count is bounded by what was eligible --------------------------
check("pages billed never exceed the scan-only pages in the corpus",
  Number(billed.rows) <= Number(corpus.scan_pages),
  `${billed.rows} billed vs ${corpus.scan_pages} eligible`);

check("the gate is worth having — most pages were never sent",
  Number(billed.rows) < Number(corpus.pages) / 2,
  `${billed.rows} of ${corpus.pages} page(s) = ` +
  `${((Number(billed.rows) / Math.max(1, Number(corpus.pages))) * 100).toFixed(1)}%`);

/*
  --- 3. A SECOND, INDEPENDENT WITNESS --------------------------------------

  Everything above reads the LEDGER. If the runner had failed to write ledger
  rows the ledger would agree with itself perfectly. The chunks are written by a
  different call in a different transaction, so they are an independent record of
  which documents were actually transcribed.
*/
const strays = await q(`
  select d.filename, count(*) as chunks
    from chunks k
    join documents d on d.id = k.document_id
   where k.anchor_kind = 'pdf_ocr'
     and d.has_text_layer is distinct from false
   group by d.filename`);

check("no transcription chunk sits on a document that had a text layer",
  strays.length === 0,
  strays.length ? strays.map((s) => `${s.filename} (${s.chunks})`).join(" · ") : "0 strays");

const [ocrChunks] = await q(`
  select count(*) as chunks, count(*) filter (where citable) as citable
    from chunks where anchor_kind = 'pdf_ocr'`);

check("transcription chunks exist, and none of them is citable",
  Number(ocrChunks.chunks) > 0 && Number(ocrChunks.citable) === 0,
  `${ocrChunks.chunks} chunk(s), ${ocrChunks.citable} citable`);

/*
  --- 4. THE OTHER DIRECTION -------------------------------------------------

  Everything above asks whether too MUCH was bought. This asks whether too
  LITTLE was, which is the more dangerous error and the one nothing else here
  would notice.

  A scan-only page with no transcription is a page that is in the corpus, looks
  processed, and is invisible to every search. The product's stated failure mode
  is a corpus that indexed part of itself and presented the result as complete —
  and "the document is listed, so it must have been read" is exactly how that
  happens.

  Per document, because a total hides it: two documents at 90% look the same as
  one at 100% and one at 80%.
*/
const coverage = await q(`
  select d.filename,
         d.page_count,
         (select count(*) from usage_ledger u
           where u.document_id = d.id and u.kind = 'ocr_page') as billed
    from documents d
   where d.has_text_layer = false and d.page_count is not null
   order by d.filename`);

const short = coverage.filter((r) => Number(r.billed) < Number(r.page_count));

check("every scan-only page was transcribed",
  short.length === 0,
  short.length
    ? short.map((r) => `${r.filename.slice(0, 38)}: ${r.billed}/${r.page_count}`).join(" · ")
    : `${coverage.length} document(s) complete`);

/*
  --- 4b. IS `page_count` ITSELF TRUSTWORTHY? -------------------------------

  The check above believes `documents.page_count`. It should not have, and the
  first time it ran it raised a false alarm on a complete document because the
  OCR runner had written the IMAGE count there — 42 for a 21-page PDF, because
  each page carries two image XObjects. $0.0851 was spent re-buying a document
  that was never short.

  A count cannot be verified against itself, but it can be caught disagreeing
  with the chunks written under it. A chunk whose `page_index` lands past the
  last page is the dangerous direction of the same bug: a citation pointing at a
  page the document does not have.
*/
const beyond = await q(`
  select d.filename, d.page_count, max((k.anchor->>'page_index')::int) as max_page
    from chunks k
    join documents d on d.id = k.document_id
   where k.anchor ? 'page_index' and d.page_count is not null
   group by d.filename, d.page_count
  having max((k.anchor->>'page_index')::int) >= d.page_count`);

check("no chunk points past the last page of its document",
  beyond.length === 0,
  beyond.length
    ? beyond.map((r) => `${r.filename.slice(0, 34)}: page ${r.max_page} of ${r.page_count}`).join(" · ")
    : "0 out-of-range anchors");

// --- 5. what the invoice would have been -----------------------------------
const [spend] = await q(`
  select coalesce(sum(usd), 0)::float8 as usd from usage_ledger where kind = 'ocr_page'`);
const ungated = Number(corpus.pages) * 0.01;
const gated = Number(billed.rows) * 0.01;

console.log("");
console.log(`  Azure at $0.01/page, had it run:`);
console.log(`    ungated (every page):  $${ungated.toFixed(2)}`);
console.log(`    gated (scan-only):     $${gated.toFixed(2)}   ` +
  `${gated > 0 ? `${(ungated / gated).toFixed(1)}x saved` : ""}`);
console.log(`  Vision route, actually billed: $${Number(spend.usd).toFixed(4)}`);
console.log("");
/*
  The denominator is honest about being partial, because a percentage whose
  denominator is wrong is worse than no percentage.
*/
const [unpaged] = await q(`select count(*) as n from documents where page_count is null`);
if (Number(unpaged.n) > 0) {
  console.log(`  ! ${unpaged.n} document(s) carry no page_count and are NOT in the ${corpus.pages}-page`);
  console.log(`    denominator. The true total is higher, so the 'never sent' share above`);
  console.log(`    is an upper bound and the savings multiple is a lower bound.`);
  console.log("");
}
console.log("  ! The Azure figures above are ARITHMETIC, not an invoice.");
console.log("    The second half of this box — reconciling against the actual");
console.log("    bill — stays open until Azure has run and been billed.");

if (failed) { console.log("\nProblems:"); for (const p of problems) console.log(`  · ${p}`); }
await c.end();
summary({ name: "page-gate-checks", passed, failed });
