#!/usr/bin/env node
/*
  mind — the MIND store on R2: what the agent-system knows about ITSELF.

  ------------------------------------------------------------------------
  THE DISTINCTION THIS EXISTS TO DRAW
  ------------------------------------------------------------------------
  Anak, 2026-09-21: "there should be TWO R2 filesystems: one exactly for the
  MIND, another for ARTIFACTS."

    mind      — rulings, mistakes, verdicts, audits, recon records, lessons.
                Ours. Permanent, append-only, cross-session.
    artifacts — documents, OCR output, generated deliverables, run outputs.
                A client's or a project's. Deletable with the project.

  Before this file the mind lived in three places that do not survive a
  session: Postgres rows, git files in ONE checkout, and an agent's context.
  That is why the same failures recur across sessions.

  ------------------------------------------------------------------------
  ONE BUCKET, NOT TWO — AND THAT IS A MEASUREMENT, NOT A PREFERENCE
  ------------------------------------------------------------------------
  Probed 2026-09-21 with the ai-pilot/dev credentials (`node scripts/mind.mjs
  probe` reproduces it):

    GET  /                      403 AccessDenied   (ListBuckets)
    PUT  /karant-mind           403 AccessDenied   (CreateBucket)
    HEAD /karant-mind           403
    GET  /karant-documents?list-type=2   200       (lists)

  Cloudflare's own docs say CreateBucket needs Admin permission, which is
  account-wide and cannot be bucket-scoped
  (https://developers.cloudflare.com/r2/api/tokens/). These keys are scoped to
  karant-documents, so this process CANNOT create a second bucket.

  Therefore the split is LOGICAL, NOT PHYSICAL: the mind lives under the
  `mind/` prefix of karant-documents, artifacts live under the `<org-uuid>/`
  prefixes `src/lib/r2/sign.ts` `objectKey()` writes. Two filesystems do NOT
  exist today and this file must not be read as saying they do. Making them
  physical needs an Admin-scoped R2 token, which nobody here holds.

  The prefixes cannot collide: `objectKey()` refuses any org id that is not
  36 characters of `[0-9a-f-]`, so no artifact key can begin with `mind/`.

  ------------------------------------------------------------------------
  WHY THE SIGNER IS COPIED RATHER THAN IMPORTED
  ------------------------------------------------------------------------
  `src/lib/r2/sign.ts` is the authority on SigV4 for this bucket, and it is
  the shape reproduced below verbatim in behaviour. It cannot be imported
  here: it is TypeScript and it opens with `import "server-only"`, which
  exists precisely to stop it being pulled into another runtime. Everything
  learned there applies unchanged — region is "auto", an empty query value
  still needs its `=`, and `!'()*` must be percent-encoded.

  If the two ever disagree, sign.ts wins; `npm run mind-live-checks` is what
  would notice, because it signs a real request and R2 answers.

    node scripts/mind.mjs probe            # what these credentials can do
    node scripts/mind.mjs ls [prefix]      # list under mind/<prefix>
    node scripts/mind.mjs put <path> [--as <key>]
    node scripts/mind.mjs get <key> [--out <path>]
    node scripts/mind.mjs sync             # the local-only mind files, lifted

  Run it under the environment that holds the R2 variables:
    doppler run -p ai-pilot -c dev -- node scripts/mind.mjs probe
*/
import { createHash, createHmac } from "node:crypto";
import { readFileSync, writeFileSync, existsSync, statSync } from "node:fs";
import { basename, resolve } from "node:path";

export const MIND_PREFIX = "mind/";

/*
  THE FILES THIS LIFTS. Local-only today, which is the reason this was asked
  for. A file that is absent is REPORTED ABSENT and skipped — never waited on,
  never partially uploaded. A miner agent may be writing one of these right
  now; half a corpus uploaded as though whole is worse than a gap.
*/
export const SYNC_SET = [
  "docs/record/session-regression-audit-2026-0921.md",
  "docs/record/desk-verification-2026-0921.md",
  "docs/record/gaps.jsonl",
  "docs/record/mistake-corpus-2026-0921.jsonl",
];

const REGION = "auto";
const SERVICE = "s3";
const sha256Hex = (d) => createHash("sha256").update(d).digest("hex");
const md5Hex = (d) => createHash("md5").update(d).digest("hex");
const hmac = (k, d) => createHmac("sha256", k).update(d).digest();
const signingKey = (secret, ds) =>
  hmac(hmac(hmac(hmac(`AWS4${secret}`, ds), REGION), SERVICE), "aws4_request");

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

/** Reads the R2 environment, naming what is missing rather than signing with `undefined`. */
export function mindConfig() {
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
    const err = new Error(
      `R2 is not configured: ${missing.join(", ")} unset. ` +
        "Run under `doppler run -p ai-pilot -c dev --`.",
    );
    err.code = "NO_R2_ENV";
    throw err;
  }
  return { accountId, accessKeyId, secretAccessKey, bucket, host: `${accountId}.r2.cloudflarestorage.com` };
}

/**
 * One signed request against R2, header-authenticated.
 *
 * `path` is the FULL path including the bucket, so `probe` can address a
 * bucket this credential does not hold and see what R2 says.
 */
export async function signedFetch({ method, path, query = {}, body = "", cfg = mindConfig(), extraHeaders = {} }) {
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const scope = `${dateStamp}/${REGION}/${SERVICE}/aws4_request`;
  const payload = Buffer.isBuffer(body) ? body : Buffer.from(body ?? "");
  const payloadHash = sha256Hex(payload);
  const q = canonicalQuery(query);
  const canonical = [
    method,
    path,
    q,
    `host:${cfg.host}`,
    `x-amz-content-sha256:${payloadHash}`,
    `x-amz-date:${amzDate}`,
    "",
    "host;x-amz-content-sha256;x-amz-date",
    payloadHash,
  ].join("\n");
  const signature = createHmac("sha256", signingKey(cfg.secretAccessKey, dateStamp))
    .update(["AWS4-HMAC-SHA256", amzDate, scope, sha256Hex(canonical)].join("\n"))
    .digest("hex");
  const res = await fetch(`https://${cfg.host}${path}${q ? `?${q}` : ""}`, {
    method,
    headers: {
      "x-amz-date": amzDate,
      "x-amz-content-sha256": payloadHash,
      Authorization:
        `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${scope}, ` +
        `SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=${signature}`,
      ...extraHeaders,
    },
    body: method === "GET" || method === "HEAD" ? undefined : payload,
  });
  return res;
}

const key = (k) => (k.startsWith(MIND_PREFIX) ? k : MIND_PREFIX + k.replace(/^\/+/, ""));
const objPath = (cfg, k) => `/${cfg.bucket}/${uriEncode(key(k), false)}`;

/** PUT one object. Returns { key, etag, bytes }. Throws on a non-2xx, quoting R2. */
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
  return { etag: (res.headers.get("etag") ?? "").replace(/"/g, ""), size: Number(res.headers.get("content-length") ?? 0) };
}

/** DELETE one object. Used by the live check to clean up its own canary. */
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
    const res = await signedFetch({ method: "GET", path: `/${cfg.bucket}`, query, cfg });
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

/**
 * What these credentials can actually do. Prints the four facts the header
 * above stands on, so the claim is re-measurable rather than remembered.
 */
async function probe(cfg) {
  const rows = [];
  const say = async (label, method, path, query) => {
    try {
      const res = await signedFetch({ method, path, query, cfg });
      rows.push([label, `${res.status}`]);
      return res.status;
    } catch (e) {
      rows.push([label, `ERROR ${e.message.slice(0, 80)}`]);
      return 0;
    }
  };
  await say("ListBuckets   GET  /", "GET", "/");
  await say("CreateBucket  PUT  /karant-mind", "PUT", "/karant-mind");
  await say("HeadBucket    HEAD /karant-mind", "HEAD", "/karant-mind");
  const docs = await say(`ListObjects   GET  /${cfg.bucket}`, "GET", `/${cfg.bucket}`, { "list-type": "2", "max-keys": "1" });
  for (const [l, s] of rows) console.log(`  ${l.padEnd(34)} ${s}`);
  const canCreate = rows[1][1] === "200";
  console.log("");
  console.log(
    canCreate
      ? "These credentials CAN create a bucket. The split could be physical."
      : "These credentials CANNOT create a bucket (CreateBucket needs account-wide Admin).\n" +
          `The split is LOGICAL: mind/ is a prefix on ${cfg.bucket}. There is ONE bucket, not two.`,
  );
  if (docs !== 200) console.log(`WARNING: ${cfg.bucket} does not list either — the mind store is unreachable.`);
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
    console.log(`${items.length} object(s) under ${key(positional[0] ?? "")}`);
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
      "  run under: doppler run -p ai-pilot -c dev -- node scripts/mind.mjs <cmd>",
  );
  process.exit(2);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
