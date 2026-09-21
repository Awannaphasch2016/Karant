#!/usr/bin/env node
/*
  mind — the MIND store on AWS S3: what the agent-system knows about ITSELF.

  ------------------------------------------------------------------------
  THE DISTINCTION THIS EXISTS TO DRAW
  ------------------------------------------------------------------------
  Anak, 2026-09-21: "there should be TWO filesystems: one exactly for the
  MIND, another for ARTIFACTS."

    mind      — rulings, mistakes, verdicts, audits, recon records, lessons.
                Ours. Permanent, append-only, cross-session.  → S3 karant-mind
    artifacts — documents, OCR output, generated deliverables, run outputs.
                A client's or a project's. Deletable with the project.
                → R2 karant-documents, unchanged, not touched by this file

  Before this file the mind lived in three places that do not survive a
  session: Postgres rows, git files in ONE checkout, and an agent's context.
  That is why the same failures recur across sessions.

  ------------------------------------------------------------------------
  WHY S3 AND NOT R2 — AND THE PROBE THAT DECIDED IT
  ------------------------------------------------------------------------
  This file used to end `mind/` as a PREFIX of the artifacts bucket, because
  the R2 credentials in Doppler ai-pilot/dev are BUCKET-SCOPED and cannot make
  a second bucket. Re-measurable, and still true:

    R2, ai-pilot/dev keys:
      GET  /                              403 AccessDenied  (ListBuckets)
      PUT  /karant-mind                   403 AccessDenied  (CreateBucket)
      HEAD /karant-mind                   403
      GET  /karant-documents?list-type=2  200               (lists)

  Cloudflare requires account-wide Admin for CreateBucket, which cannot be
  bucket-scoped (https://developers.cloudflare.com/r2/api/tokens/).

  Anak, 2026-09-21 04:45: "if R2 has a problem, just use S3. Create a new S3
  and use it for the mind. Whatever works for R2 already for artifacts, it
  stays there. Simplify this shit."

  So the split is now PHYSICAL. Probed 2026-09-21 with Doppler
  `self-hosted-model/dev` (AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY /
  AWS_REGION), reproduced by `node scripts/mind.mjs probe`:

    sts get-caller-identity   200  arn:aws:iam::755283537543:user/anak
    s3api list-buckets        200  (many buckets — NOT bucket-scoped)
    s3api head-bucket         404  karant-mind did not exist
    s3api create-bucket       200  arn:aws:s3:::karant-mind, ap-southeast-1

  WHAT WAS CREATED, so it can be found and deleted later:
    bucket   karant-mind
    account  755283537543   (IAM user `anak`, NOT karant-bedrock-invoke)
    region   ap-southeast-1 (the same region as karant-stage/karant-prod)
    public access   BlockPublicAcls · IgnorePublicAcls · BlockPublicPolicy ·
                    RestrictPublicBuckets — all true
    versioning      Enabled — the mind is append-only history and an
                    overwrite must be recoverable. NOTE: versioning means a
                    DELETE leaves a delete marker; bytes survive until a
                    lifecycle rule or a versioned delete removes them.
    cost     a few MB of Standard storage — cents a month.

  `karant-bedrock-invoke`, whose key is in the GitHub repo secrets, is
  bedrock-only and is NOT the credential this uses.

  ------------------------------------------------------------------------
  THE SIGNING RULE THIS APPLIES, AND THE TRAP IT AVOIDS
  ------------------------------------------------------------------------
  SigV4 here is the SAME computation `src/lib/r2/sign.ts` and
  `src/lib/ai/bedrock.ts` already do. Two things differ from the R2 version
  of this file and both are one line:

    · region is `ap-southeast-1`, not R2's `auto`
    · the host is the bucket's virtual-hosted endpoint

  THE CANONICAL URI IS ENCODED ONCE. `bedrock.ts` line ~115 records that for
  every service EXCEPT S3 the canonical URI is encoded TWICE — a Bedrock
  profile id's `:` is `%3A` on the wire and `%253A` in the canonical string.
  **S3 is the exception and this file is S3**, so the path is encoded exactly
  once, with `/` left as `/`. That is the rule applied. Signing an S3 request
  the Bedrock way returns 403 "signature we calculated does not match", which
  reads like a bad secret and is not one.

  It is copied rather than imported for the reason it always was: sign.ts is
  TypeScript and opens with `import "server-only"`, which exists precisely to
  stop it being pulled into another runtime. If the two ever disagree, sign.ts
  wins on R2 and `npm run mind-live-checks` is what notices here, because it
  signs a real request and S3 answers.

    node scripts/mind.mjs probe            # what these credentials can do
    node scripts/mind.mjs ls [prefix]      # list under mind/<prefix>
    node scripts/mind.mjs put <path> [--as <key>]
    node scripts/mind.mjs get <key> [--out <path>]
    node scripts/mind.mjs sync             # the local-only mind files, lifted

  Run it under the environment that holds the AWS variables:
    doppler run -p self-hosted-model -c dev -- node scripts/mind.mjs probe
*/
import { createHash, createHmac } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { resolve, join } from "node:path";

export const MIND_PREFIX = "mind/";
export const MIND_BUCKET_DEFAULT = "karant-mind";

/*
  THE FILES THIS LIFTS. Local-only when this was asked for, which is the
  reason it exists. A file that is absent is REPORTED ABSENT and skipped —
  never waited on, never partially uploaded. A miner agent may be writing one
  of these right now; half a corpus uploaded as though whole is worse than a
  gap.
*/
/*
  THE MIND SYNCS A SET IT DERIVES, NOT A LIST SOMEONE MAINTAINS.

  Anak, 2026-09-21, circling a file path I had just reported: "is that local
  again?" It was. And checking properly found why: SYNC_SET was six hardcoded
  paths while docs/record held 131 files, so every new record stayed local
  until someone remembered to add it — and the whole reason the mind exists
  is that remembering does not survive a session.

  A hardcoded list is the same failure one layer down from the thing it was
  built to fix. The set is DERIVED now: everything under docs/record/ that is
  a .md or .jsonl. New records join by existing.

  EXCLUSIONS ARE NAMED, NOT IMPLIED — a file skipped silently is a file
  nobody knows is missing.
*/
const MIND_ROOT = "docs/record";
const MIND_EXCLUDE = [
  /\/recon-queue\//,        // launch inputs, not knowledge — they belong to a run
];

export function syncSet() {
  const out = [];
  const walk = (dir) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const rel = join(dir, e.name);
      if (e.isDirectory()) { walk(rel); continue; }
      if (!/\.(md|jsonl)$/.test(e.name)) continue;
      if (MIND_EXCLUDE.some((re) => re.test(rel))) continue;
      out.push(rel);
    }
  };
  // A SWALLOWED ERROR HERE RETURNS AN EMPTY SET, WHICH READS AS "NOTHING TO
  // SYNC" — absent reported as clean, at the one place it would silently
  // strand every record. It throws instead.
  walk(MIND_ROOT);
  if (!out.length) throw new Error(`syncSet: ${MIND_ROOT} yielded no .md/.jsonl — refusing to report an empty mind as clean`);
  return out.sort();
}
export const SYNC_SET = syncSet();

const SERVICE = "s3";
const sha256Hex = (d) => createHash("sha256").update(d).digest("hex");
const md5Hex = (d) => createHash("md5").update(d).digest("hex");
const hmac = (k, d) => createHmac("sha256", k).update(d).digest();
const signingKey = (secret, ds, region) =>
  hmac(hmac(hmac(hmac(`AWS4${secret}`, ds), region), SERVICE), "aws4_request");

/** SigV4 percent-encoding. encodeURIComponent leaves `!'()*` alone; SigV4 does not. */
const uriEncode = (v, encodeSlash = true) =>
  v
    .split("")
    .map((ch) => {
      if (/[A-Za-z0-9_.~-]/.test(ch)) return ch;
      if (ch === "/") return encodeSlash ? "%2F" : "/";
      return Array.from(Buffer.from(ch, "utf8"))
        .map((b) => `%${b.toString(16).toUpperCase().padStart(2, "0")}`)
        .join("");
    })
    .join("");

/** Sorted, and the `=` is required even when the value is empty. sign.ts measured that. */
const canonicalQuery = (p) =>
  Object.keys(p)
    .sort()
    .map((k) => `${uriEncode(k)}=${uriEncode(p[k])}`)
    .join("&");

/**
 * Read the AWS environment, naming what is missing rather than signing with
 * `undefined`. A single "credentials not set" sends an operator to check all
 * three, which is how bedrock.ts words it too.
 */
export function mindConfig() {
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY?.trim();
  const sessionToken = process.env.AWS_SESSION_TOKEN?.trim() || undefined;
  const region = process.env.AWS_REGION?.trim() || process.env.AWS_DEFAULT_REGION?.trim();
  const bucket = process.env.MIND_S3_BUCKET?.trim() || MIND_BUCKET_DEFAULT;
  const missing = [
    ["AWS_ACCESS_KEY_ID", accessKeyId],
    ["AWS_SECRET_ACCESS_KEY", secretAccessKey],
    ["AWS_REGION", region],
  ]
    .filter(([, v]) => !v)
    .map(([k]) => k);
  if (missing.length) {
    const err = new Error(
      `S3 is not configured: ${missing.join(", ")} unset. ` +
        "Run under `doppler run -p self-hosted-model -c dev --`.",
    );
    err.code = "NO_S3_ENV";
    throw err;
  }
  return {
    accessKeyId,
    secretAccessKey,
    sessionToken,
    region,
    bucket,
    /* Virtual-hosted style. Path-style is on AWS's deprecation list for new
       buckets, so the bucket is in the HOST and the path is the key alone. */
    host: `${bucket}.s3.${region}.amazonaws.com`,
    /* Service-level operations (ListBuckets) have no bucket to host, so they
       address the regional endpoint instead. `probe` is the only caller. */
    serviceHost: `s3.${region}.amazonaws.com`,
  };
}

/**
 * One signed request against S3, header-authenticated.
 *
 * `host` may be overridden so `probe` can address the regional endpoint and
 * a bucket this credential may not hold, and see what S3 says.
 */
export async function signedFetch({
  method,
  path,
  query = {},
  body = "",
  cfg = mindConfig(),
  extraHeaders = {},
  host,
  secretOverride,
}) {
  const h = host ?? cfg.host;
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/${cfg.region}/${SERVICE}/aws4_request`;
  const payload = Buffer.isBuffer(body) ? body : Buffer.from(body ?? "");
  const payloadHash = sha256Hex(payload);
  const q = canonicalQuery(query);

  const signed = {
    host: h,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    ...(cfg.sessionToken ? { "x-amz-security-token": cfg.sessionToken } : {}),
  };
  const names = Object.keys(signed).sort();
  const canonicalHeaders = names.map((n) => `${n}:${signed[n]}\n`).join("");
  const signedHeaders = names.join(";");

  /* S3: the canonical URI is encoded ONCE. See the header — bedrock.ts
     double-encodes because it is not S3, and copying that here is a 403 that
     reads like a bad secret. */
  const canonical = [method, path, q, canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const signature = createHmac(
    "sha256",
    signingKey(secretOverride ?? cfg.secretAccessKey, dateStamp, cfg.region),
  )
    .update(["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonical)].join("\n"))
    .digest("hex");

  return fetch(`https://${h}${path}${q ? `?${q}` : ""}`, {
    method,
    headers: {
      "x-amz-date": amzDate,
      "x-amz-content-sha256": payloadHash,
      ...(cfg.sessionToken ? { "x-amz-security-token": cfg.sessionToken } : {}),
      Authorization:
        `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${scope}, ` +
        `SignedHeaders=${signedHeaders}, Signature=${signature}`,
      ...extraHeaders,
    },
    body: method === "GET" || method === "HEAD" ? undefined : payload,
  });
}

const key = (k) => (k.startsWith(MIND_PREFIX) ? k : MIND_PREFIX + k.replace(/^\/+/, ""));
/* Virtual-hosted style: the bucket is the host, so the path is the key. */
const objPath = (_cfg, k) => `/${uriEncode(key(k), false)}`;

/** PUT one object. Returns { key, etag, bytes }. Throws on a non-2xx, quoting S3. */
export async function mindPut(k, bytes, cfg = mindConfig()) {
  const res = await signedFetch({ method: "PUT", path: objPath(cfg, k), body: bytes, cfg });
  if (!res.ok) throw new Error(`PUT ${key(k)} → ${res.status} ${(await res.text()).slice(0, 300)}`);
  return { key: key(k), etag: (res.headers.get("etag") ?? "").replace(/"/g, ""), bytes: bytes.length };
}

/** GET one object as a Buffer. Returns null on 404. */
export async function mindGet(k, cfg = mindConfig()) {
  const res = await signedFetch({ method: "GET", path: objPath(cfg, k), cfg });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GET ${key(k)} → ${res.status} ${(await res.text()).slice(0, 300)}`);
  return Buffer.from(await res.arrayBuffer());
}

/** HEAD one object. Returns { etag, size } or null on 404. */
export async function mindHead(k, cfg = mindConfig()) {
  const res = await signedFetch({ method: "HEAD", path: objPath(cfg, k), cfg });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HEAD ${key(k)} → ${res.status}`);
  return {
    etag: (res.headers.get("etag") ?? "").replace(/"/g, ""),
    size: Number(res.headers.get("content-length") ?? 0),
  };
}

/**
 * DELETE one object. Used by the live check to clean up its own canary.
 *
 * The bucket is VERSIONED, so this writes a delete marker rather than
 * destroying bytes: the object stops being readable at its key and the
 * previous version survives. That is the point of versioning for a mind, and
 * it is why "deleted" here means "no longer current", not "gone".
 */
export async function mindDelete(k, cfg = mindConfig()) {
  const res = await signedFetch({ method: "DELETE", path: objPath(cfg, k), cfg });
  if (!res.ok && res.status !== 404) throw new Error(`DELETE ${key(k)} → ${res.status}`);
  return true;
}

/**
 * List under the mind prefix. Follows the continuation token — a truncated
 * listing reported as the whole thing is the same class of lie as a suite that
 * cannot reach its subject and reports clean.
 */
export async function mindList(prefix = "", cfg = mindConfig()) {
  const out = [];
  let token;
  do {
    const query = { "list-type": "2", prefix: key(prefix), "max-keys": "1000" };
    if (token) query["continuation-token"] = token;
    const res = await signedFetch({ method: "GET", path: "/", query, cfg });
    if (!res.ok) throw new Error(`LIST ${key(prefix)} → ${res.status} ${(await res.text()).slice(0, 300)}`);
    const xml = await res.text();
    for (const m of xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)) {
      const pick = (tag) => (m[1].match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`)) ?? [, ""])[1];
      out.push({
        key: pick("Key"),
        size: Number(pick("Size")),
        modified: pick("LastModified"),
        etag: pick("ETag").replace(/&quot;|"/g, ""),
      });
    }
    token = (xml.match(/<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/) ?? [, ""])[1] || null;
  } while (token);
  return out;
}

/** Is versioning on? Reported, never assumed — an overwrite must be recoverable. */
export async function mindVersioning(cfg = mindConfig()) {
  const res = await signedFetch({ method: "GET", path: "/", query: { versioning: "" }, cfg });
  if (!res.ok) return { ok: false, status: res.status, status_: null };
  const xml = await res.text();
  return { ok: true, status: (xml.match(/<Status>([\s\S]*?)<\/Status>/) ?? [, ""])[1] || "Suspended" };
}

/** Is public access blocked? Reported, never assumed. */
export async function mindPublicAccessBlock(cfg = mindConfig()) {
  const res = await signedFetch({ method: "GET", path: "/", query: { publicAccessBlock: "" }, cfg });
  if (!res.ok) return { ok: false, status: res.status };
  const xml = await res.text();
  const pick = (t) => (xml.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`)) ?? [, ""])[1] === "true";
  return {
    ok: true,
    blockPublicAcls: pick("BlockPublicAcls"),
    ignorePublicAcls: pick("IgnorePublicAcls"),
    blockPublicPolicy: pick("BlockPublicPolicy"),
    restrictPublicBuckets: pick("RestrictPublicBuckets"),
  };
}

/**
 * What these credentials can actually do. Prints the facts the header above
 * stands on, so the claim is re-measurable rather than remembered.
 */
async function probe(cfg) {
  const rows = [];
  const say = async (label, opts) => {
    try {
      const res = await signedFetch({ cfg, ...opts });
      rows.push([label, `${res.status}`]);
      return res.status;
    } catch (e) {
      rows.push([label, `ERROR ${e.message.slice(0, 80)}`]);
      return 0;
    }
  };
  await say("ListBuckets   GET  /", { method: "GET", path: "/", host: cfg.serviceHost });
  const head = await say(`HeadBucket    HEAD ${cfg.bucket}`, { method: "HEAD", path: "/" });
  const list = await say(`ListObjects   GET  ${cfg.bucket}`, {
    method: "GET",
    path: "/",
    query: { "list-type": "2", "max-keys": "1" },
  });
  for (const [l, s] of rows) console.log(`  ${l.padEnd(40)} ${s}`);
  const v = await mindVersioning(cfg);
  const p = await mindPublicAccessBlock(cfg);
  console.log(`  ${"Versioning".padEnd(40)} ${v.ok ? v.status : `unreadable (${v.status})`}`);
  console.log(
    `  ${"PublicAccessBlock".padEnd(40)} ${
      p.ok ? (p.blockPublicAcls && p.ignorePublicAcls && p.blockPublicPolicy && p.restrictPublicBuckets ? "all four true" : JSON.stringify(p)) : `unreadable (${p.status})`
    }`,
  );
  console.log("");
  console.log(`  account/user  ${cfg.accessKeyId.slice(0, 8)}…  region ${cfg.region}  bucket ${cfg.bucket}`);
  if (head !== 200 || list !== 200)
    console.log(
      `WARNING: ${cfg.bucket} does not answer — the mind store is UNREACHABLE. ` +
        "Nothing below this line should be believed.",
    );
  else console.log(`The split is PHYSICAL: the mind is S3 ${cfg.bucket}; artifacts stay on R2 karant-documents.`);
}

/**
 * Is this file being written RIGHT NOW?
 *
 * A miner agent may be appending to one of these while this runs, and a
 * partial corpus uploaded as though whole is a lie the next session cannot
 * see. Two independent signals, because either alone is weak:
 *
 *   - a .jsonl whose last line does not parse is mid-append, whatever its age
 *   - a file touched within MIND_QUIESCE_SECONDS (default 60) may be appended
 *     to again between this read and the PUT
 *
 * Returns null when the file looks settled, or {tag, why} when it does not.
 * Never waits: a sync that blocks on another agent is a sync nobody runs.
 */
function writeState(abs, bytes) {
  const quiesce = Number(process.env.MIND_QUIESCE_SECONDS ?? 60);
  if (abs.endsWith(".jsonl")) {
    const lines = bytes.toString("utf8").split("\n").filter((l) => l.trim());
    for (const l of lines.slice(-1)) {
      try {
        JSON.parse(l);
      } catch {
        return { tag: "PARTIAL", why: "its last JSONL line does not parse, so it is mid-append." };
      }
    }
  }
  const age = (Date.now() - statSync(abs).mtimeMs) / 1000;
  if (age < quiesce)
    return { tag: "FRESH", why: `it was modified ${age.toFixed(0)}s ago (< ${quiesce}s quiesce), so another writer may still hold it.` };
  return null;
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const flag = (n, d) => {
    const i = rest.indexOf(`--${n}`);
    return i === -1 ? d : rest[i + 1];
  };
  const positional = rest.filter((a, i) => !a.startsWith("--") && !(i > 0 && rest[i - 1].startsWith("--")));

  let cfg;
  try {
    cfg = mindConfig();
  } catch (e) {
    console.error(`REFUSED: ${e.message}`);
    process.exit(3);
  }

  if (cmd === "probe") return probe(cfg);

  if (cmd === "ls") {
    const items = await mindList(positional[0] ?? "", cfg);
    for (const i of items) console.log(`${String(i.size).padStart(9)}  ${i.modified}  ${i.key}`);
    console.log(`${items.length} object(s) under ${key(positional[0] ?? "")} in s3://${cfg.bucket}`);
    return;
  }

  if (cmd === "put") {
    const path = positional[0];
    if (!path) return console.error("usage: mind.mjs put <path> [--as <key>]"), process.exit(2);
    if (!existsSync(path)) return console.error(`ABSENT: ${path} — nothing put.`), process.exit(1);
    const bytes = readFileSync(path);
    const k = flag("as", path.replace(/^\.?\//, ""));
    const r = await mindPut(k, bytes, cfg);
    console.log(`PUT ${r.key}  ${r.bytes} bytes  etag ${r.etag}`);
    return;
  }

  if (cmd === "get") {
    const k = positional[0];
    if (!k) return console.error("usage: mind.mjs get <key> [--out <path>]"), process.exit(2);
    const buf = await mindGet(k, cfg);
    if (!buf) return console.error(`NOT FOUND: ${key(k)}`), process.exit(1);
    const out = flag("out");
    if (out) {
      writeFileSync(out, buf);
      console.log(`GET ${key(k)} → ${out} (${buf.length} bytes)`);
    } else process.stdout.write(buf);
    return;
  }

  if (cmd === "sync") {
    let put = 0, same = 0, absent = 0;
    for (const rel of SYNC_SET) {
      const abs = resolve(process.cwd(), rel);
      if (!existsSync(abs)) {
        console.log(`ABSENT  ${rel} — skipped, not waited on. Nothing was uploaded for it.`);
        absent++;
        continue;
      }
      const bytes = readFileSync(abs);
      const state = writeState(abs, bytes);
      if (state) {
        console.log(`${state.tag.padEnd(7)} ${rel} — ${state.why} Skipped; nothing partial was uploaded.`);
        absent++;
        continue;
      }
      const head = await mindHead(rel, cfg);
      /* A single PUT's ETag is the MD5 of the body, so this compares CONTENT
         rather than mtime — a re-checkout does not cause a re-upload. */
      if (head && head.etag === md5Hex(bytes)) {
        console.log(`SAME    ${rel} (${bytes.length} bytes)`);
        same++;
        continue;
      }
      const r = await mindPut(rel, bytes, cfg);
      console.log(`PUT     ${r.key}  ${r.bytes} bytes  etag ${r.etag}`);
      put++;
    }
    console.log(`\n${put} put · ${same} unchanged · ${absent} absent`);
    return;
  }

  console.error(
    "usage: mind.mjs <probe|ls|put|get|sync>\n" +
      "  run under: doppler run -p self-hosted-model -c dev -- node scripts/mind.mjs <cmd>",
  );
  process.exit(2);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
