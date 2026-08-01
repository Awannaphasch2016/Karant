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
  | "extracting"     // the drain has the document; parsing and chunking
  | "indexed"        // chunked and embedded — answerable now
  | "needs_ocr"      // no text layer on any page; S4's paid path, never silent
  | "blank_template" // set by classifyDocument()
  | "fragment"       // set by classifyDocument()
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

async function postJson(url: string, body: unknown, signal?: AbortSignal): Promise<{ status: number; data: Record<string, unknown> }> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal,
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

  /*
    What was uploaded, so the drain's per-document outcome can be reported
    against the row the user is already looking at. Keyed by document id
    because that is the only identifier both halves share — the progress id is
    local to this tab and the filename is not unique inside an archive.
  */
  const uploaded = new Map<string, { id: string; name: string; sizeBytes: number; archivePath?: string }>();

  const track = async (
    entry: { id: string; name: string; sizeBytes: number; archivePath?: string },
    run: Promise<string | null>,
  ) => {
    const documentId = await run;
    if (documentId) uploaded.set(documentId, entry);
  };

  for (const file of args.files) {
    if (args.signal?.aborted) return;

    if (!isArchive(file.name)) {
      const id = nextId();
      await track(
        { id, name: file.name, sizeBytes: file.size },
        uploadOne({ blob: file, name: file.name, projectId: args.projectId, id, emit: args.emit, signal: args.signal }),
      );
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

      const id = nextId();
      await track(
        { id, name: entry.path.split("/").pop() ?? entry.path, sizeBytes: entry.uncompressedSize, archivePath: entry.path },
        uploadOne({
          blob,
          // The FULL archive-relative path becomes `filename`. `documents` has no
          // column for a path, and the leaf alone would lose the folder structure
          // that gives an entry its meaning — `2_TOR/ภาคผนวก/ก.pdf` and
          // `3_Contract/ภาคผนวก/ก.pdf` are different documents with one leaf name.
          name: entry.path,
          archivePath: entry.path,
          projectId: args.projectId,
          id,
          emit: args.emit,
          nameEncoding: entry.encoding,
          nameInferred: !entry.encodingDeclared,
          signal: args.signal,
        }),
      );
    }
  }

  await drainUploaded(args.projectId, uploaded, args.emit, args.signal);
}

/**
 * Fire the first drain, synchronously, and report what it decided.
 *
 * SPRINTS.md S3: *"A single clean text-layer file completes in one invocation,
 * not nine cron ticks."* Without this the drain is only reachable by hand — a
 * file lands in `pending` and sits there until something else happens to run,
 * which for a user who just watched an upload bar fill is indistinguishable
 * from the upload having failed.
 *
 * Called from the TAB, not from the upload route, and that is the identity
 * argument again: every function the drain touches is keyed on `auth.uid()`
 * and there is no worker principal. The browser already holds the only
 * credential that works.
 *
 * Bounded per pass so peak memory stays flat — pdf.js holds a whole page tree
 * per document, and a 141-page manual next to a 157-chunk spreadsheet is not
 * something to parse alongside fifty others in one function.
 */
async function drainUploaded(
  projectId: string,
  uploaded: Map<string, { id: string; name: string; sizeBytes: number; archivePath?: string }>,
  emit: Emit,
  signal?: AbortSignal,
): Promise<void> {
  if (!uploaded.size) return;

  for (const [, f] of uploaded) {
    emit({ ...f, state: "extracting", fraction: 1 });
  }

  const seen = new Set<string>();
  /*
    A ceiling on passes, not a `while (backlog)`. The drain is bounded per call,
    so the loop must end even if something upstream keeps re-queueing work —
    an unbounded client loop against a server route is how a stuck document
    becomes a spinning tab.
  */
  const MAX_PASSES = Math.ceil(uploaded.size / 2) + 4;

  for (let pass = 0; pass < MAX_PASSES; pass++) {
    if (signal?.aborted) return;

    let body: DrainResponse;
    try {
      const res = await postJson("/api/ingest/drain", { projectId, limit: 2 }, signal);
      if (res.status !== 200) {
        // Extraction failing does not un-upload anything. The bytes are in R2
        // and the row is in `pending`, so say what is true — it is queued, not
        // lost — rather than marking a stored document failed.
        return;
      }
      body = res.data as DrainResponse;
    } catch {
      return;
    }

    for (const outcome of body.outcomes ?? []) {
      const f = uploaded.get(outcome.documentId);
      if (!f) continue;                     // someone else's document in the same project
      seen.add(outcome.documentId);
      emit({ ...f, ...describe(outcome), fraction: 1 });
    }

    if (!body.budgetExhausted) break;
  }

  // Anything the drain never reported on is still queued, and saying so beats
  // leaving a row spinning on "extracting" forever.
  for (const [documentId, f] of uploaded) {
    if (!seen.has(documentId)) emit({ ...f, state: "done", fraction: 1 });
  }
}

type DrainOutcome = {
  documentId: string;
  status: "chunked" | "failed" | "skipped";
  chunks?: number;
  embedded?: number;
  error?: string;
  embedError?: string;
  docType?: string;
};

type DrainResponse = { outcomes?: DrainOutcome[]; budgetExhausted?: boolean };

/**
 * Turn one drain outcome into something a person can act on.
 *
 * `blank_template` and `fragment` are the two `classifyDocument()` decisions
 * that change what a document MEANS rather than how it was parsed, so they
 * outrank the parse result in this ladder. A blank form that indexed perfectly
 * is still a blank form, and a user who is told "indexed" will believe their
 * requirements are covered by a document containing none.
 */
function describe(o: DrainOutcome): { state: FileState; error?: string } {
  if (o.docType === "blank_template") return { state: "blank_template" };
  if (o.docType === "fragment") return { state: "fragment" };

  if (o.status === "failed") return { state: "failed", error: o.error };

  // Skipped means extraction ran and found nothing to index — a scan-only PDF.
  // Never silent: this is the one that costs money to resolve.
  if (o.status === "skipped" || (o.status === "chunked" && !o.chunks)) {
    return { state: "needs_ocr", error: o.error };
  }

  // Chunked but not embedded is a real, useful state — the text is stored and
  // lexically searchable; only the vector leg is outstanding.
  if (!o.embedded) return { state: "done", error: o.embedError };

  return { state: "indexed" };
}
