/**
 * The line-matching rule shape.
 *
 * Most guards in this suite are the same thing: a pattern that must not appear
 * on a code line, inside a named scope, with a reason attached. grepRule is
 * that shape once, so a new rule of that kind is a declaration rather than a
 * loop.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ALL_FILES, ROOT, inScope } from "./files.mjs";
import { kindOf, stripComments } from "./source.mjs";
import { isExempt, report } from "./report.mjs";

/**
 * @param {{id: string, why: string, scope: string[], pattern: RegExp,
 *          strip?: boolean, exclude?: string[]}} rule
 */
export function grepRule(rule) {
  const { id, why, scope, pattern, strip = true, exclude = [] } = rule;
  const files = ALL_FILES.filter((f) => inScope(f, scope, exclude));
  if (files.length === 0) {
    report(id, "SKIP", `${why}\n      no files matched scope: ${scope.join(", ")}`);
    return;
  }

  const hits = [];
  for (const path of files) {
    let raw;
    try {
      raw = readFileSync(join(ROOT, path), "utf8");
    } catch {
      continue;
    }
    const kind = kindOf(path);
    const body = strip ? stripComments(raw, kind) : raw;
    const rawLines = raw.split(/\r?\n/);
    const lines = body.split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
      const re = new RegExp(pattern.source, pattern.flags.replace("g", ""));
      if (!re.test(lines[i])) continue;
      // The marker lives in a comment, so look for it in the RAW lines: on the
      // offending line, or anywhere in the unbroken comment block directly
      // above it. An exemption worth granting usually needs a paragraph, and
      // that paragraph must not push the marker out of range.
      if (isExempt(rawLines, i, id)) continue;
      hits.push(`${path}:${i + 1}: ${rawLines[i].trim().slice(0, 120)}`);
    }
  }

  if (hits.length) report(id, "FAIL", why, hits);
  else report(id, "PASS", `${why}  (${files.length} files)`);
}
