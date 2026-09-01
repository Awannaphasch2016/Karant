/**
 * The labelled blocks a chain's request can carry, beyond the client's own words.
 *
 * Import-free, so both a client component (`NewChainForm.tsx`) and a server
 * route (`api/chains/propose`) can strip and append the SAME markers without
 * two copies of the string drifting apart — which is exactly how a marker
 * check like this fails silently: one side rewrites, the other side's
 * `indexOf` no longer matches, and a block starts stacking instead of being
 * replaced.
 *
 * -----------------------------------------------------------------------------
 * TWO BLOCKS, AND THE ORDER BETWEEN THEM IS NOT ARBITRARY
 * -----------------------------------------------------------------------------
 *
 * [ the client's own words ]
 * [ CLARIFY_MARKER  ] answers a person typed, in their own words
 * [ RETRIEVED_MARKER ] passages Karant found in the project's documents
 *
 * Retrieved evidence sits LAST because it is generated in response to reading
 * whatever the request says at that moment — including any clarifications
 * already added. Put it first and a later clarification would be answering a
 * request that already contained evidence chosen for an earlier version of it.
 *
 * The consequence: `stripClarifications` removes the clarifications block AND
 * everything after it, which means re-answering a question also discards any
 * retrieved evidence. That is not a bug to route around — the evidence was
 * selected for the OLD request, and the existing staleness warning already
 * tells a person to press "read it" again after any edit, which is exactly
 * the action that regenerates it.
 */

const CLARIFY_MARKER = "\n\n--- Clarifications (answered at the planning stop) ---\n";

/** Idempotent: applying answers twice REWRITES the block rather than stacking. */
export function stripClarifications(text: string): string {
  const at = text.indexOf(CLARIFY_MARKER);
  return at === -1 ? text : text.slice(0, at);
}

export function appendClarifications(text: string, lines: readonly string[]): string {
  return stripClarifications(text).trimEnd() + CLARIFY_MARKER + lines.join("\n");
}

/**
 * Karant chose these passages; a person did not write them.
 *
 * The marker names that difference on purpose — "Found in the project", not
 * "Clarifications" — so a reader meeting this block for the first time does
 * not mistake a machine's selection for something they said.
 */
const RETRIEVED_MARKER = "\n\n--- Found in the project's documents (search, not written by you) ---\n";

/**
 * Removes ONLY the retrieved block, leaving the client's words and any
 * clarifications intact. Runs before `stripClarifications` never needs to know
 * this block exists — it is nested after the clarifications marker, so
 * stripping clarifications already takes it with them.
 */
export function stripRetrieved(text: string): string {
  const at = text.indexOf(RETRIEVED_MARKER);
  return at === -1 ? text : text.slice(0, at);
}

export function appendRetrieved(text: string, block: string): string {
  return stripRetrieved(text).trimEnd() + RETRIEVED_MARKER + block;
}

export function hasRetrievedBlock(text: string): boolean {
  return text.includes(RETRIEVED_MARKER);
}
