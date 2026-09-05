#!/usr/bin/env node
/**
 * S4 — the reaper covers BOTH stages, with distinct reasons.
 *
 *   npm run reaper-checks
 *
 * SPRINTS.md S4: "A document stuck in `extracting` OR `captioning` past its
 * timeout is failed by the reaper with a distinct reason."
 *
 * Every case runs inside a transaction that is ALWAYS rolled back, as the
 * signed-in user. Nothing here mutates the corpus — a stuck document is
 * simulated by backdating `claimed_at`, and the rollback puts it back.
 *
 * What this exists to catch is the shape of the 0019 bug: a stage that nothing
 * releases, reporting a clean run over a document that is permanently stuck.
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
  select m.user_id, m.org_id, p.id project_id, p.name
    from org_members m join projects p on p.org_id = m.org_id
   order by role_rank(m.role) desc limit 1`);
if (!who.length) { console.error("No org member with a project."); await c.end(); process.exit(1); }
const me = who[0];

const { rows: docs } = await c.query(
  "select id, filename, status, attempts from documents where project_id = $1 limit 1", [me.project_id]);
if (!docs.length) { console.error("No document to work with."); await c.end(); process.exit(1); }
const doc = docs[0];

console.log(`\nKarant — S4 reaper checks`);
console.log(`project "${me.name}" · using "${doc.filename.slice(0, 44)}"\n`);

async function asUser(fn) {
  await c.query("begin");
  try {
    await c.query("set local role authenticated");
    await c.query("select set_config($1, $2, true)", [
      "request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);
    return await fn((sql, params) => c.query(sql, params).then((r) => r.rows));
  } finally {
    await c.query("rollback");
  }
}

/** Park the document in `status`, claimed `minutesAgo` ago, then reap. */
async function stall(q, status, minutesAgo, attempts = 0) {
  await q(
    `update documents set status = $2, claimed_at = now() - ($3 || ' minutes')::interval,
                          attempts = $4, last_error = null
      where id = $1`,
    [doc.id, status, String(minutesAgo), attempts]);
  const [{ reap_stale_claims: reaped }] = await q("select reap_stale_claims()");
  const [after] = await q("select status, attempts, last_error from documents where id = $1", [doc.id]);
  return { reaped, ...after };
}

// ---------------------------------------------------------------------------
console.log("Extraction — the case 0015 already covered");
// ---------------------------------------------------------------------------

await asUser(async (q) => {
  const r = await stall(q, "extracting", 30);
  check("a stale `extracting` claim is reaped back to pending",
    r.reaped === 1 && r.status === "pending",
    `reaped=${r.reaped} -> ${r.status}, attempts=${r.attempts}`);
  check("the reason names EXTRACTION",
    /extraction/i.test(r.last_error ?? ""),
    `"${(r.last_error ?? "").slice(0, 70)}"`);
});

// ---------------------------------------------------------------------------
console.log("\nCaptioning — the case nothing released before 0021");
// ---------------------------------------------------------------------------

await asUser(async (q) => {
  const r = await stall(q, "captioning", 90);
  check("a stale `captioning` claim is reaped at all",
    r.reaped === 1,
    `reaped=${r.reaped}`);

  /*
    RESUME, NOT RESTART. `pending` would re-parse from R2 and re-pay Azure for
    pages already analysed — SPRINTS.md S4: "Re-chunking re-pays NEITHER
    extraction NOR captioning."
  */
  check("it returns to `extracted`, NOT `pending` — extraction is not re-paid",
    r.status === "extracted",
    `-> ${r.status}`);

  check("the reason names CAPTIONING, distinctly from extraction",
    /caption/i.test(r.last_error ?? "") && !/^Extraction did not finish\b/.test(r.last_error ?? ""),
    `"${(r.last_error ?? "").slice(0, 78)}"`);
});

// ---------------------------------------------------------------------------
console.log("\nThe leases differ, and a live worker is not reaped");
// ---------------------------------------------------------------------------

/*
  Captioning is N model calls, not one parse. Reaping a healthy captioning run
  mid-flight is worse than leaving it stuck: two workers then caption the same
  images and BOTH bill for it.
*/
await asUser(async (q) => {
  const r = await stall(q, "captioning", 20);   // past extraction's 10m, inside captioning's 30m
  check("a captioning run 20 minutes old is LEFT ALONE — the longer lease applies",
    r.reaped === 0 && r.status === "captioning",
    `reaped=${r.reaped}, still ${r.status}`);
});

await asUser(async (q) => {
  const r = await stall(q, "extracting", 5);    // inside extraction's 10m
  check("an extraction 5 minutes old is left alone",
    r.reaped === 0 && r.status === "extracting",
    `reaped=${r.reaped}, still ${r.status}`);
});

// ---------------------------------------------------------------------------
console.log("\nThe attempt ceiling applies to both stages");
// ---------------------------------------------------------------------------

/*
  Without a ceiling, a document that reliably kills its worker is reclaimed
  forever — burning the budget on a file that will never succeed while real
  work waits behind it.
*/
await asUser(async (q) => {
  const [{ karant_max_attempts: max }] = await q("select karant_max_attempts()");
  const r = await stall(q, "captioning", 90, max - 1);
  check("a captioning document at the attempt ceiling is FAILED, not resumed",
    r.status === "failed",
    `attempts ${max - 1}+1 of ${max} -> ${r.status}`);
  check("and its failure still names captioning",
    /caption/i.test(r.last_error ?? ""),
    `"${(r.last_error ?? "").slice(0, 78)}"`);
});

// ---------------------------------------------------------------------------
console.log("\nBoth stages in one pass");
// ---------------------------------------------------------------------------

/*
  Two statements would be two `row_count` reads and a caller that sees only the
  second — a reaper reporting "0 reaped" while it reaped four.
*/
const { rows: two } = await c.query(
  "select id from documents where project_id = $1 limit 2", [me.project_id]);
if (two.length === 2) {
  await asUser(async (q) => {
    await q(`update documents set status='extracting', claimed_at=now()-interval '30 minutes', attempts=0 where id=$1`, [two[0].id]);
    await q(`update documents set status='captioning', claimed_at=now()-interval '90 minutes', attempts=0 where id=$1`, [two[1].id]);
    const [{ reap_stale_claims: reaped }] = await q("select reap_stale_claims()");
    check("one reaper pass counts BOTH stages",
      reaped === 2,
      `reaped=${reaped} (expected 2)`);
  });
}

// ---------------------------------------------------------------------------
console.log("\nThe boundary");
// ---------------------------------------------------------------------------

const { rows: acl } = await c.query(
  `select proname, coalesce(array_to_string(proacl, ' '), '(default)') acl
     from pg_proc where proname in ('reap_stale_claims','karant_captioning_lease') order by proname`);
for (const f of acl) {
  const others = f.acl.replace(/postgres=X\/postgres|service_role=X\/postgres|authenticated=X\/postgres/g, "").trim();
  check(`${f.proname} carries no anon or PUBLIC EXECUTE`, others === "" || others === "(default)".slice(0, 0), f.acl);
}

await c.end();
console.log(`\n${"=".repeat(72)}`);
if (failed) console.log(`failing: ${problems.join(", ")}\n`);
summary({ name: "reaper-checks", passed, failed });
console.log("");
