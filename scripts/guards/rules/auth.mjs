/**
 * Section 2: authentication. One rule, and it is about a cookie that is trusted
 * without being verified.
 */

import { grepRule } from "../lib/grep.mjs";

export function checkAuth() {
  grepRule({
    id: "no-get-session",
    why: "getSession() reads the cookie without verifying its signature, so a forged cookie passes. getUser() calls the auth server. SPRINTS.md S1.4.",
    scope: ["src/", "mcp/"],
    pattern: /\.auth\s*\.\s*getSession\s*\(/,
  });
}
