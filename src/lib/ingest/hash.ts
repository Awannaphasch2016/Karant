import { createSHA256 } from "hash-wasm";

/**
 * Streaming SHA-256 in the browser — SPRINTS.md S2 item 1.
 *
 * ------------------------------------------------------------------------
 * WHY NOT SubtleCrypto
 * ------------------------------------------------------------------------
 *
 * `crypto.subtle.digest()` takes a BufferSource and returns a promise. There is
 * no streaming form, no `update()`, no incremental API — so hashing a file
 * means reading the whole thing into memory first:
 *
 *     await crypto.subtle.digest("SHA-256", await file.arrayBuffer())
 *                                           ^^^^^^^^^^^^^^^^^^^^^^^^
 *                                           the entire file, resident
 *
 * On the measured corpus the largest single file is 18.7 MB, which survives
 * that. A 165 MB archive does not reliably, and neither does the 2 GB ceiling
 * this route is specified to handle: the tab allocates a contiguous buffer the
 * size of the file, and on a loaded machine it simply dies. There is no error to
 * catch — the page goes.
 *
 * `hash-wasm` exposes `init/update/digest`, so the file is consumed in chunks
 * and peak memory is one chunk regardless of file size.
 *
 * ------------------------------------------------------------------------
 * WHY THE HASH IS COMPUTED BEFORE ANYTHING IS UPLOADED
 * ------------------------------------------------------------------------
 *
 * It is the dedupe key. `documents_sha_unique (org_id, sha256)` collapsed 56
 * measured files to 51 — including one 18,654,033-byte delivery package stored
 * twice under two names in two lifecycle folders. Hashing first means a
 * duplicate costs one small JSON round trip instead of one upload, and the
 * object key is content-addressed so the same bytes never occupy two objects.
 */

/**
 * 8 MiB. Large enough that a 165 MB file is ~21 reads rather than thousands,
 * small enough that peak memory is irrelevant on any machine that can run a
 * browser.
 */
const CHUNK_BYTES = 8 * 1024 * 1024;

export type HashProgress = {
  /** Bytes hashed so far. */
  loaded: number;
  /** Total bytes. */
  total: number;
};

/**
 * Hash a Blob incrementally.
 *
 * @param blob    the file, or a slice of one (archive entries arrive as slices)
 * @param onProgress called after each chunk; hashing a large file is not
 *                   instant and a UI that shows nothing looks hung
 * @param signal  abort mid-file; the loop checks between chunks
 * @returns 64 lowercase hex characters
 */
export async function sha256Stream(
  blob: Blob,
  onProgress?: (p: HashProgress) => void,
  signal?: AbortSignal,
): Promise<string> {
  const hasher = await createSHA256();
  hasher.init();

  const total = blob.size;
  let loaded = 0;

  /*
    Blob.slice() does NOT read anything — it returns a view. The bytes are only
    pulled when arrayBuffer() is awaited, one chunk at a time, and each chunk
    becomes garbage immediately after update(). That is the whole reason this
    holds constant memory.
  */
  while (loaded < total) {
    if (signal?.aborted) throw new DOMException("Hashing aborted", "AbortError");

    const end = Math.min(loaded + CHUNK_BYTES, total);
    const chunk = new Uint8Array(await blob.slice(loaded, end).arrayBuffer());
    hasher.update(chunk);
    loaded = end;
    onProgress?.({ loaded, total });
  }

  // hash-wasm returns lowercase hex, which is what documents.sha256 stores and
  // what objectKey() shape-checks for. Do not upper-case it anywhere.
  return hasher.digest("hex");
}

/** 64 lowercase hex. The one shape the database and the signer both accept. */
export const SHA256_HEX = /^[0-9a-f]{64}$/;
