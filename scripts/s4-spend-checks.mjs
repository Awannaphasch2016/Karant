#!/usr/bin/env node
/**
 * S4 — the spend cap, tested as a CAP rather than as a table that exists.
 *
 *   npm run spend-checks
 *
 * SPRINTS.md S4: "Vision spend is capped per project and the cap is enforced,
 * not logged."
 *
 * Every case runs inside a transaction that is ALWAYS rolled back, as the
 * signed-in user, using the same `SET LOCAL ROLE authenticated` +
 * `request.jwt.claims` idiom as the isolation suite. Forging claims needs a
 * direct connection, which is exactly what no application path has — it is a
 * way to ask the database what it would do for a given user, not a bypass.
 *
 * The point of this file is the REFUSALS. A gate that always returns
 * `allowed = true` passes any test that only checks the happy path, and would
 * be indistinguishable from a working cap right up until the invoice.
 */
import pg from "pg";
import "./load-env.mjs";
import { summary } from "./lib/summary.mjs";

const URL_ = process.env.DIRECT_URL;
if (!URL_) {
  console.error("DIRECT_URL is not set.");
  process.exit(1);
}

let passed = 0;
let failed = 0;
const problems = [];

function check(name, ok, detail) {
  if (ok) {
    passed++;
    console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`);
  } else {
    failed++;
    problems.push(name);
    console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`);
  }
}

const c = new pg.Client({ connectionString: URL_ });
await c.connect();

const { rows: who } = await c.query(`
  select m.user_id, m.org_id, m.role, p.id project_id, p.name
    from org_members m
    join projects p on p.org_id = m.org_id
   order by role_rank(m.role) desc
   limit 1`);

if (!who.length) {
  console.error("No org member with a project. Seed one first.");
  await c.end();
  process.exit(1);
}
const me = who[0];

console.log(`\nKarant — S4 spend cap checks`);
console.log(`acting as ${me.role} in project "${me.name}"\n`);

/** Run inside a rolled-back transaction, as the signed-in user. */
async function asUser(fn) {
  await c.query("begin");
  try {
    await c.query("set local role authenticated");
    await c.query("select set_config($1, $2, true)", [
      "request.jwt.claims",
      JSON.stringify({ sub: me.user_id, role: "authenticated" }),
    ]);
    return await fn((sql, params) => c.query(sql, params).then((r) => r.rows));
  } finally {
    await c.query("rollback");
  }
}

const KIND = "vision_image";

// ---------------------------------------------------------------------------
console.log("No cap configured");
// ---------------------------------------------------------------------------

/*
  ABSENCE IS REPORTED, NOT ASSUMED.

  A project with no ceiling is allowed to spend — but it must say so with its
  own reason, because "comfortably inside budget" and "running with no budget"
  look identical from a boolean and are not the same operational fact.
*/
await asUser(async (q) => {
  await q("delete from spend_caps where org_id = $1 and kind = $2", [me.org_id, KIND]);
  const [g] = await q("select * from spend_gate($1, $2, $3, $4)", [me.org_id, KIND, 5, me.project_id]);
  check(
    "no cap configured is allowed, and says so distinctly",
    g.allowed === true && g.reason === "no_cap_configured" && g.cap_usd === null,
    `allowed=${g.allowed} reason=${g.reason} cap=${g.cap_usd}`,
  );
});

// ---------------------------------------------------------------------------
console.log("\nThe cap refuses");
// ---------------------------------------------------------------------------

await asUser(async (q) => {
  await q("select set_spend_cap($1, $2, $3, $4, $5)", [me.org_id, KIND, 1.0, me.project_id, "test"]);

  const [under] = await q("select * from spend_gate($1, $2, $3, $4)", [me.org_id, KIND, 0.25, me.project_id]);
  check(
    "an estimate inside the headroom is allowed",
    under.allowed === true && under.reason === "within_cap",
    `cap=${under.cap_usd} spent=${under.spent_usd} est=${under.estimated} -> ${under.reason}`,
  );

  /*
    THE CENTRAL CASE. The estimate is smaller than the cap and larger than what
    is LEFT. A gate comparing the estimate against the cap rather than against
    the headroom returns true here, and a budget gets spent several times over —
    one individually-under-the-cap call at a time.
  */
  const [over] = await q("select * from spend_gate($1, $2, $3, $4)", [me.org_id, KIND, 5.0, me.project_id]);
  check(
    "an estimate larger than the cap is REFUSED",
    over.allowed === false && over.reason === "would_exceed_cap",
    `cap=${over.cap_usd} est=${over.estimated} -> allowed=${over.allowed} ${over.reason}`,
  );
});

// ---------------------------------------------------------------------------
console.log("\nHeadroom comes from the ledger, not from callers");
// ---------------------------------------------------------------------------

/*
  A caller that under-estimates must not defeat the cap. The next gate call has
  to see the REAL spend — which means reading usage_ledger, not trusting what
  the previous caller said it was about to do.
*/
await asUser(async (q) => {
  await q("select set_spend_cap($1, $2, $3, $4, $5)", [me.org_id, KIND, 1.0, me.project_id, "test"]);

  const [before] = await q("select * from spend_gate($1, $2, $3, $4)", [me.org_id, KIND, 0.1, me.project_id]);

  // Spend 0.90 for real, through the only writer there is.
  await q(
    `select * from record_usage($1, $2, $3, $4, $5, $6, $7, null, null, $8)`,
    [me.org_id, KIND, "anthropic", 1, 0.9, `s4spendtest:${me.project_id}`, me.project_id, "claude-haiku-4-5"],
  );

  const [after] = await q("select * from spend_gate($1, $2, $3, $4)", [me.org_id, KIND, 0.1, me.project_id]);

  check(
    "spend recorded through record_usage() moves the headroom",
    Number(before.spent_usd) === 0 && Number(after.spent_usd) === 0.9,
    `spent ${before.spent_usd} -> ${after.spent_usd}`,
  );

  const [tooMuch] = await q("select * from spend_gate($1, $2, $3, $4)", [me.org_id, KIND, 0.5, me.project_id]);
  check(
    "an estimate that fits the CAP but not the HEADROOM is refused",
    tooMuch.allowed === false && tooMuch.reason === "would_exceed_cap",
    `cap=1.0 spent=${tooMuch.spent_usd} est=0.5 headroom=${tooMuch.headroom} -> ${tooMuch.reason}`,
  );

  // And at the ceiling exactly.
  await q(
    `select * from record_usage($1, $2, $3, $4, $5, $6, $7, null, null, $8)`,
    [me.org_id, KIND, "anthropic", 1, 0.1, `s4spendtest:${me.project_id}:b`, me.project_id, "claude-haiku-4-5"],
  );
  const [atCap] = await q("select * from spend_gate($1, $2, $3, $4)", [me.org_id, KIND, 0.01, me.project_id]);
  check(
    "at the cap exactly, even a one-cent estimate is refused",
    atCap.allowed === false && atCap.reason === "cap_reached",
    `spent=${atCap.spent_usd} cap=${atCap.cap_usd} -> ${atCap.reason}`,
  );
});

// ---------------------------------------------------------------------------
console.log("\nrecord_usage() never refuses");
// ---------------------------------------------------------------------------

/*
  THE ASYMMETRY, ASSERTED.

  record_usage() runs after the vendor call. The money is already spent. If it
  refused once over the cap, the ledger would drift BELOW the invoice and every
  subsequent gate would compute false headroom — the overspend accelerating
  because the cap "worked".

  So: over the cap, the write must still land.
*/
await asUser(async (q) => {
  await q("select set_spend_cap($1, $2, $3, $4, $5)", [me.org_id, KIND, 0.01, me.project_id, "test"]);
  const [rec] = await q(
    `select * from record_usage($1, $2, $3, $4, $5, $6, $7, null, null, $8)`,
    [me.org_id, KIND, "anthropic", 1, 9.99, `s4spendtest:${me.project_id}:over`, me.project_id, "claude-haiku-4-5"],
  );
  check(
    "a charge far over the cap is still RECORDED — the ledger is the truth",
    rec.charged === true && rec.ledger_id != null,
    `$9.99 against a $0.01 cap -> charged=${rec.charged}`,
  );
});

// ---------------------------------------------------------------------------
console.log("\nPrecedence and idempotency");
// ---------------------------------------------------------------------------

await asUser(async (q) => {
  await q("select set_spend_cap($1, $2, $3, null, $4)", [me.org_id, KIND, 100, "org default"]);
  const [inherited] = await q("select * from spend_gate($1, $2, $3, $4)", [me.org_id, KIND, 1, me.project_id]);

  await q("select set_spend_cap($1, $2, $3, $4, $5)", [me.org_id, KIND, 2, me.project_id, "project"]);
  const [specific] = await q("select * from spend_gate($1, $2, $3, $4)", [me.org_id, KIND, 1, me.project_id]);

  check(
    "a project with no cap of its own inherits the org default",
    Number(inherited.cap_usd) === 100,
    `inherited cap=${inherited.cap_usd}`,
  );
  check(
    "a project cap overrides the org default — most specific wins",
    Number(specific.cap_usd) === 2,
    `project cap=${specific.cap_usd} beats org default 100`,
  );

  // set_spend_cap is an upsert; calling it twice must not create two rows.
  await q("select set_spend_cap($1, $2, $3, $4, $5)", [me.org_id, KIND, 3, me.project_id, "again"]);
  const [{ n }] = await q(
    "select count(*)::int n from spend_caps where org_id=$1 and project_id=$2 and kind=$3",
    [me.org_id, me.project_id, KIND]);
  check("set_spend_cap upserts rather than duplicating", n === 1, `${n} row(s)`);
});

// ---------------------------------------------------------------------------
console.log("\nThe boundary");
// ---------------------------------------------------------------------------

/*
  A cap on a kind that cannot be billed is a cap that silently never fires, so
  the check constraint shares usage_ledger's vocabulary.
*/
await asUser(async (q) => {
  let refused = false;
  try {
    await q("select set_spend_cap($1, $2, $3, $4, null)", [me.org_id, "vision_imagee", 5, me.project_id]);
  } catch {
    refused = true;
  }
  check("a cap on a misspelled kind is refused, not silently inert", refused, "'vision_imagee' rejected");
});

// anon must not reach any of this — 0011's lockdown, verified rather than assumed.
const { rows: acl } = await c.query(`
  select proname, coalesce(array_to_string(proacl, ' '), '(default)') acl
    from pg_proc
   where proname in ('spend_gate','set_spend_cap','spend_to_date','can_manage_spend')
   order by proname`);
for (const f of acl) {
  check(
    `${f.name ?? f.proname} carries no anon EXECUTE`,
    !/=X\/|anon=/.test(f.acl.replace(/postgres=X\/postgres|service_role=X\/postgres|authenticated=X\/postgres/g, "")),
    f.acl,
  );
}

await c.end();

console.log(`\n${"=".repeat(72)}`);
if (failed) console.log(`failing: ${problems.join(", ")}\n`);
summary({ name: "spend-checks", passed, failed });
