/**
 * Section 4: SQL structure — the parts of the policy layer checkable without a
 * database. What the DDL SAYS; only rls-test proves it took effect.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ALL_FILES, ROOT } from "../lib/files.mjs";
import { stripComments } from "../lib/source.mjs";
import { isExempt, report } from "../lib/report.mjs";

// ---------------------------------------------------------------------------
// 4. SQL structure — checkable without a database
// ---------------------------------------------------------------------------

export function checkSqlStructure() {
  const migrations = ALL_FILES.filter(
    (f) => f.startsWith("supabase/migrations/") && f.endsWith(".sql"),
  ).sort();

  if (migrations.length === 0) {
    report("sql-rls-every-table", "SKIP", "No migrations found under supabase/migrations/.");
    report("sql-no-permissive-for-all", "SKIP", "No migrations found under supabase/migrations/.");
    report("sql-hoisted-auth-uid", "SKIP", "No migrations found under supabase/migrations/.");
    return;
  }

  const created = [];      // { table, file, line }
  const rlsEnabled = new Set();
  const forAllHits = [];
  const bareUidHits = [];

  for (const path of migrations) {
    const raw = readFileSync(join(ROOT, path), "utf8");
    const body = stripComments(raw, "sql");
    const lines = body.split(/\r?\n/);
    const rawLines = raw.split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      const create = /^\s*create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?([a-z_][a-z0-9_]*)"?/i.exec(line);
      if (create) created.push({ table: create[1].toLowerCase(), file: path, line: i + 1 });

      const enable = /alter\s+table\s+(?:only\s+)?(?:public\.)?"?([a-z_][a-z0-9_]*)"?\s+enable\s+row\s+level\s+security/i.exec(line);
      if (enable) rlsEnabled.add(enable[1].toLowerCase());

      // `create policy ... for all` is only legitimate when RESTRICTIVE — the
      // agent cage. A PERMISSIVE FOR ALL grants insert/update/delete by
      // accident while looking like a read policy.
      if (/create\s+policy/i.test(line)) {
        const stmt = lines.slice(i, i + 3).join(" ");
        if (/\bfor\s+all\b/i.test(stmt) && !/as\s+restrictive/i.test(stmt)) {
          if (!isExempt(rawLines, i, "sql-no-permissive-for-all")) {
            forAllHits.push(`${path}:${i + 1}: ${rawLines[i].trim().slice(0, 120)}`);
          }
        }
      }

      // (select auth.uid()) lets the planner hoist it to an InitPlan, one
      // evaluation per statement instead of one per row.
      for (const m of line.matchAll(/auth\.uid\s*\(\s*\)/gi)) {
        const before = line.slice(0, m.index);
        if (!/\(\s*select\s+$/i.test(before)) {
          if (!isExempt(rawLines, i, "sql-hoisted-auth-uid")) {
            bareUidHits.push(`${path}:${i + 1}: ${rawLines[i].trim().slice(0, 120)}`);
          }
        }
      }
    }

    /*
      0005 enables RLS inside a `do $$ ... loop`, because eight identical policy
      sets hand-copied is eight chances to omit one. A literal-only scan would
      report those eight tables as unprotected, which is the exact false alarm
      that teaches people to ignore a guard. Read the loop's array literal.
    */
    for (const block of body.matchAll(/do\s*\$\$[\s\S]*?\$\$/gi)) {
      if (!/enable\s+row\s+level\s+security/i.test(block[0])) continue;
      for (const arr of block[0].matchAll(/array\s*\[([^\]]*)\]/gi)) {
        for (const ident of arr[1].matchAll(/'([a-z_][a-z0-9_]*)'/gi)) {
          rlsEnabled.add(ident[1].toLowerCase());
        }
      }
    }
  }

  const unprotected = created.filter((c) => !rlsEnabled.has(c.table));
  if (unprotected.length) {
    report(
      "sql-rls-every-table",
      "FAIL",
      "Every table in public must have RLS enabled. Invariant 1.",
      unprotected.map((c) => `${c.file}:${c.line}: table ${c.table} has no ENABLE ROW LEVEL SECURITY`),
    );
  } else {
    report(
      "sql-rls-every-table",
      "PASS",
      `Every table in public has RLS enabled. Invariant 1.  (${created.length} tables across ${migrations.length} migrations)`,
    );
  }

  if (forAllHits.length) {
    report("sql-no-permissive-for-all", "FAIL", "A PERMISSIVE policy must be per-command; FOR ALL is reserved for the RESTRICTIVE agent cage. CLAUDE.md.", forAllHits);
  } else {
    report("sql-no-permissive-for-all", "PASS", "No permissive FOR ALL policies. CLAUDE.md.");
  }

  if (bareUidHits.length) {
    report("sql-hoisted-auth-uid", "FAIL", "auth.uid() must be written (select auth.uid()) so the planner hoists it to an InitPlan. CLAUDE.md.", bareUidHits);
  } else {
    report("sql-hoisted-auth-uid", "PASS", "Every auth.uid() is hoisted as (select auth.uid()). CLAUDE.md.");
  }
}
