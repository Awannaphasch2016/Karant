/**
 * Section 3: the Thai rules a static read can enforce — the normalisation form
 * that shifts every offset after it, and the DOCX matcher that inflated one
 * measured extraction 6x.
 */

import { normalize } from "node:path";
import { grepRule } from "../lib/grep.mjs";

export function checkThaiCorrectness() {
  grepRule({
    id: "no-nfkc",
    why: "NFKC decomposes ำ (U+0E33), which shifts every offset after it. It presents as a highlighter that is slightly off and drifts with each ำ. PHASE-1.md §D.",
    scope: ["src/", "mcp/", "scripts/", "tools/"],
    pattern: /normalize\s*\(\s*['"`]NFK/,
  });

  grepRule({
    id: "no-wt-regex",
    why: "/<w:t[^>]*>(.*?)<\\/w:t>/ also matches <w:tab/>, which inflated one measured DOCX extraction 6x. CLAUDE.md.",
    scope: ["src/", "mcp/", "scripts/", "tools/"],
    pattern: /<w:t\[\^>\]\*>/,
  });
}
