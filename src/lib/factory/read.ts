import "server-only";
import { presign } from "@/lib/r2/sign";

/**
 * Read an artifact back out of R2.
 *
 * ---------------------------------------------------------------------------
 * WHY VALIDATE READS THE OBJECT RATHER THAN THE VARIABLE
 * ---------------------------------------------------------------------------
 *
 * Gate 4 generates the text and gate 5 asserts on it, and the honest version of
 * that is to fetch the stored bytes rather than pass a string between them. An
 * assertion run against a variable proves the variable; an assertion run
 * against what R2 actually holds proves the FILE — the thing a person will
 * download and the thing that would be ingested if it came back as a document.
 *
 * It also makes the string tier's round-trip check real. When the ZIP tier
 * lands, this is where `extractDocx()` slots in: generate, read back with the
 * same parser the corpus uses, assert the text survived. Reusing the ingest
 * extractor is the closest thing to "running a test" available to a product
 * with no execution environment.
 *
 * Returns `null` rather than throwing. A storage failure at gate 5 is something
 * a person can act on — press again — and gate 5's fork needs a message, not a
 * stack trace.
 */
export async function presignedGet(r2Key: string): Promise<string | null> {
  try {
    const url = presign({ method: "GET", key: r2Key });
    const res = await fetch(url, { cache: "no-store" });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}
