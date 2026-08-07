import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  MULTIPART_THRESHOLD_BYTES,
  PART_SIZE_BYTES,
  objectKey,
  presign,
  signedRequest,
} from "@/lib/r2/sign";
import { getT } from "@/lib/i18n/dictionary";

/**
 * POST /api/uploads/init — decide what an upload costs before it costs it.
 *
 * SPRINTS.md S2 item 2: "dedupe check before anything is paid for". The browser
 * hashes the file first (streaming SHA-256, `hash-wasm`), sends the hash and
 * the size, and gets back one of three answers:
 *
 *   { deduped: true, … }                     already held — upload nothing
 *   { mode: "single",    url }               one PUT straight to R2
 *   { mode: "multipart", uploadId, urls[] }  parts, straight to R2
 *
 * NO FILE BYTE PASSES THROUGH THIS FUNCTION in any of the three. What crosses
 * is a hash, a size and a filename.
 *
 * ------------------------------------------------------------------------
 * WHY THE ORG ID IS NOT A PARAMETER
 * ------------------------------------------------------------------------
 *
 * It comes from `karant_whoami()`, read with the caller's own session. A
 * presigned URL is a capability, not an authentication — whoever holds it can
 * write to the key it names, and R2 has no row-level security to appeal to. The
 * object store sits OUTSIDE the boundary RLS defends, so the only thing keeping
 * one tenant out of another's prefix is that the prefix is chosen here.
 *
 * The project id IS a parameter, and is checked against `projects` under RLS —
 * a project the caller cannot see does not come back, and the request is
 * refused. That check is the database's, not this file's.
 */

export const runtime = "nodejs";

/** 64 lowercase hex. Anything else is rejected before it reaches the signer. */
const SHA256_HEX = /^[0-9a-f]{64}$/;

/**
 * A ceiling, so a mistyped size cannot ask for 10,000 presigned URLs.
 * 10 GB is far above anything in the measured corpus (the largest single file
 * is an 18.7 MB delivery package) and still leaves the part count at 640.
 */
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024 * 1024;

type InitBody = {
  projectId?: unknown;
  sha256?: unknown;
  sizeBytes?: unknown;
  filename?: unknown;
};

function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

export async function POST(request: NextRequest) {
  const t = await getT();
  let body: InitBody;
  try {
    body = await request.json();
  } catch {
    return bad(t("api.notJson"));
  }

  const projectId = typeof body.projectId === "string" ? body.projectId.trim() : "";
  const sha256 = typeof body.sha256 === "string" ? body.sha256.trim().toLowerCase() : "";
  const filename = typeof body.filename === "string" ? body.filename.trim() : "";
  const sizeBytes = typeof body.sizeBytes === "number" ? body.sizeBytes : NaN;

  if (!SHA256_HEX.test(sha256)) {
    return bad("sha256 must be 64 lowercase hex characters.");
  }
  if (!Number.isInteger(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_UPLOAD_BYTES) {
    return bad(`sizeBytes must be a positive integer no larger than ${MAX_UPLOAD_BYTES}.`);
  }
  if (!filename) {
    return bad("filename is required.");
  }

  const supabase = await createClient();

  /*
    The project must be one the caller can see. `projects` has

      using (id = any(visible_project_ids()))

    so a project belonging to another org — or to this org but outside a
    senior's assignments — simply is not returned. Refusing on "not found"
    rather than on a clearance comparison keeps the decision in the database,
    where invariants 2 and 9 already prove it.
  */
  const { data: project, error: projectError } = await supabase
    .from("projects")
    .select("id, org_id")
    .eq("id", projectId)
    .maybeSingle();

  if (projectError) {
    return bad(`Could not read the project: ${projectError.message}`);
  }
  if (!project) {
    return bad(t("api.projectUnavailable"), 403);
  }

  /*
    THE ORG COMES FROM THE PROJECT, not from `karant_whoami()`.

    It was `whoami?.[0].org_id` until 2026-08-06, which was right while everyone
    belonged to exactly one org and wrong the moment anyone belonged to two:
    `karant_whoami()` returns one row per membership and had no ORDER BY, so a
    multi-org uploader could have had their bytes filed under a prefix belonging
    to the other org — while `documents`' composite FK `(org_id, project_id)`
    rejected the row afterwards, turning a working upload into a puzzling 500.

    The header above is unchanged in substance and is why this is NOT a request
    parameter: an R2 prefix is a capability and the object store has no RLS, so
    the prefix must be chosen server-side. Reading it off the project row keeps
    that property — the value still comes from the database, under RLS, and the
    caller supplies only the project id, which the query above has just proved
    they may see.
  */
  const orgId: string = project.org_id;

  /*
    ---------------------------------------------------------------------
    THE DEDUPE GATE
    ---------------------------------------------------------------------

    `documents_sha_unique (org_id, sha256)` is the authority. This query is an
    OPTIMISATION on top of it, and it is deliberately allowed to be wrong in one
    direction: it runs under RLS, so a duplicate sitting in a project the caller
    cannot see does not come back. The insert later hits 23505 and the caller is
    told the content is already held — WITHOUT the filename, because naming a
    file from a project they cannot open would leak it.

    Measured payoff on the real corpus: 56 files collapse to 51, including one
    18,654,033-byte delivery package stored twice under two names in two
    lifecycle folders.
  */
  const { data: existing, error: existingError } = await supabase
    .from("documents")
    .select("id, filename, project_id, status")
    .eq("sha256", sha256)
    .maybeSingle();

  if (existingError) {
    return bad(`Could not check for duplicates: ${existingError.message}`);
  }

  if (existing) {
    return NextResponse.json({
      deduped: true,
      documentId: existing.id,
      // Shown as "skipped, duplicate of X" — S2 acceptance criterion 6. Users
      // who are not told the name believe the file was lost.
      duplicateOf: existing.filename,
      sameProject: existing.project_id === projectId,
      status: existing.status,
    });
  }

  // --- nothing held: hand back a way to upload -----------------------------
  const key = objectKey(orgId, sha256);

  if (sizeBytes < MULTIPART_THRESHOLD_BYTES) {
    return NextResponse.json({
      deduped: false,
      mode: "single",
      key,
      url: presign({ method: "PUT", key }),
    });
  }

  /*
    Multipart. CreateMultipartUpload is signed and sent from HERE, not presigned
    for the browser: it returns an UploadId that every part and the completion
    call depend on, and letting the client start uploads we have no record of
    would leave orphaned parts nobody bills for and nobody cleans up.
  */
  const create = signedRequest({ method: "POST", key, query: { uploads: "" } });
  const createRes = await fetch(create.url, {
    method: "POST",
    headers: create.headers,
    body: create.body,
  });

  if (!createRes.ok) {
    const detail = (await createRes.text()).slice(0, 300);
    return bad(`R2 refused to start a multipart upload (${createRes.status}): ${detail}`, 502);
  }

  const uploadId = /<UploadId>([^<]+)<\/UploadId>/.exec(await createRes.text())?.[1];
  if (!uploadId) {
    return bad("R2 started a multipart upload but returned no UploadId.", 502);
  }

  /*
    Every part except the last is EXACTLY PART_SIZE_BYTES. R2 rejects unequal
    parts at CompleteMultipartUpload — after all the bytes are already sent,
    which is the most expensive moment to find out. The browser must slice on
    the same boundaries, so they are returned rather than assumed.
  */
  const partCount = Math.ceil(sizeBytes / PART_SIZE_BYTES);
  const urls = Array.from({ length: partCount }, (_, i) =>
    presign({
      method: "PUT",
      key,
      query: { partNumber: String(i + 1), uploadId },
    }),
  );

  return NextResponse.json({
    deduped: false,
    mode: "multipart",
    key,
    uploadId,
    partSizeBytes: PART_SIZE_BYTES,
    partCount,
    urls,
  });
}
