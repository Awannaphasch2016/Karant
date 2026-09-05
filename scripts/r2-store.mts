import { createHash, createHmac } from "node:crypto";
import type { ArtifactStore } from "../src/lib/ingest/artifacts.ts";

/**
 * R2-backed storage for raw vendor responses.
 *
 * Lives in `scripts/` and not in `src/` on purpose. `src/` reaches Postgres only
 * through PostgREST as the signed-in user and carries no storage credentials;
 * the runners take an `ArtifactStore` interface precisely so the credentials
 * stay on this side of the line. Same argument as the service-role key.
 */

const ALGO = "AWS4-HMAC-SHA256";
const SIGNED = "host;x-amz-content-sha256;x-amz-date";

/**
 * Returns null when R2 is not configured, rather than a store that throws on
 * first use.
 *
 * The caller then runs WITHOUT a cache and says so out loud. A silent no-op
 * store would be worse than none: every page would be re-bought while the run
 * reported cache misses that looked like ordinary first-time work.
 */
export function makeR2Store(): ArtifactStore | null {
  const acct = process.env.R2_ACCOUNT_ID;
  const ak = process.env.R2_ACCESS_KEY_ID;
  const secret = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET_DOCUMENTS;
  if (!acct || !ak || !secret || !bucket) return null;

  const host = `${acct}.r2.cloudflarestorage.com`;

  /*
    `bodyHash` is a parameter rather than a constant because it appears TWICE in
    a v4 signature — as the `x-amz-content-sha256` header and as the final line
    of the canonical request — and the two must agree or R2 answers 403 with no
    hint as to which half was wrong. GET signs UNSIGNED-PAYLOAD, as the existing
    document reader does; PUT signs the real body.
  */
  function sign(method: string, key: string, bodyHash: string) {
    const d = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
    const ds = d.slice(0, 8);
    const path = `/${bucket}/${key}`;
    const canon = [method, path, "", `host:${host}`, `x-amz-content-sha256:${bodyHash}`,
      `x-amz-date:${d}`, "", SIGNED, bodyHash].join("\n");
    const scope = `${ds}/auto/s3/aws4_request`;
    const ts = [ALGO, d, scope, createHash("sha256").update(canon).digest("hex")].join("\n");
    const h = (k: string | Buffer, x: string) => createHmac("sha256", k).update(x).digest();
    const sk = h(h(h(h(`AWS4${secret}`, ds), "auto"), "s3"), "aws4_request");
    return {
      url: `https://${host}${path}`,
      headers: {
        "x-amz-date": d,
        "x-amz-content-sha256": bodyHash,
        Authorization: `${ALGO} Credential=${ak}/${scope}, SignedHeaders=${SIGNED}, Signature=${createHmac("sha256", sk).update(ts).digest("hex")}`,
      },
    };
  }

  return {
    async get(key: string): Promise<string | null> {
      const { url, headers } = sign("GET", key, "UNSIGNED-PAYLOAD");
      const r = await fetch(url, { headers });
      /*
        404 IS A MISS, NOT AN ERROR. It is the ordinary answer for anything not
        bought yet, and treating it as a failure would fill the run's error list
        with the normal case on a cold cache.
      */
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`R2 GET ${r.status} for ${key}`);
      return await r.text();
    },

    async put(key: string, body: string): Promise<void> {
      const bodyHash = createHash("sha256").update(body).digest("hex");
      const { url, headers } = sign("PUT", key, bodyHash);
      const r = await fetch(url, {
        method: "PUT",
        headers: { ...headers, "content-type": "application/json" },
        body,
      });
      if (!r.ok) throw new Error(`R2 PUT ${r.status} for ${key}`);
    },
  };
}
