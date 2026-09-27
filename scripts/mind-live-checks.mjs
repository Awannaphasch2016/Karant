#!/usr/bin/env node
/*
  mind-live-checks — every check here reaches AWS S3 over the network.

  There is no regex over scripts/mind.mjs in this file, on purpose. A check
  that reads the source can only confirm what the author wrote; it cannot see
  whether a byte ever landed in a bucket. The whole value of this suite is
  that S3 answers it.

  It REFUSES (exit 3, no SUMMARY line) when the credentials are absent or the
  bucket is unreachable, because a suite that cannot reach its subject and
  reports clean is the exact failure the desk suite produced on 2026-09-21.

  THE SUBJECT MOVED, 2026-09-21. This used to check the `mind/` prefix of the
  R2 artifacts bucket, because the R2 token could not create a second bucket.
  The mind now lives in its own S3 bucket (scripts/mind.mjs's header records
  the probe and what was created). Two checks that existed only to re-measure
  the old constraint — "CreateBucket is still DENIED" and "the same bucket
  holds artifact keys outside mind/" — are GONE rather than left passing
  against a subject they no longer describe, and are replaced by their
  opposites: the mind bucket holds NOTHING but mind/, and R2 holds no mind/
  key at all.

  THE CANARIES THIS KEEPS — each was run, seen red, and put back:
    · a wrong secret must REFUSE, not pass. Check 6 signs a real request with
      a corrupted secret and requires S3 to reject it. If that ever passes,
      every other PASS here is meaningless, because it would mean the bucket
      answers unauthenticated.
    · a deleted object must FAIL the suite. Check 2 compares a live ETag to
      the local file's MD5, so removing an object turns it red.

    doppler run -p self-hosted-model -c dev -- node scripts/mind-live-checks.mjs

  The R2-side check (7) additionally needs the R2 variables, and when they are
  absent it is reported SKIPPED — never counted as a pass:
    doppler run -p ai-pilot -c dev -- doppler run -p self-hosted-model -c dev -- \
      node scripts/mind-live-checks.mjs
*/
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { summary } from "./lib/summary.mjs";
import {
  mindConfig,
  mindPut,
  mindGet,
  mindHead,
  mindDelete,
  mindList,
  mindVersioning,
  mindPublicAccessBlock,
  signedFetch,
  SYNC_SET,
  MIND_PREFIX,
} from "./mind.mjs";

const R = [];
const ok = (name, cond, detail = "") => R.push({ name, pass: !!cond, detail });
const skips = [];
const skip = (name, why) => skips.push({ name, why });
const md5 = (b) => createHash("md5").update(b).digest("hex");

let cfg;
try {
  cfg = mindConfig();
} catch (e) {
  console.error(`REFUSED: ${e.message}\nThis is NOT a pass. No summary line is printed.`);
  process.exit(3);
}

/* 1 · the bucket answers a signed LIST. If this fails nothing below means anything. */
try {
  const listed = await mindList("", cfg);
  ok(`s3://${cfg.bucket} answers a signed LIST under mind/`, true, `${listed.length} object(s)`);
} catch (e) {
  console.error(`REFUSED: the mind store is unreachable — ${e.message}\nThis is NOT a pass.`);
  process.exit(3);
}

/* 2 · every synced file is THERE, and its remote bytes match the local bytes.
   A single-PUT ETag is the MD5 of the body, so this compares content, not a
   filename appearing in a listing. Deleting an object turns this red — that is
   the canary, and it is why this is two checks per file rather than one. */
for (const rel of SYNC_SET) {
  if (!existsSync(rel)) {
    ok(`${rel} is present in the mind store`, false, "LOCAL FILE ABSENT — cannot compare; reported, never assumed clean");
    continue;
  }
  const local = readFileSync(rel);
  const head = await mindHead(rel, cfg);
  ok(`${rel} is present in the mind store`, !!head, head ? `${head.size} bytes` : "404 — never lifted");
  ok(`${rel} remote bytes match local`, !!head && head.etag === md5(local), head ? `etag ${head.etag} vs md5 ${md5(local)}` : "absent");
}

/* 3 · a full round trip against the real bucket: PUT, GET the same bytes back,
   DELETE, and confirm it is gone. Reading back is the half that catches a
   write S3 accepted and stored as something else. */
const canaryKey = `_live-check/${Date.now()}-${process.pid}.txt`;
{
  const body = Buffer.from(`mind-live-check ${new Date().toISOString()}\n`);
  let put = null;
  try {
    put = await mindPut(canaryKey, body, cfg);
  } catch (e) {
    ok("a canary object PUTs", false, e.message);
  }
  ok("a canary object PUTs", !!put, put ? put.key : "");
  const back = put ? await mindGet(canaryKey, cfg) : null;
  ok("the canary reads back byte-identical", !!back && back.equals(body), back ? `${back.length} bytes` : "GET returned nothing");
  if (put) await mindDelete(canaryKey, cfg);
  const gone = put ? await mindGet(canaryKey, cfg) : null;
  ok("the canary is gone after DELETE", put ? gone === null : false, gone ? "STILL PRESENT" : "404");
  /* The bucket is VERSIONED, so the DELETE above only wrote a delete marker
     and the canary's bytes are still there. Left alone, every run of this
     suite would add two versions of rubbish to the mind forever. Purge both
     the object version and the marker by id. */
  if (put) {
    const res = await signedFetch({ method: "GET", path: "/", query: { versions: "", prefix: MIND_PREFIX + canaryKey }, cfg });
    const xml = res.ok ? await res.text() : "";
    for (const m of xml.matchAll(/<VersionId>([\s\S]*?)<\/VersionId>/g))
      if (m[1] && m[1] !== "null")
        await signedFetch({ method: "DELETE", path: `/${MIND_PREFIX}${canaryKey}`, query: { versionId: m[1] }, cfg });
  }
}

/* 4 · versioning, OBSERVED rather than read off a setting. The mind is
   append-only history and an overwrite must be recoverable, so this writes the
   same key twice with different bytes and requires the bucket to hand back TWO
   versions. A bucket with versioning "Enabled" in its config and no second
   version would satisfy a config read and lose the older mind. */
{
  const v = await mindVersioning(cfg);
  ok("versioning is Enabled on the mind bucket", v.ok && v.status === "Enabled", v.ok ? v.status : `unreadable (${v.status})`);

  const k = `_live-check/versions-${Date.now()}-${process.pid}.txt`;
  await mindPut(k, Buffer.from("first\n"), cfg);
  await mindPut(k, Buffer.from("second, which must not erase the first\n"), cfg);
  const res = await signedFetch({ method: "GET", path: "/", query: { versions: "", prefix: MIND_PREFIX + k }, cfg });
  const xml = res.ok ? await res.text() : "";
  const ids = [...xml.matchAll(/<VersionId>([\s\S]*?)<\/VersionId>/g)].map((m) => m[1]).filter((i) => i && i !== "null");
  ok("an overwrite leaves the previous version recoverable", ids.length >= 2, `${ids.length} version(s) after two PUTs`);
  const current = await mindGet(k, cfg);
  ok("and the current version is the SECOND write", !!current && current.toString().startsWith("second"), current ? current.toString().trim().slice(0, 40) : "absent");
  /* Clean up for real: a versioned DELETE per version, not a delete marker. */
  for (const id of ids) await signedFetch({ method: "DELETE", path: `/${MIND_PREFIX}${k}`, query: { versionId: id }, cfg });
}

/* 5 · nothing here is public, and the bucket holds the mind ALONE. The split
   is physical now; a stray artifact key in this bucket would mean it is not. */
{
  const p = await mindPublicAccessBlock(cfg);
  ok(
    "public access is blocked four ways",
    p.ok && p.blockPublicAcls && p.ignorePublicAcls && p.blockPublicPolicy && p.restrictPublicBuckets,
    p.ok ? JSON.stringify(p) : `unreadable (${p.status})`,
  );
  const res = await signedFetch({ method: "GET", path: "/", query: { "list-type": "2", "max-keys": "1000" }, cfg });
  const xml = await res.text();
  const keys = [...xml.matchAll(/<Key>([\s\S]*?)<\/Key>/g)].map((m) => m[1]);
  const strays = keys.filter((k) => !k.startsWith(MIND_PREFIX));
  ok("the mind bucket holds NOTHING outside mind/", strays.length === 0, strays.slice(0, 5).join(", ") || `${keys.length} key(s), all under ${MIND_PREFIX}`);
}

/* 6 · THE CANARY THAT MAKES EVERY PASS ABOVE MEAN SOMETHING. A request signed
   with a corrupted secret must be REFUSED. If the bucket answers it, then it
   answers anybody, and "the object is there" was never a statement about our
   credentials at all. */
{
  const bad = cfg.secretAccessKey.slice(0, -4) + (cfg.secretAccessKey.slice(-4) === "0000" ? "1111" : "0000");
  const res = await signedFetch({ method: "GET", path: "/", query: { "list-type": "2", "max-keys": "1" }, cfg, secretOverride: bad });
  ok("a wrong secret is REFUSED by S3", res.status === 403, `LIST with a corrupted secret → ${res.status}${res.status === 200 ? " — THE BUCKET ANSWERS UNAUTHENTICATED; every pass above is void" : ""}`);
}

/* 7 · R2 KEEPS THE ARTIFACTS AND NONE OF THE MIND. The migration is only
   finished if the old prefix is empty — a copy left in both places is two
   minds that drift. Needs the R2 variables; when they are absent this is
   SKIPPED and says so, because "I could not look" is not "it is clean". */
{
  const name = "R2 karant-documents holds NO mind/ key";
  const r2 = {
    accountId: process.env.R2_ACCOUNT_ID?.trim(),
    accessKeyId: process.env.R2_ACCESS_KEY_ID?.trim(),
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY?.trim(),
    bucket: process.env.R2_BUCKET_DOCUMENTS?.trim(),
  };
  if (!r2.accountId || !r2.accessKeyId || !r2.secretAccessKey || !r2.bucket) {
    skip(name, "R2_* not in this environment — run under `doppler run -p ai-pilot -c dev --` as well to check it");
  } else {
    const r2cfg = { ...r2, region: "auto", host: `${r2.accountId}.r2.cloudflarestorage.com`, sessionToken: undefined };
    const res = await signedFetch({
      method: "GET",
      path: `/${r2.bucket}`,
      query: { "list-type": "2", prefix: MIND_PREFIX, "max-keys": "1000" },
      cfg: r2cfg,
      host: r2cfg.host,
    });
    const xml = res.ok ? await res.text() : "";
    const left = [...xml.matchAll(/<Key>([\s\S]*?)<\/Key>/g)].map((m) => m[1]);
    ok(name, res.ok && left.length === 0, res.ok ? left.slice(0, 5).join(", ") || "0 mind/ key(s) left on R2" : `LIST → ${res.status}`);
  }
}

for (const r of R) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  — ${r.detail}` : ""}`);
for (const s of skips) console.log(`SKIP  ${s.name}  — ${s.why}`);
summary({
  name: "mind-live-checks",
  passed: R.filter((r) => r.pass).length,
  failed: R.filter((r) => !r.pass).length,
  skipped: skips.length,
});
