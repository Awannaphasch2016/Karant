#!/usr/bin/env node
/**
 * S4 — the captioning stage: filter, gate, call, meter.
 *
 *   npm run caption-run-checks
 *
 * The model is stubbed; the SPEND GATE AND THE LEDGER ARE REAL. Every RPC goes
 * through a thin shim onto the live database, inside a transaction that is
 * always rolled back — so what is asserted is the actual behaviour of
 * `spend_gate()` and `record_usage()`, not a mock of them.
 *
 * That distinction is the point of this file. "The cap is enforced, not logged"
 * cannot be demonstrated against a fake gate.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS SUITE WAS UNPASSABLE, AND WHAT CHANGED  —  2026-08-31
 * ---------------------------------------------------------------------------
 *
 * It failed 11 of 13 on an untouched tree, and none of the failures were about
 * the code. `spend_to_date()` (0020) sums the ledger for an org, kind and
 * project ALL THE WAY BACK — there is no period window — and karant-stage is
 * shared and disposable, so it had accumulated ~126 committed `vision_image`
 * rows for the org this suite picks. Every one of the assertions below was
 * written as an ABSOLUTE against a table it does not own:
 *
 *   - the cap case set a cap of "about two images" and expected the gate to
 *     bind after two. Against residue already past that figure the gate
 *     answered `cap_reached` on the FIRST image, so nothing was captioned and
 *     three checks failed;
 *   - every `count(*) … where kind = 'vision_image'` counted somebody else's
 *     rows as this run's;
 *   - the closing invariant asserted the whole table held ZERO vision_image
 *     rows, which is a statement about the DATABASE, not about this suite.
 *
 * A suite that cannot pass on the database it is aimed at is a suite nobody
 * reads, and the residue is not a defect anyone should have to clear first.
 *
 * THE FIX IS A BASELINE, NOT A CLEAN-UP. Three shapes were considered:
 *
 *   1. give the probe a unique org per run — correct, and heavy: it means
 *      inserting into auth.users, an org, a member, a project and a document,
 *      which is what `rls-test.mjs` does behind four interlocks because it is
 *      destructive;
 *   2. clear the org's ledger inside the rolled-back transaction — two lines,
 *      and it puts `delete from usage_ledger` into a file that must never be
 *      able to delete anything. A rollback makes it harmless; a future edit
 *      that commits makes it a data-loss bug, and the reader cannot tell the
 *      difference at a glance;
 *   3. READ THE BASELINE AND ASSERT THE DELTA — chosen.
 *
 * So: `usage_ledger.id` is a monotonic identity (0001), and this suite reads
 * `max(id)` before it starts. Every count below is qualified by `id > that`,
 * which is exactly "the rows this run wrote". The cap is set to
 * `spend already on record + 2.5 images` rather than to `2.5 images`, so the
 * gate still binds at the third image whatever the org has spent before —
 * anchoring the ceiling to the same figure `spend_to_date()` will read. And
 * the closing invariant asserts that this suite left NO row behind, while
 * reporting the residue it found rather than failing on it.
 *
 * Two properties come out of that. The suite states what it did rather than
 * what the database looks like; and it issues no destructive statement at all,
 * so nothing here can delete a row belonging to anything else even if the
 * transaction discipline is broken later.
 *
 * NOT AN EXCUSE FOR THE ROLLBACK. Every case is still wrapped in a transaction
 * that is always rolled back. The baseline is what makes the ASSERTIONS honest
 * on a shared database; the rollback is what keeps the database unchanged.
 */
import pg from "pg";
import "./load-env.mjs";
import { captionDocumentImages } from "../src/lib/ingest/images/caption-run.ts";
import type { CandidateImage } from "../src/lib/ingest/images/cascade.ts";
import type { CallResult } from "../src/lib/ai/client.ts";
import sharp from "sharp";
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
    from org_members m
    join projects p on p.org_id = m.org_id
    join documents d on d.project_id = p.id
   order by role_rank(m.role) desc limit 1`);
if (!who.length) { console.error("No org/project/document to work with."); await c.end(); process.exit(1); }
const me = who[0];

console.log("\nKarant — S4 captioning stage checks");
console.log("model stubbed · spend gate and ledger REAL\n");

const KIND = "vision_image";

/*
  THE BASELINE. Read once, as the connection's own role (before any `set local
  role`), so RLS cannot narrow it — and OUTSIDE every transaction, because the
  committed state it describes is what each rolled-back case starts from.

  `HIGH_WATER` is the largest ledger id that existed before this suite ran.
  `id > HIGH_WATER` is therefore "written by this run", and it is stable across
  the rollbacks: the identity sequence does not go backwards.

  `BASELINE_USD` is the figure `spend_to_date(org, kind, project)` will return
  when the gate asks — the same filter, restated here rather than inferred, so
  a change to that function shows up as a failing cap check rather than as a
  silently wrong ceiling.
*/
const { rows: [base] } = await c.query(
  `select (select coalesce(max(id), 0) from usage_ledger)::bigint        as high_water,
          (select count(*) from usage_ledger where kind = $1)::int       as kind_rows,
          (select coalesce(sum(usd), 0) from usage_ledger
            where org_id = $2 and kind = $1 and project_id = $3)::numeric as spent`,
  [KIND, me.org_id, me.project_id]);
const HIGH_WATER = String(base.high_water);
const BASELINE_ROWS = Number(base.kind_rows);
const BASELINE_USD = Number(base.spent);

console.log(
  `baseline: ledger id ${HIGH_WATER} · ${BASELINE_ROWS} ${KIND} row(s) already committed · ` +
  `$${BASELINE_USD.toFixed(5)} already spent on this project\n` +
  "every count below is qualified by id > that, and the cap is anchored to that spend\n");

/**
 * A minimal stand-in for `supabase.rpc()` that goes to the real database.
 *
 * Named arguments rather than positional, so the shim does not have to know
 * each function's parameter order — and so adding a parameter to one of them
 * cannot silently shift the others here.
 */
function rpcShim() {
  return {
    rpc: async (name: string, params: Record<string, unknown> = {}) => {
      const keys = Object.keys(params).filter((k) => params[k] !== undefined);
      const args = keys.map((k, i) => `${k} => $${i + 1}`).join(", ");
      try {
        const r = await c.query(`select * from ${name}(${args})`, keys.map((k) => params[k]));
        return { data: r.rows, error: null };
      } catch (e) {
        return { data: null, error: { message: (e as Error).message } };
      }
    },
  } as never;
}

/** Deterministic noise — high entropy, so the cascade keeps it. */
async function noise(w: number, h: number, seed: number) {
  const px = Buffer.alloc(w * h * 3);
  let s = seed >>> 0;
  for (let i = 0; i < px.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; px[i] = s >>> 24; }
  return new Uint8Array(await sharp(px, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer());
}

async function candidates(n: number): Promise<CandidateImage[]> {
  const out: CandidateImage[] = [];
  for (let i = 0; i < n; i++) {
    out.push({ id: `img-${i}`, documentId: me.document_id, pageIndex: i, imageIndex: 0,
      bytes: await noise(300, 240, i + 1) });
  }
  return out;
}

/** A model that always answers, and records how many times it was asked. */
function stubModel(text = "A screenshot showing รายงานผลการทดสอบ with five rows.") {
  const calls: string[] = [];
  return {
    calls,
    deps: {
      measure: async () => ({ width: 1646, height: 2331 }),
      resize: async () => ({ bytes: new Uint8Array([1, 2, 3]), mediaType: "image/jpeg" }),
      call: (async (req: { messages: unknown[] }) => {
        calls.push(String(calls.length));
        return { ok: true, text, provider: "openrouter", model: "anthropic/claude-haiku-4-5",
          inputTokens: 1600, outputTokens: 40 } satisfies CallResult;
      }) as never,
    },
  };
}

async function inTxn<T>(fn: () => Promise<T>): Promise<T> {
  await c.query("begin");
  try {
    await c.query("set local role authenticated");
    await c.query("select set_config($1,$2,true)", [
      "request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);
    return await fn();
  } finally {
    await c.query("rollback");
  }
}

// ---------------------------------------------------------------------------
console.log("Filter first, then caption");
// ---------------------------------------------------------------------------

await inTxn(async () => {
  /*
    A ceiling this case cannot reach, stated rather than assumed. Without it the
    case depends on whatever cap and whatever spend the shared database happens
    to be carrying — which is how "the duplicate is removed" came to fail for a
    reason that has nothing to do with the cascade.
  */
  await c.query("select set_spend_cap($1,$2,$3,$4,$5)",
    [me.org_id, KIND, BASELINE_USD + 1, me.project_id, "headroom for the filter case"]);

  const imgs = await candidates(4);
  // Two byte-identical copies — the cascade must remove one before any spend.
  imgs.push({ ...imgs[0], id: "img-dup" });

  const model = stubModel();
  const r = await captionDocumentImages({
    supabase: rpcShim(), documentId: me.document_id, orgId: me.org_id,
    projectId: me.project_id, images: imgs, modelId: "claude-haiku-4-5", deps: model.deps,
  });

  check("the duplicate is removed BEFORE the model is called",
    r.candidates === 5 && r.survivors === 4 && model.calls.length === 4,
    `${r.candidates} candidates -> ${r.survivors} survivors -> ${model.calls.length} model call(s)`);

  check("every survivor is captioned", r.captioned === 4, `${r.captioned} caption(s)`);
});

// ---------------------------------------------------------------------------
console.log("\nThe cap binds mid-run, at the boundary");
// ---------------------------------------------------------------------------

/*
  THE CENTRAL ASSERTION, AND IT NEEDS THE REAL GATE.

  A cap set to roughly two images' worth must stop after two — not refuse the
  whole document because the total does not fit, and not approve the batch and
  overspend. That is why the gate is consulted per image rather than once.
*/
await inTxn(async () => {
  const imgs = await candidates(6);
  const perImage = 0.0031;                       // ~1,543 image tokens + prompt + output
  /*
    THE CAP IS RELATIVE, and that is the whole repair.

    `spend_to_date()` has no period window — it sums the ledger for this org,
    kind and project all the way back. A cap of `perImage * 2.5` therefore does
    not mean "two and a half images"; it means "two and a half images MINUS
    everything this project has ever spent", which on a shared stage database
    is a cap already breached before the first call. The gate then answers
    `cap_reached` immediately and the case tests nothing.

    Anchored to the baseline, "stop at the third image" is true whatever the
    org has spent before.
  */
  await c.query("select set_spend_cap($1,$2,$3,$4,$5)",
    [me.org_id, KIND, BASELINE_USD + perImage * 2.5, me.project_id, "cap canary"]);

  const model = stubModel();
  const r = await captionDocumentImages({
    supabase: rpcShim(), documentId: me.document_id, orgId: me.org_id,
    projectId: me.project_id, images: imgs, modelId: "claude-haiku-4-5", deps: model.deps,
  });

  check("captioning STOPS when the next image would breach the cap",
    r.captioned > 0 && r.captioned < r.survivors && r.spendRefused > 0,
    `${r.captioned} of ${r.survivors} captioned, ${r.spendRefused} refused (${r.spendReason})`);

  check("the model was not called for the refused images",
    model.calls.length === r.captioned,
    `${model.calls.length} model call(s) for ${r.captioned} caption(s)`);

  const { rows: [led] } = await c.query(
    `select count(*)::int n, coalesce(sum(usd),0)::numeric s from usage_ledger
      where kind = $1 and document_id = $2 and id > $3`,
    [KIND, me.document_id, HIGH_WATER]);
  check("the ledger records exactly what was spent, and no more",
    Number(led.n) === r.captioned,
    `${led.n} ledger row(s) for ${r.captioned} caption(s), $${Number(led.s).toFixed(5)}`);

  /*
    Probed with the cost of a REAL image, not a token amount.

    The first version of this check asked the gate about $0.0001 and expected a
    refusal. It got `within_cap`, correctly: $0.00055 of headroom remained and a
    hundredth of a cent genuinely fits. That is the gate working — it refuses
    what does not fit, not everything once a threshold is crossed — and the
    assertion was simply asking the wrong question.

    What matters is that ANOTHER IMAGE cannot be captioned.
  */
  const { rows: [gate] } = await c.query(
    "select * from spend_gate($1,$2,$3,$4)", [me.org_id, KIND, perImage, me.project_id]);
  check("no further IMAGE fits — the cap binds against real work, not a token amount",
    gate.allowed === false,
    `${gate.reason}: $${Number(gate.headroom).toFixed(5)} left, an image costs $${perImage.toFixed(5)}`);
});

// ---------------------------------------------------------------------------
console.log("\nNo cap configured is allowed, and says so");
// ---------------------------------------------------------------------------

await inTxn(async () => {
  await c.query("delete from spend_caps where org_id = $1 and kind = $2", [me.org_id, KIND]);
  const model = stubModel();
  const r = await captionDocumentImages({
    supabase: rpcShim(), documentId: me.document_id, orgId: me.org_id,
    projectId: me.project_id, images: await candidates(3), modelId: "claude-haiku-4-5", deps: model.deps,
  });
  check("with no cap, every survivor is captioned",
    r.captioned === r.survivors && r.spendRefused === 0,
    `${r.captioned} of ${r.survivors}, refused=${r.spendRefused}`);
});

// ---------------------------------------------------------------------------
console.log("\nThe ledger key, and re-running");
// ---------------------------------------------------------------------------

/*
  A second run over the same document must not bill twice. `record_usage`
  refuses a duplicate `{document_id}:caption.{image id}` — derived from
  persisted state, never a clock — so the re-run is free.
*/
await inTxn(async () => {
  await c.query("select set_spend_cap($1,$2,$3,$4,$5)",
    [me.org_id, KIND, BASELINE_USD + 1, me.project_id, "headroom for the re-run case"]);

  const imgs = await candidates(3);
  const model = stubModel();
  const opts = {
    supabase: rpcShim(), documentId: me.document_id, orgId: me.org_id,
    projectId: me.project_id, images: imgs, modelId: "claude-haiku-4-5", deps: model.deps,
  };

  await captionDocumentImages(opts);
  const { rows: [first] } = await c.query(
    "select count(*)::int n from usage_ledger where kind=$1 and document_id=$2 and id > $3",
    [KIND, me.document_id, HIGH_WATER]);

  await captionDocumentImages(opts);
  const { rows: [second] } = await c.query(
    "select count(*)::int n from usage_ledger where kind=$1 and document_id=$2 and id > $3",
    [KIND, me.document_id, HIGH_WATER]);

  check("re-running the same document adds NO new ledger rows",
    Number(first.n) === Number(second.n) && Number(first.n) > 0,
    `${first.n} row(s) after the first run, ${second.n} after the second`);

  /*
    A row THIS RUN wrote. Without `id > HIGH_WATER` this reads a residue row and
    reports on the key format of whatever wrote it months ago.
  */
  const { rows: keys } = await c.query(
    "select idempotency_key from usage_ledger where kind=$1 and document_id=$2 and id > $3 limit 1",
    [KIND, me.document_id, HIGH_WATER]);
  check("the key is {document_id}:caption.{image id}",
    /^[0-9a-f-]{36}:caption\.img-\d+$/.test(keys[0]?.idempotency_key ?? ""),
    keys[0]?.idempotency_key);
});

// ---------------------------------------------------------------------------
console.log("\nA gate that cannot be reached STOPS the run");
// ---------------------------------------------------------------------------

/*
  Failing open here means spending an unknown amount against an unknown ceiling
  because Postgres was briefly unavailable. The run stops instead, and says why.
*/
await inTxn(async () => {
  const broken = {
    rpc: async (name: string) =>
      name === "spend_gate"
        ? { data: null, error: { message: "connection reset" } }
        : { data: [], error: null },
  } as never;

  const model = stubModel();
  const r = await captionDocumentImages({
    supabase: broken, documentId: me.document_id, orgId: me.org_id,
    projectId: me.project_id, images: await candidates(3), modelId: "claude-haiku-4-5", deps: model.deps,
  });

  check("an unreachable gate stops the run rather than failing open",
    r.captioned === 0 && r.spendReason === "gate_unavailable" && model.calls.length === 0,
    `${r.captioned} captioned, ${model.calls.length} model call(s), reason=${r.spendReason}`);
});

// ---------------------------------------------------------------------------
console.log("\nNO_CONTENT is not a caption");
// ---------------------------------------------------------------------------

await inTxn(async () => {
  await c.query("delete from spend_caps where org_id = $1 and kind = $2", [me.org_id, KIND]);
  const model = stubModel("NO_CONTENT");
  const r = await captionDocumentImages({
    supabase: rpcShim(), documentId: me.document_id, orgId: me.org_id,
    projectId: me.project_id, images: await candidates(3), modelId: "claude-haiku-4-5", deps: model.deps,
  });
  check("an image the model says carries nothing is not stored as a caption",
    r.captioned === 0 && r.emptyContent === 3 && r.captions.length === 0,
    `${r.emptyContent} reported empty, ${r.captions.length} caption(s) kept`);

  /*
    But it WAS still billed — the call happened. Recording it is what keeps the
    ledger equal to the invoice.
  */
  const { rows: [led] } = await c.query(
    "select count(*)::int n from usage_ledger where kind=$1 and document_id=$2 and id > $3",
    [KIND, me.document_id, HIGH_WATER]);
  check("and it was still billed, because the call was still made",
    Number(led.n) === 3, `${led.n} ledger row(s)`);
});

// ---------------------------------------------------------------------------

/*
  THE CLOSING INVARIANT, RESTATED AS A DELTA.

  It used to read `count(*) where kind = 'vision_image'` and demand ZERO. That
  is a claim about the DATABASE — true only on an empty one, and false on the
  shared stage database this suite is aimed at, where it failed on 126 rows
  nobody in this file wrote.

  What the suite can honestly assert is that IT left nothing behind. The
  residue is reported on the way past, because a number that keeps growing is
  worth seeing and is not this suite's to delete.
*/
const { rows: [after] } = await c.query(
  `select count(*) filter (where id > $2)::int as mine,
          count(*)::int                        as total
     from usage_ledger where kind = $1`, [KIND, HIGH_WATER]);
check("nothing this suite spent survived — every case rolled back",
  Number(after.mine) === 0,
  `${after.mine} row(s) written by this run remain · ${after.total} ${KIND} row(s) in the table ` +
  `(${BASELINE_ROWS} were there before it started)`);

await c.end();
console.log(`\n${"=".repeat(72)}`);
if (failed) console.log(`failing: ${problems.join(", ")}\n`);
summary({ name: "caption-run-checks", passed, failed });
console.log("");
