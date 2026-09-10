/**
 * The MCP server registers a surface; the /mcp page describes it. Neither can
 * import the other, so nothing but somebody remembering keeps them in step.
 * Both halves — tools and prompts — are compared as sets, in both directions.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT } from "../lib/files.mjs";
import { report } from "../lib/report.mjs";

export function checkMcpSurface() {
  /*
    THE PAGE THAT LISTS THE TOOLS AND THE SERVER THAT REGISTERS THEM.

    `/mcp` shows a person what their connection can do. That table lived in
    `McpPanel.tsx` and the tools lived in `mcp/index.mjs`, and nothing kept them
    in step — the page cannot import from `mcp/`, which is a separate module
    tree with its own node_modules.

    Measured 2026-08-07: the server registered ELEVEN tools and the page listed
    seven, under a heading that said "The seven tools". Neither number was
    wrong when it was written.

    Both directions matter and neither is cosmetic:
      on the server, not on the page  — a capability nobody is told they have
      on the page, not on the server  — a promise the connection cannot keep,
                                        discovered by an AI client at 11pm
  */
  try {
    const serverSrc = readFileSync(join(ROOT, "mcp/index.mjs"), "utf8");
    const panelSrc = readFileSync(join(ROOT, "src/app/(app)/mcp/McpPanel.tsx"), "utf8");

    const registered = [...serverSrc.matchAll(/registerTool\(\s*['"]([a-z_]+)['"]/g)]
      .map((m) => m[1]).sort();
    const listed = [...panelSrc.matchAll(/name:\s*"(karant_[a-z_]+)"/g)]
      .map((m) => m[1]).sort();

    if (!registered.length || !listed.length) {
      report("mcp-tools-match", "SKIP",
        "Could not read both lists — mcp/index.mjs or McpPanel.tsx did not parse.");
    } else {
      const missingFromPage = registered.filter((t) => !listed.includes(t));
      const missingFromServer = listed.filter((t) => !registered.includes(t));
      const detail = missingFromPage.length || missingFromServer.length
        ? [
            missingFromPage.length ? `on the server, not on /mcp: ${missingFromPage.join(", ")}` : "",
            missingFromServer.length ? `on /mcp, not on the server: ${missingFromServer.join(", ")}` : "",
          ].filter(Boolean).join(" · ")
        : `${registered.length} tools, both lists agree`;

      report("mcp-tools-match",
        missingFromPage.length || missingFromServer.length ? "FAIL" : "PASS",
        detail);
    }
  } catch (e) {
    report("mcp-tools-match", "SKIP", `Could not compare: ${e.message}`);
  }

  /*
    THE SAME PROBLEM ONE FLOOR UP: /mcp lists the PROMPTS too.

    `mcp-tools-match` exists because the page said seven while the server
    registered eleven, and nothing but somebody remembering kept them aligned —
    McpPanel.tsx cannot import from `mcp/`, a separate module tree with its own
    node_modules. Prompts arrived with exactly the same seam on the day they were
    added, so they get the same guard rather than waiting to drift first.

    Both directions, and neither is cosmetic:
      on the server, not on the page  — a slash command nobody is told exists
      on the page, not on the server  — a `/karant:…` that does not resolve, found
                                        by somebody who read this page and typed it
  */
  try {
    const serverSrc = readFileSync(join(ROOT, "mcp/index.mjs"), "utf8");
    const panelSrc = readFileSync(join(ROOT, "src/app/(app)/mcp/McpPanel.tsx"), "utf8");

    const registered = [...serverSrc.matchAll(/registerPrompt\(\s*['"]([a-z_]+)['"]/g)]
      .map((m) => m[1]).sort();
    /* Scoped to the PROMPTS array. An unscoped `name:` match also swallows the
       TOOLS array two declarations above, and the guard then reports every tool
       as a missing prompt — noise that would get it muted inside a week. */
    const promptsBlock = panelSrc.match(/const PROMPTS = \[([\s\S]*?)\] as const;/)?.[1] ?? "";
    const listed = [...promptsBlock.matchAll(/name:\s*"([a-z_]+)"/g)]
      .map((m) => m[1]).sort();

    if (!registered.length || !listed.length) {
      report("mcp-prompts-match", "SKIP",
        `Could not read both lists — server=${registered.length} page=${listed.length}`);
    } else {
      const missingFromPage = registered.filter((x) => !listed.includes(x));
      const missingFromServer = listed.filter((x) => !registered.includes(x));
      const detail = missingFromPage.length || missingFromServer.length
        ? [
            missingFromPage.length ? `on the server, not on /mcp: ${missingFromPage.join(", ")}` : "",
            missingFromServer.length ? `on /mcp, not on the server: ${missingFromServer.join(", ")}` : "",
          ].filter(Boolean).join(" · ")
        : `${registered.length} prompts, both lists agree`;

      report("mcp-prompts-match",
        missingFromPage.length || missingFromServer.length ? "FAIL" : "PASS", detail);
    }
  } catch (e) {
    report("mcp-prompts-match", "SKIP", `Could not compare: ${e.message}`);
  }
}
