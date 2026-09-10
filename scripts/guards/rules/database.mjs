/**
 * Section 6: what only a database can answer.
 *
 * One rule that CAN be read statically — the generated types — and three that
 * cannot, declared as SKIPs so they are never mistaken for green.
 */

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../lib/files.mjs";
import { report } from "../lib/report.mjs";

/**
 * `database.types.ts` starts life as a permissive placeholder so the wiring
 * compiles before a schema exists. That is the correct starting state and a
 * dangerous resting state: everything type-checks, nothing is actually typed.
 * Reported as SKIP — visible on every run, never counted as a pass.
 */
function reportGeneratedTypes() {
  const path = "src/lib/supabase/database.types.ts";
  const full = join(ROOT, path);

  if (!existsSync(full)) {
    report("db-generated-types", "FAIL",
      `${path} is missing, but client.ts, server.ts and middleware.ts import Database from it.`,
      [`run: npm run db:types`]);
    return;
  }

  const src = readFileSync(full, "utf8");
  if (src.includes("KARANT_TYPES_PLACEHOLDER")) {
    report("db-generated-types", "SKIP",
      "src/lib/supabase/database.types.ts is still the PLACEHOLDER — `Database` is `any`, so no query is\n" +
      "      actually type-checked. The wiring is done; only the file needs replacing:\n" +
      "        npm run db:push     apply 0001 -> 0006\n" +
      "        npm run db:types    overwrite the placeholder");
    return;
  }

  const tables = (src.match(/^ {6}\w+: \{$/gm) ?? []).length;
  if (!src.includes("export type Database") || tables === 0) {
    report("db-generated-types", "FAIL",
      `${path} exists but declares no tables — it was generated against an empty database.`,
      ["run: npm run db:push, then npm run db:types"]);
    return;
  }

  report("db-generated-types", "PASS",
    `Generated Supabase types are in place (~${tables} type blocks). Queries are type-checked against the real schema.`);
}

export function checkDatabaseFacts() {
  reportGeneratedTypes();

  report("db-thai-lexemes", "SKIP",
    "to_tsvector('simple', text_seg) yielding >1 lexeme on a real Thai clause needs a live database. `npm run rls-test` territory — DIRECT_URL is not set here.");
  report("db-show-trgm", "SKIP",
    "show_trgm('ค่าใช้จ่าย') needs a live database. S0 item 6, blocked on DIRECT_URL.");
  report("db-rls-runtime", "SKIP",
    "relrowsecurity = true for every table in public is asserted at runtime by `npm run rls-test` (invariant 1). The static guard above proves the DDL says so; only the database proves it took effect.");
}
