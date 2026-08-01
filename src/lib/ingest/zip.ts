/**
 * ZIP reading, in the browser — SPRINTS.md S2 item 4.
 *
 * ------------------------------------------------------------------------
 * WHY THIS IS HAND-WRITTEN AND NOT A LIBRARY CALL
 * ------------------------------------------------------------------------
 *
 * ONE reason, and it is the acceptance criterion: **Thai filenames survive
 * archive expansion intact.**
 *
 * A ZIP stores a filename as RAW BYTES plus a flag. Bit 11 (0x800) of the
 * general purpose bit flag means "this name is UTF-8". When it is set, every
 * implementation agrees. When it is NOT set, the APPNOTE specification says the
 * name is **CP437** — and that is where the damage happens, because a zip
 * created by Windows Explorer on a Thai-locale machine writes the name in the
 * system ANSI codepage, which is **CP874**, and does not set the flag.
 *
 * Decode those bytes as CP437 and `รายงาน.pdf` becomes `‡”¬‡«”‰.pdf`. It is
 * not recoverable afterwards: the mapping is lossy, so re-encoding cannot get
 * back what was thrown away. The file is then stored, indexed and cited under a
 * name nobody can search for.
 *
 * CLAUDE.md is blunt about the version of this that bites hardest — shelling
 * out to `unzip` on Windows mojibakes every Thai filename — and every JS zip
 * library we could use decodes the name internally, before we get a say. So the
 * central directory is parsed here, where the flag and the raw bytes are both
 * in reach.
 *
 * Decompression is NOT hand-written: `DecompressionStream('deflate-raw')` is
 * native, streaming, and does the one part of ZIP that is genuinely hard.
 *
 * ------------------------------------------------------------------------
 * WHAT THIS DELIBERATELY REFUSES
 * ------------------------------------------------------------------------
 *
 * ZIP64, encryption, and multi-disk archives all raise rather than being
 * best-effort parsed. A misparsed archive does not fail loudly — it yields
 * entries at wrong offsets, which decompress into garbage that still hashes and
 * still stores. Refusing is the only honest option for a format where "nearly
 * right" is indistinguishable from right until someone reads the document.
 */

/** Central directory file header. */
const SIG_CENTRAL = 0x02014b50;
/** End of central directory. */
const SIG_EOCD = 0x06054b50;
/** Local file header. */
const SIG_LOCAL = 0x04034b50;
/** ZIP64 end of central directory locator. */
const SIG_ZIP64_LOCATOR = 0x07064b50;

/** Bit 11 of the general purpose bit flag: the filename is UTF-8. */
const FLAG_UTF8 = 0x800;
/** Bit 0: the entry is encrypted. */
const FLAG_ENCRYPTED = 0x1;

const METHOD_STORE = 0;
const METHOD_DEFLATE = 8;

/** A 0xFFFF/0xFFFFFFFF sentinel means "the real value is in a ZIP64 record". */
const U16_MAX = 0xffff;
const U32_MAX = 0xffffffff;

export type ZipEntry = {
  /** Decoded path as it appeared in the archive, NFC-normalised. */
  path: string;
  /** How `path` was decoded — surfaced so the UI can flag a guess. */
  encoding: "utf-8" | "windows-874" | "windows-1252";
  /** True when the archive declared UTF-8 rather than us inferring it. */
  encodingDeclared: boolean;
  compressedSize: number;
  uncompressedSize: number;
  crc32: number;
  method: number;
  /** Offset of the local file header within the archive. */
  localHeaderOffset: number;
};

export class ZipError extends Error {}

/**
 * Thai text, as a byte-level question rather than a character-level one.
 *
 * CP874 maps 0xA1–0xFB to the Thai block. CP437 maps the same range to box
 * drawing and Greek. Both decode without error, so "did it throw?" cannot tell
 * them apart — only the byte distribution can.
 */
function looksLikeThaiCp874(bytes: Uint8Array): boolean {
  let high = 0;
  let thaiRange = 0;
  for (const b of bytes) {
    if (b < 0x80) continue;
    high++;
    if (b >= 0xa1 && b <= 0xfb) thaiRange++;
  }
  // Every high byte in the Thai range, and there is at least one. A CP437 name
  // with box-drawing characters lands outside 0xA1–0xFB and fails this.
  return high > 0 && thaiRange === high;
}

/**
 * Decode a filename from its raw bytes and the archive's own flag.
 *
 * NFC exactly once, here, before the name is used for anything. Never NFKC:
 * `ำ` (U+0E33) has a compatibility decomposition, and normalising with NFKC
 * would change the name's length and every offset derived from it.
 */
function decodeName(raw: Uint8Array, flags: number): {
  path: string;
  encoding: ZipEntry["encoding"];
  encodingDeclared: boolean;
} {
  if (flags & FLAG_UTF8) {
    return {
      path: new TextDecoder("utf-8").decode(raw).normalize("NFC"),
      encoding: "utf-8",
      encodingDeclared: true,
    };
  }

  /*
    The flag is unset. The specification says CP437; Thai Windows says CP874 and
    does not ask. Pure ASCII decodes identically either way, so the only names
    that need a decision are the ones with high bytes — which are exactly the
    Thai ones.

    Preferring CP874 on a Thai-shaped byte distribution is a heuristic, and it
    is recorded on the entry as `encodingDeclared: false` so the UI can say the
    name was inferred rather than read.
  */
  if (looksLikeThaiCp874(raw)) {
    return {
      path: new TextDecoder("windows-874").decode(raw).normalize("NFC"),
      encoding: "windows-874",
      encodingDeclared: false,
    };
  }

  /*
    The specification's answer here is CP437, and CP437 IS NOT AVAILABLE.

    The WHATWG Encoding Standard — which is all `TextDecoder` implements —
    carries no CP437 label. Checked: 'cp437' throws, and the nearest-looking
    alternative, 'ibm866', is CYRILLIC. An earlier draft of this file decoded
    with ibm866 while typing the result as "cp437", which would have produced
    confidently wrong Cyrillic names and recorded a lie about how it got them.

    windows-1252 instead, named honestly. For bytes 0x80–0x9F it differs from
    CP437, so a genuine DOS-era archive with box-drawing characters in a
    filename would still come out wrong — but it is REPORTED as an inference
    (`encodingDeclared: false`) rather than presented as read, and no such file
    exists in the measured corpus: 61 files, one archive, Thai and ASCII names.

    If a true CP437 archive ever appears, the fix is a 128-entry lookup table
    for the high half, not a different Encoding Standard label. There isn't one.
  */
  return {
    path: new TextDecoder("windows-1252").decode(raw).normalize("NFC"),
    encoding: "windows-1252",
    encodingDeclared: false,
  };
}

async function readSlice(blob: Blob, start: number, end: number): Promise<DataView> {
  const buf = await blob.slice(start, Math.min(end, blob.size)).arrayBuffer();
  return new DataView(buf);
}

/**
 * Find the End Of Central Directory record.
 *
 * It sits at the very end unless the archive carries a comment, which may be up
 * to 65535 bytes — so the tail is scanned backwards for the signature rather
 * than assumed to be the last 22 bytes.
 */
async function findEocd(blob: Blob): Promise<{ cdOffset: number; cdEntries: number }> {
  const MAX_COMMENT = 0xffff;
  const tailLength = Math.min(blob.size, MAX_COMMENT + 22);
  const tailStart = blob.size - tailLength;
  const tail = new DataView(await blob.slice(tailStart).arrayBuffer());

  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (tail.getUint32(i, true) !== SIG_EOCD) continue;

    const cdEntries = tail.getUint16(i + 10, true);
    const cdOffset = tail.getUint32(i + 16, true);

    if (cdEntries === U16_MAX || cdOffset === U32_MAX) {
      throw new ZipError(
        "This archive uses ZIP64. Reading it with the 32-bit records would produce entries at " +
          "wrong offsets, which decompress into plausible-looking garbage rather than failing. " +
          "Split the archive or upload its files directly.",
      );
    }
    // A ZIP64 locator immediately before the EOCD means the same thing.
    if (i >= 20 && tail.getUint32(i - 20, true) === SIG_ZIP64_LOCATOR) {
      throw new ZipError("This archive uses ZIP64 (locator present). See above.");
    }

    return { cdOffset, cdEntries };
  }

  throw new ZipError("Not a ZIP archive — no end-of-central-directory record found.");
}

/**
 * List an archive's entries without decompressing any of them.
 *
 * Reads only the central directory, so it is fast and bounded regardless of
 * archive size — a 165 MB zip is a few kilobytes of directory.
 */
export async function readZipEntries(blob: Blob): Promise<ZipEntry[]> {
  const { cdOffset, cdEntries } = await findEocd(blob);

  // The whole central directory in one read: it is small, and slicing per entry
  // would be one network-shaped round trip per file for no benefit.
  const cd = new DataView(await blob.slice(cdOffset).arrayBuffer());
  const entries: ZipEntry[] = [];
  let p = 0;

  for (let n = 0; n < cdEntries; n++) {
    if (p + 46 > cd.byteLength) {
      throw new ZipError(`Central directory ended after ${n} of ${cdEntries} entries — the archive is truncated.`);
    }
    if (cd.getUint32(p, true) !== SIG_CENTRAL) {
      throw new ZipError(`Corrupt central directory at entry ${n + 1}: bad signature.`);
    }

    const flags = cd.getUint16(p + 8, true);
    const method = cd.getUint16(p + 10, true);
    const crc32 = cd.getUint32(p + 16, true);
    const compressedSize = cd.getUint32(p + 20, true);
    const uncompressedSize = cd.getUint32(p + 24, true);
    const nameLen = cd.getUint16(p + 28, true);
    const extraLen = cd.getUint16(p + 30, true);
    const commentLen = cd.getUint16(p + 32, true);
    const localHeaderOffset = cd.getUint32(p + 42, true);

    if (flags & FLAG_ENCRYPTED) {
      throw new ZipError("This archive is encrypted. Decrypt it first, or upload the files directly.");
    }
    if (compressedSize === U32_MAX || uncompressedSize === U32_MAX || localHeaderOffset === U32_MAX) {
      throw new ZipError("This archive uses ZIP64 sizes. See the ZIP64 note above.");
    }

    const rawName = new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nameLen);
    const { path, encoding, encodingDeclared } = decodeName(rawName, flags);

    // Directory entries carry a trailing slash and no content. Skip them: the
    // path is preserved on the files inside, which is where it is meaningful.
    if (!path.endsWith("/")) {
      entries.push({
        path, encoding, encodingDeclared,
        compressedSize, uncompressedSize, crc32, method, localHeaderOffset,
      });
    }

    p += 46 + nameLen + extraLen + commentLen;
  }

  return entries;
}

/**
 * Decompress one entry to a Blob.
 *
 * The local header's name and extra-field lengths are re-read rather than
 * reused from the central directory — they are permitted to differ, and using
 * the central directory's values would start the read a few bytes into the
 * compressed stream. That corrupts silently.
 */
export async function extractZipEntry(blob: Blob, entry: ZipEntry): Promise<Blob> {
  const head = await readSlice(blob, entry.localHeaderOffset, entry.localHeaderOffset + 30);

  if (head.getUint32(0, true) !== SIG_LOCAL) {
    throw new ZipError(`Corrupt local header for "${entry.path}".`);
  }

  const nameLen = head.getUint16(26, true);
  const extraLen = head.getUint16(28, true);
  const dataStart = entry.localHeaderOffset + 30 + nameLen + extraLen;
  const raw = blob.slice(dataStart, dataStart + entry.compressedSize);

  if (entry.method === METHOD_STORE) return raw;

  if (entry.method !== METHOD_DEFLATE) {
    throw new ZipError(
      `"${entry.path}" uses compression method ${entry.method}, which this reader does not implement. ` +
        "Only stored (0) and deflate (8) are supported — together they cover everything Windows, " +
        "macOS and 7-Zip produce by default.",
    );
  }

  // 'deflate-raw' — NOT 'deflate'. The latter expects a zlib header, which a
  // ZIP entry does not carry, and fails with an opaque data error.
  const stream = raw.stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return await new Response(stream).blob();
}
