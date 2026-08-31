/**
 * Section 5b: the agent cage, app side.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ALL_FILES, ROOT, inScope } from "../lib/files.mjs";
import { kindOf, stripComments } from "../lib/source.mjs";
import { isExempt, report } from "../lib/report.mjs";

/**
 * Everything under `src/lib/agent/` must reach the database ONLY through an
 * RPC that enters the cage.
 *
 * This is not stylistic. `set_config('karant.claims', …, is_local => true)`
 * lasts until the end of the transaction, and PostgREST gives every request its
 * own transaction — so the cage can only be entered INSIDE the function that
 * does the work. A `.from("chunks")` here would run in a transaction where no
 * claims were ever set, is_agent() is false, and every RESTRICTIVE cage policy
 * short-circuits to true. The query would succeed, return the signed-in user's
 * full org-wide visibility, and look completely normal.
 *
 * That is the failure this guard exists for: not a crash, not a denial — a
 * silently uncaged agent.
 *
 * The allow-list is the set of functions in 0010 whose FIRST statement is
 * karant_agent_begin(). Adding an RPC here without that property defeats the
 * guard, so the migration is the place to check, not this array.
 */
export function checkAgentCage() {
  const CAGED_RPCS = ["karant_agent_begin", "agent_search_chunks"];
  const files = ALL_FILES.filter((f) => inScope(f, ["src/lib/agent/"]));

  if (files.length === 0) {
    report("agent-uses-caged-rpc", "SKIP",
      "No files under src/lib/agent/ — nothing to check. This is a SKIP, not a pass.");
    return;
  }

  const hits = [];
  for (const path of files) {
    const raw = readFileSync(join(ROOT, path), "utf8");
    const rawLines = raw.split(/\r?\n/);
    const lines = stripComments(raw, kindOf(path)).split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
      if (isExempt(rawLines, i, "agent-uses-caged-rpc")) continue;

      if (/\.from\s*\(/.test(lines[i])) {
        hits.push(`${path}:${i + 1}: reaches a table directly — the cage is not entered\n        ${rawLines[i].trim().slice(0, 110)}`);
        continue;
      }

      const rpc = /\.rpc\s*\(\s*["'`]([a-z0-9_]+)["'`]/i.exec(lines[i]);
      if (rpc && !CAGED_RPCS.includes(rpc[1])) {
        hits.push(`${path}:${i + 1}: rpc("${rpc[1]}") does not enter the cage — allowed: ${CAGED_RPCS.join(", ")}`);
      }
    }
  }

  if (hits.length) {
    report("agent-uses-caged-rpc", "FAIL",
      "The agent principal must reach Postgres only through an RPC that calls karant_agent_begin() first. 0010, SPRINTS.md S1.5.",
      hits);
  } else {
    report("agent-uses-caged-rpc", "PASS",
      `The agent path uses only caged RPCs (${files.length} files, ${CAGED_RPCS.length} allowed calls). 0010.`);
  }
}
