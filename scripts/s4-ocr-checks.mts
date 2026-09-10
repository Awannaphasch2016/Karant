#!/usr/bin/env node
/**
 * S4 — vision transcription of scan-only pages.
 *
 *   npm run ocr-checks
 *
 * A STOPGAP for Azure Document Intelligence, and the assertions are mostly
 * about what it is not allowed to become.
 *
 * The model is stubbed; the SPEND GATE AND LEDGER ARE REAL, through a shim onto
 * the live database inside transactions that always roll back.
 */
import pg from "pg";
import "./load-env.mjs";
import { ocrDocument } from "../src/lib/ingest/ocr/ocr-run.ts";
import { ocrPage, ocrIdempotencyKey, estimateOcrUsd } from "../src/lib/ingest/ocr/vision-ocr.ts";
import type { CallResult } from "../src/lib/ai/client.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0, failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const URL_ = process.env.DIRECT_URL;
if (!URL_) { console.error("DIRECT_URL is not set — this suite needs the real gate."); process.exit(1); }

const c = new pg.Client({ connectionString: URL_ });
await c.connect();
const { rows: who } = await c.query(`
  select m.user_id, m.org_id, p.id project_id, d.id document_id
    from org_members m join projects p on p.org_id = m.org_id
    join documents d on d.project_id = p.id
   order by role_rank(m.role) desc limit 1`);
const me = who[0];

console.log("\nKarant — S4 vision-OCR checks");
console.log("model stubbed · spend gate and ledger REAL\n");

/**
 * Real `ocr_page` ledger rows already present FOR THIS DOCUMENT, captured
 * before anything runs.
 *
 * Scoped to the document, because every assertion below counts rows for the
 * document under test. An unfiltered baseline compared against a filtered count
 * is two different populations, and it read as a missing ledger write.
 *
 * Every count below is a DELTA against this. The first version of this suite
 * asserted an empty ledger, which held only while no real transcription had
 * ever happened — and went red the moment three scan-only documents were
 * genuinely transcribed, reporting production data as a leak.
 */
const { rows: [{ n: LEDGER_BASELINE }] } = await c.query(
  "select count(*)::int n from usage_ledger where kind = 'ocr_page' and document_id = $1",
  [me.document_id]);
if (LEDGER_BASELINE) console.log(`(${LEDGER_BASELINE} real ocr_page ledger row(s) already present)\n`);

function rpcShim() {
  return {
    rpc: async (name: string, params: Record<string, unknown> = {}) => {
      const keys = Object.keys(params).filter((k) => params[k] !== undefined);
      const args = keys.map((k, i) => `${k} => $${i + 1}`).join(", ");
      try {
        const r = await c.query(`select * from ${name}(${args})`, keys.map((k) => params[k]));
        return { data: r.rows, error: null };
      } catch (e) { return { data: null, error: { message: (e as Error).message } }; }
    },
  } as never;
}

/*
  A page of Thai that a real TOR might carry, including the two things a model
  is most tempted to "improve": Thai numerals, and a printed typo.
*/
const PAGE_TEXT = [
  "ขอบเขตของงาน (TOR) ระบบทุ่นลอยน้ำ",
  "ข้อ ๔.๒ ทุ่นต้องไม่เคลื่อนที่เกิน ๕๐๐ เมตร จากตำแหน่งติดตั้งเดิม",
  "ผู้รับจ้างต้องตรวจสอบตำแหน่งทุ่นทุก ๓๐ วัน และรายงานผลต่อกรมทรัพยากรทางทะเลและชายฝั่ง",
  "ระยะเวลารับประกันผลงานไม่น้อยกว่า ๒ ปี นับจากวันตรวจรับงานงวดสุดท้าย",
].join("\n");

function stub(text = PAGE_TEXT) {
  const calls: string[] = [];
  return {
    calls,
    deps: {
      call: (async () => {
        calls.push("x");
        return { ok: true, text, provider: "openrouter", model: "anthropic/claude-opus-5",
          inputTokens: 5116, outputTokens: 900 } satisfies CallResult;
      }) as never,
    },
  };
}

const PRICE = { inputPerToken: 15 / 1_000_000, outputPerToken: 75 / 1_000_000 };
/*
  Page indices start FAR above any real page.

  The idempotency key is `{document_id}:ocr.{page}`, and this suite runs against
  a real document that has genuinely been transcribed. Starting at 0 collided
  with those rows, `record_usage` correctly refused the duplicates, and the
  suite read it as a miscount — idempotency working, reported as a bug.

  9000 is past the largest document in the corpus by two orders of magnitude.
*/
const SYNTHETIC_PAGE_BASE = 9000;
const pages = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    pageIndex: SYNTHETIC_PAGE_BASE + i,
    bytes: new Uint8Array([137, 80, 78, 71, i]), width: 1646, height: 2331,
  }));

async function inTxn<T>(fn: () => Promise<T>): Promise<T> {
  await c.query("begin");
  try {
    await c.query("set local role authenticated");
    await c.query("select set_config($1,$2,true)", [
      "request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);
    return await fn();
  } finally { await c.query("rollback"); }
}

// ---------------------------------------------------------------------------
console.log("The transcription is never quotable");
// ---------------------------------------------------------------------------

/*
  THE ASSERTION THAT MATTERS MOST.

  A vision model reading Thai produces fluent text that may be NEARLY what the
  page said. Azure DI reports what it read, with spans; this does not. A
  paraphrase presented as a quotation is a fabricated citation that looks
  checked — the worst output this product can produce.

  So every chunk from this path is `citable = false`, set in the module rather
  than left to a caller, and asserted here.
*/
await inTxn(async () => {
  await c.query("delete from spend_caps where org_id = $1 and kind = 'ocr_page'", [me.org_id]);
  const model = stub();
  const { result, chunks } = await ocrDocument({
    supabase: rpcShim(), documentId: me.document_id, orgId: me.org_id,
    projectId: me.project_id, pages: pages(3), modelId: "openrouter-claude-opus-5",
    price: PRICE, deps: model.deps,
  });

  check("pages are transcribed into chunks", result.transcribed === 3 && chunks.length > 0,
    `${result.transcribed} page(s) -> ${chunks.length} chunk(s)`);

  check("EVERY chunk is citable = false — no exceptions",
    chunks.length > 0 && chunks.every((k) => k.citable === false),
    `${chunks.filter((k) => k.citable === false).length} of ${chunks.length} non-citable`);

  /*
    From 0001's fixed vocabulary, not free text — the column is
    `check (quality_flag in ('clean','glyph_corrupt','low_ocr_confidence'))`.
    An earlier version wrote a descriptive string and every insert was rejected.
  */
  check("quality_flag uses 0001's vocabulary and says the reading is uncertain",
    chunks.every((k) => k.quality_flag === "low_ocr_confidence"),
    chunks[0]?.quality_flag);

  /*
    `pdf_ocr`, not `pdf_text`. The anchor kind is how a viewer decides whether
    it can highlight a character range — and there are no character positions
    on the page to highlight.
  */
  check("the anchor kind is pdf_ocr and declares it has no bbox",
    chunks.every((k) => k.anchor_kind === "pdf_ocr" && k.anchor.has_bbox === false),
    `${chunks[0]?.anchor_kind}, has_bbox=${chunks[0]?.anchor.has_bbox}`);
});

// ---------------------------------------------------------------------------
console.log("\nThai survives the round trip");
// ---------------------------------------------------------------------------

/*
  Thai numerals must reach storage AS PRINTED. Folding ๕๐๐ to 500 happens at
  INDEX time — `text_seg` — while the display text keeps what the page says. A
  transcription that folded early would make every citation disagree with the
  page it cites.
*/
await inTxn(async () => {
  const model = stub();
  const { chunks } = await ocrDocument({
    supabase: rpcShim(), documentId: me.document_id, orgId: me.org_id,
    projectId: me.project_id, pages: pages(1), modelId: "openrouter-claude-opus-5",
    price: PRICE, deps: model.deps,
  });
  const all = chunks.map((k) => k.text).join(" ");
  const seg = chunks.map((k) => k.text_seg).join(" ");

  check("Thai numerals are preserved in the DISPLAY text",
    /[๐-๙]/.test(all), `${(all.match(/[๐-๙]/g) ?? []).length} Thai numeral(s) kept`);
  check("and folded in the INDEXED text",
    !/[๐-๙]/.test(seg) && /500/.test(seg), "text_seg carries 500");
  check("the text is NFC and language-tagged Thai",
    all === all.normalize("NFC") && chunks.every((k) => k.lang === "th"));
});

// ---------------------------------------------------------------------------
console.log("\nThe gate, the ledger, and re-running");
// ---------------------------------------------------------------------------

await inTxn(async () => {
  const perPage = estimateOcrUsd(1646, 2331, PRICE);
  await c.query("select set_spend_cap($1,'ocr_page',$2,$3,$4)",
    [me.org_id, perPage * 2.5, me.project_id, "ocr cap canary"]);

  const model = stub();
  const { result } = await ocrDocument({
    supabase: rpcShim(), documentId: me.document_id, orgId: me.org_id,
    projectId: me.project_id, pages: pages(6), modelId: "openrouter-claude-opus-5",
    price: PRICE, deps: model.deps,
  });

  check("transcription STOPS when the next page would breach the cap",
    result.transcribed > 0 && result.transcribed < 6 && result.spendRefused > 0,
    `${result.transcribed} of 6 pages, ${result.spendRefused} refused (${result.spendReason})`);
  check("the model was not called for refused pages",
    model.calls.length === result.transcribed,
    `${model.calls.length} call(s) for ${result.transcribed} page(s)`);

  const { rows: [led] } = await c.query(
    "select count(*)::int n from usage_ledger where kind='ocr_page' and document_id=$1", [me.document_id]);
  check("the ledger records exactly what was spent", Number(led.n) - LEDGER_BASELINE === result.transcribed,
    `${Number(led.n) - LEDGER_BASELINE} new row(s) for ${result.transcribed} page(s)` +
    (result.errors.length ? ` — ${result.errors[0].slice(0, 70)}` : ""));
});

await inTxn(async () => {
  await c.query("delete from spend_caps where org_id = $1 and kind = 'ocr_page'", [me.org_id]);
  const model = stub();
  const opts = {
    supabase: rpcShim(), documentId: me.document_id, orgId: me.org_id,
    projectId: me.project_id, pages: pages(3), modelId: "openrouter-claude-opus-5",
    price: PRICE, deps: model.deps,
  };
  await ocrDocument(opts);
  const { rows: [a] } = await c.query(
    "select count(*)::int n from usage_ledger where kind='ocr_page' and document_id=$1", [me.document_id]);
  await ocrDocument(opts);
  const { rows: [b] } = await c.query(
    "select count(*)::int n from usage_ledger where kind='ocr_page' and document_id=$1", [me.document_id]);

  check("re-transcribing the same document adds NO new ledger rows",
    Number(a.n) === Number(b.n) && Number(a.n) - LEDGER_BASELINE === 3,
    `${Number(a.n) - LEDGER_BASELINE} new -> ${Number(b.n) - LEDGER_BASELINE} new`);

  const key = ocrIdempotencyKey(me.document_id, SYNTHETIC_PAGE_BASE + 2);
  const { rows: [{ is_stable_idempotency_key: stable }] } =
    await c.query("select is_stable_idempotency_key($1)", [key]);
  check("the key is {document_id}:ocr.{page} and the database accepts it",
    stable === true && /:ocr\.\d+$/.test(key), key);
});

// ---------------------------------------------------------------------------
console.log("\nIllegible is a fact; a guess is not");
// ---------------------------------------------------------------------------

/*
  A model that invents plausible Thai for a smudged clause produces a contract
  term nobody agreed to. `[illegible]` is the honest output and is carried into
  quality_flag so a reader knows the page was not fully recovered.
*/
await inTxn(async () => {
  const model = stub("ข้อ ๔.๒ ทุ่นต้องไม่เคลื่อนที่เกิน [illegible] เมตร จากตำแหน่งติดตั้งเดิม และต้องรายงานทุก ๓๐ วัน");
  const { result, chunks } = await ocrDocument({
    supabase: rpcShim(), documentId: me.document_id, orgId: me.org_id,
    projectId: me.project_id, pages: pages(1), modelId: "openrouter-claude-opus-5",
    price: PRICE, deps: model.deps,
  });
  check("illegible passages are counted, not silently dropped",
    result.illegible === 1, `${result.illegible} marker(s)`);
  check("and the chunk records how much was not recovered, in the anchor",
    chunks.some((k) => Number(k.anchor.illegible_passages) > 0),
    `illegible_passages=${chunks[0]?.anchor.illegible_passages}`);
});

// ---------------------------------------------------------------------------
console.log("\nA blank page is not a chunk");
// ---------------------------------------------------------------------------

await inTxn(async () => {
  const model = stub("[illegible]");
  const { result, chunks } = await ocrDocument({
    supabase: rpcShim(), documentId: me.document_id, orgId: me.org_id,
    projectId: me.project_id, pages: pages(2), modelId: "openrouter-claude-opus-5",
    price: PRICE, deps: model.deps,
  });
  check("a page that recovered nothing writes no chunk — but is still billed",
    chunks.length === 0 && result.transcribed === 2,
    `${chunks.length} chunk(s) from ${result.transcribed} billed page(s)`);
});

/*
  RELATIVE TO THE BASELINE, not to zero.

  The first version asserted an empty `usage_ledger`, which held only while no
  real transcription had ever run. The moment three scan-only documents were
  genuinely transcribed it went red — reporting a leak that was actually
  production data. A check whose result depends on what else has happened is
  not a check.
*/
const { rows: [{ n: leftover }] } = await c.query(
  "select count(*)::int n from usage_ledger where kind = 'ocr_page' and document_id = $1",
  [me.document_id]);
check("nothing this suite spent survived — every case rolled back",
  Number(leftover) === LEDGER_BASELINE,
  `${leftover} ocr_page row(s), unchanged from ${LEDGER_BASELINE} at start`);


/*
  --- THE TRANSCRIPTION GUARD ------------------------------------------------

  A vision model asked to transcribe a near-blank scan writes prose ABOUT the
  page instead of returning nothing. Measured 2026-08-03: 55 of 82 pdf_ocr
  chunks in this corpus, across the two SOW files, which between them recovered
  16 and 97 Thai characters against 16,255 for a TOR that transcribed properly.
*/
{
  const { looksLikeNonTranscription } = await import("../src/lib/ingest/ocr/transcription-guard.ts");

  const REFUSALS = [
    "I can see this image contains a logo or watermark in the lower right portion of the page, " +
      "but the rest of the page appears to be blank or contains no visible text to transcribe.",
    "Without being able to read the Thai text clearly, I cannot provide an accurate transcription " +
      "as requested. If you could provide a higher resolution or clearer scan.",
    "[The image appears to be mostly blank with minimal text visible. I can see:] GITT [illegible] GIT",
    "The image appears to be almost entirely black or not properly scanned.",
  ];
  check("ocr: a model describing the page is not a transcription",
    REFUSALS.every((t) => looksLikeNonTranscription(t)),
    `${REFUSALS.filter((t) => looksLikeNonTranscription(t)).length} of ${REFUSALS.length} detected`);

  /*
    BOTH SIGNALS ARE REQUIRED, and each fixture below proves one of them earns
    its place. Dropping either would quarantine a whole class of real page.
  */
  const KEEP = [
    // guard-allow:no-thai-in-ui — a real Thai transcription, as a fixture
    "ขอบเขตงาน 30 วัน",
    // Meta-sounding, but it HAS Thai — a real page describing a screenshot.
    // guard-allow:no-thai-in-ui — a real Thai transcription, as a fixture
    "the image shows หน้าจอเข้าสู่ระบบ",
    // English, but a genuine transcription — this corpus has English annexes.
    "Annex B — Service Level Agreement. Availability shall not fall below 99.5% per calendar month.",
    "SELECT id, name FROM users WHERE active = true ORDER BY created_at DESC;",
  ];
  check("ocr: real transcriptions survive the guard, Thai or English",
    KEEP.every((t) => !looksLikeNonTranscription(t)),
    KEEP.filter((t) => looksLikeNonTranscription(t)).map((t) => t.slice(0, 30)).join(" · ") || "all 4 kept");

  check("ocr: CANARY — the same sentence is refused without Thai and kept with it",
    looksLikeNonTranscription("I can see this page appears to be blank") === true &&
    looksLikeNonTranscription("I can see this page appears to be blank แต่มีข้อความ") === false,
    "both halves of the pair behave");

  check("ocr: empty text is not a refusal", !looksLikeNonTranscription("   "));
}

await c.end();
console.log(`\n${"=".repeat(72)}`);
if (failed) console.log(`failing: ${problems.join(", ")}\n`);
summary({ name: "ocr-checks", passed, failed });
console.log("");
