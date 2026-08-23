/**
 * A ZIP writer. STORE only — no compression, no dependency.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS EXISTS AND WHY IT IS DELIBERATELY DUMB
 * ---------------------------------------------------------------------------
 *
 * `src/lib/ingest/zip.ts` READS archives and has since S2. Nothing in the
 * codebase wrote one, which is why `docs/spec/FACTORY.md` §7 put `.docx` in the
 * "needs a ZIP writer" tier — an OOXML file is a ZIP of XML, so this module is
 * the missing half of that too. It is not throwaway work for the download
 * button.
 *
 * STORE (method 0) rather than DEFLATE because the only alternative is
 * `node:zlib`, which would make this server-only and unusable from a check
 * suite — and because a repo skeleton is a handful of kilobytes of text where
 * compression buys nothing worth a second code path. The archives are valid
 * ZIPs either way: every unzip tool handles STORE, and so does the reader in
 * `ingest/zip.ts`, which is what proves this correct.
 *
 * ---------------------------------------------------------------------------
 * NO ZIP64, AND THAT IS A BOUNDED PROMISE
 * ---------------------------------------------------------------------------
 *
 * The classic format stores sizes and offsets as 32-bit, so an archive above
 * 4 GB or with more than 65,535 entries needs ZIP64. A factory skeleton is a
 * dozen text files. `buildZip` REFUSES rather than silently emitting a
 * truncated header, because a corrupt archive that opens in one tool and not
 * another is the worst possible failure here.
 */

export type ZipFile = {
  /** Forward slashes only. A backslash is a literal character inside a ZIP. */
  path: string;
  /** Text is encoded UTF-8 with the language-encoding flag set. */
  content: string | Uint8Array;
};

const MAX_ENTRIES = 65_535;
const MAX_BYTES = 0xffff_ffff;

/**
 * CRC-32, IEEE polynomial, as the ZIP spec requires.
 *
 * Every entry carries one and unzip tools verify it, so an off-by-one here
 * produces an archive that extracts and then reports corruption — which is
 * exactly the class of bug that survives a "does it download?" test.
 */
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * MS-DOS date and time, which is what a ZIP header stores.
 *
 * Two-second resolution and a 1980 epoch, both from the original spec. A date
 * before 1980 cannot be represented, so it clamps rather than wrapping into a
 * nonsense year — an archive claiming 1900 confuses tooling more than one
 * claiming the epoch.
 */
function dosDateTime(d: Date): { date: number; time: number } {
  const year = Math.max(1980, d.getUTCFullYear());
  return {
    date: ((year - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate(),
    time: (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1),
  };
}

/**
 * Build the archive.
 *
 * `now` is a parameter rather than a `new Date()` inside, so a check suite can
 * assert on the exact bytes. A function whose output changes every second
 * cannot be tested for what it produces, only for what it does not crash on.
 */
export function buildZip(files: readonly ZipFile[], now: Date = new Date()): Uint8Array {
  if (files.length > MAX_ENTRIES) {
    throw new Error(`Refusing to build a ZIP with ${files.length} entries: the classic format holds ${MAX_ENTRIES}.`);
  }

  const enc = new TextEncoder();
  const { date, time } = dosDateTime(now);

  const local: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const seen = new Set<string>();

  for (const file of files) {
    const path = file.path.replace(/\\/g, "/").replace(/^\/+/, "");
    if (!path || path.includes("..")) {
      throw new Error(`Refusing to put an unsafe path in a ZIP: ${file.path}`);
    }
    /* A duplicate entry is legal in the format and ambiguous on extraction:
       tools disagree about which one wins, so the archive means two things. */
    if (seen.has(path)) throw new Error(`Refusing to put ${path} in a ZIP twice.`);
    seen.add(path);

    const nameBytes = enc.encode(path);
    const data = typeof file.content === "string" ? enc.encode(file.content) : file.content;
    if (data.byteLength > MAX_BYTES) {
      throw new Error(`${path} is too large for a classic ZIP. ZIP64 is not implemented.`);
    }

    const crc = crc32(data);

    const localHeader = new DataView(new ArrayBuffer(30));
    localHeader.setUint32(0, 0x04034b50, true); // local file header signature
    localHeader.setUint16(4, 20, true);         // version needed: 2.0
    /* Bit 11 — the language encoding flag. Without it a reader may decode the
       filename as CP437, which is how a Thai filename becomes mojibake inside
       an otherwise valid archive. `ingest/zip.ts` reads this flag. */
    localHeader.setUint16(6, 0x0800, true);
    localHeader.setUint16(8, 0, true);          // method 0 = STORE
    localHeader.setUint16(10, time, true);
    localHeader.setUint16(12, date, true);
    localHeader.setUint32(14, crc, true);
    localHeader.setUint32(18, data.byteLength, true);
    localHeader.setUint32(22, data.byteLength, true);
    localHeader.setUint16(26, nameBytes.byteLength, true);
    localHeader.setUint16(28, 0, true);         // no extra field

    local.push(new Uint8Array(localHeader.buffer), nameBytes, data);

    const centralHeader = new DataView(new ArrayBuffer(46));
    centralHeader.setUint32(0, 0x02014b50, true); // central directory signature
    centralHeader.setUint16(4, 20, true);         // version made by
    centralHeader.setUint16(6, 20, true);         // version needed
    centralHeader.setUint16(8, 0x0800, true);
    centralHeader.setUint16(10, 0, true);
    centralHeader.setUint16(12, time, true);
    centralHeader.setUint16(14, date, true);
    centralHeader.setUint32(16, crc, true);
    centralHeader.setUint32(20, data.byteLength, true);
    centralHeader.setUint32(24, data.byteLength, true);
    centralHeader.setUint16(28, nameBytes.byteLength, true);
    centralHeader.setUint16(30, 0, true);         // extra length
    centralHeader.setUint16(32, 0, true);         // comment length
    centralHeader.setUint16(34, 0, true);         // disk number
    centralHeader.setUint16(36, 0, true);         // internal attributes
    centralHeader.setUint32(38, 0, true);         // external attributes
    centralHeader.setUint32(42, offset, true);    // local header offset

    central.push(new Uint8Array(centralHeader.buffer), nameBytes);
    offset += 30 + nameBytes.byteLength + data.byteLength;
  }

  const centralSize = central.reduce((n, b) => n + b.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);   // end of central directory
  end.setUint16(4, 0, true);
  end.setUint16(6, 0, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  end.setUint16(20, 0, true);           // comment length

  const parts = [...local, ...central, new Uint8Array(end.buffer)];
  const total = parts.reduce((n, b) => n + b.byteLength, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.byteLength;
  }
  return out;
}
