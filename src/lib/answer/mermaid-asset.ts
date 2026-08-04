import "server-only";

/**
 * The mermaid bundle, read once and kept.
 *
 * A generated plan is a file someone saves and opens from `file://`, often on a
 * machine that is not this one, so the renderer travels with it — the same
 * decision `tools/build-flow-doc.mjs` made for the hand-written documents, and
 * for the same measured reason: without it the diagrams appeared as text.
 *
 * Read lazily and cached: 3.5 MB has no business being loaded by a request that
 * is not building a document. A failure is not fatal — the document degrades to
 * labelled source and says on its face that it did.
 *
 * It lives outside the action files because a `"use server"` module may export
 * nothing but async functions, and because both plan generators need it.
 */
let cached: string | null | undefined;

export async function loadMermaid(): Promise<string | undefined> {
  if (cached !== undefined) return cached ?? undefined;
  try {
    const [{ readFile }, path] = await Promise.all([
      import("node:fs/promises"),
      import("node:path"),
    ]);
    cached = await readFile(path.join(process.cwd(), "tools", "mermaid.min.js"), "utf8");
  } catch {
    cached = null;
  }
  return cached ?? undefined;
}
