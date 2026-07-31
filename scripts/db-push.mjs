#!/usr/bin/env node
/**
 * Apply supabase/migrations/* to the project in DIRECT_URL.
 *
 *   npm run db:push              apply
 *   npm run db:push -- --dry-run show what would be applied, change nothing
 *
 * Why a script and not `"db:push": "supabase db push --db-url \"$DIRECT_URL\""`:
 * npm runs scripts through cmd.exe on Windows, where `$DIRECT_URL` is a literal
 * string. The CLI then reports `failed to parse connection string: $DIRECT_URL`,
 * which is accurate and mystifying. (`db:seed` has the same latent bug — it is
 * a psql one-liner with `$DIRECT_URL` in it.)
 *
 * This also loads .env.local, which the Supabase CLI does not, and prints the
 * target project before writing to it. `db push` is the one command here that
 * changes a database.
 */

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import "./load-env.mjs";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const CLI = join(ROOT, "node_modules", "supabase", "dist", "supabase.js");

const DB_URL = process.env.DIRECT_URL?.trim();
const passthrough = process.argv.slice(2);

function die(lines) {
  console.error("\n" + lines.join("\n") + "\n");
  process.exit(1);
}

if (!DB_URL) {
  die([
    "DIRECT_URL is not set.",
    "",
    "Dashboard > Project Settings > Database > Connection string > Session pooler",
    "Port 5432, not 6543.",
  ]);
}

if (/:6543(\/|$|\?)/.test(DB_URL)) {
  die([
    "DIRECT_URL is the transaction pooler (port 6543).",
    "Migrations need the SESSION pooler on 5432.",
  ]);
}

if (!existsSync(CLI)) {
  die(["The Supabase CLI is not installed.", "", "  npm install --save-dev supabase"]);
}

// Say what is about to be written to. Never print the password.
const ref = (DB_URL.match(/postgres\.([a-z0-9]{20}):/) || DB_URL.match(/@db\.([a-z0-9]{20})\./) || [])[1];
const appRef = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").match(/https?:\/\/([a-z0-9]{20})\./)?.[1];
const dry = passthrough.includes("--dry-run");

console.log(`\n${dry ? "DRY RUN — " : ""}applying migrations to project ${ref ?? "?"}` +
  `${ref && appRef && ref === appRef ? "  (the project the app uses)" : ""}\n`);

// No shell: DIRECT_URL carries a password, and shell:true concatenates argv
// rather than escaping it.
const result = spawnSync(
  process.execPath,
  [CLI, "db", "push", "--db-url", DB_URL, ...passthrough],
  { stdio: "inherit" },
);

process.exit(result.status ?? 1);
