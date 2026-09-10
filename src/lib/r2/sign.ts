import "server-only";
import { createHash, createHmac } from "node:crypto";

/**
 * SigV4 for Cloudflare R2 — presigned URLs, and signed server-side calls.
 *
 * ------------------------------------------------------------------------
 * WHY PRESIGNED, AND NOT A ROUTE THAT PROXIES THE BYTES
 * ------------------------------------------------------------------------
 *
 * SPRINTS.md S2, first acceptance criterion: "a 25.5 MB PDF uploads, and **no
 * file byte passes through a Vercel function** — verified in the network tab:
 * the PUT goes to R2."
 *
 * That is not a performance preference. A Vercel function has a request body
 * limit measured in megabytes and a wall-clock limit measured in seconds; a
 * 165 MB archive cannot pass through one at all. Proxying would also put the
 * bytes through a billed compute path for no benefit, since R2 charges nothing
 * for ingress.
 *
 * So the browser talks to R2 directly, and the only thing that crosses our
 * function is a signature over a URL we chose.
 *
 * ------------------------------------------------------------------------
 * WHAT A PRESIGNED URL IS AND IS NOT
 * ------------------------------------------------------------------------
 *
 * It is a capability: whoever holds it can perform exactly one operation, on
 * exactly one key, until it expires. It is NOT authentication — anyone who
 * obtains the URL can use it. Two consequences shape everything below:
 *
 *   1. THE KEY IS CHOSEN HERE, NEVER BY THE CALLER. It is built from an org id
 *      the server read out of `karant_whoami()` and a hash the server verified
 *      the shape of. A caller who could name their own key could write into
 *      another tenant's prefix, and R2 has no row-level security to stop them —
 *      the object store is outside the boundary that RLS defends.
 *   2. EXPIRY IS SHORT. Long enough to upload one part on a poor connection,
 *      short enough that a URL leaked into a log or a screenshot is dead by the
 *      time anyone reads it.
 *
 * The R2 credentials never leave the server. `server-only` makes that
 * structural: importing this file from a client component fails the build,
 * rather than shipping `R2_SECRET_ACCESS_KEY` into the browser bundle where
 * `guards.mjs --bundle` would eventually find it.
 */

// R2 is S3-compatible but has exactly one region, spelled "auto". Signing with
// a real AWS region name produces SignatureDoesNotMatch, which reads like a
// wrong secret and is not.
const REGION = "auto";
const SERVICE = "s3";

/**
 * Below this, one PUT. At or above it, multipart.
 *
 * 16 MiB is SPRINTS.md S2 item 3. It sits comfortably above R2's 5 MiB minimum
 * part size, so the smallest multipart upload we ever create is already valid.
 */
export const MULTIPART_THRESHOLD_BYTES = 16 * 1024 * 1024;

/**
 * Every part except the last must be EXACTLY this size.
 *
 * R2 is stricter than S3 here: S3 tolerates parts of differing sizes, R2
 * rejects the CompleteMultipartUpload with InvalidPartOrder / InvalidPart. The
 * failure arrives at the END of a long upload, after all the bytes have been
 * sent, which is the most expensive moment to discover it.
 *
 * 16 MiB × 10,000 parts (the S3 API maximum) = 156 GiB, far above anything this
 * corpus contains.
 */
export const PART_SIZE_BYTES = 16 * 1024 * 1024;

/** How long a presigned URL lives. One part, one poor connection, no more. */
const PRESIGN_TTL_SECONDS = 15 * 60;

type R2Config = {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  host: string;
};

/**
 * Read and validate the R2 environment.
 *
 * Throws naming the variable rather than letting `undefined` reach the signer,
 * which would produce a valid-looking signature that R2 rejects with
 * SignatureDoesNotMatch — an error that sends everyone looking at the secret.
 */
export function r2Config(): R2Config {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucket = process.env.R2_BUCKET_DOCUMENTS?.trim();

  const missing = [
    ["R2_ACCOUNT_ID", accountId],
    ["R2_ACCESS_KEY_ID", accessKeyId],
    ["R2_SECRET_ACCESS_KEY", secretAccessKey],
    ["R2_BUCKET_DOCUMENTS", bucket],
  ]
    .filter(([, v]) => !v)
    .map(([k]) => k);

  if (missing.length) {
    throw new Error(
      `R2 is not configured: ${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} unset. ` +
        "Uploads cannot be signed. Run `npm run env-check`.",
    );
  }

  return {
    accountId: accountId!,
    accessKeyId: accessKeyId!,
    secretAccessKey: secretAccessKey!,
    bucket: bucket!,
    host: `${accountId}.r2.cloudflarestorage.com`,
  };
}

const sha256Hex = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
const hmac = (key: string | Buffer, data: string) => createHmac("sha256", key).update(data).digest();

function signingKey(secret: string, dateStamp: string): Buffer {
  return hmac(hmac(hmac(hmac(`AWS4${secret}`, dateStamp), REGION), SERVICE), "aws4_request");
}

/** `20260801T054640Z` and `20260801`. */
function timestamps(now: Date): { amzDate: string; dateStamp: string } {
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return { amzDate, dateStamp: amzDate.slice(0, 8) };
}

/**
 * Percent-encode for SigV4.
 *
 * `encodeURIComponent` leaves `!'()*` alone and SigV4 requires them encoded.
 * A key containing an apostrophe would otherwise sign one string and request
 * another — and Thai filenames transliterated by a user are a realistic source
 * of exactly those characters.
 *
 * The forward slash is NOT encoded in an object key path: it is the path
 * separator R2 uses to build prefixes.
 */
function uriEncode(value: string, encodeSlash = true): string {
  return value
    .split("")
    .map((ch) => {
      if (/[A-Za-z0-9_.~-]/.test(ch)) return ch;
      if (ch === "/") return encodeSlash ? "%2F" : "/";
      return Array.from(Buffer.from(ch, "utf8"))
        .map((b) => `%${b.toString(16).toUpperCase().padStart(2, "0")}`)
        .join("");
    })
    .join("");
}

/**
 * The canonical query string: sorted by key, every parameter `key=value`.
 *
 * The `=` is required even when the value is empty. Measured while probing this
 * bucket: `GET /karant-documents?location` returns SignatureDoesNotMatch, while
 * `?location=` returns 200. The error names the signature, so it sends you to
 * check the secret — which is correct and useless.
 */
function canonicalQuery(params: Record<string, string>): string {
  return Object.keys(params)
    .sort()
    .map((k) => `${uriEncode(k)}=${uriEncode(params[k])}`)
    .join("&");
}

/**
 * Build a presigned URL for one operation on one key.
 *
 * Query-string authentication (SigV4 "presigned"), so the browser needs to send
 * no headers beyond `Host` — anything else would have to be signed here and
 * reproduced there exactly, and a browser adds headers we do not control.
 *
 * `UNSIGNED-PAYLOAD` is required: the body is the file, the server never sees
 * it, and there is no way to hash what you do not have.
 */
export function presign(args: {
  method: "PUT" | "GET" | "HEAD";
  key: string;
  query?: Record<string, string>;
  ttlSeconds?: number;
  now?: Date;
}): string {
  const cfg = r2Config();
  const { amzDate, dateStamp } = timestamps(args.now ?? new Date());
  const scope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;
  const path = `/${cfg.bucket}/${uriEncode(args.key, false)}`;

  const query: Record<string, string> = {
    ...(args.query ?? {}),
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${cfg.accessKeyId}/${scope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(args.ttlSeconds ?? PRESIGN_TTL_SECONDS),
    "X-Amz-SignedHeaders": "host",
  };

  const canonical = [
    args.method,
    path,
    canonicalQuery(query),
    `host:${cfg.host}`,
    "",
    "host",
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonical)].join("\n");
  const signature = createHmac("sha256", signingKey(cfg.secretAccessKey, dateStamp))
    .update(toSign)
    .digest("hex");

  return `https://${cfg.host}${path}?${canonicalQuery(query)}&X-Amz-Signature=${signature}`;
}

/**
 * Sign a request this server makes itself — CreateMultipartUpload,
 * CompleteMultipartUpload, AbortMultipartUpload.
 *
 * Header authentication rather than query, because these carry a body we DO
 * have and can therefore hash. Signing the payload is what stops a modified
 * part list being accepted.
 */
export function signedRequest(args: {
  method: string;
  key: string;
  query?: Record<string, string>;
  body?: string;
  now?: Date;
}): { url: string; headers: Record<string, string>; body: string } {
  const cfg = r2Config();
  const { amzDate, dateStamp } = timestamps(args.now ?? new Date());
  const scope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;
  const path = `/${cfg.bucket}/${uriEncode(args.key, false)}`;
  const body = args.body ?? "";
  const payloadHash = sha256Hex(body);
  const query = canonicalQuery(args.query ?? {});

  const canonical = [
    args.method,
    path,
    query,
    `host:${cfg.host}`,
    `x-amz-content-sha256:${payloadHash}`,
    `x-amz-date:${amzDate}`,
    "",
    "host;x-amz-content-sha256;x-amz-date",
    payloadHash,
  ].join("\n");

  const toSign = ["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonical)].join("\n");
  const signature = createHmac("sha256", signingKey(cfg.secretAccessKey, dateStamp))
    .update(toSign)
    .digest("hex");

  return {
    url: `https://${cfg.host}${path}${query ? `?${query}` : ""}`,
    headers: {
      "x-amz-date": amzDate,
      "x-amz-content-sha256": payloadHash,
      Authorization:
        `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${scope}, ` +
        `SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=${signature}`,
      ...(body ? { "Content-Type": "application/xml" } : {}),
    },
    body,
  };
}

/** A sha256 as this codebase writes it: 64 lowercase hex characters. */
const SHA256_HEX = /^[0-9a-f]{64}$/;

/**
 * The object key for a piece of content.
 *
 * CONTENT-ADDRESSED, and org-scoped to match `documents_sha_unique (org_id,
 * sha256)`. Two consequences, both wanted:
 *
 *   - The same bytes uploaded twice resolve to the same key, so a duplicate
 *     costs one HEAD rather than one upload. That is the 56 → 51 collapse
 *     measured on the real corpus.
 *   - The same bytes held by two different orgs are two different objects.
 *     Deduplicating ACROSS tenants would mean one client's delete could remove
 *     another client's only copy, and would leak the fact that another tenant
 *     holds the identical file.
 *
 * Neither argument is derived from the caller. `orgId` comes from
 * `karant_whoami()` server-side and `sha256` is shape-checked here, so this
 * cannot be steered into another tenant's prefix.
 */
export function objectKey(orgId: string, sha256: string): string {
  if (!SHA256_HEX.test(sha256)) {
    throw new Error(`Refusing to build an object key from a malformed sha256: ${sha256.slice(0, 16)}…`);
  }
  if (!/^[0-9a-f-]{36}$/.test(orgId)) {
    throw new Error("Refusing to build an object key from a malformed org id.");
  }
  return `${orgId}/${sha256}`;
}
