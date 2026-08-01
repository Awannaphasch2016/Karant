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
const ok = entries.length === 1 && entries[0].path === EXPECTED;
console.log(`\n${ok ? "PASS" : "FAIL"} — filename round-trips to the expected Thai`);
process.exit(ok ? 0 : 1);
