#!/usr/bin/env node
/**
 * Seed `platform_admins` from ADMIN_USER_IDS.
 *
 *   npm run admin:sync            show what would change
 *   npm run admin:sync -- --apply write it
 *
 * The env var is the SEED, never the gate. `process.env` is invisible to
 * Postgres, so a policy can never read ADMIN_USER_IDS — an env list could only
 * gate a route, and CLAUDE.md is explicit that a route check is presentation.
 * Putting the ids in a table is what makes the concept mean anything at the
 * boundary.
 *
 * ADDITIVE ONLY. It never removes a row that is not in the env var: an
 * operator whose id was dropped from a `.env` by accident should not silently
 * lose break-glass access. Removal is a deliberate `delete from platform_admins`
 * in psql.
 *
 * Reminder of what this grants (0007): NOT cross-tenant read. A platform admin
 * can see that orgs exist via `platform_org_list()` — id, name, slug, member
 * count — and nothing inside them.
 */

import pg from "pg";
import "./load-env.mjs";

const APPLY = process.argv.includes("--apply");
const DB_URL = process.env.DIRECT_URL?.trim();
const RAW = process.env.ADMIN_USER_IDS?.trim() ?? "";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function die(lines) {
  console.error("\n" + lines.join("\n") + "\n");
  process.exit(1);
}

if (!DB_URL) die(["DIRECT_URL is not set — needed to write platform_admins."]);

// Strip an inline `# comment`, then split. The .env template ships with one.
const ids = RAW.replace(/#.*$/, "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

if (ids.length === 0) {
  console.log(
    "\nADMIN_USER_IDS is empty — nothing to sync.\n" +
      "\nFind your user id with:\n" +
      "  select id, email from auth.users;\n" +
      "then set ADMIN_USER_IDS=<uuid>[,<uuid>] in .env.local.\n",
  );
  process.exit(0);
}

const malformed = ids.filter((id) => !UUID.test(id));
if (malformed.length) {
  die([
    "ADMIN_USER_IDS contains values that are not UUIDs:",
    ...malformed.map((m) => `  · ${m}`),
    "",
    "These are Supabase user ids from auth.users.id, not emails.",
  ]);
}

const client = new pg.Client({ connectionString: DB_URL });
await client.connect();

try {
  // Every id must exist. A typo'd uuid would otherwise insert a row that can
  // never match anyone, and `is_platform_admin()` would quietly always be false.
  const { rows: known } = await client.query(
    `select u.id, u.email, (a.user_id is not null) as already
       from auth.users u
       left join platform_admins a on a.user_id = u.id
      where u.id = any($1::uuid[])`,
    [ids],
  );
  const knownIds = new Set(known.map((r) => r.id));
  const unknown = ids.filter((id) => !knownIds.has(id));

  if (unknown.length) {
    die([
      "These ids are not in auth.users — they have never signed up:",
      ...unknown.map((m) => `  · ${m}`),
      "",
      "Sign up first, then re-run. An id that matches no user makes",
      "is_platform_admin() permanently false, silently.",
    ]);
  }

  const toAdd = known.filter((r) => !r.already);
  const existing = known.filter((r) => r.already);

  console.log("");
  for (const r of existing) console.log(`  = already an admin   ${r.email}`);
  for (const r of toAdd) console.log(`  ${APPLY ? "+ added" : "+ would add"}          ${r.email}`);

  const { rows: extra } = await client.query(
    `select a.user_id, u.email from platform_admins a
       join auth.users u on u.id = a.user_id
      where a.user_id <> all($1::uuid[])`,
    [ids],
  );
  for (const r of extra) {
    console.log(`  ! in the table but NOT in ADMIN_USER_IDS: ${r.email}`);
  }
  if (extra.length) {
    console.log(
      "\n  Not removed — this script is additive. Remove deliberately:\n" +
        "    delete from platform_admins where user_id = '<uuid>';",
    );
  }

  if (!APPLY) {
    console.log(`\nDry run. Re-run with --apply to write ${toAdd.length} row(s).\n`);
    process.exit(0);
  }

  if (toAdd.length) {
    await client.query(
      `insert into platform_admins (user_id, note)
       select unnest($1::uuid[]), 'seeded from ADMIN_USER_IDS'
       on conflict (user_id) do nothing`,
      [toAdd.map((r) => r.id)],
    );
  }
  console.log(`\nDone. ${toAdd.length} added, ${existing.length} already present.\n`);
} finally {
  await client.end();
}
