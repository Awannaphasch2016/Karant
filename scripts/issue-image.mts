import { createHash, createHmac } from "node:crypto";
import { readFileSync } from "node:fs";
import { basename, extname } from "node:path";

/**
 * Upload one image to the PUBLIC issue-images bucket and print the markdown
 * line to paste into a GitHub issue. #19/#20/#22.
 *
 *   doppler run --project ai-pilot --config dev -- \
 *     node --no-warnings scripts/issue-image.mts <file.png|.jpg> <issue-number>
 *
 * Reads ONLY the issue-images credential set (env scheme ruled by Nordize,
 * 2026-09-05, #22) plus the account-level endpoint. The corpus bucket's
 * credentials never appear in this file — the bucket-scoped token is the
 * boundary between a public bucket and the private client corpus, and
 * env-check refuses a config where the two bucket names collide.
 *
 * The PUT alone proves nothing: the wrong-bucket failure mode also returns
 * 200. Proof is the GET-back through the PUBLIC url and a byte-level sha256
 * match — which also proves the pub-… subdomain maps to this bucket.
 *
 * Lives in `scripts/` and not `src/` for the same reason as r2-store.mts:
 * `src/` carries no storage credentials.
 */

const ALGO = "AWS4-HMAC-SHA256";
const SIGNED = "host;x-amz-content-sha256;x-amz-date";

const CONTENT_TYPES: Record<string, string> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

function die(msg: string): never {
  console.error(`issue-image: ${msg}`);
  process.exit(1);
}

const [file, issueArg] = process.argv.slice(2);
if (!file || !issueArg) die("usage: issue-image.mts <file.png|.jpg> <issue-number>");
const issue = Number(issueArg);
if (!Number.isInteger(issue) || issue <= 0) die(`issue number must be a positive integer, got "${issueArg}"`);

const ext = extname(file).toLowerCase();
const contentType = CONTENT_TYPES[ext];
if (!contentType) die(`refusing extension "${ext || "(none)"}" — only .png, .jpg, .jpeg. Guessing a content-type serves a broken image.`);

const endpoint = process.env.R2_ENDPOINT?.trim();
const bucket = process.env.R2_BUCKET_ISSUE_IMAGES?.trim();
const ak = process.env.R2_ACCESS_KEY_ID_ISSUE_IMAGES?.trim();
const secret = process.env.R2_SECRET_ACCESS_KEY_ISSUE_IMAGES?.trim();
const publicUrl = process.env.R2_PUBLIC_URL_ISSUE_IMAGES?.trim().replace(/\/$/, "");
{
  const missing = Object.entries({
    R2_ENDPOINT: endpoint,
    R2_BUCKET_ISSUE_IMAGES: bucket,
    R2_ACCESS_KEY_ID_ISSUE_IMAGES: ak,
    R2_SECRET_ACCESS_KEY_ISSUE_IMAGES: secret,
    R2_PUBLIC_URL_ISSUE_IMAGES: publicUrl,
  }).filter(([, v]) => !v).map(([k]) => k);
  if (missing.length) die(`missing env: ${missing.join(", ")} — the bucket-scoped token comes from the #22 wizard, never the corpus credentials.`);
}
const host = new URL(endpoint!).host;

const body = readFileSync(file);
const bodyHash = createHash("sha256").update(body).digest("hex");
const name = basename(file);
const key = `issues/${issue}/${name}`;

/*
  `bodyHash` appears TWICE — the x-amz-content-sha256 header and the last line
  of the canonical request — and they must agree or R2 answers 403 with no hint
  as to which half was wrong. PUT signs the real body hash; the verify GET goes
  through the public url and needs no signature at all. (r2-store.mts, same
  lesson.) content-type is sent but deliberately NOT signed: SignedHeaders
  stays host;x-amz-content-sha256;x-amz-date.
*/
function sign(method: string, objectKey: string, hash: string) {
  const d = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const ds = d.slice(0, 8);
  const path = `/${bucket}/${objectKey}`;
  const canon = [method, path, "", `host:${host}`, `x-amz-content-sha256:${hash}`,
    `x-amz-date:${d}`, "", SIGNED, hash].join("\n");
  const scope = `${ds}/auto/s3/aws4_request`;
  const ts = [ALGO, d, scope, createHash("sha256").update(canon).digest("hex")].join("\n");
  const h = (k: string | Buffer, x: string) => createHmac("sha256", k).update(x).digest();
  const sk = h(h(h(h(`AWS4${secret}`, ds), "auto"), "s3"), "aws4_request");
  return {
    url: `https://${host}${path}`,
    headers: {
      "x-amz-date": d,
      "x-amz-content-sha256": hash,
      Authorization: `${ALGO} Credential=${ak}/${scope}, SignedHeaders=${SIGNED}, Signature=${createHmac("sha256", sk).update(ts).digest("hex")}`,
    },
  };
}

const put = sign("PUT", key, bodyHash);
const putRes = await fetch(put.url, {
  method: "PUT",
  headers: { ...put.headers, "content-type": contentType },
  body,
});
if (!putRes.ok) die(`PUT ${putRes.status} for ${key}: ${(await putRes.text()).slice(0, 300)}`);

// Success codes alone prove nothing — read it back through the PUBLIC url and
// compare bytes. This is the only step that proves the public subdomain maps
// to the bucket that was just written.
const getUrl = `${publicUrl}/${key}`;
const getRes = await fetch(getUrl);
if (getRes.status !== 200) die(`verify GET ${getRes.status} for ${getUrl} — the PUT landed but the public url does not serve it. Wrong bucket behind the pub- subdomain, or public access is off.`);
const backHash = createHash("sha256").update(Buffer.from(await getRes.arrayBuffer())).digest("hex");
if (backHash !== bodyHash) die(`sha256 mismatch: local ${bodyHash.slice(0, 12)}… vs served ${backHash.slice(0, 12)}… — the public url serves DIFFERENT bytes than were uploaded.`);

console.error(`uploaded ${body.length} bytes -> ${key} · verified: public GET 200, sha256 match`);
console.log(`![${name.replace(/\.[^.]+$/, "")}](${getUrl})`);
