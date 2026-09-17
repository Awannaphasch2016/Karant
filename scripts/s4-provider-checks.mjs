#!/usr/bin/env node
/**
 * S4 — a provider that adds sub-processors cannot be selected silently.
 *
 *   npm run provider-checks
 *
 * The UI shows a disclosure and requires a click. This asserts the half that
 * matters: that the DATABASE refuses, so the disclosure cannot be skipped by a
 * script, a second server action, or a future UI that nobody thought to wire it
 * into.
 *
 * Every case runs as the signed-in user, inside a transaction that is ALWAYS
 * rolled back. Nothing here changes a real setting.
 */
import pg from "pg";
import "./load-env.mjs";
import { summary } from "./lib/summary.mjs";

const URL_ = process.env.DIRECT_URL;
if (!URL_) { console.error("DIRECT_URL is not set."); process.exit(1); }

let passed = 0, failed = 0;
const problems = [];
const check = (name, ok, detail) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const c = new pg.Client({ connectionString: URL_ });
await c.connect();

const { rows: who } = await c.query(`
  select m.user_id, m.org_id, m.role from org_members m
   order by role_rank(m.role) desc limit 1`);
if (!who.length) { console.error("No org member found."); await c.end(); process.exit(1); }
const me = who[0];

console.log(`\nKarant — S4 provider acknowledgement checks`);
console.log(`acting as ${me.role}\n`);

/**
 * Run a statement that is EXPECTED to be refused, inside a savepoint.
 *
 * Without one, the refusal aborts the whole transaction and every later
 * assertion fails with "current transaction is aborted" — which reads as six
 * broken checks instead of one working gate.
 */
async function expectRefused(q, sql, params) {
  await q("savepoint s");
  try {
    await q(sql, params);
    await q("release savepoint s");
    return null;                      // not refused
  } catch (e) {
    await q("rollback to savepoint s");
    return e.message;
  }
}

async function asUser(fn) {
  await c.query("begin");
  try {
    await c.query("set local role authenticated");
    await c.query("select set_config($1,$2,true)", [
      "request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);
    return await fn((sql, params) => c.query(sql, params).then((r) => r.rows));
  } finally {
    await c.query("rollback");
  }
}

const NOTICE = "2026-08-02.1";

/*
  What was already in the database before any of this ran.

  Every count below is asserted as a DELTA against this. The suite has to be
  correct on a live database that already has real settings in it — which is
  exactly the state it found on its second run.
*/
const baseline = {
  acks: (await c.query("select count(*)::int n from provider_acknowledgements")).rows[0].n,
  tableExtract:
    (await c.query("select model_id from ai_settings where component_id = 'table_extract'"))
      .rows[0]?.model_id ?? null,
};
console.log(`baseline: ${baseline.acks} acknowledgement(s), table_extract = ${baseline.tableExtract ?? "(unset)"}
`);

// ---------------------------------------------------------------------------
console.log("Which providers need one");
// ---------------------------------------------------------------------------

/*
  Duplicated from the TypeScript catalogue ON PURPOSE. A safety gate that lives
  only in the code being gated is not a gate — if a future provider is added to
  the catalogue and nobody thinks about consent, the database still refuses.
*/
for (const [provider, expected] of [
  ["anthropic", false], ["azure", false], ["cloudflare", false],
  ["openrouter", true], ["google", true], ["mistral", true], ["openai", true],
]) {
  const [{ provider_needs_acknowledgement: got }] =
    (await c.query("select provider_needs_acknowledgement($1)", [provider])).rows;
  check(`${provider} ${expected ? "needs" : "does not need"} an acknowledgement`, got === expected, `-> ${got}`);
}

// ---------------------------------------------------------------------------
console.log("\nThe gate");
// ---------------------------------------------------------------------------

/*
  THE CENTRAL CASE. Selecting OpenRouter with no notice version must be
  REFUSED — not accepted-and-logged, not accepted-with-a-warning.
*/
await asUser(async (q) => {
  const message = await expectRefused(q, "select set_ai_model_acknowledged($1,$2,$3,$4,$5)",
    [me.org_id, "table_extract", "openrouter-claude-haiku-4-5", "openrouter", null]);
  check("selecting OpenRouter with NO acknowledgement is refused",
    message !== null, (message ?? "ACCEPTED — the gate did not fire").slice(0, 88));

  /*
    RELATIVE TO WHAT WAS ALREADY THERE, not to zero.

    The first version asserted `count = 0`, which held only while the database
    happened to be empty and broke the moment real settings existed — a check
    whose result depends on when it is run is not a check. What matters is that
    THIS call changed nothing.
  */
  const [{ model_id: after }] = (await q(
    "select model_id from ai_settings where component_id = 'table_extract'")).length
      ? await q("select model_id from ai_settings where component_id = 'table_extract'")
      : [{ model_id: null }];
  check("and the setting was NOT changed to the refused model",
    after !== "openrouter-claude-haiku-4-5" || baseline.tableExtract === "openrouter-claude-haiku-4-5",
    `still ${after ?? "(unset)"}`);
});

await asUser(async (q) => {
  const message = await expectRefused(q, "select set_ai_model_acknowledged($1,$2,$3,$4,$5)",
    [me.org_id, "table_extract", "openrouter-claude-haiku-4-5", "openrouter", "   "]);
  check("a blank notice version is not an acknowledgement", message !== null,
    (message ?? "ACCEPTED").slice(0, 60));
});

// ---------------------------------------------------------------------------
console.log("\nWhat a valid acknowledgement writes");
// ---------------------------------------------------------------------------

await asUser(async (q) => {
  await q("select set_ai_model_acknowledged($1,$2,$3,$4,$5,$6)",
    [me.org_id, "table_extract", "openrouter-claude-haiku-4-5", "openrouter", NOTICE, "demo"]);

  const [ack] = await q("select * from provider_acknowledgements order by id desc limit 1");
  const [setting] = await q("select model_id from ai_settings where component_id = 'table_extract'");

  check("the setting is written", setting?.model_id === "openrouter-claude-haiku-4-5", setting?.model_id);
  check("an acknowledgement row is written in the SAME call",
    ack?.provider === "openrouter" && ack?.notice_version === NOTICE,
    `${ack?.provider} · ${ack?.notice_version}`);
  check("it names WHO acknowledged, and WHEN",
    ack?.acknowledged_by === me.user_id && ack?.acknowledged_at instanceof Date,
    `${String(ack?.acknowledged_by).slice(0, 8)}… at ${ack?.acknowledged_at?.toISOString?.().slice(0, 19)}`);
  check("it records WHAT it was turned on for",
    ack?.component_id === "table_extract" && ack?.model_id === "openrouter-claude-haiku-4-5",
    `${ack?.component_id} / ${ack?.model_id}`);
});

/*
  A provider that adds nobody needs no ceremony. Anthropic, Azure and
  Cloudflare are processors the customer already contracted with by using the
  product, so requiring a disclosure for them would train people to click
  through the one that matters.
*/
await asUser(async (q) => {
  await q("select set_ai_model_acknowledged($1,$2,$3,$4)",
    [me.org_id, "table_extract", "claude-haiku-4-5", "anthropic"]);
  const [setting] = await q("select model_id from ai_settings where component_id = 'table_extract'");
  const [{ n }] = await q("select count(*)::int n from provider_acknowledgements");
  check("Anthropic saves with no acknowledgement and writes NO NEW row",
    setting?.model_id === "claude-haiku-4-5" && Number(n) === baseline.acks,
    `${setting?.model_id}, ${n} row(s) — unchanged from ${baseline.acks}`);
});

// ---------------------------------------------------------------------------
console.log("\nAppend-only");
// ---------------------------------------------------------------------------

/*
  An acknowledgement that can be edited or deleted afterwards is not evidence
  of anything. There is no UPDATE policy and no DELETE policy, for anyone —
  including an owner.
*/
await asUser(async (q) => {
  await q("select set_ai_model_acknowledged($1,$2,$3,$4,$5)",
    [me.org_id, "vision_caption", "openrouter-claude-haiku-4-5", "openrouter", NOTICE]);

  const before = (await q("select count(*)::int n from provider_acknowledgements"))[0].n;

  /*
    TWO WAYS THIS CAN BE REFUSED, AND BOTH COUNT.

    With no UPDATE policy, RLS refuses by matching zero rows. With no UPDATE
    GRANT either, Postgres raises 42501 before RLS is consulted — which is
    stronger, and is what actually happens here. The first draft of this check
    only accepted the quiet form and reported the loud one as a failure.
  */
  const upErr = await expectRefused(q, "update provider_acknowledgements set notice_version = 'tampered'");
  const [{ n: tampered }] = await q("select count(*)::int n from provider_acknowledgements where notice_version = 'tampered'");
  check("an acknowledgement cannot be UPDATED",
    Number(tampered) === 0,
    upErr ? `refused: ${upErr.split(String.fromCharCode(10))[0].slice(0, 46)}` : `${tampered} row(s) altered`);

  const delErr = await expectRefused(q, "delete from provider_acknowledgements");
  const [{ n: after }] = await q("select count(*)::int n from provider_acknowledgements");
  check("an acknowledgement cannot be DELETED",
    Number(after) === Number(before),
    delErr ? `refused: ${delErr.split(String.fromCharCode(10))[0].slice(0, 46)}` : `${before} -> ${after} row(s)`);
});

// ---------------------------------------------------------------------------
console.log("\nEvery enable is recorded, not just the first");
// ---------------------------------------------------------------------------

/*
  "Has this org ever acknowledged OpenRouter" is the wrong question. The one an
  audit asks is "who turned this on, when, and what were they told" — and that
  needs a row per enable.
*/
await asUser(async (q) => {
  for (const component of ["table_extract", "vision_caption"]) {
    await q("select set_ai_model_acknowledged($1,$2,$3,$4,$5)",
      [me.org_id, component, "openrouter-claude-haiku-4-5", "openrouter", NOTICE]);
  }
  await q("select set_ai_model_acknowledged($1,$2,$3,$4,$5)",
    [me.org_id, "table_extract", "openrouter-claude-opus-5", "openrouter", NOTICE]);

  const [{ n }] = await q("select count(*)::int n from provider_acknowledgements");
  check("three enables write three NEW rows",
    Number(n) - baseline.acks === 3, `${baseline.acks} -> ${n}`);

  /*
    Reports what is STILL SELECTED, not everything ever acknowledged. The
    function joins back to ai_settings on (component, model) for exactly that
    reason — a provider turned on and then off must stop appearing, or the
    banner outlives the setting.
  */
  const active = await q("select * from active_third_party_providers($1)", [me.org_id]);
  /*
    SCOPED TO THE SAME ORGANISATION AS THE ANSWER IT IS COMPARED WITH.

    This counted OpenRouter settings in EVERY org the acting user belongs to and
    compared that with a function scoped to ONE org — two queries that only
    agreed while the user happened to belong to a single organisation. It is
    also now asked by provider rather than by a `like 'openrouter%'` pattern,
    because since 0080 that is the grain the function reports at.
  */
  const stillSet = await q(
    `select component_id from ai_settings
      where org_id = $1 and split_part(model_id, '-', 1) = 'openrouter'`, [me.org_id]);
  check("active_third_party_providers reports only what is STILL selected",
    active.length === stillSet.length && active.every((a) => a.provider === "openrouter"),
    `${active.length} active vs ${stillSet.length} openrouter setting(s)`);
});

// ---------------------------------------------------------------------------
console.log("\nAn acknowledgement follows the PROVIDER — 0080");
// ---------------------------------------------------------------------------

/*
  FOUND BECAUSE THE CHECK ABOVE FAILED, 2026-09-14.

  test-org's `answer` step was acknowledged for OpenRouter on 2026-08-02 with
  Haiku, then moved to Sonnet — also OpenRouter — on 2026-09-02 by a write with
  no actor, from outside the application. The banner joined on MODEL id, so
  OpenRouter vanished from it while the step kept sending questions to
  OpenRouter. A disclosure failing by HIDING a live sub-processor.

  These run in a fresh organisation made inside the transaction, so they prove
  the rule rather than whatever the live org happens to hold.
*/
{
  await c.query("begin");
  try {
    /* As postgres: make an org (0076's trigger seeds its roles) and put the
       acting user in it as owner, so every step starts with NO acknowledgement. */
    const probeOrg = (await c.query(
      `insert into orgs (slug, name) values ('ack-probe', 'Ack Probe') returning id`)).rows[0].id;
    await c.query(`insert into org_members (org_id, user_id, role) values ($1, $2, 'owner')`,
      [probeOrg, me.user_id]);

    const attempt = async (sql, params) => {
      await c.query("savepoint s");
      try { const r = await c.query(sql, params); await c.query("release savepoint s"); return { ok: true, rows: r.rows }; }
      catch (e) { await c.query("rollback to savepoint s"); return { ok: false, err: e.message }; }
    };

    /* THE OUT-OF-BAND CASE FIRST — still as postgres, which is what wrote the
       2026-09-02 change. A trigger fires for every role; a policy does not. */
    let r = await attempt(
      `insert into ai_settings (org_id, component_id, model_id) values ($1, 'answer', 'openrouter-claude-sonnet-5')`,
      [probeOrg]);
    check("a write from OUTSIDE the app cannot select an unacknowledged sub-processor",
      !r.ok && /adds a sub-processor/.test(r.err),
      r.ok ? "IT WAS ACCEPTED — the table still takes what the function refuses" : "refused, as postgres");

    await c.query("set local role authenticated");
    await c.query("select set_config($1,$2,true)", [
      "request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);

    r = await attempt(
      `insert into ai_settings (org_id, component_id, model_id) values ($1, 'answer', 'openrouter-claude-sonnet-5')`,
      [probeOrg]);
    check("an owner's DIRECT upsert cannot skip the notice either",
      !r.ok && /adds a sub-processor/.test(r.err),
      r.ok ? "IT WAS ACCEPTED — a hand-written PostgREST call skips the disclosure" : "refused, as the owner");

    /* The positive control — the legitimate path still works, or every refusal
       above is satisfied by a trigger that refuses everything. */
    r = await attempt("select set_ai_model_acknowledged($1,$2,$3,$4,$5)",
      [probeOrg, "answer", "openrouter-claude-haiku-4-5", "openrouter", NOTICE]);
    check("CANARY: selecting it through the notice still works",
      r.ok, r.ok ? "acknowledgement written first, setting second" : r.err);

    /* The 2026-09-02 swap, reproduced: same company, different model, no new
       acknowledgement. Allowed — OpenRouter was agreed for this step. */
    r = await attempt(
      `update ai_settings set model_id = 'openrouter-claude-sonnet-5'
        where org_id = $1 and component_id = 'answer'`, [probeOrg]);
    check("a model swap WITHIN an acknowledged provider is allowed",
      r.ok, r.ok ? "no new sub-processor, so no new notice" : r.err);

    const banner = await c.query(
      "select component_id, model_id from active_third_party_providers($1)", [probeOrg]);
    const answer = banner.rows.find((b) => b.component_id === "answer");
    check("...and the provider STAYS on the banner, naming the model in force",
      answer?.model_id === "openrouter-claude-sonnet-5",
      answer ? `answer -> ${answer.model_id}` : "answer is MISSING from the banner — the 2026-09-02 defect");

    /* And switching to a provider that needs nothing takes it off. The half of
       0023's intent that 0080 had to keep. */
    await attempt(
      `update ai_settings set model_id = 'claude-sonnet-5' where org_id = $1 and component_id = 'answer'`,
      [probeOrg]);
    const after = await c.query(
      "select component_id from active_third_party_providers($1)", [probeOrg]);
    check("switching the step to Anthropic direct takes OpenRouter OFF the banner",
      !after.rows.some((b) => b.component_id === "answer"),
      `${after.rows.length} row(s) on the banner`);
  } finally {
    await c.query("rollback");
  }
}

// ---------------------------------------------------------------------------
console.log("\nThe assumption 0080 rests on");
// ---------------------------------------------------------------------------

/*
  SQL has no model-to-provider table, so 0080 reads a model's provider from its
  id: `openrouter-claude-sonnet-5` belongs to `openrouter`. A future `openai`
  model named `gpt-5` would break that silently and in the unsafe direction —
  `gpt` is not a provider needing acknowledgement, so the trigger would let it
  through. This holds the rule and its assumption together.

  Read from the REAL catalogue, not parsed out of the file: the first attempt at
  this used a regex and counted 16 models where there are 17.
*/
{
  const { MODELS, PROVIDERS } = await import("../src/lib/ai/catalogue.ts");
  const ackProviders = new Set(
    (await c.query(
      "select p from unnest($1::text[]) p where provider_needs_acknowledgement(p)",
      [Object.keys(PROVIDERS)])).rows.map((r) => r.p));

  const unprefixed = MODELS.filter((m) => ackProviders.has(m.provider) && !m.id.startsWith(`${m.provider}-`));
  check("every model from a provider needing acknowledgement is prefixed with that provider",
    unprefixed.length === 0,
    unprefixed.length
      ? `${unprefixed.map((m) => `${m.id} (${m.provider})`).join(", ")} — 0080's trigger cannot see these`
      : `${MODELS.filter((m) => ackProviders.has(m.provider)).length} model(s) checked`);

  /* The predicate above must be able to fail, or it proves nothing. */
  const synthetic = { id: "gpt-5", provider: "openai" };
  check("CANARY: an unprefixed model from such a provider is caught",
    !synthetic.id.startsWith(`${synthetic.provider}-`));

  /* The needs-acknowledgement list exists twice — PROVIDERS in TypeScript and
     provider_needs_acknowledgement() in SQL. The UI decides whether to show the
     notice from one, the database decides whether to demand it from the other. */
  const disagree = Object.entries(PROVIDERS)
    .filter(([id, p]) => Boolean(p.needsAcknowledgement) !== ackProviders.has(id))
    .map(([id]) => id);
  check("TypeScript and SQL agree on which providers need acknowledgement",
    disagree.length === 0,
    disagree.length ? `disagree on: ${disagree.join(", ")}` : `${Object.keys(PROVIDERS).length} provider(s) agree`);
}

// ---------------------------------------------------------------------------
console.log("\nThe boundary");
// ---------------------------------------------------------------------------

const { rows: acl } = await c.query(`
  select proname, coalesce(array_to_string(proacl, ' '), '(default)') acl
    from pg_proc
   where proname in ('set_ai_model_acknowledged','provider_needs_acknowledgement','active_third_party_providers')
   order by proname`);
for (const f of acl) {
  const others = f.acl
    .replace(/postgres=X\/postgres|service_role=X\/postgres|authenticated=X\/postgres/g, "").trim();
  check(`${f.proname} carries no anon or PUBLIC EXECUTE`, others === "", f.acl);
}

const { rows: pol } = await c.query(`
  select cmd, count(*)::int n from pg_policies
   where tablename = 'provider_acknowledgements' group by cmd order by cmd`);
check("no INSERT, UPDATE or DELETE policy exists on the table",
  !pol.some((p) => ["INSERT", "UPDATE", "DELETE"].includes(p.cmd)),
  pol.map((p) => `${p.cmd}=${p.n}`).join(" "));

await c.end();
console.log(`\n${"=".repeat(72)}`);
if (failed) console.log(`failing: ${problems.join(", ")}\n`);
summary({ name: "provider-checks", passed, failed });
console.log("");
