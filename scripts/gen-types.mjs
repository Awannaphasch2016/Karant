#!/usr/bin/env node
/**
 * Generate `src/lib/supabase/database.types.ts` from the live schema.
 *
 *   npm run db:types
 *
 * This is the whole reason there is no ORM in this project. An ORM gives you
 * types by owning the connection — and a connection authenticates as a database
 * ROLE, which turns off all 73 RLS policies (`CLAUDE.md`, `PHASE-1.md` §4).
 * `supabase gen types` gives you the same types by reading the schema, opening
 * no connection the app will ever use.
 *
 * Two routes to the schema. The ACCOUNT route is preferred, and the ordering is
 * not arbitrary:
 *
 *   1. SUPABASE_PROJECT_REF + SUPABASE_ACCESS_TOKEN
 *        Pure HTTP to the Management API. NO DOCKER.
 *
 *   2. DIRECT_URL
 *        `--db-url` starts a Docker container to run pg_dump. Measured
 *        2026-07-31 with Docker Desktop stopped: it fails with
 *        "error running container: exit 1", naming neither Docker nor the fix.
 *        CLAUDE.md says this project is hosted-Supabase with no Docker, so this
 *        is the fallback, not the default.
 *
 * `--local` is not offered at all: same Docker requirement, and there is no
 * local stack here.
 */

import { spawnSync } from "node:child_process";
import { writeFileSync, readFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// Loads .env.local. Must come before any process.env read below.
import "./load-env.mjs";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const OUT = join(ROOT, "src", "lib", "supabase", "database.types.ts");

const DB_URL = process.env.DIRECT_URL?.trim();
const PROJECT_REF = process.env.SUPABASE_PROJECT_REF?.trim();
const ACCESS_TOKEN = process.env.SUPABASE_ACCESS_TOKEN?.trim();

/** Written into the placeholder so a guard can tell it from real output. */
const PLACEHOLDER_MARKER = "KARANT_TYPES_PLACEHOLDER";

function die(lines) {
  console.error("\n" + lines.join("\n") + "\n");
  process.exit(1);
}

if (!DB_URL && !PROJECT_REF) {
  die([
    "Cannot generate types: neither DIRECT_URL nor SUPABASE_PROJECT_REF is set.",
    "",
    "Either one works. Set it in .env.local, then re-run `npm run db:types`:",
    "",
    "  DIRECT_URL        Dashboard > Project Settings > Database >",
    "                         Connection string > Session pooler (port 5432)",
    "",
    "  SUPABASE_PROJECT_REF   the subdomain of NEXT_PUBLIC_SUPABASE_URL,",
    "                         plus `npx supabase login` once",
    "",
    "The schema must also be applied first — `npm run db:push`. Generating",
    "against an empty database produces an EMPTY Database type, which type-checks",
    "every table away and is worse than no types at all. This script refuses to",
    "write that.",
  ]);
}

const args = ["supabase", "gen", "types", "typescript", "--schema", "public"];

// Account route first — it is the only one that does not need Docker.
if (PROJECT_REF && ACCESS_TOKEN) {
  args.push("--project-id", PROJECT_REF);
  console.log(`Generating from project ${PROJECT_REF} via the Management API…`);
} else if (DB_URL) {
  args.push("--db-url", DB_URL);
  console.log("Generating from DIRECT_URL — this route needs Docker running…");
} else {
  args.push("--project-id", PROJECT_REF);
  console.log(`Generating from project ${PROJECT_REF}…`);
}

/*
  Run the CLI's own JS entry point with node — no shell, no npx.

  `shell: true` concatenates argv instead of escaping it (Node DEP0190), and
  DIRECT_URL carries a password. Spawning `npx.cmd` without a shell is EINVAL on
  Windows since the .cmd-injection mitigation. Resolving the pinned dependency
  avoids both, and pins the version CI uses.
*/
const cliEntry = join(ROOT, "node_modules", "supabase", "dist", "supabase.js");
if (!existsSync(cliEntry)) {
  die([
    "The Supabase CLI is not installed.",
    "",
    "  npm install --save-dev supabase",
    "",
    `Expected it at ${cliEntry}`,
  ]);
}

const result = spawnSync(process.execPath, [cliEntry, ...args.slice(1)], {
  encoding: "utf8",
  maxBuffer: 32 * 1024 * 1024,
});

if (result.error) die([`Could not run the Supabase CLI: ${result.error.message}`]);

if (result.status !== 0) {
  // The CLI reports failures as JSON on STDOUT, not stderr. Printing only
  // stderr shows "exited 1" and nothing else, which is how you lose ten minutes
  // to an error the tool already told you.
  const raw = `${result.stdout ?? ""}\n${result.stderr ?? ""}`.trim();
  let message = raw;
  try {
    const parsed = JSON.parse(result.stdout ?? "");
    message = parsed?.error?.message ?? raw;
  } catch {
    /* not JSON — show it as-is */
  }

  const lines = [`supabase gen types exited ${result.status}.`, "", message];

  /*
    A 403 here almost never means "wrong scope". It means the token belongs to a
    Supabase ACCOUNT that cannot see this project — the usual cause is having
    been signed into a different account when generating it. The API says
    "necessary privileges", which sends people to the scopes page for an hour.
    Ask the API which projects the token CAN see and print them.
  */
  if (/privileges|forbidden|403/i.test(message) && PROJECT_REF && ACCESS_TOKEN) {
    lines.push("");
    try {
      const res = await fetch("https://api.supabase.com/v1/projects", {
        headers: { Authorization: `Bearer ${ACCESS_TOKEN}` },
      });
      const projects = await res.json();
      if (Array.isArray(projects)) {
        const visible = projects.map((p) => `  ${p.ref}  ${p.name}`);
        lines.push(
          `The token is valid — it can list ${projects.length} project(s):`,
          ...visible,
          "",
          `But ${PROJECT_REF} is NOT among them.`,
          "",
          "That is an ACCOUNT mismatch, not a scope one. The token was generated",
          "from a Supabase account that does not own this project. Sign in as the",
          "account that owns it and generate the token there:",
          "",
          "  https://supabase.com/dashboard/account/tokens",
        );
      }
    } catch {
      lines.push("(could not list the token's projects to say more)");
    }
    // Let the fetch socket finish closing. process.exit() while a libuv handle
    // is mid-close trips "Assertion failed: !(handle->flags & UV_HANDLE_CLOSING)"
    // on Windows, which prints after the message and reads like a crash.
    await new Promise((r) => setTimeout(r, 50));
    die(lines);
  }

  // "error running container: exit 1" is the CLI's entire explanation for a
  // stopped Docker daemon. Say the actual thing.
  if (/running container|docker/i.test(message)) {
    lines.push(
      "",
      "That is Docker. `--db-url` runs pg_dump inside a container, and the daemon",
      "is not running. This project is hosted-Supabase with no Docker (CLAUDE.md),",
      "so take the account route instead — it is pure HTTP:",
      "",
      "  1. https://supabase.com/dashboard/account/tokens  ->  Generate new token",
      "  2. put it in .env.local:   SUPABASE_ACCESS_TOKEN=sbp_…",
      "  3. npm run db:types",
      "",
      "SUPABASE_PROJECT_REF is already set, so that is the only missing piece.",
      "(Starting Docker Desktop would also work, but nothing else here needs it.)",
    );
    die(lines);
  }

  if (/access token|not.*logged in|unauthor/i.test(message)) {
    lines.push(
      "",
      "The CLI needs an account token to read a hosted project's schema. Either:",
      "",
      "  npx supabase login                       # opens a browser, once per machine",
      "  SUPABASE_ACCESS_TOKEN=sbp_…              # https://supabase.com/dashboard/account/tokens",
      "",
      "Or skip the account entirely by setting DIRECT_URL in .env.local —",
      "this script prefers it and it needs no login.",
    );
  }

  die(lines);
}

const out = result.stdout ?? "";

/*
  The refusal that matters.

  `gen types` against a database with no tables succeeds and emits a valid file
  whose `Tables` object is empty. Every `.from("projects")` then resolves to
  `never`, the build fails in a dozen unrelated places, and the actual cause —
  migrations were never applied — is nowhere in the error. Fail here instead,
  and say it.
*/
const tableCount = (out.match(/^ {6}\w+: \{$/gm) ?? []).length;
if (!out.includes("export type Database") || tableCount === 0) {
  die([
    "The schema returned NO tables, so the generated types would be empty.",
    "",
    "That almost always means the migrations have not been applied to this",
    "project. Run:",
    "",
    "  npm run db:push        # applies 0001 -> 0006",
    "",
    "then re-run `npm run db:types`. Nothing was written.",
  ]);
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(
  OUT,
  "// GENERATED FILE — do not edit by hand.\n" +
    "// Regenerate with: npm run db:types\n" +
    "// Source: the live `public` schema, i.e. supabase/migrations/0001–0006.\n\n" +
    out,
);

console.log(`\nWrote ${OUT}`);
console.log(`~${tableCount} type blocks. Run \`npm run typecheck\` to see what it caught.\n`);

// Not fatal, but worth knowing: a stale placeholder left behind elsewhere.
if (existsSync(OUT) && readFileSync(OUT, "utf8").includes(PLACEHOLDER_MARKER)) {
  console.error("WARNING: the output still contains the placeholder marker.");
  process.exit(1);
}
