/**
 * The runner: the order the guards run in, and how the run is rendered.
 *
 * THE ORDER IS THE OUTPUT. Every rule module appends to one ledger and prints
 * nothing itself, so this list is the report's table of contents — read it top
 * to bottom and you have read the suite.
 */

import { summary } from "../lib/summary.mjs";
import { results } from "./lib/report.mjs";

import { checkSecretsAndConnectionRoutes } from "./rules/secrets.mjs";
import { checkAuth } from "./rules/auth.mjs";
import { checkThaiCorrectness } from "./rules/thai.mjs";
import { checkMcpSurface } from "./rules/mcp-surface.mjs";
import { checkMessageKeys } from "./rules/messages.mjs";
import { checkCommandList } from "./rules/commands.mjs";
import { checkOracle } from "./rules/oracle.mjs";
import { checkHookPlacement } from "./rules/hook-placement.mjs";
import { checkSharedVocabulary } from "./rules/vocabulary.mjs";
import { checkBuildVerdict } from "./rules/build-verdict.mjs";
import { checkMermaidBundlePath } from "./rules/mermaid.mjs";
import { checkUiStrings } from "./rules/ui-strings.mjs";
import { checkSqlStructure } from "./rules/sql.mjs";
import { checkClientBundle } from "./rules/bundle.mjs";
import { checkAgentCage } from "./rules/agent-cage.mjs";
import { checkDatabaseFacts } from "./rules/database.mjs";
import { checkCompletionClaims } from "./rules/claims.mjs";
import { checkOneDoor } from "./rules/one-door.mjs";
import { checkInternalLinks, checkLinkFragments } from "./rules/routes.mjs";
import { checkFileManifest } from "./rules/manifest.mjs";
import { checkKnowledgeIndex } from "./rules/knowledge-index.mjs";
import { checkStyleClasses, checkNativeDialogs, checkTableOverflow, checkUtilitiesNotCancelled } from "./rules/styles.mjs";

/** Every guard family, in the order the report prints them. */
const SUITE = [
  checkSecretsAndConnectionRoutes,
  checkAuth,
  checkThaiCorrectness,
  checkMcpSurface,
  checkMessageKeys,
  checkCommandList,
  checkOracle,
  checkHookPlacement,
  checkSharedVocabulary,
  checkBuildVerdict,
  checkMermaidBundlePath,
  checkUiStrings,
  checkSqlStructure,
  checkClientBundle,
  checkAgentCage,
  checkDatabaseFacts,
  checkCompletionClaims,
  checkOneDoor,
  checkInternalLinks,
  checkLinkFragments,
  checkStyleClasses,
  checkNativeDialogs,
  checkTableOverflow,
  checkUtilitiesNotCancelled,
  checkFileManifest,
  checkKnowledgeIndex,
];

const RESET = "[0m";
const colour = { PASS: "[32m", FAIL: "[31m", SKIP: "[33m" };


/** Runs every guard, then prints the report. */
export function runGuards() {
  for (const check of SUITE) check();

  let failed = 0;
  let skipped = 0;

  console.log("");
  console.log("Karant static guards");
  console.log("=".repeat(72));

  for (const r of results) {
    if (r.status === "FAIL") failed++;
    if (r.status === "SKIP") skipped++;
    console.log(`${colour[r.status]}${r.status.padEnd(4)}${RESET}  ${r.id}`);
    console.log(`      ${r.detail.replace(/\n/g, "\n      ")}`);
    for (const h of r.hits.slice(0, r.id === "one-door" ? 200 : 20)) console.log(`      → ${h}`);
    if (r.hits.length > 20) console.log(`      → ...and ${r.hits.length - 20} more`);
    console.log("");
  }

  console.log("=".repeat(72));
  console.log(
    `${results.length - failed - skipped} passed · ${failed} failed · ${skipped} skipped`,
  );
  if (skipped > 0) {
    console.log("A skipped guard has NOT passed. Each one prints what would make it runnable.");
  }
  console.log("");

  summary({ name: "guards", passed: results.length - failed - skipped, failed, skipped });
}
