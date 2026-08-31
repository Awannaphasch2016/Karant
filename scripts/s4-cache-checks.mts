import type { SupabaseClient } from "@supabase/supabase-js";
import { ocrDocument } from "../src/lib/ingest/ocr/ocr-run.ts";
import { VISION_OCR_VERSION } from "../src/lib/ingest/ocr/vision-ocr.ts";
import { artifactKey, type ArtifactStore } from "../src/lib/ingest/artifacts.ts";
import { captionDocumentImages } from "../src/lib/ingest/images/caption-run.ts";
import { CAPTION_VERSION } from "../src/lib/ingest/images/caption.ts";
import type { CallResult } from "../src/lib/ai/client.ts";
import { summary } from "./lib/summary.mjs";

/**
 * Does re-running buy the same page twice?
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS SUITE COVERS, AND WHAT IT DELIBERATELY DOES NOT
 * ---------------------------------------------------------------------------
 *
 * It covers the RUNNER WIRING — the part written today and therefore the part
 * with no evidence behind it. The SQL underneath (`record_extraction_artifact`,
 * `find_extraction_artifact`, tenant isolation, the `extractor_version` half of
 * the key) is already exercised against a live database by `npm run
 * artifact-checks`, 15 passed and canary-tested there.
 *
 * So this needs no database. The RPCs are faked — but faked to the real
 * functions' contracts, including the two that matter: `record_usage` answers a
 * repeated idempotency key with `created = false` and no error, and
 * `record_extraction_artifact` returns whether it created the row. A fake that
 * got either wrong would make this suite agree with a broken runner.
 *
 * The last check is a CANARY. It runs the same scenario with the cache switched
 * off and asserts the failure APPEARS — money spent, nothing recorded. A suite
 * that only ever demonstrates the good path cannot tell you the cache is the
 * thing producing it.
 */

let passed = 0, failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const ORG_A = "11111111-1111-1111-1111-111111111111";
const ORG_B = "22222222-2222-2222-2222-222222222222";
const DOC = "33333333-3333-3333-3333-333333333333";

const TRANSCRIPT =
  "Section 4.2 The contractor shall deliver the acceptance test report within " +
  "thirty days of provisional acceptance, together with the defect register and " +
  "the signed handover certificate for each delivered subsystem.";

/** An image whose bytes differ per page, so the sha256 key differs per page. */
const pageBytes = (n: number) => new Uint8Array([1, 2, 3, n, 9, 9, 9]);
const PAGES = [0, 1, 2].map((n) => ({
  pageIndex: n, bytes: pageBytes(n), width: 1600, height: 2200, mediaType: "image/jpeg",
}));

/** In-memory object storage, with the counters the assertions read. */
function memStore() {
  const objects = new Map<string, string>();
  let puts = 0, gets = 0;
  const store: ArtifactStore = {
    async get(key) { gets++; return objects.get(key) ?? null; },
    async put(key, body) { puts++; objects.set(key, body); },
  };
  return { store, objects, stats: () => ({ puts, gets }) };
}

/**
 * The RPC surface, faked to contract.
 *
 * `ledgerKeys` is a Set because that is exactly what `on conflict
 * (idempotency_key) do nothing` amounts to, and `created` is what the real
 * function returns to distinguish a purchase from a replay.
 */
function fakeDb(objects: Map<string, string>) {
  const rows = new Map<string, string>();       // org|sha|version -> r2_key
  const ledgerKeys = new Set<string>();
  let usageCreated = 0, usageReplayed = 0;

  const supabase = {
    rpc: async (name: string, p: Record<string, any> = {}) => {
      if (name === "spend_gate") return { data: [{ allowed: true, reason: "ok" }], error: null };
      /* 0074: the runners ask spend_authorize now, and it returns an ID as well
         as a verdict. A stub returning `allowed` with no `authorization_id` is
         read by `spendAuthorize()` as a REFUSAL — correctly, because an
         approval with nothing to consume is not an approval. */
      if (name === "spend_authorize") {
        return { data: [{
          allowed: true, reason: "within_cap",
          authorization_id: "00000000-0000-4000-8000-000000000001",
          cap_usd: 10, spent_usd: 0, reserved_usd: 0, headroom: 10, estimated: 0.01,
        }], error: null };
      }

      if (name === "record_usage") {
        if (ledgerKeys.has(p.p_idempotency_key)) { usageReplayed++; return { data: [{ created: false }], error: null }; }
        ledgerKeys.add(p.p_idempotency_key); usageCreated++;
        return { data: [{ created: true }], error: null };
      }

      if (name === "find_extraction_artifact") {
        // The org is part of the key, which is what makes one tenant's cache
        // invisible to another — 0024's whole reason for existing.
        const key = `${p.p_org_id}|${p.p_sha256}|${p.p_extractor_version}`;
        const r2 = rows.get(key);
        return { data: r2 ? [{ r2_key: r2, page_count: 1, bytes: 0, created_at: null }] : [], error: null };
      }

      if (name === "record_extraction_artifact") {
        const key = `${p.p_org_id}|${p.p_sha256}|${p.p_extractor_version}`;
        if (rows.has(key)) return { data: false, error: null };
        rows.set(key, p.p_r2_key);
        return { data: true, error: null };
      }

      return { data: null, error: { message: `unexpected rpc ${name}` } };
    },
  } as unknown as SupabaseClient;

  return { supabase, rows, stats: () => ({ usageCreated, usageReplayed }), objects };
}

let vendorCalls = 0;
const fakeCall = async (): Promise<CallResult> => {
  vendorCalls++;
  return {
    ok: true, text: TRANSCRIPT, inputTokens: 5000, outputTokens: 800,
    provider: "openrouter", model: "anthropic/claude-haiku-4-5",
  } as CallResult;
};

const PRICE = { inputPerToken: 1 / 1_000_000, outputPerToken: 5 / 1_000_000 };

const run = (supabase: SupabaseClient, store?: ArtifactStore, orgId = ORG_A) =>
  ocrDocument({
    supabase, documentId: DOC, orgId, projectId: null,
    pages: PAGES, modelId: "openrouter-claude-haiku-4-5", price: PRICE,
    deps: { call: fakeCall }, store,
  });

console.log("\nKarant — paid-response cache, runner wiring\n");

// --- 1. cold run buys and stores -------------------------------------------
{
  const m = memStore(); const db = fakeDb(m.objects);
  vendorCalls = 0;
  const { result, chunks } = await run(db.supabase, m.store);

  check("cold run buys every page", vendorCalls === 3, `${vendorCalls} vendor call(s)`);
  check("cold run stores an artifact per page", m.stats().puts === 3, `${m.stats().puts} object(s)`);
  check("cold run reports nothing reused", result.reused === 0);
  check("cold run spent money", result.usdSpent > 0, `$${result.usdSpent.toFixed(4)}`);
  check("cold run produced chunks", chunks.length > 0, `${chunks.length} chunk(s)`);

  // --- 2. the second run over identical bytes ------------------------------
  vendorCalls = 0;
  const before = db.stats().usageCreated;
  const second = await run(db.supabase, m.store);

  check("re-run makes ZERO vendor calls", vendorCalls === 0, `${vendorCalls} vendor call(s)`);
  check("re-run reports every page reused", second.result.reused === 3, `${second.result.reused}/3`);
  check("re-run spends nothing", second.result.usdSpent === 0, `$${second.result.usdSpent}`);
  check("re-run writes no new ledger line", db.stats().usageCreated === before);
  check("re-run produces the same chunks",
    second.chunks.length === chunks.length &&
    second.chunks.every((c, i) => c.text === chunks[i].text),
    `${second.chunks.length} vs ${chunks.length}`);

  // --- 3. a parser change must MISS, not be served stale output ------------
  vendorCalls = 0;
  const bumped = await ocrDocument({
    supabase: db.supabase, documentId: DOC, orgId: ORG_A, projectId: null,
    pages: PAGES, modelId: "openrouter-claude-haiku-4-5", price: PRICE,
    deps: { call: fakeCall },
    // Simulates a version bump by writing under a key the runner will not find.
    store: {
      get: async (k) => (k.includes(VISION_OCR_VERSION) ? null : m.objects.get(k) ?? null),
      put: m.store.put,
    },
  });
  check("a cache whose payload is gone re-buys rather than returning nothing",
    vendorCalls === 3 && bumped.chunks.length === chunks.length,
    `${vendorCalls} vendor call(s)`);

  // --- 4. another tenant cannot read these artifacts -----------------------
  vendorCalls = 0;
  const other = await run(db.supabase, m.store, ORG_B);
  check("another org gets no cache hits", other.result.reused === 0 && vendorCalls === 3,
    `${other.result.reused} reused, ${vendorCalls} call(s)`);
}

// --- 5. a corrupt payload must re-buy, never be indexed ---------------------
{
  const m = memStore(); const db = fakeDb(m.objects);
  vendorCalls = 0;
  const first = await run(db.supabase, m.store);

  // Truncate every stored object, as an interrupted write would.
  for (const [k, v] of m.objects) m.objects.set(k, v.slice(0, 20));

  vendorCalls = 0;
  const second = await run(db.supabase, m.store);
  check("a truncated payload re-buys instead of indexing a JSON fragment",
    vendorCalls === 3 && second.result.reused === 0, `${vendorCalls} call(s)`);
  check("chunks after a corrupt payload are the real transcription",
    second.chunks.length === first.chunks.length &&
    second.chunks[0].text.includes("contractor"),
    second.chunks[0]?.text.slice(0, 40));
}

// --- 6. a storage failure must not abandon the document ---------------------
{
  const m = memStore(); const db = fakeDb(m.objects);
  await run(db.supabase, m.store);
  vendorCalls = 0;
  const angry: ArtifactStore = {
    get: async () => { throw new Error("R2 GET 503"); },
    put: async () => { throw new Error("R2 PUT 503"); },
  };
  const second = await run(db.supabase, angry);
  check("storage errors degrade to a re-buy, not a crash",
    vendorCalls === 3 && second.chunks.length > 0, `${second.chunks.length} chunk(s)`);
  check("the storage failure is reported, not swallowed",
    second.result.errors.some((e) => e.includes("artifact store failed")),
    `${second.result.errors.length} error(s)`);
}

/*
  --- 7. THE CANARY ---------------------------------------------------------

  Everything above shows the cache working. None of it shows that the cache is
  what makes the difference — the assertions would read identically if the
  runner had simply never called the vendor twice for some other reason.

  So: the same second run with NO store. The vendor must be called again, and
  `record_usage` must report the repeat as `created = false`, which is the whole
  problem — real money spent, and no ledger line anywhere to show it.
*/
{
  const m = memStore(); const db = fakeDb(m.objects);
  await run(db.supabase, undefined);
  const createdAfterFirst = db.stats().usageCreated;

  vendorCalls = 0;
  await run(db.supabase, undefined);

  check("CANARY: with no cache the vendor is paid a second time",
    vendorCalls === 3, `${vendorCalls} vendor call(s)`);
  check("CANARY: and record_usage records none of it",
    db.stats().usageCreated === createdAfterFirst && db.stats().usageReplayed === 3,
    `${db.stats().usageReplayed} replayed, ${db.stats().usageCreated - createdAfterFirst} new line(s)`);
  check("CANARY: no artifact was stored to prevent it",
    m.stats().puts === 0, `${m.stats().puts} object(s)`);
}

/*
  --- 8. CAPTIONING ---------------------------------------------------------

  The acceptance criterion names BOTH halves: re-chunking must re-pay neither
  extraction nor captioning. The captioning runner was wired in the same shape,
  and identical shape is not evidence.

  Real JPEGs, because `captionDocumentImages` calls `runCascade` itself and does
  not expose its measurement hook — so a fake byte array would be dropped as
  too small or low entropy and the run would caption nothing at all, passing
  every assertion below for the wrong reason. Deterministic noise: large enough
  to survive, distinct enough not to be read as near-duplicates of each other.
*/
{
  const sharp = (await import("sharp")).default;

  async function noiseJpeg(seed: number): Promise<Uint8Array> {
    const w = 800, h = 600;
    const raw = Buffer.alloc(w * h * 3);
    let x = (seed * 2654435761) >>> 0;
    for (let i = 0; i < raw.length; i++) {
      x = (x * 1664525 + 1013904223) >>> 0;
      raw[i] = x >>> 24;
    }
    return new Uint8Array(
      await sharp(raw, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 80 }).toBuffer(),
    );
  }

  const images = await Promise.all([1, 2, 3].map(async (n) => ({
    id: `img-${n}`, documentId: DOC, pageIndex: n - 1, imageIndex: 0,
    bytes: await noiseJpeg(n),
  })));

  const capRun = (supabase: SupabaseClient, store?: ArtifactStore) =>
    captionDocumentImages({
      supabase, documentId: DOC, orgId: ORG_A, projectId: null,
      images, modelId: "openrouter-claude-haiku-4-5", deps: { call: fakeCall }, store,
    });

  const m = memStore(); const db = fakeDb(m.objects);
  vendorCalls = 0;
  const first = await capRun(db.supabase, m.store);

  // If the cascade dropped everything, every assertion below is vacuous.
  check("caption: the cascade kept the test images",
    first.survivors === 3, `${first.survivors}/3 survivors`);
  check("caption: cold run buys every survivor",
    vendorCalls === first.survivors && vendorCalls > 0, `${vendorCalls} vendor call(s)`);
  check("caption: cold run stores an artifact per image",
    m.stats().puts === first.survivors, `${m.stats().puts} object(s)`);

  vendorCalls = 0;
  const createdBefore = db.stats().usageCreated;
  const second = await capRun(db.supabase, m.store);

  check("caption: re-run makes ZERO vendor calls", vendorCalls === 0, `${vendorCalls} vendor call(s)`);
  check("caption: re-run reports every image reused",
    second.reused === first.survivors, `${second.reused}/${first.survivors}`);
  check("caption: re-run spends nothing", second.usdSpent === 0, `$${second.usdSpent}`);
  check("caption: re-run writes no new ledger line", db.stats().usageCreated === createdBefore);
  check("caption: re-run returns the same captions",
    second.captions.length === first.captions.length &&
    second.captions.every((c, i) => c.caption === first.captions[i].caption),
    `${second.captions.length} vs ${first.captions.length}`);

  // The canary, again: without a store the second run pays and records nothing.
  const m2 = memStore(); const db2 = fakeDb(m2.objects);
  await capRun(db2.supabase, undefined);
  const created2 = db2.stats().usageCreated;
  vendorCalls = 0;
  await capRun(db2.supabase, undefined);
  check("caption CANARY: with no cache it is paid for twice and recorded once",
    vendorCalls === first.survivors && db2.stats().usageCreated === created2,
    `${vendorCalls} call(s), ${db2.stats().usageReplayed} ledger replay(s)`);

  check("caption artifacts carry their own version, separate from OCR",
    artifactKey("b".repeat(64), CAPTION_VERSION).includes(CAPTION_VERSION) &&
    CAPTION_VERSION !== VISION_OCR_VERSION, CAPTION_VERSION);
}

// A key that does not include the version would collapse parser versions.
check("the artifact key carries the extractor version",
  artifactKey("a".repeat(64), VISION_OCR_VERSION).includes(VISION_OCR_VERSION),
  artifactKey("a".repeat(64), VISION_OCR_VERSION));

if (failed) { console.log("\nProblems:"); for (const p of problems) console.log(`  · ${p}`); }
summary({ name: "cache-checks", passed, failed });
