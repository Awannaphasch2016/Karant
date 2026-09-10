import pg from "pg";
import { createHash, createHmac } from "node:crypto";
import { writeFileSync } from "node:fs";
import { harvestPdf } from "../src/lib/ingest/images/harvest.ts";
import { findArtifact, sha256Hex } from "../src/lib/ingest/artifacts.ts";
import { VISION_OCR_VERSION } from "../src/lib/ingest/ocr/vision-ocr.ts";
import { makeR2Store } from "./r2-store.mts";
import { nfc } from "../src/lib/ingest/normalise.ts";

/**
 * S0: "The vision comparison is recorded. Phase 1 ships all-Claude unless this
 * says otherwise."
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS CAN AND CANNOT SETTLE
 * ---------------------------------------------------------------------------
 *
 * There is NO GROUND TRUTH for these pages. Nobody has hand-transcribed a Thai
 * scan in this corpus, so nothing here measures accuracy in the strict sense and
 * this script does not pretend to. What it measures:
 *
 *   - **cost**, from the vendor's own `usage.cost`, not from our price constant
 *   - **volume**, how much text each model produced for the same page
 *   - **Thai ratio**, what share of it is actually Thai script — a model that
 *     summarises in English instead of transcribing scores near zero and is
 *     caught, which is the failure mode a language model has on this task
 *   - **agreement** with the Claude Haiku 4.5 baseline already in the artifact
 *     cache. Two independent models producing the same characters is weak
 *     evidence they are both right; a model far from the others is worth a look
 *
 * A model can win on all four and still be wrong. Read this as a screen, not a
 * verdict — the verdict needs a person reading a page.
 *
 * ---------------------------------------------------------------------------
 * THE BASELINE IS FREE
 * ---------------------------------------------------------------------------
 *
 * Haiku already transcribed these pages and the responses are in R2 under the
 * artifact cache. So the incumbent costs $0 to include, and only the challengers
 * are bought. That is the cache paying for itself in its first real use beyond
 * the pipeline.
 */

const CANDIDATES = [
  /*
    THE INCUMBENT IS BOUGHT TOO, ON THE SAME PAGES.

    The first run took Haiku's text free from storage and priced it at $0.00,
    which made every challenger look infinitely more expensive than the model it
    was competing with. A cost comparison where one row was paid for last week
    and the others today is not a comparison. The free row is still shown, as a
    consistency reference against the prior run.
  */
  "anthropic/claude-haiku-4.5",
  "qwen/qwen3-vl-32b-instruct",
  "qwen/qwen3-vl-8b-instruct",
  "qwen/qwen3-vl-235b-a22b-instruct",
];
const BASELINE = "anthropic/claude-haiku-4.5";

/** Bounded on purpose: this harvests page images, which is the memory-heavy part. */
const DOC_LIKE = process.argv.find((a) => a.startsWith("--doc="))?.split("=")[1] ?? "ขอบเขตงาน";
const PAGES = Number(process.argv.find((a) => a.startsWith("--pages="))?.split("=")[1] ?? 4);

const SYSTEM = [
  "You transcribe scanned pages of Thai government procurement documents.",
  "Output the text exactly as printed, in reading order. This is a",
  "transcription, not a reading — do not summarise, explain, or comment.",
  "Do not correct spelling, grammar or terminology.",
  "Keep Thai numerals as Thai numerals. Do not convert Thai digits to Arabic digits.",
  "Where text is illegible, write [illegible]. Never guess.",
  "Output plain text only.",
].join("\n");

const key = process.env.OPENROUTER_API_KEY;
if (!key) { console.error("OPENROUTER_API_KEY is not set."); process.exit(1); }

const acct = process.env.R2_ACCOUNT_ID, ak = process.env.R2_ACCESS_KEY_ID;
const secret = process.env.R2_SECRET_ACCESS_KEY, bucket = process.env.R2_BUCKET_DOCUMENTS;
const host = `${acct}.r2.cloudflarestorage.com`;
function signGet(k: string) {
  const d = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const ds = d.slice(0, 8), h0 = "UNSIGNED-PAYLOAD", path = `/${bucket}/${k}`;
  const canon = ["GET", path, "", `host:${host}`, `x-amz-content-sha256:${h0}`,
    `x-amz-date:${d}`, "", "host;x-amz-content-sha256;x-amz-date", h0].join("\n");
  const scope = `${ds}/auto/s3/aws4_request`;
  const ts = ["AWS4-HMAC-SHA256", d, scope, createHash("sha256").update(canon).digest("hex")].join("\n");
  const h = (kk: string | Buffer, x: string) => createHmac("sha256", kk).update(x).digest();
  const sk = h(h(h(h(`AWS4${secret}`, ds), "auto"), "s3"), "aws4_request");
  return { url: `https://${host}${path}`, headers: {
    "x-amz-date": d, "x-amz-content-sha256": h0,
    Authorization: `AWS4-HMAC-SHA256 Credential=${ak}/${scope}, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=${createHmac("sha256", sk).update(ts).digest("hex")}` } };
}

const thaiRatio = (t: string) => {
  const chars = Array.from(t).filter((ch) => /\S/.test(ch));
  if (!chars.length) return 0;
  // guard-allow:no-thai-in-ui — Unicode Thai block, a character class not a label
  return chars.filter((ch) => /[฀-๿]/.test(ch)).length / chars.length;
};

/** Character 3-gram overlap. Crude, but it does not need a tokeniser for Thai. */
function similarity(a: string, b: string): number {
  const grams = (t: string) => {
    const arr = Array.from(nfc(t).replace(/\s+/g, ""));
    const set = new Set<string>();
    for (let i = 0; i + 3 <= arr.length; i++) set.add(arr.slice(i, i + 3).join(""));
    return set;
  };
  const A = grams(a), B = grams(b);
  if (!A.size || !B.size) return 0;
  let hit = 0;
  for (const g of A) if (B.has(g)) hit++;
  return hit / Math.max(A.size, B.size);
}

async function callVision(model: string, b64: string) {
  const r = await fetch("https://openrouter.ai/api/v1/messages", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "content-type": "application/json",
      "anthropic-version": "2023-06-01", "X-Title": "Karant" },
    body: JSON.stringify({
      model, max_tokens: 8000, system: SYSTEM,
      messages: [{ role: "user", content: [
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: b64 } },
        { type: "text", text: "Transcribe this page." },
      ] }],
    }),
  });
  if (!r.ok) return { ok: false as const, error: `${r.status} ${(await r.text()).slice(0, 90)}` };
  const b = await r.json();
  const text = (b.content ?? []).filter((x: any) => x.type === "text").map((x: any) => x.text).join("").trim();
  return { ok: true as const, text, cost: b.usage?.cost as number | undefined,
    inTok: b.usage?.input_tokens ?? 0, outTok: b.usage?.output_tokens ?? 0 };
}

const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
await c.connect();

/*
  The artifact cache is reached through a SECURITY DEFINER function that refuses
  a null auth.uid(). Running as a bare connection raised 42501 from inside
  find_extraction_artifact — the cage doing its job, and the second time this
  session a script forgot it.
*/
const { rows: [me] } = await c.query(
  `select m.user_id from org_members m order by role_rank(m.role) desc limit 1`);
await c.query("begin");
await c.query("set local role authenticated");
await c.query("select set_config($1, $2, true)",
  ["request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);

const { rows: docs } = await c.query(
  `select id, org_id, filename, storage_key from documents
    where has_text_layer = false and filename like '%' || $1 || '%' limit 1`, [DOC_LIKE]);
if (!docs.length) { console.error(`No scan-only document matching ${DOC_LIKE}`); process.exit(1); }
const doc = docs[0];

const store = makeR2Store();
if (!store) { console.error("R2 is not configured — the free Haiku baseline lives there."); process.exit(1); }

console.log(`\nKarant — vision comparison\n`);
console.log(`  document: ${doc.filename}`);
console.log(`  pages   : first ${PAGES}\n`);

const req = signGet(doc.storage_key);
const bytes = new Uint8Array(await (await fetch(req.url, { headers: req.headers })).arrayBuffer());
const { images } = await harvestPdf(bytes, doc.id);

const sharp = (await import("sharp")).default;
const raws = images.filter((i) => i.raw).sort((a, b) => a.pageIndex - b.pageIndex).slice(0, PAGES);

type Row = { model: string; pages: number; chars: number; thai: number; illegible: number; cost: number; sim: number };
const totals = new Map<string, Row>();
const bump = (m: string) => {
  if (!totals.has(m)) totals.set(m, { model: m, pages: 0, chars: 0, thai: 0, illegible: 0, cost: 0, sim: 0 });
  return totals.get(m)!;
};

const perPage: any[] = [];

for (const img of raws) {
  const encoded = await sharp(Buffer.from(img.bytes), {
    raw: { width: img.raw!.width, height: img.raw!.height, channels: img.raw!.channels },
  }).resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
  const b64 = encoded.toString("base64");

  /*
    The incumbent, free. Identical encode parameters to `s4-ocr-run.mts`, which
    is what makes the sha256 match the artifact already stored.
  */
  const sha = sha256Hex(new Uint8Array(encoded));
  const raw = await findArtifact({
    supabase: { rpc: async (_n: string, p: any) => {
      const { rows } = await c.query(
        `select * from find_extraction_artifact(p_org_id => $1, p_sha256 => $2, p_extractor_version => $3)`,
        [p.p_org_id, p.p_sha256, p.p_extractor_version]);
      return { data: rows, error: null };
    } } as never,
    orgId: doc.org_id, sha256: sha, version: VISION_OCR_VERSION, store,
  });
  let baseText = raw ? (JSON.parse(raw).text as string) : "";
  let baseSource = raw ? "artifact cache (free)" : "";

  /*
    FALL BACK TO THE STORED CHUNKS.

    The artifact cache is only as old as the cache: it was built today, so it
    holds the one document that has been transcribed since. Every other
    scan-only document was read BEFORE it existed and has no artifact — which
    made the incumbent vanish from the comparison entirely, leaving three
    challengers scored against nothing.

    The chunks are the same Haiku transcription after chunking, so they are a
    legitimate baseline for a text comparison even though they are parser output
    rather than the raw response. Re-buying the baseline instead would spend
    money to recover text already sitting in the database.
  */
  if (!baseText) {
    const { rows: ch } = await c.query(
      `select k.text from chunks k
        where k.document_id = $1 and (k.anchor->>'page_index')::int = $2
        order by k.ordinal`, [doc.id, img.pageIndex]);
    if (ch.length) {
      baseText = ch.map((r) => r.text as string).join("\n");
      baseSource = "stored chunks (free)";
    }
  }

  if (baseText) {
    const r = bump(`${BASELINE} [${baseSource}]`);
    r.pages++; r.chars += Array.from(baseText).length;
    r.thai += thaiRatio(baseText); r.illegible += (baseText.match(/\[illegible\]/g) ?? []).length;
    r.sim += 1;
  }

  for (const model of CANDIDATES) {
    const res = await callVision(model, b64);
    if (!res.ok) { console.log(`  page ${img.pageIndex + 1} ${model}: ${res.error}`); continue; }
    const r = bump(model);
    r.pages++; r.chars += Array.from(res.text).length;
    r.thai += thaiRatio(res.text);
    r.illegible += (res.text.match(/\[illegible\]/g) ?? []).length;
    r.cost += res.cost ?? 0;
    r.sim += baseText ? similarity(baseText, res.text) : 0;
    perPage.push({ page: img.pageIndex, model, chars: Array.from(res.text).length,
      thai: Number(thaiRatio(res.text).toFixed(3)), cost: res.cost,
      sim: baseText ? Number(similarity(baseText, res.text).toFixed(3)) : null });
  }
  console.log(`  page ${img.pageIndex + 1} done`);
}

console.log(`\n  ${"model".padEnd(40)} ${"pages".padStart(5)} ${"chars".padStart(7)} ${"thai%".padStart(6)} ${"illeg".padStart(6)} ${"vs base".padStart(8)} ${"cost".padStart(10)}`);
for (const r of totals.values()) {
  console.log(`  ${r.model.padEnd(40)} ${String(r.pages).padStart(5)} ${String(r.chars).padStart(7)} ` +
    `${((r.thai / Math.max(1, r.pages)) * 100).toFixed(1).padStart(6)} ${String(r.illegible).padStart(6)} ` +
    `${(r.sim / Math.max(1, r.pages)).toFixed(3).padStart(8)} $${r.cost.toFixed(6).padStart(9)}`);
}

const out = {
  recorded_at_corpus: `${doc.filename}, first ${PAGES} page(s)`,
  baseline: BASELINE,
  caveat: "No ground truth exists for these pages. Cost is vendor-reported; " +
    "similarity is character 3-gram overlap against the cached Claude baseline, " +
    "which is not a correctness measure. A screen, not a verdict.",
  totals: [...totals.values()],
  per_page: perPage,
};
writeFileSync("eval/vision-comparison.json", JSON.stringify(out, null, 2) + "\n", "utf-8");
console.log(`\n  written to eval/vision-comparison.json`);
console.log(`  ! No ground truth. Cost is measured; accuracy is not.`);

await c.query("rollback");
await c.end();
