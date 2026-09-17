/**
 * Upload a file from the terminal, through the SAME path the browser uses.
 *
 *   npm run upload -- --file=test-corpus/TOR_x.md --project-id=<uuid> --wait
 *
 * ---------------------------------------------------------------------------
 * WHY THIS DRIVES THE HTTP ROUTES AND NOT THE DATABASE
 * ---------------------------------------------------------------------------
 *
 * Everything the upload path promises lives BEHIND /api/uploads/init and
 * /api/uploads/complete: the dedupe check before anything is paid for, the
 * project check under RLS, the org prefix on the R2 key, classification, and
 * the synchronous first drain. A script that wrote to R2 and Postgres directly
 * would exercise none of it — it would test a pipeline production does not
 * have. So this file is a browser impersonator: same three calls, same order,
 * same bytes-to-R2-not-through-the-server shape. It needs `npm run dev`
 * running, and that is a feature: what it tests is the app.
 *
 * ---------------------------------------------------------------------------
 * AUTH: A SESSION SERIALISED INTO @supabase/ssr'S COOKIE FORMAT
 * ---------------------------------------------------------------------------
 *
 * The route handlers authenticate with `cookies()` — there is no Bearer path,
 * deliberately (see src/lib/supabase/server.ts). So this script signs in with
 * email + password, then writes the session into the cookie @supabase/ssr
 * reads: `sb-<ref>-auth-token` = "base64-" + base64url(JSON(session)),
 * chunked into `.0`, `.1`, … when longer than one cookie's worth.
 *
 * THAT FORMAT IS @supabase/ssr'S INTERNAL CONVENTION, NOT A PUBLIC API. If an
 * upgrade of @supabase/ssr changes it, this script fails closed — every call
 * returns 401 and nothing uploads. If that happens, look at chunkers.ts in
 * @supabase/ssr and update `sessionCookies()` below to match.
 *
 * Credentials come from KARANT_TEST_EMAIL / KARANT_TEST_PASSWORD in the env
 * (--env-file=.env.local), or --email= / --password= arguments. This is a
 * signed-in USER: everything the script can do, that user could do in the
 * browser — RLS applies in full, which is the point.
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { createClient } from "@supabase/supabase-js";

// ----------------------------------------------------------------- arguments

const arg = (name: string) =>
  process.argv.find((a) => a.startsWith(`--${name}=`))?.split("=").slice(1).join("=") ?? "";

const FILE = arg("file");
const PROJECT_ID = arg("project-id");
const BASE = arg("base") || "http://localhost:3000";
const WAIT = process.argv.includes("--wait");
const EMAIL = arg("email") || process.env.KARANT_TEST_EMAIL || "";
const PASSWORD = arg("password") || process.env.KARANT_TEST_PASSWORD || "";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  "";

function die(message: string): never {
  console.error(`✖ ${message}`);
  process.exit(1);
}

if (!FILE || !PROJECT_ID) {
  die(
    "usage: npm run upload -- --file=<path> --project-id=<uuid> [--wait] [--base=http://localhost:3000]\n" +
      "  auth: KARANT_TEST_EMAIL / KARANT_TEST_PASSWORD in env, or --email= / --password=",
  );
}
if (!SUPABASE_URL || !SUPABASE_KEY) die("NEXT_PUBLIC_SUPABASE_URL / key missing — run with --env-file=.env.local");
if (!EMAIL || !PASSWORD) die("no credentials — set KARANT_TEST_EMAIL / KARANT_TEST_PASSWORD or pass --email/--password");

// ------------------------------------------------------------------- session

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });

const { data: signIn, error: signInError } = await supabase.auth.signInWithPassword({
  email: EMAIL,
  password: PASSWORD,
});
if (signInError || !signIn.session) die(`sign-in failed: ${signInError?.message ?? "no session"}`);
const session = signIn.session;

/**
 * `sb-<ref>-auth-token`, chunked the way @supabase/ssr chunks it. 3180 is that
 * library's MAX_CHUNK_SIZE; matching it exactly matters only near the
 * boundary, but matching it exactly is free.
 */
function sessionCookies(): string {
  const ref = new URL(SUPABASE_URL).hostname.split(".")[0];
  const name = `sb-${ref}-auth-token`;
  const value = "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url");
  const MAX = 3180;
  if (value.length <= MAX) return `${name}=${value}`;
  const parts: string[] = [];
  for (let i = 0; i * MAX < value.length; i++) {
    parts.push(`${name}.${i}=${value.slice(i * MAX, (i + 1) * MAX)}`);
  }
  return parts.join("; ");
}

const COOKIE = sessionCookies();

async function api(path: string, body: unknown): Promise<any> {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie: COOKIE },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    die(`${path} → ${res.status}: ${json.error ?? JSON.stringify(json)}`);
  }
  return json;
}

// ------------------------------------------------------------------- the file

const bytes = readFileSync(FILE);
const sha256 = createHash("sha256").update(bytes).digest("hex");
// NFC before anything hashes or names it — the same normalisation ingest
// applies. A filename in NFD (macOS) would otherwise dedupe against nothing.
const filename = basename(FILE).normalize("NFC");
const MIME: Record<string, string> = {
  md: "text/markdown",
  html: "text/html",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  zip: "application/zip",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  txt: "text/plain",
};
const ext = filename.split(".").pop()?.toLowerCase() ?? "";
const mime = MIME[ext] ?? "application/octet-stream";

console.log(`file      ${filename}`);
console.log(`sha256    ${sha256}`);
console.log(`size      ${bytes.length.toLocaleString("en-GB")} bytes`);
console.log(`project   ${PROJECT_ID}`);

// ---------------------------------------------------------------------- init

const init = await api("/api/uploads/init", {
  projectId: PROJECT_ID,
  sha256,
  sizeBytes: bytes.length,
  filename,
});

let uploadId = "";
const parts: { partNumber: number; etag: string }[] = [];

if (init.deduped) {
  console.log(`init      deduped — these bytes are already held; no upload needed`);
} else if (init.mode === "single") {
  console.log(`init      single PUT`);
  const put = await fetch(init.url, { method: "PUT", headers: { "content-type": mime }, body: bytes });
  if (!put.ok) die(`R2 PUT → ${put.status}: ${await put.text().catch(() => "")}`);
  console.log(`upload    done (${put.status})`);
} else if (init.mode === "multipart") {
  uploadId = init.uploadId;
  console.log(`init      multipart, ${init.urls.length} parts`);
  for (let i = 0; i < init.urls.length; i++) {
    const slice = bytes.subarray(i * init.partSizeBytes, (i + 1) * init.partSizeBytes);
    const put = await fetch(init.urls[i], { method: "PUT", body: slice });
    if (!put.ok) die(`part ${i + 1} PUT → ${put.status}`);
    const etag = put.headers.get("etag") ?? "";
    if (!etag) die(`part ${i + 1}: R2 returned no ETag — cannot complete the multipart upload`);
    parts.push({ partNumber: i + 1, etag });
    console.log(`upload    part ${i + 1}/${init.urls.length} (${slice.length.toLocaleString("en-GB")} bytes)`);
  }
} else {
  die(`init returned an unrecognised shape: ${JSON.stringify(init).slice(0, 200)}`);
}

// ------------------------------------------------------------------ complete

const complete = await api("/api/uploads/complete", {
  projectId: PROJECT_ID,
  sha256,
  filename,
  sizeBytes: bytes.length,
  mime,
  ...(uploadId ? { uploadId, parts } : {}),
});

const documentId: string = complete.documentId;
console.log(`complete  document ${documentId} · status ${complete.status}`);

// -------------------------------------------------------------------- --wait
/*
  The first drain fires synchronously from complete, but embedding can take
  another pass or two. Poll the document row AS THE SIGNED-IN USER — RLS
  applies — and nudge the drain while anything is still pending. Reading the
  row through PostgREST rather than the route keeps this honest: it sees
  exactly what the project page would show.
*/
if (WAIT && documentId) {
  const started = Date.now();
  const TIMEOUT_MS = 180_000;
  process.stdout.write("wait      ");
  for (;;) {
    const { data: doc, error } = await supabase
      .from("documents")
      .select("status, doc_type, page_count")
      .eq("id", documentId)
      .maybeSingle();
    if (error) die(`\npolling failed: ${error.message}`);
    const status = doc?.status ?? "?";
    if (status === "embedded") {
      console.log(`\nstatus    embedded · doc_type ${doc?.doc_type ?? "?"}`);
      break;
    }
    if (status === "failed") die(`\ningest FAILED — check the document on the project page`);
    if (Date.now() - started > TIMEOUT_MS) die(`\ntimed out after ${TIMEOUT_MS / 1000}s at status "${status}"`);
    await fetch(`${BASE}/api/ingest/drain`, {
      method: "POST",
      headers: { "content-type": "application/json", cookie: COOKIE },
      body: JSON.stringify({}),
    }).catch(() => {});
    process.stdout.write(".");
    await new Promise((r) => setTimeout(r, 4000));
  }
}

console.log("done");
