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
  const stillSet = await q(
    "select component_id from ai_settings where model_id like 'openrouter%'");
  check("active_third_party_providers reports only what is STILL selected",
    active.length === stillSet.length && active.every((a) => a.provider === "openrouter"),
    `${active.length} active vs ${stillSet.length} openrouter setting(s)`);
});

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
