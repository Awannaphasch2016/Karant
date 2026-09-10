#!/usr/bin/env node
/**
 * Benchmark — run OUR extraction over a directory, dump comparable output.
 *
 *   node --no-warnings scripts/bench-extract-ours.mts <dir> [--out bench-out/ours]
 *
 * One side of the extraction benchmark (hand-rolled vs external tools —
 * Unstructured, LlamaParse, Docling, …). Walks <dir>, runs `extractDocument`
 * on every supported file, and writes one JSON per input into --out:
 *
 *   {
 *     file, kind, elapsedMs, pageCount, hasTextLayer, note,
 *     chunkCount, citableCount,
 *     rawText,       // docx/text: the full pre-chunk text. pdf: per-page below
 *     pages,         // pdf only: [{ pageIndex, hasTextLayer, text }]
 *     chunks         // ChunkRow[] verbatim — anchors carry char offsets
 *   }
 *
 * `rawText` / `pages` exist because chunks overlap by 150 characters —
 * concatenating them double-counts text, so fidelity comparison (CER against
 * a reference, or against another tool) runs on the pre-chunk text, while the
 * citation-axis comparison (can a quote be located at an exact offset?) runs
 * on the chunks and their anchors.
 *
 * Offline and free by construction: it imports the same pure modules
 * `ingest-checks` exercises — no database, no network, no vendor call. Scanned
 * pages are skipped exactly as production skips them (that is the measurement,
 * not a gap).
 */
import { readdir, readFile, mkdir, writeFile } from "node:fs/promises";
import { join, relative, dirname } from "node:path";
import { extractDocument, UnsupportedFile } from "../src/lib/ingest/extract.ts";

const args = process.argv.slice(2);
const outFlag = args.indexOf("--out");
const outDir = outFlag >= 0 ? args.splice(outFlag, 2)[1] : "bench-out/ours";
const dirs = args;
if (!dirs.length) {
  console.error("usage: node --no-warnings scripts/bench-extract-ours.mts <dir> [<dir> …] [--out <dir>]");
  process.exit(1);
}

async function walk(dir: string): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(p)));
    else if (e.isFile() && !e.name.startsWith(".")) out.push(p);
  }
  return out;
}

/** Full pre-chunk text, for fidelity comparison. Chunks overlap; this must not. */
async function rawTextOf(kind: string, bytes: Uint8Array, blob: Blob) {
  if (kind === "docx") {
    const { extractDocx } = await import("../src/lib/ingest/docx.ts");
    return { rawText: (await extractDocx(blob)).text };
  }
  if (kind === "pdf") {
    const { extractPdf } = await import("../src/lib/ingest/pdf.ts");
    const pdf = await extractPdf(bytes);
    return {
      pages: pdf.pages.map((p) => ({
        pageIndex: p.pageIndex,
        hasTextLayer: p.hasTextLayer,
        text: p.text,
      })),
    };
  }
  if (kind === "text" || kind === "email") {
    return { rawText: new TextDecoder().decode(bytes) };
  }
  return {}; // xlsx/pptx: the chunks are the comparable unit
}

const files: string[] = [];
for (const d of dirs) files.push(...(await walk(d)));
files.sort();
console.log(`${files.length} files under ${dirs.join(", ")}\n`);

let ok = 0, unsupported = 0, failed = 0;
for (const f of files) {
  const rel = dirs.length === 1 ? relative(dirs[0], f) : f.replace(/^\//, "");
  const bytes = new Uint8Array(await readFile(f));
  const blob = new Blob([bytes]);
  const t0 = performance.now();
  try {
    const r = await extractDocument(blob, f);
    const elapsedMs = Math.round(performance.now() - t0);
    const raw = await rawTextOf(r.kind, bytes, blob);
    const dump = {
      file: rel,
      bytes: bytes.length,
      kind: r.kind,
      elapsedMs,
      pageCount: r.pageCount ?? null,
      hasTextLayer: r.hasTextLayer ?? null,
      note: r.note ?? null,
      chunkCount: r.chunks.length,
      citableCount: r.chunks.filter((c) => c.citable).length,
      ...raw,
      chunks: r.chunks,
    };
    const dest = join(outDir, rel.replace(/[\\/]/g, "__") + ".json");
    await mkdir(dirname(dest), { recursive: true });
    await writeFile(dest, JSON.stringify(dump, null, 1));
    ok++;
    console.log(
      `  ok    ${rel}  kind=${r.kind} chunks=${r.chunks.length}` +
        (r.note ? `  note=${r.note}` : "") +
        `  ${elapsedMs}ms`,
    );
  } catch (e) {
    if (e instanceof UnsupportedFile) {
      unsupported++;
      console.log(`  skip  ${rel}  unsupported: ${(e as Error).message}`);
    } else {
      failed++;
      console.log(`  FAIL  ${rel}  ${(e as Error).message}`);
    }
  }
}

console.log(`\n${ok} extracted · ${unsupported} unsupported · ${failed} failed → ${outDir}`);
process.exit(failed ? 1 : 0);
