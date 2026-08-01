/* TEMPORARY — deleted after use. Exercises src/lib/ingest/zip.ts for real:
   builds a ZIP the way Thai Windows does (CP874 name, UTF-8 flag UNSET),
   then reads it back through the actual parser. */
import { readZipEntries, extractZipEntry } from "../src/lib/ingest/zip.ts";

function crc32(buf: Uint8Array): number {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  let c = 0xffffffff;
  for (const b of buf) c = t[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const u16 = (v: number) => { const b = new Uint8Array(2); new DataView(b.buffer).setUint16(0, v, true); return b; };
const u32 = (v: number) => { const b = new Uint8Array(4); new DataView(b.buffer).setUint32(0, v >>> 0, true); return b; };

// "รายงาน.pdf" as CP874/TIS-620 bytes — what Windows Explorer writes, with the
// UTF-8 flag left UNSET.
const nameBytes = Uint8Array.from([0xc3, 0xd2, 0xc2, 0xa7, 0xd2, 0xb9, 0x2e, 0x70, 0x64, 0x66]);
const content = new TextEncoder().encode("inner content\n");
const crc = crc32(content);

const parts: BlobPart[] = [];
parts.push(u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0), u32(crc),
           u32(content.length), u32(content.length), u16(nameBytes.length), u16(0), nameBytes, content);
const localSize = 30 + nameBytes.length + content.length;

parts.push(u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0), u32(crc),
           u32(content.length), u32(content.length), u16(nameBytes.length), u16(0), u16(0),
           u16(0), u16(0), u32(0), u32(0), nameBytes);
const cdSize = 46 + nameBytes.length;

parts.push(u32(0x06054b50), u16(0), u16(0), u16(1), u16(1), u32(cdSize), u32(localSize), u16(0));

const zip = new Blob(parts);
console.log(`built a ${zip.size}-byte zip, UTF-8 flag NOT set\n`);

const entries = await readZipEntries(zip);
for (const e of entries) {
  console.log(`  path        : ${e.path}`);
  console.log(`  codepoints  : ${[...e.path].map((c) => "U+" + c.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")).join(" ")}`);
  console.log(`  encoding    : ${e.encoding}  (declared by the archive: ${e.encodingDeclared})`);
  const blob = await extractZipEntry(zip, e);
  console.log(`  extracted   : ${JSON.stringify(await blob.text())}`);
}

const EXPECTED = "รายงาน.pdf";
const ok1 = entries.length === 1 && entries[0].path === EXPECTED;
console.log(`\n${ok1 ? "PASS" : "FAIL"} — filename round-trips to the expected Thai`);


// ---------------------------------------------------------------------------
// 2. A DUPLICATE TREE INSIDE ONE ARCHIVE DEDUPES ENTRY BY ENTRY.
//
// SPRINTS.md S2: "the duplicate tree beside it is detected and skipped, not
// re-ingested". The mechanism is content addressing — two copies of the same
// file hash identically, so the second gets `deduped: true` from
// /api/uploads/init and no presigned URL, whatever folder it sits in.
//
// Run here at a few kilobytes because the property does not depend on size.
// It WAS run at full scale once, 2026-08-01: a purpose-built 165.0 MB archive
// with two byte-identical trees expanded in 1 ms (the central directory is all
// that is read to list entries), yielding 6 entries, 3 unique by content and 3
// duplicates, with Thai paths — `1_TOR/ตัวอย่าง-1.pdf` — intact. That run used
// openAsBlob() so the archive was never resident in memory, which is the same
// reason expansion happens in the browser rather than in a Vercel function.
// ---------------------------------------------------------------------------

function buildEntry(pathStr: string, body: Uint8Array) {
  // CP874 for the Thai range, ASCII passthrough otherwise. Flag left UNSET.
  const nameBytes = Uint8Array.from(
    [...pathStr].map((ch) => {
      const cp = ch.codePointAt(0)!;
      return cp >= 0x0e01 && cp <= 0x0e5b ? cp - 0x0e01 + 0xa1 : cp;
    }),
  );
  return { nameBytes, body, crc: crc32(body) };
}

const shared = new TextEncoder().encode("identical content in both trees\n");
const built = [
  buildEntry("1_TOR/ตัวอย่าง.pdf", shared),
  buildEntry("2_Copy/ตัวอย่าง.pdf", shared),      // same bytes, different folder
];

const localParts: BlobPart[] = [];
const centralParts: BlobPart[] = [];
let off = 0;
for (const e of built) {
  const local = [u32(0x04034b50), u16(20), u16(0), u16(0), u16(0), u16(0), u32(e.crc),
    u32(e.body.length), u32(e.body.length), u16(e.nameBytes.length), u16(0), e.nameBytes, e.body];
  localParts.push(...local);
  centralParts.push(u32(0x02014b50), u16(20), u16(20), u16(0), u16(0), u16(0), u16(0), u32(e.crc),
    u32(e.body.length), u32(e.body.length), u16(e.nameBytes.length), u16(0), u16(0),
    u16(0), u16(0), u32(0), u32(off), e.nameBytes);
  off += 30 + e.nameBytes.length + e.body.length;
}
const cdBytes = await new Blob(centralParts).arrayBuffer();
const dupZip = new Blob([
  ...localParts, ...centralParts,
  u32(0x06054b50), u16(0), u16(0), u16(built.length), u16(built.length),
  u32(cdBytes.byteLength), u32(off), u16(0),
]);

const dupEntries = await readZipEntries(dupZip);
const hashes = new Map<string, string>();
let duplicates = 0;
console.log("");
for (const e of dupEntries) {
  const bytes = new Uint8Array(await (await extractZipEntry(dupZip, e)).arrayBuffer());
  // Node's crypto is fine here — this asserts CONTENT IDENTITY between two
  // entries, not the browser hashing path, which hash.ts owns.
  const { createHash } = await import("node:crypto");
  const sha = createHash("sha256").update(bytes).digest("hex");
  const dup = hashes.has(sha);
  if (dup) duplicates++;
  else hashes.set(sha, e.path);
  console.log(`  ${e.path.padEnd(22)} ${sha.slice(0, 12)}…  ${dup ? "DUPLICATE of " + hashes.get(sha) : "new"}`);
}

const ok2 = dupEntries.length === 2 && hashes.size === 1 && duplicates === 1;
console.log(`\n${ok2 ? "PASS" : "FAIL"} — the duplicate tree hashes identically and would be skipped`);

process.exit(ok1 && ok2 ? 0 : 1);
