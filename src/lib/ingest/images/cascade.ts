import { createHash } from "node:crypto";

/**
 * The free CPU filter cascade — PHASE-1 §7 step 10, S4's "filter first, then
 * caption".
 *
 * *"SHA-256 exact dedupe, minimum dimension and area, aspect ratio, colour count
 * and entropy, dHash near-dupe clustering, and a pHash seen in ≥3 files flagged
 * as a logo and captioned once — models 1,658 → ~363 images (−78%). This is the
 * cheapest work in the pipeline: no vendor, no model, no GPU, no Thai-language
 * risk, and fewer duplicate captions means less retrieval noise."*
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS IS AND IS NOT
 * ---------------------------------------------------------------------------
 *
 * It is a pure function over image bytes: in, a list of candidate images; out,
 * which survive and — for every one that does not — WHICH STAGE dropped it and
 * why. It calls no vendor, opens no connection and reads no environment, so it
 * is exercised entirely by `npm run cascade-checks` with no credentials.
 *
 * It is NOT the source of the images. PHASE-1 §7 step 9 is explicit that crops
 * come from Azure DI's `output=figures`, and that lifting the one-image-per-page
 * XObject is forbidden: on the ทุ่นทะเล TOR that image sits at y-offset 502.4
 * under a clip path, so an XObject-derived bbox is wrong by more than half a
 * page. A caption anchored to the wrong half of a page is worse than no caption.
 *
 * ---------------------------------------------------------------------------
 * WHY EVERY STAGE REPORTS ITS OWN NUMBER
 * ---------------------------------------------------------------------------
 *
 * SPRINTS.md S4: *"The filter cascade's real reduction is recorded PER STAGE on
 * the 56-file corpus. Only 36.3% exact-repeat is measured; 78% end-to-end is a
 * model."*
 *
 * A single "dropped 78%" number cannot be checked against anything. Per-stage
 * numbers can: if dedupe alone accounts for the whole reduction, the perceptual
 * stages are dead weight; if the entropy stage drops a third of the corpus,
 * it is eating diagrams. The 78% is a MODEL until this runs on real figures,
 * and the report says so.
 */

export type CandidateImage = {
  /** Stable identity — document, page and index within the page. */
  id: string;
  documentId: string;
  pageIndex: number;
  imageIndex: number;
  bytes: Uint8Array;
};

export type DropStage =
  | "exact_duplicate"
  | "too_small"
  | "aspect_extreme"
  | "low_entropy"
  | "near_duplicate"
  | "repeated_logo";

export type CascadeDecision = {
  id: string;
  keep: boolean;
  /** Set when `keep` is false. Which stage, so the number is explicable. */
  stage?: DropStage;
  reason?: string;
  /** Set on a drop that has a surviving representative — dedupe and logos. */
  representativeId?: string;
  width?: number;
  height?: number;
  sha256: string;
  dhash?: string;
  phash?: string;
};

export type StageReport = {
  stage: DropStage | "survived";
  dropped: number;
  /** Share of the ORIGINAL population, so the stages sum to the total. */
  shareOfInput: number;
};

export type CascadeResult = {
  input: number;
  kept: number;
  reduction: number;
  stages: StageReport[];
  decisions: CascadeDecision[];
};

/* -------------------------------------------------------------------------
   Thresholds. Every one is a judgement, so every one is named and explained
   rather than appearing as a bare number at a call site.
   ------------------------------------------------------------------------- */

/**
 * Smaller than this on either edge and there is nothing to describe.
 *
 * Bullet glyphs, rule lines, table corner decorations and signature-line dots
 * dominate an office document's image inventory and none of them carries
 * meaning a caption could add.
 */
const MIN_EDGE_PX = 64;

/** Below this area even a legible image is a UI chrome fragment. */
const MIN_AREA_PX = 64 * 64;

/**
 * Rule lines and borders, which are extremely long and one or two pixels tall.
 * Captioning one costs the same as captioning a screenshot.
 */
const MAX_ASPECT = 12;

/**
 * Shannon entropy of the downsampled grey histogram, in bits.
 *
 * A solid fill, a two-tone divider or a blank scan region sits near zero. Real
 * content — a screenshot, a diagram, a photograph — does not. 2.0 bits is
 * deliberately permissive: dropping a real diagram costs an answer, keeping a
 * blank costs a fraction of a cent.
 */
const MIN_ENTROPY_BITS = 2.0;

/**
 * Hamming distance between two 64-bit dHashes below which two images are "the
 * same picture again".
 *
 * Same screenshot re-pasted at a different scale, or re-exported by a different
 * tool, differs by a few bits. Different screenshots of the same application
 * differ by far more.
 */
const DHASH_NEAR_BITS = 6;

/**
 * A pHash appearing in at least this many DISTINCT DOCUMENTS is a logo,
 * letterhead or template decoration — captioned once, referenced thereafter.
 *
 * Distinct documents, not distinct images: a header repeated on 141 pages of
 * one manual is one document's furniture and is caught by the near-duplicate
 * stage. Appearing across three separate files is what makes it corporate
 * furniture rather than content.
 */
const LOGO_MIN_DOCUMENTS = 3;

/* ------------------------------------------------------------------------- */

const sha256 = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");

/** Bits set in the XOR of two equal-length hex strings. */
export function hammingHex(a: string, b: string): number {
  if (a.length !== b.length) return Number.MAX_SAFE_INTEGER;
  let d = 0;
  for (let i = 0; i < a.length; i++) {
    let x = parseInt(a[i], 16) ^ parseInt(b[i], 16);
    while (x) { d += x & 1; x >>= 1; }
  }
  return d;
}

/**
 * Shannon entropy of a grey-level histogram, in bits.
 *
 * Computed over the 8-bit histogram rather than the pixels, so it is O(256)
 * regardless of image size and identical for an image and its downscale.
 */
export function entropyBits(histogram: number[]): number {
  const total = histogram.reduce((a, b) => a + b, 0);
  if (!total) return 0;
  let h = 0;
  for (const count of histogram) {
    if (!count) continue;
    const p = count / total;
    h -= p * Math.log2(p);
  }
  return h;
}

/**
 * dHash: 9×8 grey, compare each pixel with its right neighbour, 64 bits.
 *
 * Gradient-based rather than absolute, so it is stable under re-encoding and
 * brightness shifts — which is exactly what a screenshot pasted twice into two
 * Word documents differs by.
 */
export function dHashFromGrey9x8(grey: Uint8Array): string {
  let bits = "";
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      bits += grey[y * 9 + x] < grey[y * 9 + x + 1] ? "1" : "0";
    }
  }
  return bitsToHex(bits);
}

/**
 * pHash: DCT of a 32×32 grey, low-frequency 8×8 block against its median.
 *
 * Median, not mean. A logo is mostly one flat colour, so its DCT coefficients
 * are dominated by a handful of extreme values and the mean sits outside the
 * bulk of them — thresholding on it yields a hash that is nearly all zeros for
 * every logo, which makes every logo look like every other logo.
 */
export function pHashFromGrey32(grey: Uint8Array): string {
  const N = 32;
  const dct: number[] = new Array(8 * 8);
  const cos: number[][] = [];
  for (let u = 0; u < N; u++) {
    cos[u] = [];
    for (let x = 0; x < N; x++) cos[u][x] = Math.cos(((2 * x + 1) * u * Math.PI) / (2 * N));
  }
  for (let u = 0; u < 8; u++) {
    for (let v = 0; v < 8; v++) {
      let sum = 0;
      for (let y = 0; y < N; y++) {
        for (let x = 0; x < N; x++) sum += grey[y * N + x] * cos[u][y] * cos[v][x];
      }
      const cu = u === 0 ? Math.SQRT1_2 : 1;
      const cv = v === 0 ? Math.SQRT1_2 : 1;
      dct[u * 8 + v] = (cu * cv * sum) / 4;
    }
  }
  /*
    The DC term is the average brightness of the whole image and carries no
    structure. Left in, it dominates the median and every hash collapses.
  */
  const ac = dct.slice(1);
  const sorted = [...ac].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  return bitsToHex(dct.map((v, i) => (i !== 0 && v > median ? "1" : "0")).join(""));
}

function bitsToHex(bits: string): string {
  let out = "";
  for (let i = 0; i < bits.length; i += 4) out += parseInt(bits.slice(i, i + 4).padEnd(4, "0"), 2).toString(16);
  return out;
}

/**
 * Facts computed straight from a RAW pixel buffer — no encode, no decode.
 *
 * pdf.js hands back raw pixels. The first version of the corpus measurement
 * re-encoded each one to PNG purely so `sharp` could decode it again, and spent
 * six minutes on a single 141-page manual doing it. Both halves of that round
 * trip are avoidable: a histogram and two downsamples are arithmetic over the
 * bytes already in hand.
 *
 * `channels` is 1 for greyscale, 3 for RGB, 4 for RGBA — pdf.js `kind` 1, 2
 * and 3 respectively.
 */
export function factsFromRaw(
  data: Uint8Array,
  width: number,
  height: number,
  channels: 1 | 3 | 4,
): ImageFacts {
  const grey = new Uint8Array(width * height);
  for (let i = 0, p = 0; p < grey.length; i += channels, p++) {
    grey[p] = channels === 1
      ? data[i]
      // Rec. 601 luma, the same weighting `sharp().greyscale()` applies, so a
      // print computed here and one computed through sharp agree.
      : (data[i] * 299 + data[i + 1] * 587 + data[i + 2] * 114) / 1000;
  }

  const histogram = new Array(256).fill(0);
  for (const v of grey) histogram[v]++;

  /** Nearest-neighbour downsample. Exact enough for a perceptual hash. */
  const sample = (w: number, h: number) => {
    const out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const sy = Math.min(height - 1, Math.floor((y * height) / h));
      for (let x = 0; x < w; x++) {
        const sx = Math.min(width - 1, Math.floor((x * width) / w));
        out[y * w + x] = grey[sy * width + sx];
      }
    }
    return out;
  };

  return { width, height, histogram, grey9x8: sample(9, 8), grey32: sample(32, 32) };
}

/** What `sharp` (or a test double) must provide for one image. */
export type ImageFacts = {
  width: number;
  height: number;
  /** 256-bin grey histogram. */
  histogram: number[];
  /** 9×8 grey samples, row-major — for dHash. */
  grey9x8: Uint8Array;
  /** 32×32 grey samples, row-major — for pHash. */
  grey32: Uint8Array;
};

/**
 * Measure one image with `sharp`.
 *
 * Imported lazily so that a project with no images never pays to load a native
 * module, and so this file stays importable by a plain `node` test that
 * supplies its own facts.
 */
export async function measure(bytes: Uint8Array): Promise<ImageFacts> {
  const sharp = (await import("sharp")).default;
  const img = sharp(Buffer.from(bytes), { failOn: "none" });
  const meta = await img.metadata();

  const hist = new Array(256).fill(0);
  const { data: full } = await img.clone().greyscale().raw().toBuffer({ resolveWithObject: true });
  for (const v of full) hist[v]++;

  const { data: g98 } = await sharp(Buffer.from(bytes), { failOn: "none" })
    .greyscale().resize(9, 8, { fit: "fill" }).raw().toBuffer({ resolveWithObject: true });
  const { data: g32 } = await sharp(Buffer.from(bytes), { failOn: "none" })
    .greyscale().resize(32, 32, { fit: "fill" }).raw().toBuffer({ resolveWithObject: true });

  return {
    width: meta.width ?? 0,
    height: meta.height ?? 0,
    histogram: hist,
    grey9x8: new Uint8Array(g98),
    grey32: new Uint8Array(g32),
  };
}

/**
 * One image, reduced to the facts the stages actually need.
 *
 * The stages are arithmetic over a hash, two dimensions, an entropy figure and
 * two perceptual hashes — none of them needs the bytes once those are computed.
 * Separating them is what lets a corpus-wide measurement hold flat memory:
 * measured, the 56-file corpus yields enough PDF page images that keeping every
 * buffer alive at once runs to hundreds of megabytes, and the machine this runs
 * on has crashed doing less.
 */
export type ImagePrint = {
  id: string;
  documentId: string;
  pageIndex: number;
  sha256: string;
  width: number;
  height: number;
  entropy: number;
  dhash: string;
  phash: string;
  /** Set when the image could not be decoded at all. */
  unreadable?: string;
};

/** Reduce one image to its print, then let the caller drop the bytes. */
export async function printImage(
  img: CandidateImage,
  factsFor: (i: CandidateImage) => Promise<ImageFacts> = (i) => measure(i.bytes),
): Promise<ImagePrint> {
  const base = {
    id: img.id, documentId: img.documentId, pageIndex: img.pageIndex,
    sha256: sha256(img.bytes),
  };
  try {
    const f = await factsFor(img);
    return {
      ...base,
      width: f.width, height: f.height,
      entropy: entropyBits(f.histogram),
      dhash: dHashFromGrey9x8(f.grey9x8),
      phash: pHashFromGrey32(f.grey32),
    };
  } catch (err) {
    return {
      ...base, width: 0, height: 0, entropy: 0, dhash: "", phash: "",
      unreadable: err instanceof Error ? err.message : String(err),
    };
  }
}

/**
 * The cascade, over prints rather than images.
 *
 * Identical stage logic and identical thresholds to `runCascade` — this is the
 * same function with the bytes already reduced, so a corpus-scale run can drop
 * each document's buffers as it goes.
 */
export function cascadeOverPrints(prints: ImagePrint[]): CascadeResult {
  const decisions = new Map<string, CascadeDecision>();

  // --- stage 1: exact duplicate --------------------------------------------
  const bySha = new Map<string, string>();
  const unique: ImagePrint[] = [];
  for (const p of prints) {
    const seen = bySha.get(p.sha256);
    if (seen) {
      decisions.set(p.id, { id: p.id, keep: false, stage: "exact_duplicate",
        sha256: p.sha256, representativeId: seen,
        reason: "Byte-identical to an image already kept." });
      continue;
    }
    bySha.set(p.sha256, p.id);
    unique.push(p);
  }

  // --- stages 2-4: geometry and entropy ------------------------------------
  const alive: ImagePrint[] = [];
  for (const p of unique) {
    const base = { id: p.id, sha256: p.sha256, width: p.width, height: p.height };

    if (p.unreadable) {
      decisions.set(p.id, { ...base, keep: false, stage: "too_small",
        reason: `Unreadable image: ${p.unreadable}` });
      continue;
    }
    if (p.width < MIN_EDGE_PX || p.height < MIN_EDGE_PX || p.width * p.height < MIN_AREA_PX) {
      decisions.set(p.id, { ...base, keep: false, stage: "too_small",
        reason: `${p.width}x${p.height} is below the ${MIN_EDGE_PX}px edge / ${MIN_AREA_PX}px area floor.` });
      continue;
    }
    const aspect = Math.max(p.width / p.height, p.height / p.width);
    if (aspect > MAX_ASPECT) {
      decisions.set(p.id, { ...base, keep: false, stage: "aspect_extreme",
        reason: `Aspect ${aspect.toFixed(1)}:1 exceeds ${MAX_ASPECT}:1 — a rule line or border.` });
      continue;
    }
    if (p.entropy < MIN_ENTROPY_BITS) {
      decisions.set(p.id, { ...base, keep: false, stage: "low_entropy",
        reason: `Entropy ${p.entropy.toFixed(2)} bits is below ${MIN_ENTROPY_BITS} — a flat fill or blank region.` });
      continue;
    }
    alive.push(p);
  }

  // --- stage 5: near-duplicate, WITHIN ONE DOCUMENT ------------------------
  const kept: ImagePrint[] = [];
  for (const p of alive) {
    const twin = kept.find((k) => k.documentId === p.documentId && hammingHex(k.dhash, p.dhash) <= DHASH_NEAR_BITS);
    if (twin) {
      decisions.set(p.id, { id: p.id, keep: false, stage: "near_duplicate",
        sha256: p.sha256, dhash: p.dhash, phash: p.phash, width: p.width, height: p.height,
        representativeId: twin.id,
        reason: `dHash within ${DHASH_NEAR_BITS} bits of ${twin.id} — the same picture again.` });
      continue;
    }
    kept.push(p);
  }

  // --- stage 6: repeated logo, across DOCUMENTS ----------------------------
  const docsPerPhash = new Map<string, Set<string>>();
  for (const k of kept) {
    if (!docsPerPhash.has(k.phash)) docsPerPhash.set(k.phash, new Set());
    docsPerPhash.get(k.phash)!.add(k.documentId);
  }
  const rep = new Map<string, string>();
  const finalKept: ImagePrint[] = [];
  for (const k of kept) {
    const docs = docsPerPhash.get(k.phash)!;
    if (docs.size >= LOGO_MIN_DOCUMENTS) {
      const first = rep.get(k.phash);
      if (first) {
        decisions.set(k.id, { id: k.id, keep: false, stage: "repeated_logo",
          sha256: k.sha256, dhash: k.dhash, phash: k.phash, width: k.width, height: k.height,
          representativeId: first,
          reason: `Same pHash appears in ${docs.size} documents — template furniture, captioned once as ${first}.` });
        continue;
      }
      rep.set(k.phash, k.id);
    }
    finalKept.push(k);
  }

  for (const k of finalKept) {
    decisions.set(k.id, { id: k.id, keep: true, sha256: k.sha256,
      dhash: k.dhash, phash: k.phash, width: k.width, height: k.height });
  }

  const all = [...decisions.values()];
  const stageNames: DropStage[] = [
    "exact_duplicate", "too_small", "aspect_extreme", "low_entropy", "near_duplicate", "repeated_logo",
  ];
  const stages: StageReport[] = stageNames.map((stage) => {
    const dropped = all.filter((d) => d.stage === stage).length;
    return { stage, dropped, shareOfInput: prints.length ? dropped / prints.length : 0 };
  });
  const keptCount = all.filter((d) => d.keep).length;
  stages.push({ stage: "survived", dropped: 0, shareOfInput: prints.length ? keptCount / prints.length : 0 });

  return {
    input: prints.length, kept: keptCount,
    reduction: prints.length ? 1 - keptCount / prints.length : 0,
    stages, decisions: all,
  };
}

/**
 * Run the cascade.
 *
 * `facts` is injected rather than computed here so the whole cascade is
 * testable without `sharp` and without real image bytes — the stages are
 * arithmetic over numbers, and the numbers are the part worth asserting.
 *
 * ORDER MATTERS AND IS CHEAPEST-FIRST. SHA-256 over bytes costs nothing and
 * removes the largest share; the DCT behind pHash is the most expensive step
 * and runs last, on the fewest images. Reordering these would not change the
 * result but would change the bill for computing it.
 */
export async function runCascade(
  images: CandidateImage[],
  factsFor: (img: CandidateImage) => Promise<ImageFacts> = (i) => measure(i.bytes),
): Promise<CascadeResult> {
  const decisions = new Map<string, CascadeDecision>();
  const alive: { img: CandidateImage; facts: ImageFacts; dhash: string; phash: string }[] = [];

  // --- stage 1: exact duplicate, by content hash -------------------------
  const bySha = new Map<string, string>();
  const survivors: CandidateImage[] = [];
  for (const img of images) {
    const hash = sha256(img.bytes);
    const seen = bySha.get(hash);
    if (seen) {
      decisions.set(img.id, {
        id: img.id, keep: false, stage: "exact_duplicate", sha256: hash,
        representativeId: seen,
        reason: "Byte-identical to an image already kept.",
      });
      continue;
    }
    bySha.set(hash, img.id);
    survivors.push(img);
  }

  // --- stages 2-4: geometry and entropy, per image ------------------------
  for (const img of survivors) {
    const hash = sha256(img.bytes);
    let facts: ImageFacts;
    try {
      facts = await factsFor(img);
    } catch (err) {
      /*
        AN UNREADABLE IMAGE IS DROPPED, LOUDLY.

        Not kept "to be safe": an image sharp cannot decode is one the vision
        model cannot decode either, and sending it spends money to be told so.
        The reason is recorded so a corpus full of them is visible rather than
        appearing as a healthy reduction.
      */
      decisions.set(img.id, {
        id: img.id, keep: false, stage: "too_small", sha256: hash,
        reason: `Unreadable image: ${err instanceof Error ? err.message : String(err)}`,
      });
      continue;
    }

    const { width, height } = facts;
    const base = { id: img.id, sha256: hash, width, height };

    if (width < MIN_EDGE_PX || height < MIN_EDGE_PX || width * height < MIN_AREA_PX) {
      decisions.set(img.id, {
        ...base, keep: false, stage: "too_small",
        reason: `${width}x${height} is below the ${MIN_EDGE_PX}px edge / ${MIN_AREA_PX}px area floor — a glyph or rule, not a figure.`,
      });
      continue;
    }

    const aspect = Math.max(width / height, height / width);
    if (aspect > MAX_ASPECT) {
      decisions.set(img.id, {
        ...base, keep: false, stage: "aspect_extreme",
        reason: `Aspect ${aspect.toFixed(1)}:1 exceeds ${MAX_ASPECT}:1 — a rule line or border.`,
      });
      continue;
    }

    const bits = entropyBits(facts.histogram);
    if (bits < MIN_ENTROPY_BITS) {
      decisions.set(img.id, {
        ...base, keep: false, stage: "low_entropy",
        reason: `Entropy ${bits.toFixed(2)} bits is below ${MIN_ENTROPY_BITS} — a flat fill or blank region.`,
      });
      continue;
    }

    alive.push({
      img, facts,
      dhash: dHashFromGrey9x8(facts.grey9x8),
      phash: pHashFromGrey32(facts.grey32),
    });
  }

  /* --- stage 5: near-duplicate, by dHash, WITHIN ONE DOCUMENT -------------

     SCOPED PER DOCUMENT, AND THAT SCOPE IS LOAD-BEARING.

     Clustering near-duplicates globally makes stage 6 unreachable: a logo
     repeated across three files is, by construction, a near-duplicate of
     itself, so a global dHash pass collapses it here and the pHash stage never
     sees a group larger than one. Found by test — the logo case returned zero
     drops and the "repeated_logo" number would have been permanently 0% on
     every corpus, reading as "this corpus has no letterheads".

     Split as PHASE-1 §7 step 10 describes them, the two stages measure
     different things:
       stage 5  the same picture repeated INSIDE one document — a page header
                on 141 pages, a section divider, a repeated screenshot
       stage 6  the same picture across ≥3 SEPARATE documents — corporate
                furniture, captioned once for the whole corpus

     The cost of the split is that two documents sharing one image both caption
     it. That is the ≥3 threshold working as specified, not a gap.
  */
  const kept: typeof alive = [];
  for (const cand of alive) {
    const twin = kept.find(
      (k) => k.img.documentId === cand.img.documentId &&
             hammingHex(k.dhash, cand.dhash) <= DHASH_NEAR_BITS,
    );
    if (twin) {
      decisions.set(cand.img.id, {
        id: cand.img.id, keep: false, stage: "near_duplicate",
        sha256: sha256(cand.img.bytes), dhash: cand.dhash, phash: cand.phash,
        width: cand.facts.width, height: cand.facts.height,
        representativeId: twin.img.id,
        reason: `dHash within ${DHASH_NEAR_BITS} bits of ${twin.img.id} — the same picture again.`,
      });
      continue;
    }
    kept.push(cand);
  }

  // --- stage 6: repeated logo, by pHash across DOCUMENTS ------------------
  /*
    Grouped by exact pHash rather than by proximity. A near-match rule here
    would chain — A near B, B near C, C not near A — and quietly collapse
    genuinely different diagrams into one "logo" group. Exact equality is the
    conservative choice, and re-scaled copies of a logo are already gone at
    stage 5.
  */
  const docsPerPhash = new Map<string, Set<string>>();
  for (const k of kept) {
    if (!docsPerPhash.has(k.phash)) docsPerPhash.set(k.phash, new Set());
    docsPerPhash.get(k.phash)!.add(k.img.documentId);
  }

  const logoRepresentative = new Map<string, string>();
  const finalKept: typeof kept = [];
  for (const k of kept) {
    const docs = docsPerPhash.get(k.phash)!;
    if (docs.size >= LOGO_MIN_DOCUMENTS) {
      const rep = logoRepresentative.get(k.phash);
      if (rep) {
        decisions.set(k.img.id, {
          id: k.img.id, keep: false, stage: "repeated_logo",
          sha256: sha256(k.img.bytes), dhash: k.dhash, phash: k.phash,
          width: k.facts.width, height: k.facts.height,
          representativeId: rep,
          reason: `Same pHash appears in ${docs.size} documents — letterhead or template furniture, captioned once as ${rep}.`,
        });
        continue;
      }
      // The first occurrence IS captioned; the rest reference it.
      logoRepresentative.set(k.phash, k.img.id);
    }
    finalKept.push(k);
  }

  for (const k of finalKept) {
    decisions.set(k.img.id, {
      id: k.img.id, keep: true, sha256: sha256(k.img.bytes),
      dhash: k.dhash, phash: k.phash, width: k.facts.width, height: k.facts.height,
    });
  }

  const all = [...decisions.values()];
  const stageNames: DropStage[] = [
    "exact_duplicate", "too_small", "aspect_extreme", "low_entropy", "near_duplicate", "repeated_logo",
  ];
  const stages: StageReport[] = stageNames.map((stage) => {
    const dropped = all.filter((d) => d.stage === stage).length;
    return { stage, dropped, shareOfInput: images.length ? dropped / images.length : 0 };
  });
  const keptCount = all.filter((d) => d.keep).length;
  stages.push({
    stage: "survived",
    dropped: 0,
    shareOfInput: images.length ? keptCount / images.length : 0,
  });

  return {
    input: images.length,
    kept: keptCount,
    reduction: images.length ? 1 - keptCount / images.length : 0,
    stages,
    decisions: all,
  };
}
