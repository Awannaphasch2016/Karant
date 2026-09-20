#!/usr/bin/env node
/*
  mind-live-checks — every check here reaches R2 over the network.

  There is no regex over scripts/mind.mjs in this file, on purpose. A check
  that reads the source can only confirm what the author wrote; it cannot see
  whether a byte ever landed in a bucket. The whole value of this suite is
  that R2 answers it.

  It REFUSES (exit 3, no SUMMARY line) when the credentials are absent,
  because a suite that cannot reach its subject and reports clean is the
  exact failure the desk suite produced on 2026-09-21.

    doppler run -p ai-pilot -c dev -- node scripts/mind-live-checks.mjs
*/
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { summary } from "./lib/summary.mjs";
import { mindConfig, mindPut, mindGet, mindHead, mindDelete, mindList, signedFetch, SYNC_SET, MIND_PREFIX } from "./mind.mjs";

const R = [];
const ok = (name, cond, detail = "") => R.push({ name, pass: !!cond, detail });
const md5 = (b) => createHash("md5").update(b).digest("hex");

let cfg;
try {
  cfg = mindConfig();
} catch (e) {
  console.error(`REFUSED: ${e.message}\nThis is NOT a pass. No summary line is printed.`);
  process.exit(3);
}

/* 1 · the bucket answers a signed LIST. If this fails nothing below means anything. */
let listed = null;
try {
  listed = await mindList("", cfg);
  ok("R2 answers a signed LIST under mind/", true, `${listed.length} object(s)`);
} catch (e) {
  ok("R2 answers a signed LIST under mind/", false, e.message);
  console.error(`REFUSED: the mind store is unreachable — ${e.message}\nThis is NOT a pass.`);
  process.exit(3);
}

/* 2 · every synced file is THERE, and its remote bytes match the local bytes.
   A single-PUT ETag is the MD5 of the body, so this compares content, not a
   filename appearing in a listing. */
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
   write that R2 accepted and stored as something else. */
{
  const k = `_live-check/${Date.now()}-${process.pid}.txt`;
  const body = Buffer.from(`mind-live-check ${new Date().toISOString()}\n`);
  let put = null;
  try {
    put = await mindPut(k, body, cfg);
  } catch (e) {
    ok("a canary object PUTs", false, e.message);
  }
  ok("a canary object PUTs", !!put, put ? put.key : "");
  const back = put ? await mindGet(k, cfg) : null;
  ok("the canary reads back byte-identical", !!back && back.equals(body), back ? `${back.length} bytes` : "GET returned nothing");
  if (put) await mindDelete(k, cfg);
  const gone = put ? await mindGet(k, cfg) : null;
  ok("the canary is gone after DELETE", put ? gone === null : false, gone ? "STILL PRESENT" : "404");
}

/* 4 · the one-bucket finding, re-measured rather than remembered.
   scripts/mind.mjs's header claims these credentials cannot create a bucket,
   which is WHY the mind/artifact split is logical and not physical. If that
   ever stops being true this check goes red and the header must be rewritten
   — a claim nobody re-measures is the drift this repo keeps paying for. */
{
  const res = await signedFetch({ method: "PUT", path: "/karant-mind", cfg });
  ok(
    "CreateBucket is still DENIED — the split is logical, not physical",
    res.status === 403,
    `PUT /karant-mind → ${res.status}${res.status === 200 ? " — these keys CAN now create a bucket; mind.mjs's header is out of date" : ""}`,
  );
}

/* 5 · mind/ and the artifact prefixes share ONE bucket, observed rather than
   asserted. If the bucket held nothing but mind/ keys, the sentence "one
   bucket, two logical filesystems" would be untested wording. */
{
  const res = await signedFetch({ method: "GET", path: `/${cfg.bucket}`, query: { "list-type": "2", "max-keys": "1000" }, cfg });
  const xml = await res.text();
  const keys = [...xml.matchAll(/<Key>([\s\S]*?)<\/Key>/g)].map((m) => m[1]);
  const artifacts = keys.filter((k) => !k.startsWith(MIND_PREFIX));
  const mind = keys.filter((k) => k.startsWith(MIND_PREFIX));
  ok("the same bucket holds artifact keys outside mind/", artifacts.length > 0, `${artifacts.length} artifact key(s)`);
  ok("and mind/ keys inside it", mind.length > 0, `${mind.length} mind key(s)`);
  ok(
    "no artifact key can be mistaken for a mind key",
    artifacts.every((k) => !k.startsWith("mind")),
    artifacts.filter((k) => k.startsWith("mind")).join(", ") || "none collide",
  );
}

for (const r of R) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? `  — ${r.detail}` : ""}`);
summary({ name: "mind-live-checks", passed: R.filter((r) => r.pass).length, failed: R.filter((r) => !r.pass).length });
