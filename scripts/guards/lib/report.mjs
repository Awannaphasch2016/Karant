/**
 * The result ledger, and the per-line exemption marker.
 *
 * Three outcomes, never two: PASS, FAIL, SKIP. A rule module never prints; it
 * calls report() and the runner decides how the run is rendered.
 *
 * An exemption is written at the offending line as a marker comment:
 *
 *     const nfkc = s.normalize('NFKC').length   // guard-allow:no-nfkc why...
 *
 * The marker names the rule id, so it exempts that one line from that one rule
 * and nothing else. A central allowlist file would rot silently; this cannot.
 */

/** @type {{id: string, status: string, detail: string, hits: string[]}[]} */
export const results = [];

export function report(id, status, detail, hits = []) {
  results.push({ id, status, detail, hits });
}

const COMMENT_LINE = /^\s*(\/\/|\/\*|\*|--|#)/;

/** True when `guard-allow:<id>` sits on the line, or in the comment block above it. */
export function isExempt(rawLines, i, id) {
  const marker = `guard-allow:${id}`;
  if (rawLines[i].includes(marker)) return true;
  for (let j = i - 1; j >= 0 && COMMENT_LINE.test(rawLines[j]); j--) {
    if (rawLines[j].includes(marker)) return true;
  }
  return false;
}
