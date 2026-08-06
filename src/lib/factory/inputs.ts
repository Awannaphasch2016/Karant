/**
 * `NAME=Ploy`, one per line.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS NOT IN `actions.ts`
 * ---------------------------------------------------------------------------
 *
 * A `"use server"` module may only export async functions — Next refuses the
 * build otherwise, because every export becomes a callable RPC endpoint. A pure
 * parser is not an endpoint, and it needs to be reachable from a check suite
 * without standing up a request.
 *
 * ---------------------------------------------------------------------------
 * IT IGNORES A BAD LINE RATHER THAN FAILING THE SUBMISSION
 * ---------------------------------------------------------------------------
 *
 * A person pasting three lines and mistyping one should get the two that
 * worked, not a form that clears itself. What is dropped is visible on the next
 * screen — the brief renders with `{NAME}` still in it, which is exactly the
 * feedback that says "this one did not take" — and Validate refuses an
 * unsubstituted placeholder outright, so a silently missing value cannot reach
 * a released document.
 */
export function parseInputs(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    const i = line.indexOf("=");
    // `i < 1` rather than `i < 0`: a line starting with `=` has no key.
    if (i < 1) continue;
    const key = line.slice(0, i).trim();
    if (!/^[A-Za-z0-9_]{1,64}$/.test(key)) continue;
    out[key] = line.slice(i + 1).trim();
  }
  return out;
}
