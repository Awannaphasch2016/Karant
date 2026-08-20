/**
 * The org switcher — the cookie narrowing, and 0046 in the live database.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS SUITE IS ACTUALLY DEFENDING
 * ---------------------------------------------------------------------------
 *
 * `org_members` has always had primary key `(org_id, user_id)` and
 * `karant_whoami()` has always returned one row per membership, so multi-org
 * was true in the database and false in the application: twelve call sites read
 * `whoami?.[0]` from a function with no ORDER BY.
 *
 * The static half proves the narrowing rejects what it must. The live half asks
 * the database whether 0046 took effect, because DDL that has been read is not
 * DDL that has run — `0001` was reviewed for months and failed its first push.
 *
 * Run: npm run org-checks
 */
import pg from "pg";
import { readFileSync } from "node:fs";
import { pickOrg, ORG_COOKIE, type Membership } from "../src/lib/org/config.ts";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

const member = (id: string, name: string): Membership => ({
  user_id: "00000000-0000-0000-0000-0000000000ff",
  org_id: id,
  org_name: name,
  role: "senior",
  clearance: 20,
  visible_projects: 3,
  can_see_commercial: false,
  can_answer_asks: true,
  can_approve_risky: false,
  can_see_costs: false,
  can_manage_people: false,
});

const A = member("11111111-1111-1111-1111-111111111111", "Alpha");
const B = member("22222222-2222-2222-2222-222222222222", "Beta");

console.log("\nThe cookie narrowing — pickOrg\n");

check("no memberships resolves to nothing",
  pickOrg([], A.org_id) === undefined,
  "a person in no org must not be handed one");

check("a cookie naming a real membership wins",
  pickOrg([A, B], B.org_id)?.org_id === B.org_id);

check("an absent cookie falls back to the first row",
  pickOrg([A, B], undefined)?.org_id === A.org_id,
  "0046 made 'first' deterministic — ORDER BY o.name, o.id");

check("an empty cookie falls back rather than matching an empty org_id",
  pickOrg([A, B], "")?.org_id === A.org_id);

/*
  THE ONE THAT MATTERS. The cookie is not httpOnly and is trivially editable,
  so the whole design rests on a value naming an org the reader is not in
  resolving to the fallback rather than to that org.
*/
check("a cookie naming an org the caller is NOT in resolves to the fallback",
  pickOrg([A], B.org_id)?.org_id === A.org_id,
  "forged value must not select a non-membership");

check("...and that holds for a value that is not a uuid at all",
  pickOrg([A, B], "'; drop table orgs; --")?.org_id === A.org_id);

check("the cookie name is not the locale cookie",
  ORG_COOKIE === "karant-org", ORG_COOKIE);

/* --------------------------------------------------------------------------
   CANARY — a check that cannot fail is not a check.

   `pickOrg` returning `memberships[0]` unconditionally would pass four of the
   assertions above. This asserts the one behaviour that separates a real
   narrowing from that stub, in the opposite direction to the test above it.
   -------------------------------------------------------------------------- */
check("CANARY: pickOrg is not simply returning the first row",
  pickOrg([A, B], B.org_id)?.org_id !== pickOrg([A, B], undefined)?.org_id,
  "if these two agree, the cookie is being ignored entirely");

console.log("\n0046, in the live database\n");

/* .env.local when it exists; otherwise the process env — so
   `doppler run -- npm run <suite>` works with no file on disk. Same
   precedence as node's --env-file-if-exists: an existing file wins. */
const env = (() => {
  try {
    return Object.fromEntries(
      readFileSync(".env.local", "utf8").split(/\r?\n/)
        .filter((l) => l && !l.startsWith("#") && l.includes("="))
        .map((l) => { const i = l.indexOf("="); return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^['"]|['"]$/g, "")]; }),
    );
  } catch {
    return { ...process.env };
  }
})();

if (!env.DIRECT_URL) {
  console.log("  \x1b[33mSKIP\x1b[0m  live checks — DIRECT_URL is not set in .env.local");
} else {
  const c = new pg.Client({ connectionString: env.DIRECT_URL, ssl: { rejectUnauthorized: false } });
  await c.connect();
  try {
    const { rows: cons } = await c.query(
      `select pg_get_constraintdef(oid) as def from pg_constraint
        where conrelid='public.run_events'::regclass and conname='run_events_type_check'`);
    check("run_events accepts 'gate.opened'",
      /gate\.opened/.test(cons[0]?.def ?? ""),
      cons.length ? "constraint present" : "constraint MISSING — has 0046 been pushed?");

    const { rows: overload } = await c.query(
      `select p.oid::regprocedure::text as sig, p.prosecdef,
              coalesce(p.proconfig::text,'') as config
         from pg_proc p join pg_namespace n on n.oid=p.pronamespace
        where n.nspname='public' and p.proname='visible_project_ids'
        order by sig`);
    check("both visible_project_ids overloads exist",
      overload.length === 2, overload.map((r) => r.sig).join(" · "));
    check("...the zero-argument one was left alone",
      overload.some((r) => r.sig === "visible_project_ids()"));
    check("...and the new one has its own search_path",
      overload.some((r) => r.sig.includes("uuid") && /search_path/.test(r.config)),
      "role_rank() has no SET clause, so the caller must supply the path");

    const { rows: who } = await c.query(
      `select pg_get_functiondef(p.oid) as def
         from pg_proc p join pg_namespace n on n.oid=p.pronamespace
        where n.nspname='public' and p.proname='karant_whoami'`);
    const def = who[0]?.def ?? "";
    check("karant_whoami orders its rows", /order\s+by/i.test(def),
      /order\s+by[^\n]*/i.exec(def)?.[0]?.trim() ?? "NO ORDER BY — 'row zero' is undefined");
    check("...and counts projects per org, not across all of them",
      /visible_project_ids\(\s*o\.id\s*\)/.test(def),
      /visible_project_ids\([^)]*\)/.exec(def)?.[0] ?? "not found");

    /*
      `has_function_privilege` RAISES 42883 on a function that does not exist,
      so asking it unconditionally turned "0046 has not been pushed" into a
      stack trace that hid the six honest failures above it. Ask only when the
      function is there; say so plainly when it is not.
    */
    const hasOverload = overload.some((r) => r.sig.includes("uuid"));
    if (!hasOverload) {
      check("PUBLIC cannot execute the new overload", false,
        "cannot be asked — visible_project_ids(uuid) does not exist yet");
    } else {
      const { rows: pub } = await c.query(
        `select has_function_privilege('public','public.visible_project_ids(uuid)','execute') as granted`);
      check("PUBLIC cannot execute the new overload", pub[0]?.granted === false,
        "karant_lock_down_routines() runs at the end of 0046");
    }
  } finally {
    await c.end();
  }
}

console.log(`\n${failed === 0 ? `\x1b[32m${passed} passed\x1b[0m` : `\x1b[31m${failed} failed\x1b[0m of ${passed + failed}`}`);
if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
console.log();
process.exit(failed ? 1 : 0);
