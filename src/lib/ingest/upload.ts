import { sha256Stream } from "./hash";
import { readZipEntries, extractZipEntry, ZipError, type ZipEntry } from "./zip";

/**
 * The browser side of the upload path — SPRINTS.md S2.
 *
 * Runs entirely in the tab. The only things that cross a Vercel function are a
 * hash, a size and a filename; every byte goes browser → R2 on a presigned URL.
 *
 * The order is the whole design:
 *
 *   1. HASH FIRST. The hash is the dedupe key, so hashing before uploading
 *      means a duplicate costs one small JSON round trip instead of one upload.
 *      Measured on the real corpus: 56 files collapse to 51.
 *   2. ASK. `/api/uploads/init` answers deduped, single-PUT, or multipart.
 *   3. PUT. Direct to R2.
 *   4. RECORD. `/api/uploads/complete` assembles multipart and writes the row.
 *
 * An archive inserts a step between 1 and 2: it is expanded here, in the tab,
 * and each inner entry runs the same four steps on its own. Expanding
 * server-side is not an option — a 165 MB zip cannot pass through a function.
 */

/**
 * What the UI shows per file.
 *
 * `blank_template` and `fragment` are declared here but never SET by this
 * module, and that is deliberate rather than an oversight. Both are decisions
 * `classifyDocument()` makes in S3 by looking at extracted content — a document
 * with no text yet cannot be known to be a blank template. The states exist now
 * so the UI is built once and S3 fills them in; the alternative is a progress
 * component that has to be redesigned the moment classification lands.
 */
export type FileState =
  | "queued"
  | "hashing"
  | "expanding"      // archive only
  | "expanded"       // archive only — entries listed separately, container NOT stored
  | "uploading"
  | "recording"
  | "done"
  | "deduped"
  | "blank_template" // set by S3
  | "fragment"       // set by S3
  | "failed";

export type FileProgress = {
  id: string;
  name: string;
  /** Path inside the archive, when this came from one. */
  archivePath?: string;
  sizeBytes: number;
  state: FileState;
  /** 0–1, meaningful during hashing and uploading. */
  fraction: number;
  /** Set on `deduped` — the file this is a duplicate OF, by name. */
  duplicateOf?: string;
  /** Set on `failed`. */
  error?: string;
  /** A failure the user can do something about by pressing retry. */
  retryable?: boolean;
  documentId?: string;
  /** How an archive entry's filename was decoded, when it was inferred. */
  nameEncoding?: ZipEntry["encoding"];
  nameInferred?: boolean;
};

type Emit = (p: FileProgress) => void;

const ZIP_EXTENSIONS = [".zip"];
const isArchive = (name: string) => ZIP_EXTENSIONS.some((e) => name.toLowerCase().endsWith(e));

/**
 * Row ids, MODULE-scoped so they never repeat within a page's lifetime.
 *
 * This counter used to live inside `uploadFiles()` and reset to 0 on every
 * call. The UI keys rows by id and REPLACES a matching one — so a second drop
 * silently overwrote the first drop's rows, one for one. Measured: dropping two
 * files and then a third replaced the first file's row with the third file's,
 * and the first upload vanished from the list despite having succeeded.
 *
 * That is precisely the failure SPRINTS.md names — "otherwise users believe
 * files were lost" — arriving through the progress list rather than through the
 * dedupe path. Found by driving the real UI; no type error, no console warning,
 * and invisible unless you drop twice and count.
 */
let idCounter = 0;

/**
 * A network failure is worth a retry button; a refusal is not.
 *
 * 4xx means the server considered the request and said no — retrying sends the
 * identical request and gets the identical answer. A retry button there is a
 * lie. 5xx, 408, 429 and a thrown fetch are all "try again".
 */
function isRetryable(status: number | null): boolean {
  if (status === null) return true;              // network error / CORS / offline
  if (status === 408 || status === 429) return true;
  return status >= 500;
}

async function postJson(url: string, body: unknown): Promise<{ status: number; data: Record<string, unknown> }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let data: Record<string, unknown> = {};
  try {
    data = await res.json();
  } catch {
    /* a non-JSON body is itself the error; `status` carries it */
  }
  return { status: res.status, data };
}

/**
 * Upload one blob that is already known not to be an archive.
 *
 * `onFraction` reports upload progress. `fetch` cannot report request progress
 * — there is no upload-side `ReadableStream` support in browsers that works
 * with a plain PUT — so single uploads jump 0 → 1 and multipart advances per
 * completed part. Saying so is better than a fake animated bar, which is the
 * usual answer and tells the user nothing about whether anything is moving.
 */
async function putBlob(
  blob: Blob,
  init: Record<string, unknown>,
  onFraction: (f: number) => void,
): Promise<{ uploadId?: string; parts?: { partNumber: number; etag: string }[] }> {
  if (init.mode === "single") {
    const res = await fetch(String(init.url), { method: "PUT", body: blob });
    if (!res.ok) throw Object.assign(new Error(`R2 refused the upload (${res.status})`), { status: res.status });
    onFraction(1);
    return {};
  }

  const urls = init.urls as string[];
  const partSize = Number(init.partSizeBytes);
  const parts: { partNumber: number; etag: string }[] = [];

  /*
    SEQUENTIAL, not concurrent. Three reasons, and the third is the one that
    matters: parallel parts saturate a Thai office uplink and make every part
    slower; progress becomes unorderable; and an ETag arriving out of order is
    the single easiest way to assemble a corrupt object. The completion route
    sorts by part number as a second defence, but not creating the disorder is
    better than correcting it.
  */
  for (let i = 0; i < urls.length; i++) {
    const start = i * partSize;
    const chunk = blob.slice(start, Math.min(start + partSize, blob.size));
    const res = await fetch(urls[i], { method: "PUT", body: chunk });

    if (!res.ok) {
      throw Object.assign(new Error(`Part ${i + 1} of ${urls.length} failed (${res.status})`), { status: res.status });
    }

    /*
      The ETag is REQUIRED to complete a multipart upload, and a browser can
      only read it if the bucket's CORS policy lists it under ExposeHeaders.
      Without that the header is present on the wire and invisible to script,
      so this fails at the very end of a long upload with a confusing message.
      Say the actual cause.
    */
    const etag = res.headers.get("etag");
    if (!etag) {
      throw new Error(
        "R2 accepted the part but its ETag is not readable. Add \"ExposeHeaders\": [\"ETag\"] to the " +
          "bucket's CORS policy — without it no upload over 16 MiB can be completed.",
      );
    }

    parts.push({ partNumber: i + 1, etag });
    onFraction((i + 1) / urls.length);
  }

  return { uploadId: String(init.uploadId), parts };
}

/** One file, end to end. Emits progress as it goes; never throws. */
async function uploadOne(args: {
  blob: Blob;
  name: string;
  projectId: string;
  id: string;
  emit: Emit;
  archivePath?: string;
  nameEncoding?: ZipEntry["encoding"];
  nameInferred?: boolean;
  signal?: AbortSignal;
}): Promise<string | null> {
  const base: FileProgress = {
    id: args.id,
    name: args.name,
    archivePath: args.archivePath,
    sizeBytes: args.blob.size,
    state: "queued",
    fraction: 0,
    nameEncoding: args.nameEncoding,
    nameInferred: args.nameInferred,
  };
  const emit = (p: Partial<FileProgress>) => args.emit({ ...base, ...p });

  try {
    // 1 — hash
    emit({ state: "hashing" });
    const sha256 = await sha256Stream(
      args.blob,
      ({ loaded, total }) => emit({ state: "hashing", fraction: total ? loaded / total : 0 }),
      args.signal,
    );

    // 2 — ask
    const init = await postJson("/api/uploads/init", {
      projectId: args.projectId,
      sha256,
      sizeBytes: args.blob.size,
      filename: args.name,
    });

    if (init.status !== 200) {
      const msg = String(init.data.error ?? `Upload could not start (${init.status})`);
      emit({ state: "failed", error: msg, retryable: isRetryable(init.status) });
      return null;
    }

    if (init.data.deduped) {
      /*
        Shown BY NAME. SPRINTS.md is explicit that "skipped, duplicate of X" has
        to name X — otherwise users believe the file was lost and upload it
        again, which is the behaviour the dedupe exists to prevent.
      */
      emit({
        state: "deduped",
        fraction: 1,
        duplicateOf: String(init.data.duplicateOf ?? ""),
        documentId: String(init.data.documentId ?? ""),
      });
      return null;
    }

    // 3 — put
    emit({ state: "uploading", fraction: 0 });
    const { uploadId, parts } = await putBlob(args.blob, init.data, (f) =>
      emit({ state: "uploading", fraction: f }),
    );

    // 4 — record
    emit({ state: "recording", fraction: 1 });
    const done = await postJson("/api/uploads/complete", {
      projectId: args.projectId,
      sha256,
      filename: args.name,
      sizeBytes: args.blob.size,
      mime: args.blob.type || null,
      uploadId,
      parts,
      // Always 'file', including for archive entries. See the note in
      // uploadFiles() on why the container is not a document — without a
      // container row there is no parent_archive_id to point at, and
      // 'archive_entry' without one would fail its own foreign key.
      sourceType: "file",
    });

    if (done.status !== 200) {
      const msg = String(done.data.error ?? `Could not record the document (${done.status})`);
      emit({ state: "failed", error: msg, retryable: isRetryable(done.status) });
      return null;
    }

    if (done.data.deduped) {
      // The /init pre-check runs under RLS and can miss a duplicate held in a
      // project this user cannot see. The unique constraint cannot.
      emit({ state: "deduped", fraction: 1, duplicateOf: String(done.data.message ?? "") });
      return null;
    }

    const documentId = String(done.data.documentId);
    emit({ state: "done", fraction: 1, documentId });
    return documentId;
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      emit({ state: "failed", error: "Cancelled.", retryable: true });
      return null;
    }
    const status = (err as { status?: number }).status ?? null;
    emit({
      state: "failed",
      error: err instanceof Error ? err.message : String(err),
      retryable: isRetryable(status),
    });
    return null;
  }
}

/**
 * Upload a set of files, expanding any archives among them.
 *
 * Archives are expanded in the tab and each entry uploaded individually, which
 * is what makes the duplicate-tree case work: two copies of the same folder
 * inside one zip produce identical inner hashes, so the second copy dedupes
 * away entry by entry rather than being stored again.
 */
export async function uploadFiles(args: {
  files: File[];
  projectId: string;
  emit: Emit;
  signal?: AbortSignal;
}): Promise<void> {
  const nextId = () => `f${++idCounter}`;

  for (const file of args.files) {
    if (args.signal?.aborted) return;

    if (!isArchive(file.name)) {
      await uploadOne({ blob: file, name: file.name, projectId: args.projectId, id: nextId(), emit: args.emit, signal: args.signal });
      continue;
    }

    // --- an archive ------------------------------------------------------
    const archiveId = nextId();
    const archiveBase: FileProgress = {
      id: archiveId, name: file.name, sizeBytes: file.size, state: "expanding", fraction: 0,
    };
    args.emit(archiveBase);

    let entries: ZipEntry[];
    try {
      entries = await readZipEntries(file);
    } catch (err) {
      args.emit({
        ...archiveBase,
        state: "failed",
        error: err instanceof ZipError ? err.message : `Could not read the archive: ${String(err)}`,
        // A malformed or ZIP64 archive will not become readable on a retry.
        retryable: false,
      });
      continue;
    }

    /*
      THE ARCHIVE ITSELF IS NOT STORED AS A DOCUMENT, and this diverges from
      what `0001` clearly anticipated. Raising it rather than doing it quietly.

      `documents` carries `parent_archive_id uuid references documents(id)` and
      `source_type 'archive_entry'`, which only make sense if the container is
      also a row. It cannot be one, because of `check_coverage()`:

        docs_total    = every document where status <> 'skipped_duplicate'
        docs_embedded = those where status = 'embedded'

      A zip has nothing to extract, so it can never reach 'embedded'. Recorded
      as a document it would sit in `docs_total` forever, and every project
      containing an archive would report incomplete coverage permanently — the
      coverage gate is what decides whether the product answers at all, so a
      permanent false negative there is not cosmetic.

      The fix is a status meaning "container, nothing to extract", and the
      status list is a CHECK constraint in `0001`. CLAUDE.md: if a task appears
      to require changing `0001`–`0011`, stop and raise it. So this is raised,
      not done.

      Until then: entries are ordinary `source_type = 'file'` documents, and
      their FULL archive-relative path goes in `filename` so the folder
      structure — and its Thai — is not lost.
    */
    /*
      'expanded', NOT 'done'. The UI labels 'done' as "Stored", and this
      container deliberately was not — saying otherwise is the kind of claim
      this codebase exists to avoid. Caught by driving the real UI: the archive
      row read "Stored" next to entries that genuinely were.
    */
    args.emit({ ...archiveBase, state: "expanded", fraction: 1 });

    for (const entry of entries) {
      if (args.signal?.aborted) return;

      let blob: Blob;
      try {
        blob = await extractZipEntry(file, entry);
      } catch (err) {
        args.emit({
          id: nextId(), name: entry.path.split("/").pop() ?? entry.path,
          archivePath: entry.path, sizeBytes: entry.uncompressedSize,
          state: "failed", fraction: 0,
          error: err instanceof Error ? err.message : String(err),
          retryable: false,
        });
        continue;
      }

      await uploadOne({
        blob,
        // The FULL archive-relative path becomes `filename`. `documents` has no
        // column for a path, and the leaf alone would lose the folder structure
        // that gives an entry its meaning — `2_TOR/ภาคผนวก/ก.pdf` and
        // `3_Contract/ภาคผนวก/ก.pdf` are different documents with one leaf name.
        name: entry.path,
        archivePath: entry.path,
        projectId: args.projectId,
        id: nextId(),
        emit: args.emit,
        nameEncoding: entry.encoding,
        nameInferred: !entry.encodingDeclared,
        signal: args.signal,
      });
    }
  }
}
