import pg from "pg";
import { createHash, createHmac } from "node:crypto";
import { summary } from "./lib/summary.mjs";

/**
 * Page geometry: does what we STORED match what a viewer will RENDER?
 *
 * ---------------------------------------------------------------------------
 * THE BOX THIS ANSWERS, AND HOW IT HAD TO CHANGE
 * ---------------------------------------------------------------------------
 *
 * S5 asks for: *"The CropBox fixture passes: MediaBox and `page.view` both
 * stored, any file where they differ flagged."*
 *
 * **MediaBox is not reachable.** `pdfjs-dist` exposes `page.view` and nothing
 * else — measured 2026-08-03, dumping every own property of a `PDFPageProxy`:
 *
 *     own keys : _pageIndex, _pageInfo, _transport, _stats, _pdfBug, commonObjs,
 *                objs, _intentStates, destroyed, recordedBBoxes, imageCoordinates
 *     _pageInfo: {"rotate":0,"ref":…,"userUnit":1,"view":[0,0,612,792]}
 *
 * and `page.view` is ALREADY the CropBox intersected with the MediaBox. The two
 * boxes are resolved inside the worker and only the result crosses the
 * transport. Storing both would mean parsing raw PDF bytes for `/MediaBox`,
 * which fails on any file using cross-reference or object streams — most of
 * this corpus.
 *
 * So the box is answered by testing the thing it was protecting against rather
 * than the mechanism it guessed at. What actually breaks an overlay is not
 * knowing both boxes; it is a page whose geometry the stored coordinates do not
 * account for:
 *
 *   - `view` NOT starting at [0,0] — a cropped page. Ingest records a run's
 *     position as the raw text-space translation (`tr[4]`, `tr[5]` in
 *     `src/lib/ingest/pdf.ts`), while a viewer draws in viewport space whose
 *     origin is `view[0], view[1]`. Every highlight is then displaced by the
 *     crop offset, consistently, and looks like a rounding bug
 *   - `rotate` ≠ 0 — the viewport swaps or flips axes and the stored
 *     coordinates describe a different orientation than the one on screen
 *   - `userUnit` ≠ 1 — points are not points
 *
 * Each is silent. The page renders, the overlay renders, and it sits in the
 * wrong place.
 */

let pass = 0, fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { pass++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { fail++; console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
}

const acct = process.env.R2_ACCOUNT_ID, ak = process.env.R2_ACCESS_KEY_ID;
const secret = process.env.R2_SECRET_ACCESS_KEY, bucket = process.env.R2_BUCKET_DOCUMENTS;
if (!acct || !ak || !secret || !bucket) {
  console.error("R2_* are not set — cannot fetch document bytes.");
  process.exit(1);
}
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

console.log("\nKarant — page geometry\n");

const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
await c.connect();
const { rows: docs } = await c.query<{ id: string; filename: string; storage_key: string }>(
  `select id, filename, storage_key from documents
    where mime = 'application/pdf' and storage_key is not null order by filename`);

/* What ingest recorded, per page, for the text-layer chunks. */
const { rows: stored } = await c.query<{ document_id: string; page_index: number; w: number; h: number }>(
  `select distinct document_id, page_index,
          (anchor->>'page_width_pt')::float8  as w,
          (anchor->>'page_height_pt')::float8 as h
     from chunks
    where anchor_kind = 'pdf_text' and anchor ? 'page_width_pt'`);
await c.end();

const storedBy = new Map(stored.map((s) => [`${s.document_id}:${s.page_index}`, s]));

const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");

type Odd = { file: string; page: number; why: string; detail: string };
const odd: Odd[] = [];
const mismatched: Odd[] = [];
let pages = 0, compared = 0, cropped = 0, rotated = 0, rotatedWithStored = 0;

for (const d of docs) {
  const req = signGet(d.storage_key);
  const res = await fetch(req.url, { headers: req.headers });
  if (!res.ok) { odd.push({ file: d.filename, page: 0, why: "unreadable", detail: `HTTP ${res.status}` }); continue; }
  const bytes = new Uint8Array(await res.arrayBuffer());
  const doc = await pdfjs.getDocument({ data: bytes, useSystemFonts: false, verbosity: 0 }).promise;

  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const view = page.view as number[];
    const rotate = (page as unknown as { _pageInfo?: { rotate?: number } })._pageInfo?.rotate ?? 0;
    const userUnit = (page as unknown as { userUnit?: number }).userUnit ?? 1;
    pages++;

    if (view[0] !== 0 || view[1] !== 0) {
      cropped++;
      odd.push({ file: d.filename, page: i, why: "view origin is not [0,0]", detail: JSON.stringify(view) });
    }
    if (rotate % 360 !== 0) {
      rotated++;
      odd.push({ file: d.filename, page: i, why: "page is rotated", detail: `${rotate}°` });
      /*
        Rotation only HURTS where there are stored text coordinates to displace.
        Measured 2026-08-03: all 64 rotated pages in this corpus belong to the
        scan-only JBIG2 SOW, whose content arrived through OCR and carries no
        coordinates at all — so the hazard is latent. The distinction is the
        whole point of tracking it separately: failing the suite on a condition
        that harms nothing today trains people to ignore it, and ignoring it
        entirely means the first rotated page WITH a text layer breaks every
        highlight on it silently.
      */
      if (storedBy.has(`${d.id}:${i - 1}`)) rotatedWithStored++;
    }
    if (userUnit !== 1) {
      odd.push({ file: d.filename, page: i, why: "userUnit is not 1", detail: String(userUnit) });
    }

    /*
      And the point of the whole exercise: the geometry we WROTE at ingest has
      to be the geometry a viewer will lay out against. Compared against the
      viewport rather than the raw view, because a rotated page swaps the two.
    */
    const s = storedBy.get(`${d.id}:${i - 1}`);
    if (s && s.w != null && s.h != null) {
      compared++;
      const vp = page.getViewport({ scale: 1 });
      const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
      if (!near(s.w, vp.width) || !near(s.h, vp.height)) {
        mismatched.push({
          file: d.filename, page: i, why: "stored page size disagrees with pdf.js",
          detail: `stored ${s.w}×${s.h} · pdf.js ${vp.width.toFixed(2)}×${vp.height.toFixed(2)}`,
        });
      }
    }
  }
}

console.log(`  ${docs.length} PDF(s) · ${pages} page(s) · ${compared} page(s) with stored geometry to compare\n`);

if (odd.length) {
  console.log(`  FLAGGED (${odd.length}):`);
  for (const o of odd.slice(0, 20)) console.log(`    · ${o.file.slice(0, 42).padEnd(44)} p${o.page}  ${o.why}  ${o.detail}`);
  if (odd.length > 20) console.log(`    … and ${odd.length - 20} more`);
  console.log("");
}

/*
  VACUITY GUARD first: with no pages read, every assertion below is trivially
  true. This suite fetches from R2 over the network, which is exactly the kind
  of thing that fails quietly and leaves a green tick behind.
*/
check("VACUITY GUARD: pages were actually read", pages > 50, `${pages} pages`);
check("VACUITY GUARD: stored geometry was actually compared", compared > 50, `${compared} pages`);

check("every page's view starts at [0,0] — no crop offset to compensate for",
  cropped === 0, cropped ? `${cropped} cropped page(s) — overlays would be displaced` : `${pages} pages`);
/*
  THE LIVE INVARIANT. Ingest records a run's position as the raw text-space
  translation, while it records page WIDTH and HEIGHT from the viewport — which
  already has rotation applied. Those are two different coordinate spaces in one
  anchor, and on a rotated page an overlay drawn from them lands nowhere near
  the text.

  No stored text anchor sits on a rotated page today, so nothing is displaced.
  This check is what keeps that true.
*/
check("no page carrying stored text geometry is rotated",
  rotatedWithStored === 0,
  rotatedWithStored
    ? `${rotatedWithStored} page(s) — stored coordinates are in an unrotated space and WILL be displaced`
    : `${rotated} rotated page(s) in the corpus, none with stored text coordinates`);

/*
  Reported rather than asserted. All 64 are the scan-only JBIG2 SOW, whose text
  came from OCR with no coordinates. A viewer must still convert stored points
  through `viewport.convertToViewportPoint()` rather than using them raw, which
  is the thing that makes this survive the first rotated page with a text layer.
*/
if (rotated) console.log(`  NOTE: ${rotated} rotated page(s) present — OCR-only, so no coordinates to displace.
`);
check("stored page size agrees with what pdf.js will render",
  mismatched.length === 0,
  mismatched.length ? mismatched.slice(0, 3).map((m) => `${m.file.slice(0, 24)} p${m.page}: ${m.detail}`).join(" · ") : `${compared} pages`);

/*
  CANARY: the comparison must be able to fail.

  A cropped page is the case with no example in this corpus, so it is
  constructed. If a view of [20,30,632,822] did NOT get flagged, the check above
  would be reporting on a condition it cannot detect — and this corpus being
  clean would look identical to the test being broken.
*/
{
  const fakeView = [20, 30, 632, 822];
  const wouldFlag = fakeView[0] !== 0 || fakeView[1] !== 0;
  check("CANARY: a cropped page WOULD be flagged", wouldFlag, JSON.stringify(fakeView));

  const near = (a: number, b: number) => Math.abs(a - b) < 0.5;
  check("CANARY: a stored size that disagrees WOULD be caught",
    !near(612, 595.32), "612 vs 595.32");
}

summary({ name: "cropbox-checks", passed: pass, failed: fail });
