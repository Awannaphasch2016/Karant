/**
 * The ZIP writer, verified by the reader that already reads the real corpus.
 *
 * ---------------------------------------------------------------------------
 * WHY THE ROUND TRIP IS THE WHOLE POINT
 * ---------------------------------------------------------------------------
 *
 * A writer checked by its own assumptions proves nothing: the bug and the test
 * share the misunderstanding. `src/lib/ingest/zip.ts` was written for S2,
 * parses archives from real Thai government deliveries, and knows nothing about
 * this module. If IT can read what `buildZip` emits — right paths, right sizes,
 * right CRCs, right encoding flag — the archive is real.
 *
 * This is the same principle `docs/spec/FACTORY.md` §8 sets out for `.docx` when
 * the ZIP tier lands: generate, read back with the ingest extractor, assert the
 * text survived. It is the closest thing to "running a test" available to a
 * product with no execution environment.
 *
 * Run: npm run zip-checks
 */
import { buildZip, crc32 } from "../src/lib/factory/zip.ts";
import { readZipEntries, extractZipEntry } from "../src/lib/ingest/zip.ts";

let passed = 0;
let failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};
const throws = async (fn: () => unknown) => { try { await fn(); return false; } catch { return true; } };

/* Fixed, so the bytes are the same on every run and a check can assert on them. */
const WHEN = new Date(Date.UTC(2026, 7, 6, 12, 0, 0));

console.log("\nThe ZIP writer, read back by src/lib/ingest/zip.ts\n");

const FILES = [
  { path: "README.md", content: "# greeting.html\n\nAn AI draft.\n" },
  { path: "output/greeting.html", content: "<!DOCTYPE html>\n<p>Hello NORDIZE</p>\n" },
  { path: "spec.md", content: "# What you asked for\n" },
  /* Thai in a path is the case the language-encoding flag exists for. Without
     bit 11 a reader falls back to CP437 and the name becomes mojibake inside an
     otherwise valid archive. */
  { path: "เอกสาร.md", content: "คำอธิบาย\n" },
];

const bytes = buildZip(FILES, WHEN);
const blob = new Blob([bytes as BlobPart]);

check("the archive starts with a local file header", bytes[0] === 0x50 && bytes[1] === 0x4b,
  `PK, ${bytes.byteLength} bytes total`);

const entries = await readZipEntries(blob);
check("the reader finds every entry", entries.length === FILES.length,
  `${entries.length} of ${FILES.length}: ${entries.map((e) => e.path).join(", ")}`);

for (const file of FILES) {
  const entry = entries.find((e) => e.path === file.path);
  if (!entry) { check(`round trip: ${file.path}`, false, "not found by the reader"); continue; }
  const out = await extractZipEntry(blob, entry);
  const text = await out.text();
  check(`round trip: ${file.path}`, text === file.content,
    text === file.content ? `${entry.uncompressedSize} bytes` : `got ${JSON.stringify(text.slice(0, 40))}`);
}

const thai = entries.find((e) => e.path.startsWith("เ"));
check("a Thai path survives, and the archive DECLARED utf-8",
  Boolean(thai) && thai!.encoding === "utf-8" && thai!.encodingDeclared,
  thai ? `${thai.encoding}, declared=${thai.encodingDeclared}` : "no Thai entry");

check("every entry is STORE, not deflate", entries.every((e) => e.method === 0),
  entries.map((e) => e.method).join(","));

check("the reader's CRC matches ours",
  entries.every((e) => {
    const f = FILES.find((x) => x.path === e.path)!;
    return e.crc32 === crc32(new TextEncoder().encode(f.content as string));
  }),
  "an unzip tool verifies this — a wrong CRC extracts, then reports corruption");

/* The canonical CRC-32 check value. If the table is wrong, everything above
   still round-trips (we would be consistent with ourselves) and every real
   unzip tool would reject the archive. */
check("CANARY: crc32(\"123456789\") is the spec's check value",
  crc32(new TextEncoder().encode("123456789")) === 0xcbf43926,
  `0x${crc32(new TextEncoder().encode("123456789")).toString(16)} — must be 0xcbf43926`);

console.log("\nWhat it refuses\n");

check("refuses a path that climbs out", await throws(() => buildZip([{ path: "../escape.md", content: "x" }])));
check("refuses the same path twice", await throws(() =>
  buildZip([{ path: "a.md", content: "1" }, { path: "a.md", content: "2" }])),
  "legal in the format, ambiguous on extraction — the archive would mean two things");
check("refuses an empty path", await throws(() => buildZip([{ path: "", content: "x" }])));

check("CANARY: a normal path is accepted",
  buildZip([{ path: "docs/a.md", content: "x" }], WHEN).byteLength > 0,
  "if this threw, every refusal above would pass for the wrong reason");

/* Determinism is what makes the assertions above meaningful, and it is why
   `now` is a parameter rather than a `new Date()` inside the function. */
check("the same input produces the same bytes",
  Buffer.from(buildZip(FILES, WHEN)).equals(Buffer.from(buildZip(FILES, WHEN))));

console.log(`\n${failed === 0 ? `\x1b[32m${passed} passed\x1b[0m` : `\x1b[31m${failed} failed\x1b[0m of ${passed + failed}`}`);
if (failed) console.log(problems.map((p) => `  · ${p}`).join("\n"));
console.log();
process.exit(failed ? 1 : 0);
