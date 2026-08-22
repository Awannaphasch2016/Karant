#!/usr/bin/env node
/**
 * S4 — the free CPU filter cascade.
 *
 *   npm run cascade-checks
 *
 * SPRINTS.md S4: *"The filter cascade's real reduction is recorded per stage on
 * the 56-file corpus. Only 36.3% exact-repeat is measured; 78% end-to-end is a
 * model."*
 *
 * No credentials, no network, no database. Images are SYNTHESISED with `sharp`
 * so every stage has an input only it rejects — a cascade whose stages cannot
 * be told apart reports six numbers that are really one.
 *
 * The end-to-end −78% is NOT asserted here and cannot be: it is a model over
 * figures this pipeline has never seen, because figures come from Azure DI's
 * `output=figures` and those credentials are not configured. What is asserted
 * is that each stage does its own job and no other stage's.
 */
import sharp from "sharp";
import {
  runCascade, entropyBits, hammingHex, dHashFromGrey9x8, pHashFromGrey32,
  type CandidateImage,
} from "../src/lib/ingest/images/cascade.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0, failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

/** A solid rectangle — flat, therefore zero entropy. */
async function solid(w: number, h: number, rgb: [number, number, number]) {
  return new Uint8Array(await sharp({
    create: { width: w, height: h, channels: 3, background: { r: rgb[0], g: rgb[1], b: rgb[2] } },
  }).png().toBuffer());
}

/** Deterministic pseudo-noise — high entropy, distinct structure per seed. */
async function noise(w: number, h: number, seed: number) {
  const px = Buffer.alloc(w * h * 3);
  let s = seed >>> 0;
  for (let i = 0; i < px.length; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;         // LCG, so runs are reproducible
    px[i] = s >>> 24;
  }
  return new Uint8Array(await sharp(px, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer());
}

/**
 * A shape on a GRADIENT field — structured AND high-entropy.
 *
 * The gradient is not decoration. A two-tone image has a two-bin histogram and
 * therefore under 1 bit of entropy, so it is dropped at the blank-region gate
 * before the perceptual stages ever see it — which is exactly what happened to
 * the first version of these fixtures, and made the near-duplicate and logo
 * cases fail for a reason that had nothing to do with either.
 *
 * A gradient survives rescaling with its structure intact, which is what makes
 * it a fair test of dHash.
 */
async function shape(w: number, h: number, barX: number) {
  const px = Buffer.alloc(w * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 3;
      const g = Math.floor((x / w) * 200) + Math.floor((y / h) * 55);
      px[i] = g; px[i + 1] = g; px[i + 2] = g;
    }
  }
  for (let y = Math.floor(h * 0.2); y < Math.floor(h * 0.8); y++) {
    for (let x = barX; x < Math.min(w, barX + Math.floor(w * 0.25)); x++) {
      const i = (y * w + x) * 3;
      px[i] = 10; px[i + 1] = 10; px[i + 2] = 10;
    }
  }
  return new Uint8Array(await sharp(px, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer());
}

const img = (id: string, documentId: string, bytes: Uint8Array): CandidateImage =>
  ({ id, documentId, pageIndex: 0, imageIndex: 0, bytes });

// ---------------------------------------------------------------------------
console.log("\nThe primitives");
// ---------------------------------------------------------------------------

check("entropy of a flat histogram is zero",
  entropyBits([100, 0, 0, 0]) === 0, `${entropyBits([100, 0, 0, 0])} bits`);
check("entropy of a uniform 256-bin histogram is 8 bits",
  Math.abs(entropyBits(new Array(256).fill(1)) - 8) < 1e-9,
  `${entropyBits(new Array(256).fill(1)).toFixed(3)} bits`);
check("hamming distance of identical hashes is zero",
  hammingHex("abcd1234", "abcd1234") === 0);
check("hamming distance counts BITS, not characters",
  hammingHex("0", "f") === 4, `0 vs f -> ${hammingHex("0", "f")} bits`);
check("hashes of different lengths never compare as near",
  hammingHex("abcd", "abcdef") > 64);

/*
  pHash thresholds on the MEDIAN, not the mean. A logo is mostly one flat
  colour, so its DCT is dominated by a few extreme coefficients and the mean
  sits outside the bulk of them — every logo would hash to nearly all zeros and
  therefore to each other.
*/
const flatGrey = new Uint8Array(32 * 32).fill(200);
const flatHash = pHashFromGrey32(flatGrey);
const structured = new Uint8Array(32 * 32);
for (let i = 0; i < structured.length; i++) structured[i] = (i % 32) < 16 ? 30 : 220;
check("pHash of a flat field differs from pHash of a structured one",
  flatHash !== pHashFromGrey32(structured),
  `${flatHash.slice(0, 8)}… vs ${pHashFromGrey32(structured).slice(0, 8)}…`);

const g98a = new Uint8Array(9 * 8);
for (let i = 0; i < g98a.length; i++) g98a[i] = i % 9 < 4 ? 10 : 240;
check("dHash is 16 hex characters — 64 bits",
  dHashFromGrey9x8(g98a).length === 16, dHashFromGrey9x8(g98a));

// ---------------------------------------------------------------------------
console.log("\nEach stage rejects what only it rejects");
// ---------------------------------------------------------------------------

/*
  ONE INPUT PER STAGE, EACH DESIGNED TO PASS EVERY OTHER STAGE.

  If a small image were also blank, "too_small" and "low_entropy" would both
  claim it and the per-stage numbers would depend on ordering rather than on the
  corpus. Every fixture below is built to fall at exactly one gate.
*/
const big1 = await noise(400, 300, 1);
const big2 = await noise(400, 300, 2);

const cases: CandidateImage[] = [
  img("keep-a", "doc1", big1),
  img("dup-of-a", "doc1", big1),                          // stage 1: byte-identical
  img("keep-b", "doc2", big2),
  img("tiny", "doc3", await noise(32, 32, 3)),            // stage 2: high entropy, too small
  img("rule-line", "doc3", await noise(900, 70, 4)),      // stage 3: clears the 64px floor, aspect 12.9:1
  img("blank", "doc3", await solid(400, 300, [255, 255, 255])), // stage 4: big, square-ish, flat
];

const r = await runCascade(cases);
const by = (id: string) => r.decisions.find((d) => d.id === id)!;

check("a byte-identical image is dropped at exact_duplicate",
  by("dup-of-a").stage === "exact_duplicate" && by("dup-of-a").representativeId === "keep-a",
  `-> ${by("dup-of-a").stage}, represented by ${by("dup-of-a").representativeId}`);

check("a 32x32 image is dropped at too_small, not at entropy",
  by("tiny").stage === "too_small", `-> ${by("tiny").stage}`);

check("a 600x20 rule line is dropped at aspect_extreme, not at too_small",
  by("rule-line").stage === "aspect_extreme", `-> ${by("rule-line").stage}`);

check("a flat white rectangle is dropped at low_entropy, not at aspect",
  by("blank").stage === "low_entropy", `-> ${by("blank").stage}`);

check("two genuinely different images BOTH survive",
  by("keep-a").keep && by("keep-b").keep,
  `keep-a=${by("keep-a").keep} keep-b=${by("keep-b").keep}`);

// ---------------------------------------------------------------------------
console.log("\nNear-duplicates and logos");
// ---------------------------------------------------------------------------

/*
  The same picture re-exported at a different size. Byte-different, so stage 1
  cannot catch it; visually the same, so stage 5 must.
*/
const original = await shape(400, 300, 100);
const rescaled = new Uint8Array(await sharp(Buffer.from(original)).resize(360, 270).png().toBuffer());

const nearCases = [img("orig", "doc1", original), img("rescaled", "doc1", rescaled)];  // same document
const nr = await runCascade(nearCases);
const near = nr.decisions.find((d) => d.id === "rescaled")!;
check("a rescaled copy is byte-DIFFERENT but caught as near_duplicate",
  near.stage === "near_duplicate" && near.representativeId === "orig",
  `sha ${nr.decisions.find((d) => d.id === "orig")!.sha256.slice(0, 8)} vs ${near.sha256.slice(0, 8)} -> ${near.stage}`);

/*
  A logo is defined by appearing across DISTINCT DOCUMENTS. The same header on
  141 pages of one manual is that document's furniture and belongs to stage 5;
  the same header in three separate files is corporate furniture.

  Fixtures are byte-different (re-encoded) so stage 1 cannot claim them, and
  visually identical so the pHash groups them.
*/
const logo = await shape(200, 200, 40);
const logoB = new Uint8Array(await sharp(Buffer.from(logo)).png({ compressionLevel: 1 }).toBuffer());
const logoC = new Uint8Array(await sharp(Buffer.from(logo)).png({ compressionLevel: 3 }).toBuffer());

const twoDocs = await runCascade([
  img("logo1", "docA", logo), img("logo2", "docB", logoB),
  img("other", "docA", big1),
]);
check("the same image in only TWO documents is not yet a logo — both survive",
  !twoDocs.decisions.some((d) => d.stage === "repeated_logo") &&
    twoDocs.decisions.filter((d) => d.keep).length === 3,
  `stages seen: ${[...new Set(twoDocs.decisions.map((d) => d.stage ?? "kept"))].join(", ")}`);

const threeDocs = await runCascade([
  img("logo1", "docA", logo), img("logo2", "docB", logoB), img("logo3", "docC", logoC),
  img("other", "docA", big1),
]);
const logoDrops = threeDocs.decisions.filter((d) => d.stage === "repeated_logo");
check("the same image across THREE documents is captioned once and referenced",
  logoDrops.length === 2 && logoDrops.every((d) => d.representativeId === "logo1"),
  `${logoDrops.length} dropped, all referencing ${logoDrops[0]?.representativeId}`);

// ---------------------------------------------------------------------------
console.log("\nThe per-stage report");
// ---------------------------------------------------------------------------

/*
  A single "dropped 78%" cannot be checked against anything. Per-stage numbers
  can — and they must account for the whole population, or a stage is silently
  losing images.
*/
const totalDropped = r.stages.filter((s) => s.stage !== "survived").reduce((n, s) => n + s.dropped, 0);
check("every input is accounted for — dropped + kept = input",
  totalDropped + r.kept === r.input,
  `${totalDropped} dropped + ${r.kept} kept = ${totalDropped + r.kept} of ${r.input}`);

check("every stage reports its own share of the ORIGINAL population",
  r.stages.every((s) => s.shareOfInput >= 0 && s.shareOfInput <= 1) &&
    Math.abs(r.stages.reduce((n, s) => n + s.shareOfInput, 0) - 1) < 1e-9,
  r.stages.filter((s) => s.dropped || s.stage === "survived")
    .map((s) => `${s.stage}=${(s.shareOfInput * 100).toFixed(0)}%`).join(" "));

check("a decision that drops an image always names the stage AND a reason",
  r.decisions.filter((d) => !d.keep).every((d) => Boolean(d.stage && d.reason)),
  `${r.decisions.filter((d) => !d.keep).length} drop(s), all explained`);

/*
  AN UNREADABLE IMAGE IS DROPPED, NOT KEPT "TO BE SAFE". Sending bytes sharp
  cannot decode to a vision model spends money to be told the same thing.
*/
const broken = await runCascade([img("garbage", "doc1", new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]))]);
check("an undecodable image is dropped with the decoder's own message",
  broken.kept === 0 && Boolean(broken.decisions[0].reason?.includes("Unreadable")),
  broken.decisions[0].reason?.slice(0, 56));

// ---------------------------------------------------------------------------
console.log("\nWhat is NOT proven here");
// ---------------------------------------------------------------------------
console.log("  \x1b[33mNOT PROVEN\x1b[0m  the −78% reduction (1,658 -> ~363).");
console.log("            That is a MODEL over figures this pipeline has never seen.");
console.log("            Figures come from Azure DI `output=figures`; AZURE_DOCINTEL_*");
console.log("            is blank, so no real image has ever entered this cascade.");
console.log("            SPRINTS.md S4 asks for the per-stage reduction on the real");
console.log("            56-file corpus — that box stays open.");

console.log(`\n${"=".repeat(72)}`);
if (failed) console.log(`failing: ${problems.join(", ")}\n`);
summary({ name: "cascade-checks", passed, failed });
console.log("");
