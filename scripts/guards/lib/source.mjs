/**
 * Reading source the way a rule needs it.
 *
 * Without comment stripping, every rule fires on the comment that explains it —
 * CLAUDE.md's "never getSession()" note in middleware.ts would fail the
 * getSession guard against a codebase that is doing exactly the right thing.
 * Comments are replaced with spaces so line and column numbers survive.
 */

import { extname } from "node:path";

export const CODE_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);

export function stripComments(src, kind) {
  const blank = (m) => m.replace(/[^\n]/g, " ");
  if (kind === "sql") {
    return src
      .replace(/\/\*[\s\S]*?\*\//g, blank)
      .replace(/--[^\n]*/g, blank);
  }
  return src
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/(^|[^:])\/\/[^\n]*/g, (m, p1) => p1 + blank(m.slice(p1.length)));
}

export function kindOf(path) {
  if (path.endsWith(".sql")) return "sql";
  if (CODE_EXT.has(extname(path))) return "code";
  return "text";
}
