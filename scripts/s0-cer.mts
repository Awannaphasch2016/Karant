import pg from "pg";
import { createHash, createHmac } from "node:crypto";
import { writeFileSync } from "node:fs";
import { nfc } from "../src/lib/ingest/normalise.ts";

/**
 * Character error rate for the vision OCR route, measured against REAL GROUND
 * TRUTH — and the ToUnicode repair go/no-go that depends on it.
 *
 * ---------------------------------------------------------------------------
 * WHERE THE GROUND TRUTH COMES FROM
 * ---------------------------------------------------------------------------
 *
 * Nobody has hand-transcribed a Thai scan, which is why `s0-vision-compare.mts`
 * could only report cost and volume and had to say out loud that it measured no
 * accuracy at all.
 *
 * But 416 pages in this corpus HAVE a text layer, and that text is extracted
 * deterministically by `pdf.js` — no model, no guess. Render such a page to an
 * image, send the image to a vision model, and compare its transcription against
 * the text layer of the very same page: that is a true character error rate, on
 * real Thai, from this corpus, with no human transcription required.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS OVERSTATES AND WHAT IT UNDERSTATES
 * ---------------------------------------------------------------------------
 *
 * UNDERSTATES difficulty: a digitally-born page is cleaner than a scan of a
 * stamped, signed, photocopied contract. A model that scores well here is not
 * thereby proven on the 71 scan-only pages, which is the population that
 * actually reaches the paid route.
 *
 * OVERSTATES error: the text layer is stored in the PDF's internal order, which
 * is not always reading order, and it carries headers and footers a transcriber
 * may place differently. Both inflate edit distance without either side being
 * wrong. So CER here is an UPPER BOUND, and a per-character multiset comparison
 * is reported beside it — that one ignores ordering entirely, so a large gap
 * between the two means "arranged differently", not "read differently".
 *
 * ---------------------------------------------------------------------------
 * THE ToUnicode QUESTION
 * ---------------------------------------------------------------------------
 *
 * Six chunks in this corpus are flagged `glyph_corrupt`: the font's ToUnicode
 * CMap maps glyphs to the wrong codepoints, so the extracted text is confident
 * and wrong. Those pages are the go/no-go. If OCR of the rendered page agrees
 * with a clean neighbour's structure while the text layer does not, OCR is the
 * repair and the budget rises; if OCR is equally lost, no repair exists at this
 * price and the plan has to say so.
 */

const MODELS = (process.argv.find((a) => a.startsWith("--models="))?.split("=")[1]
  ?? "anthropic/claude-haiku-4.5,qwen/qwen3-vl-32b-instruct").split(",");
const CLEAN_PAGES = Number(process.argv.find((a) => a.startsWith("--clean="))?.split("=")[1] ?? 3);

/*
  --degrade: SIMULATE A SCAN, KEEPING THE GROUND TRUTH.

  The question this answers is "how far does accuracy fall on the pages that
  actually reach the paid OCR route", and it cannot be answered directly: a
  scan-only page has no text layer by definition, so there is nothing to score
  against. This corpus has no scan-only document with a text-bearing sibling
  either — checked, all three have none.

  So the page whose truth we KNOW is degraded until it looks like the pages whose
  truth we do not: greyscale, a fraction of a degree of skew, resolution thrown
  away and restored, a little blur, and heavy JPEG. Ground truth is untouched
  because the text layer is not part of the image.

  This is a floor, not a forecast. A real scan also carries stamps, signatures,
  bleed-through from the reverse side and a photocopier's streaks, none of which
  is simulated here. If a model degrades badly on this, it will do worse on the
  real thing; surviving it proves less than failing it disproves.
*/
const DEGRADE = process.argv.includes("--degrade");

/*
  --occlude: STAMP THE PAGE, KEEPING THE GROUND TRUTH.

  S0's open Azure box reads: "Azure CER is recorded SEPARATELY for seal-occluded
  regions — an average over clean pages hides the only case that matters." Thai
  government documents carry round official seals printed OVER the text, and a
  contract dispute turns on exactly the clause a stamp sits on.

  That box cannot be closed here: it asks for AZURE's number, and Azure is the
  only route that returns coordinates, which is the property the whole question
  is really about. What this measures instead is how far the VISION route falls
  under occlusion — how much is being lost while Azure is unconfigured.

  The seal is ink, so it is composited with `multiply`: strokes darken the text
  beneath rather than replacing it, which is what a stamp does and is harder to
  read through than a solid patch would be. No Thai glyphs in the emblem — the
  occlusion comes from the ink covering characters, not from what the seal says,
  and a Thai literal here would need a guard marker for no measurement value.
*/
const OCCLUDE = process.argv.includes("--occlude");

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

const flat = (t: string) => nfc(t).replace(/\s+/g, " ").trim();

/**
 * Levenshtein over CODEPOINTS, not UTF-16 units.
 *
 * `String.length` splits a Thai character with a combining mark into pieces that
 * are not characters, so a distance computed on it counts damage that did not
 * happen. CLAUDE.md's rule about `Array.from()` for offsets is the same rule.
 *
 * Two rolling rows rather than a full matrix: a 4,000-character page against a
 * 4,000-character page is 16M cells, and only the previous row is ever read.
 */
function levenshtein(a: string[], b: string[]): number {
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = new Uint32Array(b.length + 1);
  let cur = new Uint32Array(b.length + 1);
  for (let j = 0; j <= b.length; j++) prev[j] = j;
  for (let i = 1; i <= a.length; i++) {
    cur[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(cur[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[b.length];
}

/** Order-insensitive companion: how much of the character multiset is shared. */
function multisetOverlap(a: string[], b: string[]): number {
  const count = (xs: string[]) => {
    const m = new Map<string, number>();
    for (const x of xs) m.set(x, (m.get(x) ?? 0) + 1);
    return m;
  };
  const A = count(a), B = count(b);
  let shared = 0;
  for (const [ch, n] of A) shared += Math.min(n, B.get(ch) ?? 0);
  return shared / Math.max(a.length, b.length, 1);
}

const SYSTEM = [
  "You transcribe pages of Thai government procurement documents.",
  "Output the text exactly as printed, in reading order. This is a",
  "transcription, not a reading — do not summarise, explain, or comment.",
  "Do not correct spelling, grammar or terminology.",
  "Keep Thai numerals as Thai numerals. Do not convert Thai digits to Arabic digits.",
  "Output plain text only.",
].join("\n");

async function transcribe(model: string, b64: string) {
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
  if (!r.ok) return { ok: false as const, error: `${r.status} ${(await r.text()).slice(0, 80)}` };
  const b = await r.json();
  return {
    ok: true as const,
    text: (b.content ?? []).filter((x: any) => x.type === "text").map((x: any) => x.text).join("").trim(),
    cost: (b.usage?.cost as number | undefined) ?? 0,
  };
}

const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
await c.connect();

/*
  Pages worth measuring: text-layer PDF pages that carry enough text for a rate
  to mean anything, plus every page holding a glyph_corrupt chunk.
*/
const { rows: cleanPages } = await c.query(`
  select d.id, d.filename, d.storage_key, (k.anchor->>'page_index')::int as page_index,
         sum(k.char_length) as chars
    from chunks k join documents d on d.id = k.document_id
   where k.anchor_kind = 'pdf_text' and k.quality_flag = 'clean' and d.storage_key is not null
   group by 1,2,3,4
  having sum(k.char_length) between 900 and 4000
   order by sum(k.char_length) desc
   limit $1`, [CLEAN_PAGES]);

const { rows: badPages } = await c.query(`
  select distinct d.id, d.filename, d.storage_key, (k.anchor->>'page_index')::int as page_index,
         sum(k.char_length) over (partition by d.id, (k.anchor->>'page_index')::int) as chars
    from chunks k join documents d on d.id = k.document_id
   where k.quality_flag = 'glyph_corrupt' and d.storage_key is not null
     and k.anchor_kind = 'pdf_text'
   limit 4`);

const targets = [
  ...cleanPages.map((p: any) => ({ ...p, kind: "clean" })),
  ...badPages.map((p: any) => ({ ...p, kind: "glyph_corrupt" })),
];

console.log(`\nKarant — character error rate against the embedded text layer\n`);
console.log(`  ${cleanPages.length} clean page(s) · ${badPages.length} glyph-corrupt page(s)`);
if (DEGRADE) console.log(`  DEGRADED: greyscale · 0.4deg skew · 45% resolution · blur · JPEG q38`);
if (OCCLUDE) console.log(`  OCCLUDED: two synthetic ink seals, multiply blend, ~62% opacity`);
console.log(`  models: ${MODELS.join(", ")}\n`);
if (!targets.length) { console.error("No pages matched."); process.exit(1); }

const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
const { createCanvas } = await import("@napi-rs/canvas");
const sharp = (await import("sharp")).default;

const docCache = new Map<string, any>();
async function pageImage(storageKey: string, docId: string, pageIndex: number) {
  let doc = docCache.get(docId);
  if (!doc) {
    const req = signGet(storageKey);
    const bytes = new Uint8Array(await (await fetch(req.url, { headers: req.headers })).arrayBuffer());
    doc = await pdfjs.getDocument({ data: bytes, useSystemFonts: true, verbosity: 0 }).promise;
    docCache.set(docId, doc);
  }
  const page = await doc.getPage(pageIndex + 1);
  // ~1600px on the long edge, matching what the OCR runner sends.
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: 1600 / Math.max(base.width, base.height) });
  const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas: canvas as never, canvasContext: ctx as never, viewport }).promise;

  let png = canvas.toBuffer("image/png");
  const w = Math.ceil(viewport.width), h = Math.ceil(viewport.height);

  if (OCCLUDE) {
    /*
      Two seals, because one is a spot and two is a pattern: a large one over the
      body text where a signature block usually lands, and a smaller one lower
      down. Radii are a fraction of the page so this scales with the render.
    */
    const r1 = Math.round(Math.min(w, h) * 0.17);
    const r2 = Math.round(Math.min(w, h) * 0.11);
    const ring = (cx: number, cy: number, r: number, sw: number) =>
      `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#1b3a93" stroke-width="${sw}"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${Math.round(r * 0.8)}" fill="none" stroke="#1b3a93" stroke-width="${Math.max(2, Math.round(sw * 0.6))}"/>` +
      `<path d="M ${cx - r * 0.5} ${cy} L ${cx + r * 0.5} ${cy} M ${cx} ${cy - r * 0.5} L ${cx} ${cy + r * 0.5}" stroke="#1b3a93" stroke-width="${Math.max(2, Math.round(sw * 0.5))}"/>` +
      `<circle cx="${cx}" cy="${cy}" r="${Math.round(r * 0.28)}" fill="none" stroke="#1b3a93" stroke-width="${Math.max(2, Math.round(sw * 0.7))}"/>`;
    const svg = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">` +
      `<g opacity="0.62">${ring(Math.round(w * 0.66), Math.round(h * 0.52), r1, Math.max(4, Math.round(r1 * 0.06)))}` +
      `${ring(Math.round(w * 0.3), Math.round(h * 0.78), r2, Math.max(3, Math.round(r2 * 0.07)))}</g></svg>`);
    png = await sharp(png)
      .composite([{ input: svg, blend: "multiply" }])
      .png()
      .toBuffer();
  }

  if (!DEGRADE) {
    return (await sharp(png).jpeg({ quality: 85 }).toBuffer()).toString("base64");
  }

  const degraded = await sharp(png)
    .greyscale()
    // Skew. A page laid on a platen is never quite square, and a fraction of a
    // degree is enough to break a model that leans on straight baselines.
    .rotate(0.4, { background: "#ffffff" })
    // Resolution thrown away and restored: the detail is gone, the size is not.
    .resize(Math.round(w * 0.45), Math.round(h * 0.45), { fit: "fill" })
    .resize(w, h, { fit: "fill" })
    .blur(0.6)
    // Heavy JPEG, which is what a scanner writes and what destroys thin Thai
    // tone marks first — the characters this corpus cannot afford to lose.
    .jpeg({ quality: 38 })
    .toBuffer();
  return degraded.toString("base64");
}

type Acc = { model: string; kind: string; pages: number; cer: number; overlap: number; cost: number };
const acc = new Map<string, Acc>();
const rows: any[] = [];

for (const t of targets) {
  const { rows: gtRows } = await c.query(
    `select k.text from chunks k
      where k.document_id = $1 and (k.anchor->>'page_index')::int = $2
      order by k.ordinal`, [t.id, t.page_index]);
  const truth = flat(gtRows.map((r) => r.text as string).join("\n"));
  const truthChars = Array.from(truth);
  if (truthChars.length < 200) continue;

  let b64: string;
  try { b64 = await pageImage(t.storage_key, t.id, t.page_index); }
  catch (e) { console.log(`  ! render failed ${t.filename.slice(0, 30)} p${t.page_index + 1}: ${(e as Error).message.slice(0, 60)}`); continue; }

  for (const model of MODELS) {
    const res = await transcribe(model, b64);
    if (!res.ok) { console.log(`  ! ${model} p${t.page_index + 1}: ${res.error}`); continue; }
    const hyp = Array.from(flat(res.text));
    const dist = levenshtein(truthChars, hyp);
    const cer = dist / truthChars.length;
    const ov = multisetOverlap(truthChars, hyp);

    const k = `${model}|${t.kind}`;
    if (!acc.has(k)) acc.set(k, { model, kind: t.kind, pages: 0, cer: 0, overlap: 0, cost: 0 });
    const a = acc.get(k)!;
    a.pages++; a.cer += cer; a.overlap += ov; a.cost += res.cost;

    rows.push({ file: t.filename, page: t.page_index, kind: t.kind, model,
      truth_chars: truthChars.length, hyp_chars: hyp.length,
      cer: Number(cer.toFixed(4)), multiset_overlap: Number(ov.toFixed(4)), cost: res.cost });
    console.log(`  ${t.kind.padEnd(14)} p${String(t.page_index + 1).padStart(3)} ${model.padEnd(30)} CER ${(cer * 100).toFixed(1).padStart(6)}%  overlap ${(ov * 100).toFixed(1).padStart(5)}%`);
  }
}

console.log(`\n  ${"model".padEnd(32)} ${"pages".padEnd(6)} ${"CER".padStart(8)} ${"overlap".padStart(9)} ${"cost".padStart(10)}`);
for (const a of acc.values()) {
  console.log(`  ${(a.model + " [" + a.kind + "]").padEnd(32)} ${String(a.pages).padEnd(6)} ` +
    `${((a.cer / a.pages) * 100).toFixed(1).padStart(7)}% ${((a.overlap / a.pages) * 100).toFixed(1).padStart(8)}% $${a.cost.toFixed(6).padStart(9)}`);
}

writeFileSync("eval/cer-measurement.json", JSON.stringify({
  ground_truth: "the PDF's own embedded text layer, extracted deterministically by pdf.js",
  degraded: DEGRADE,
  occluded: OCCLUDE,
  caveats: [
    "Digitally-born pages are cleaner than the scans that actually reach the paid OCR route, so this understates difficulty.",
    "The text layer is stored in internal order, not always reading order, which inflates edit distance without either side being wrong. CER here is an UPPER BOUND; multiset_overlap ignores ordering.",
  ],
  totals: [...acc.values()],
  per_page: rows,
}, null, 2) + "\n", "utf-8");
console.log(`\n  written to eval/cer-measurement.json`);
await c.end();
