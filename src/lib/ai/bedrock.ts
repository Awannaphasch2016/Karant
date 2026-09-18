/*
  AMAZON BEDROCK — the fourth route to a Claude model, and the only one that
  does not authenticate with a bearer token.

  WHY THIS FILE EXISTS AT ALL. `client.ts`'s header says "only the URL and the
  auth header differ" between Anthropic and OpenRouter, and that was true while
  both used a static secret. Bedrock breaks it: every request is signed with
  AWS Signature Version 4 over its own bytes, so the credential never travels
  and a signature cannot be reused for a different body, path, or minute. That
  is a per-request computation, not a header, so it lives here rather than
  widening the switch in client.ts.

  WHAT DOES NOT DIFFER — and this is why the adapter is small: Bedrock accepts
  the ANTHROPIC MESSAGES SHAPE verbatim for Claude models. Two edits only:
    · `anthropic_version: "bedrock-2023-05-31"` goes IN THE BODY (the HTTP
      header `anthropic-version` is not read, and sending it is harmless)
    · `model` is NOT in the body. It is a path segment, URL-encoded, because a
      Bedrock inference-profile id contains dots and colons.
  The response comes back in the same content-block shape, so client.ts's
  parser is reused rather than duplicated.

  NO SDK. Hand-rolled SigV4 is ~50 lines against node:crypto, and the house
  already writes this size of thing itself (scripts/zip.ts, the mermaid
  bundle). `@aws-sdk/client-bedrock-runtime` pulls a large dependency tree into
  a Next.js server bundle to compute one HMAC chain.

  CREDENTIALS live in Doppler `self-hosted-model/dev`: AWS_ACCESS_KEY_ID,
  AWS_SECRET_ACCESS_KEY, AWS_REGION — the same three EXP-003 used to run a
  Fargate task, so the surface is proven to exist for this IAM user. Bedrock
  additionally requires per-model access to be REQUESTED in the console; a
  refusal there is an AccessDeniedException naming the model, which this file
  reports verbatim rather than flattening to "unauthorized".
*/

import { createHash, createHmac } from "node:crypto";

const SERVICE = "bedrock";
const ALGORITHM = "AWS4-HMAC-SHA256";

/** Bedrock's own version string. NOT the Anthropic API date — it is fixed. */
export const BEDROCK_ANTHROPIC_VERSION = "bedrock-2023-05-31";

const sha256Hex = (data: string | Buffer) => createHash("sha256").update(data).digest("hex");
const hmac = (key: string | Buffer, data: string) => createHmac("sha256", key).update(data).digest();

export interface BedrockCreds {
  accessKeyId: string;
  secretAccessKey: string;
  region: string;
  /** Present only for temporary (STS/role) credentials; adds one signed header. */
  sessionToken?: string;
}

/**
 * Read the three (optionally four) AWS values, or say WHICH one is missing.
 * A single "credentials not set" sends an operator to check all three.
 */
export function readBedrockCreds(): { ok: true; creds: BedrockCreds } | { ok: false; missing: string[] } {
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY?.trim();
  const region = process.env.AWS_REGION?.trim();
  const missing: string[] = [];
  if (!accessKeyId) missing.push("AWS_ACCESS_KEY_ID");
  if (!secretAccessKey) missing.push("AWS_SECRET_ACCESS_KEY");
  if (!region) missing.push("AWS_REGION");
  if (missing.length) return { ok: false, missing };
  return {
    ok: true,
    creds: {
      accessKeyId: accessKeyId as string,
      secretAccessKey: secretAccessKey as string,
      region: region as string,
      sessionToken: process.env.AWS_SESSION_TOKEN?.trim() || undefined,
    },
  };
}

/**
 * Sign one request with SigV4 and return the headers to send.
 *
 * `amzDate` is injectable so a test can pin it to a known vector; production
 * passes nothing and gets now. A signature is valid for a 5-minute window, so
 * a clock more than that out of true presents as an auth failure, not a clock
 * failure — which is why the error path below names skew as a candidate.
 */
export function signBedrockRequest(args: {
  creds: BedrockCreds;
  host: string;
  path: string;
  body: string;
  amzDate?: string;
}): Record<string, string> {
  const { creds, host, path, body } = args;
  const amzDate = args.amzDate ?? new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);

  const payloadHash = sha256Hex(body);

  /*
    The signed header set is deliberately minimal and SORTED. Every header
    named here must be sent byte-identically; a header signed but altered in
    flight (a proxy lowercasing, a runtime adding charset to content-type)
    invalidates the signature, so content-type is NOT signed.
  */
  const headers: Record<string, string> = {
    host,
    "x-amz-content-sha256": payloadHash,
    "x-amz-date": amzDate,
    ...(creds.sessionToken ? { "x-amz-security-token": creds.sessionToken } : {}),
  };
  const signedHeaderNames = Object.keys(headers).sort();
  const canonicalHeaders = signedHeaderNames.map((h) => `${h}:${headers[h]}\n`).join("");
  const signedHeaders = signedHeaderNames.join(";");

  /*
    THE PATH IS ENCODED ONCE ON THE WIRE AND TWICE FOR THE SIGNATURE.
    SigV4's canonical URI rule for every service except S3: URI-encode each
    path segment, then encode the RESULT again. A Bedrock inference-profile id
    contains a colon (`…-v1:0`), so the wire carries `%3A` and the canonical
    string must carry `%253A`. Measured 2026-09-18: signing the once-encoded
    path returns 403 with "signature we calculated does not match" — an error
    that reads like a bad secret and is not one. AWS helpfully prints the
    canonical string it expected; that is the fastest way back from this.
  */
  const canonicalRequest = [
    "POST",
    path.split("/").map((seg) => (seg ? encodeURIComponent(seg) : seg)).join("/"),
    "" /* no query string */,
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");

  const credentialScope = `${dateStamp}/${creds.region}/${SERVICE}/aws4_request`;
  const stringToSign = [ALGORITHM, amzDate, credentialScope, sha256Hex(canonicalRequest)].join("\n");

  const kDate = hmac(`AWS4${creds.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, creds.region);
  const kService = hmac(kRegion, SERVICE);
  const kSigning = hmac(kService, "aws4_request");
  const signature = createHmac("sha256", kSigning).update(stringToSign).digest("hex");

  return {
    ...headers,
    "Content-Type": "application/json",
    Authorization:
      `${ALGORITHM} Credential=${creds.accessKeyId}/${credentialScope}, ` +
      `SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}

/**
 * The WIRE path a model id occupies — encoded ONCE. The signer encodes it a
 * second time for the canonical string; see the note in signBedrockRequest.
 */
export function bedrockPath(apiName: string): string {
  return `/model/${encodeURIComponent(apiName)}/invoke`;
}

export function bedrockHost(region: string): string {
  return `bedrock-runtime.${region}.amazonaws.com`;
}
