#!/usr/bin/env node
/**
 * S4 — vision captioning.
 *
 *   npm run caption-checks
 *
 * The transport is STUBBED. No credentials, no network, no image sent — what is
 * asserted here is the arithmetic that decides the bill, the refusals, and the
 * shape of the key the ledger will be written with.
 *
 * The captions themselves are not asserted and cannot be: no image has ever
 * been sent, because figures come from Azure DI `output=figures` and those
 * credentials are blank.
 */
import {
  captionImage, downsampledSize, estimateCaptionUsd, imageTokens,
  captionIdempotencyKey, MAX_EDGE_PX, NO_CONTENT,
  HAIKU_USD_PER_INPUT_TOKEN,
} from "../src/lib/ingest/images/caption.ts";
import type { CallResult } from "../src/lib/ai/client.ts";
import pg from "pg";
import "./load-env.mjs";
import { summary } from "./lib/summary.mjs";

let passed = 0, failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const bytes = new Uint8Array([1, 2, 3, 4]);
const input = { id: "doc1-p0-i0", bytes, filename: "TOR.pdf", pageIndex: 0 };

/** A transport that records what it was asked to send and never leaves the process. */
function stub(text = "A bar chart labelled รายงานผลการทดสอบ with five bars.") {
  const seen: { system?: string; content?: unknown; maxTokens?: number }[] = [];
  const call = async (req: {
    system?: string; maxTokens: number; messages: { content: unknown }[];
  }): Promise<CallResult> => {
    seen.push({ system: req.system, content: req.messages[0].content, maxTokens: req.maxTokens });
    return {
      ok: true, text, provider: "anthropic", model: "claude-haiku-4-5",
      inputTokens: 1600, outputTokens: 40,
    };
  };
  return { call: call as never, seen };
}

const measure = (w: number, h: number) => async () => ({ width: w, height: h });
const resize = async (b: Uint8Array, w: number, h: number) => ({
  bytes: new Uint8Array([9, 9, 9]), mediaType: "image/jpeg",
});

// ---------------------------------------------------------------------------
console.log("\nThe arithmetic that decides the bill");
// ---------------------------------------------------------------------------

/*
  PHASE-1: Claude bills images at roughly (width x height) / 750 tokens, so
  IMAGE SIZE, NOT IMAGE COUNT, moves this bill. The instinct is to optimise the
  count; the numbers say otherwise.
*/
const fullPage = imageTokens(1646, 2331);
const small = downsampledSize(1646, 2331);
const shrunk = imageTokens(small.width, small.height);

check("a full-page scan at 1646x2331 is 5,116 tokens",
  fullPage === 5116, `${fullPage} tokens`);
check(`downsampling to ${MAX_EDGE_PX}px cuts it to about a third`,
  shrunk < fullPage / 2.5,
  `${small.width}x${small.height} -> ${shrunk} tokens (${(shrunk / fullPage * 100).toFixed(0)}% of the original)`);

check("the long edge lands on the cap, and aspect ratio is preserved",
  Math.max(small.width, small.height) === MAX_EDGE_PX &&
    Math.abs(small.width / small.height - 1646 / 2331) < 0.01,
  `${small.width}x${small.height}`);

/*
  Never enlarge. An upscale costs tokens quadratically and adds no detail —
  `(width x height) / 750` does not care that the extra pixels are invented.
*/
const tiny = downsampledSize(320, 200);
check("a small image is NOT enlarged to the cap",
  tiny.width === 320 && tiny.height === 200, `${tiny.width}x${tiny.height}`);

/*
  The estimate must be computed on what will be SENT. Estimating on the
  original would make the gate refuse work that is affordable — which is the
  failure mode that gets a spend gate switched off.
*/
const estFull = estimateCaptionUsd(1646, 2331);
const estAlreadySmall = estimateCaptionUsd(small.width, small.height);
check("the estimate is computed on the DOWNSAMPLED size",
  Math.abs(estFull - estAlreadySmall) < 1e-9,
  `$${estFull.toFixed(6)} either way`);

check("the estimate is in the right order of magnitude for ~363 images",
  estFull * 363 > 0.3 && estFull * 363 < 3,
  `$${(estFull * 363).toFixed(2)} per project against the $0.94 the budget assumes`);

// ---------------------------------------------------------------------------
console.log("\nWhat gets sent");
// ---------------------------------------------------------------------------

{
  const { call, seen } = stub();
  const r = await captionImage(input, "claude-haiku-4-5", { call, resize, measure: measure(1646, 2331) });
  check("a caption comes back", r.ok === true, r.ok ? r.caption.slice(0, 44) : (r as { error: string }).error);
  check("it reports the size actually sent, not the original",
    r.ok && r.sentWidth === small.width && r.sentHeight === small.height,
    r.ok ? `${r.sentWidth}x${r.sentHeight}` : "");

  const content = seen[0].content as { type: string; source?: { media_type: string } }[];
  check("exactly one image block is sent, base64",
    content.filter((b) => b.type === "image").length === 1,
    `${content.length} block(s): ${content.map((b) => b.type).join(", ")}`);

  /*
    The prompt is asserted, not just written. Two instructions in it are load
    bearing on a Thai corpus and would be silently lost by a rewrite:
    transcribe rather than translate, and describe rather than conclude.
  */
  const sys = seen[0].system ?? "";
  check("the prompt forbids TRANSLATING Thai text",
    /transcribe/i.test(sys) && /do not translate/i.test(sys));
  check("the prompt forbids interpretation and conclusions",
    /do not interpret|do not.*conclude/i.test(sys));
  check("the prompt allows an image to report having no content",
    sys.includes(NO_CONTENT));
}

// ---------------------------------------------------------------------------
console.log("\nThe refusals");
// ---------------------------------------------------------------------------

/*
  THE ONE THAT MATTERS.

  If downsampling fails, sending the original is the obvious fallback and the
  wrong one: it triples the cost of the image the caller is least able to
  predict, silently, and produces a caption that looks identical.
*/
{
  const { call, seen } = stub();
  const r = await captionImage(input, "claude-haiku-4-5", {
    call,
    resize: async () => { throw new Error("unsupported format"); },
    measure: measure(4000, 3000),
  });
  check("a failed downsample REFUSES rather than sending the full-size image",
    !r.ok && /refusing to send the full-size/i.test((r as { error: string }).error),
    (r as { error: string }).error?.slice(0, 62));
  check("and nothing was sent to the model",
    seen.length === 0, `${seen.length} call(s) made`);
}

{
  const { call, seen } = stub();
  const r = await captionImage(input, "claude-haiku-4-5", {
    call, resize, measure: async () => { throw new Error("not an image"); },
  });
  check("an unreadable image is refused before any call is made",
    !r.ok && seen.length === 0, (r as { error: string }).error?.slice(0, 50));
}

// ---------------------------------------------------------------------------
console.log("\nThe ledger key");
// ---------------------------------------------------------------------------

const key = captionIdempotencyKey("598bbe7a-5fe8-4192-aa76-5207839314d7", "doc1-p0-i0");
check("the key is {job_id}:{step_name}, derived from persisted state",
  key === "598bbe7a-5fe8-4192-aa76-5207839314d7:caption.doc1-p0-i0", key);

/*
  Cross-checked against the DATABASE's own validator rather than a regex copied
  from it. `record_usage` refuses a key `is_stable_idempotency_key` rejects, and
  a key that fails there fails AFTER the vendor has been paid — the worst place
  to discover a formatting mistake.
*/
if (process.env.DIRECT_URL) {
  const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
  await c.connect();
  const [{ is_stable_idempotency_key: stable }] =
    (await c.query("select is_stable_idempotency_key($1)", [key])).rows;
  check("the database's own validator accepts it", stable === true, `-> ${stable}`);

  const [{ is_stable_idempotency_key: clock }] =
    (await c.query("select is_stable_idempotency_key($1)", [`${Date.now()}:caption.1`])).rows;
  check("and rejects a clock-derived key — the canary", clock === false, `-> ${clock}`);
  await c.end();
} else {
  console.log("  \x1b[33mSKIP\x1b[0m  DIRECT_URL is not set — cannot cross-check against is_stable_idempotency_key().");
}

// ---------------------------------------------------------------------------
console.log("\nWhat is NOT proven here");
// ---------------------------------------------------------------------------
console.log("  \x1b[33mNOT PROVEN\x1b[0m  caption QUALITY on Thai screenshots.");
console.log("            The transport is stubbed; no image has ever been sent.");
console.log("            Figures come from Azure DI `output=figures` and");
console.log("            AZURE_DOCINTEL_* is blank. The $0.94/project figure");
console.log("            remains a model until an invoice says otherwise.");

console.log(`\n${"=".repeat(72)}`);
if (failed) console.log(`failing: ${problems.join(", ")}\n`);
summary({ name: "caption-checks", passed, failed });
console.log("");
