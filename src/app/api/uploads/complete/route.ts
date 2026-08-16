import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getCurrentOrg } from "@/lib/org/current";
import { objectKey, signedRequest } from "@/lib/r2/sign";
import { getT } from "@/lib/i18n/dictionary";

/**
 * POST /api/uploads/complete — the object exists in R2; make it a document.
 *
 * Two jobs, in this order:
 *
 *   1. For a multipart upload, tell R2 to assemble the parts. Until this call
 *      succeeds the parts are billable storage that no object references.
 *   2. Insert the `documents` row.
 *
 * Never both jobs' failure modes at once: step 2 failing leaves an orphaned
 * object, which is harmless and self-healing — the key is content-addressed, so
 * a retry of the same file lands on the same key and reuses it rather than
 * duplicating. Step 1 failing leaves parts, which R2 expires on its own.
 *
 * ------------------------------------------------------------------------
 * THE HASH IS CLIENT-SUPPLIED, AND THIS IS WHERE THAT IS PAID FOR
 * ------------------------------------------------------------------------
 *
 * The browser computes the SHA-256, and nothing here re-reads the object to
 * check it — doing so would mean streaming every upload back through a Vercel
 * function, which is the exact cost the presigned route exists to avoid.
 *
 * So a client CAN store bytes under a hash that is not theirs. The blast radius
 * is bounded and worth stating precisely:
 *
 *   - NOT cross-tenant. The key is `{org_id}/{sha256}` with `org_id` read off
 *     the PROJECT row under RLS — it was `karant_whoami()` until 2026-08-06,
 *     which picked an arbitrary membership once anyone belonged to two orgs —
 *     and `documents_sha_unique` is `(org_id, sha256)`. One org cannot reach
 *     into another's namespace or dedupe against its content.
 *   - Within one org it is self-harm: a member could poison a future upload of
 *     a real file into deduping against their garbage.
 *
 * It gets caught in S3, not here. The ingest worker reads every object to
 * extract it, and verifying `sha256(bytes) === documents.sha256` at that point
 * costs nothing extra because the bytes are already in hand. A mismatch marks
 * the document `failed` with a reason. That is the right place: the check is
 * free where the data already is, and ruinous where it is not.
 */

export const runtime = "nodejs";

const SHA256_HEX = /^[0-9a-f]{64}$/;
const UNIQUE_VIOLATION = "23505";
const RLS_VIOLATION = "42501";

/** Mirrors `documents.source_type`'s check constraint in 0001. */
type SourceType = "file" | "archive_entry";

type CompleteBody = {
  projectId?: unknown;
  sha256?: unknown;
  filename?: unknown;
  sizeBytes?: unknown;
  mime?: unknown;
  uploadId?: unknown;
  parts?: unknown;
  sourceType?: unknown;
  parentArchiveId?: unknown;
};

function bad(message: string, status = 400) {
  return NextResponse.json({ error: message }, { status });
}

/** `"abc123"` → `&quot;abc123&quot;` is unnecessary — ETags are quoted hex — but
 *  the escape is here so a surprising ETag cannot break the request body. */
const xmlEscape = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export async function POST(request: NextRequest) {
  const t = await getT();
  let body: CompleteBody;
  try {
    body = await request.json();
  } catch {
    return bad(t("api.notJson"));
  }

  const projectId = typeof body.projectId === "string" ? body.projectId.trim() : "";
  const sha256 = typeof body.sha256 === "string" ? body.sha256.trim().toLowerCase() : "";
  const filename = typeof body.filename === "string" ? body.filename.trim() : "";
  const sizeBytes = typeof body.sizeBytes === "number" ? body.sizeBytes : NaN;
  const mime = typeof body.mime === "string" && body.mime.trim() ? body.mime.trim() : null;
  const uploadId = typeof body.uploadId === "string" ? body.uploadId.trim() : "";
  const sourceType: SourceType = body.sourceType === "archive_entry" ? "archive_entry" : "file";
  const parentArchiveId =
    typeof body.parentArchiveId === "string" && body.parentArchiveId.trim()
      ? body.parentArchiveId.trim()
      : null;

  if (!SHA256_HEX.test(sha256)) return bad("sha256 must be 64 lowercase hex characters.");
  if (!filename) return bad("filename is required.");
  if (!Number.isInteger(sizeBytes) || sizeBytes < 0) return bad("sizeBytes must be a non-negative integer.");
  if (sourceType === "archive_entry" && !parentArchiveId) {
    return bad(t("api.noParentArchive"));
  }

  const supabase = await createClient();

  /*
    Still read, because `created_by` below needs the caller's id and because
    belonging to no org at all is a 403 rather than a null column. What it no
    longer supplies is the ORG — see below.
  */
  const { current: me, error: whoamiError } = await getCurrentOrg();
  if (whoamiError) return bad(`Could not read your permissions: ${whoamiError}`, 401);
  if (!me) return bad(t("api.noOrg"), 403);

  // Same check as /init: the database decides, this reads its answer.
  const { data: project, error: projectError } = await supabase
    .from("projects")
    .select("id, org_id")
    .eq("id", projectId)
    .maybeSingle();
  if (projectError) return bad(`Could not read the project: ${projectError.message}`);
  if (!project) return bad(t("api.projectUnavailable"), 403);

  /*
    THE ORG COMES FROM THE PROJECT, not from the membership row. Same change and
    same reasoning as /init on 2026-08-06 — and it matters more here, because
    this route writes the `documents` row whose `(org_id, project_id)` composite
    FK is what would have caught the mismatch, loudly and late.
  */
  const orgId: string = project.org_id;

  const key = objectKey(orgId, sha256);

  // --- 1. assemble a multipart upload, if this was one ---------------------
  if (uploadId) {
    const parts = Array.isArray(body.parts) ? body.parts : null;
    if (!parts?.length) return bad("A multipart completion must list its parts.");

    /*
      R2 requires the parts in ASCENDING PartNumber order and rejects the whole
      call otherwise — after every byte has already been uploaded, which is the
      most expensive moment to be told. The browser collects ETags as uploads
      finish, which is NOT the same as part order when they run concurrently, so
      sorting here rather than trusting the caller is the difference between
      "works" and "works until the network is slow".
    */
    const ordered = parts
      .map((p) => p as { partNumber?: unknown; etag?: unknown })
      .map((p) => ({
        n: typeof p.partNumber === "number" ? p.partNumber : NaN,
        etag: typeof p.etag === "string" ? p.etag : "",
      }))
      .sort((a, b) => a.n - b.n);

    if (ordered.some((p) => !Number.isInteger(p.n) || p.n < 1 || !p.etag)) {
      return bad(t("api.badParts"));
    }

    const xml =
      "<CompleteMultipartUpload>" +
      ordered
        .map((p) => `<Part><PartNumber>${p.n}</PartNumber><ETag>${xmlEscape(p.etag)}</ETag></Part>`)
        .join("") +
      "</CompleteMultipartUpload>";

    const req = signedRequest({ method: "POST", key, query: { uploadId }, body: xml });
    const res = await fetch(req.url, { method: "POST", headers: req.headers, body: req.body });
    const text = await res.text();

    /*
      S3-compatible APIs can return 200 with an <Error> body on this call —
      the connection is held open while parts are assembled, so the status is
      sent before the outcome is known. Treating 200 as success is the classic
      way to record a document whose object does not exist.
    */
    if (!res.ok || /<Error>/.test(text)) {
      const code = /<Code>([^<]+)<\/Code>/.exec(text)?.[1] ?? `HTTP ${res.status}`;
      return bad(`R2 could not assemble the upload: ${code}`, 502);
    }
  }

  // --- 2. the object must actually be there --------------------------------
  /*
    One HEAD. It costs nothing, transfers no bytes, and it is the only thing
    standing between a `documents` row and a storage key that 404s — which would
    surface much later as an extraction failure nobody could explain.
  */
  const head = signedRequest({ method: "HEAD", key });
  const headRes = await fetch(head.url, { method: "HEAD", headers: head.headers });
  if (!headRes.ok) {
    return bad(
      `The upload is not in storage (HEAD ${headRes.status}). Nothing was recorded — retry the upload.`,
      409,
    );
  }

  const storedSize = Number(headRes.headers.get("content-length") ?? NaN);
  if (Number.isInteger(storedSize) && sizeBytes > 0 && storedSize !== sizeBytes) {
    return bad(
      `Stored object is ${storedSize} bytes but ${sizeBytes} was declared. Nothing was recorded.`,
      409,
    );
  }

  // --- 3. the row ----------------------------------------------------------
  /*
    The uuid is generated here rather than returned by the insert. `documents`
    does not have the self-referential SELECT policy that made this mandatory
    for `projects`, but the reason to keep the pattern is the same: it costs
    nothing, and it removes any dependence on RETURNING passing a policy.
    `npm run db-checks` check 6 explains the projects case in full.
  */
  const documentId = crypto.randomUUID();

  const { error } = await supabase.from("documents").insert({
    id: documentId,
    org_id: orgId,
    project_id: projectId,
    source_type: sourceType,
    sha256,
    storage_key: key,
    filename,
    mime,
    size_bytes: sizeBytes,
    parent_archive_id: parentArchiveId,
    created_by: me.user_id ?? null,
  });

  if (error) {
    if (error.code === UNIQUE_VIOLATION) {
      /*
        The pre-check in /init runs under RLS and cannot see a duplicate held in
        a project the caller has no access to. The constraint can. Reporting
        that WITHOUT the filename is deliberate: naming a file from a project
        they cannot open would leak it. Everyone else got the name from /init.
      */
      return NextResponse.json({
        deduped: true,
        message: t("upload.alreadyHeld"),
      });
    }
    if (error.code === RLS_VIOLATION) {
      return bad(t("api.noAddPermission"), 403);
    }
    return bad(`Could not record the document: ${error.message}`);
  }

  return NextResponse.json({ ok: true, documentId, key, status: "pending" });
}
