/**
 * resend-checks — #175, PURE: no Resend account, no network, no database.
 *
 * What is proven here, and what is not:
 *
 *   PROVEN   the webhook verifier accepts the Svix documentation's own worked
 *            example and refuses it the moment one byte changes; the timestamp
 *            window; the header list; the event mapping; that sending REFUSES
 *            without its settings and without touching the network; the exact
 *            request a send would make; and that the webhook route imports
 *            nothing that can reach the database.
 *
 *   NOT      that the live key works, that the From domain is verified, or that
 *            Resend actually calls the webhook. `npm run env-check` probes the
 *            first two; the third is proven only by a real delivery arriving in
 *            the function logs as a `RESEND_EVENT` line.
 *
 * THE SIGNATURE VECTOR COMES FROM OUTSIDE THIS REPO. docs.svix.com, "Verifying
 * payloads manually", read 2026-09-18. A vector this file computed with the
 * same code it tests would agree with itself even if the key and message were
 * swapped, which is the classic error — so the accept case is theirs.
 */
import { readFileSync } from "node:fs";
import { verifyWebhook, parseEvent, TOLERANCE_SECONDS } from "../src/lib/email/webhook.ts";
import { sendEmail, isFreeMailFrom, SEND_TIMEOUT_MS, type FetchLike } from "../src/lib/email/resend.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0;
let failed = 0;
const check = (name: string, ok: boolean, detail?: string) => {
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  if (ok) passed++; else failed++;
};

console.log("\nthe webhook signature — Svix's published worked example\n");

const VECTOR = {
  secret: "whsec_plJ3nmyCDGBKInavdOK15jsl",
  body: '{"event_type":"ping","data":{"success":true}}',
  id: "msg_loFOjxBNrRLzqYUf",
  timestamp: "1731705121",
  signature: "v1,rAvfW3dJ/X/qxhsaXPOyyCGmRKsaKWcsNccKXlIktD0=",
};
const at = Number(VECTOR.timestamp);
const headers = { id: VECTOR.id, timestamp: VECTOR.timestamp, signature: VECTOR.signature };

check("the documentation's own example verifies",
  verifyWebhook(VECTOR.body, headers, VECTOR.secret, at).ok);

/* CANARY — the same request with one byte of the body changed. If this passes,
   the verifier is not reading the body at all. */
const tampered = VECTOR.body.replace("true", "tru3");
const t1 = verifyWebhook(tampered, headers, VECTOR.secret, at);
check("CANARY one changed byte of the body is refused", !t1.ok && t1.reason === "bad-signature");

const t2 = verifyWebhook(VECTOR.body, { ...headers, id: "msg_somebodyElse" }, VECTOR.secret, at);
check("a different message id is refused (the id is signed too)", !t2.ok && t2.reason === "bad-signature");

const t3 = verifyWebhook(VECTOR.body, headers, "whsec_c29tZW90aGVyc2VjcmV0", at);
check("the wrong secret is refused", !t3.ok && t3.reason === "bad-signature");

const t4 = verifyWebhook(VECTOR.body, headers, "plJ3nmyCDGBKInavdOK15jsl", at);
check("a secret without the whsec_ prefix is OUR misconfiguration, named as such", !t4.ok && t4.reason === "bad-secret");

check("inside the window verifies",
  verifyWebhook(VECTOR.body, headers, VECTOR.secret, at + TOLERANCE_SECONDS).ok);
const t5 = verifyWebhook(VECTOR.body, headers, VECTOR.secret, at + TOLERANCE_SECONDS + 1);
check("one second past the window is refused as stale — a captured request cannot be replayed", !t5.ok && t5.reason === "stale");
const t6 = verifyWebhook(VECTOR.body, headers, VECTOR.secret, at - TOLERANCE_SECONDS - 1);
check("a timestamp from the future is refused too", !t6.ok && t6.reason === "stale");

check("several signatures, one of them right, verifies (secret rotation)",
  verifyWebhook(VECTOR.body, { ...headers, signature: `v1,AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA= ${VECTOR.signature}` }, VECTOR.secret, at).ok);
const t7 = verifyWebhook(VECTOR.body, { ...headers, signature: VECTOR.signature.replace("v1,", "v2,") }, VECTOR.secret, at);
check("a correct signature under an unknown version is not accepted as v1", !t7.ok && t7.reason === "bad-signature");

const t8 = verifyWebhook(VECTOR.body, { ...headers, signature: null }, VECTOR.secret, at);
check("a missing header is refused before anything is computed", !t8.ok && t8.reason === "missing-headers");

console.log("\nthe event, mapped field by field\n");

const delivered = parseEvent({
  type: "email.bounced",
  created_at: "2026-09-18T03:00:00.000Z",
  data: {
    email_id: "4ef9a417-02e9-4d39-ad75-9611e0fcc33c",
    to: ["someone@example.com", "another@example.com"],
    subject: "You're invited",
    bounce: { type: "Permanent", message: "mailbox does not exist" },
  },
});
check("a bounce maps its type, id, time and bounce class",
  delivered?.type === "email.bounced" && delivered.emailId === "4ef9a417-02e9-4d39-ad75-9611e0fcc33c" &&
  delivered.createdAt === "2026-09-18T03:00:00.000Z" && delivered.bounceType === "Permanent");
check("it counts the recipients and keeps NO address or subject — the log is not a place for personal data",
  delivered?.recipientCount === 2 && !JSON.stringify(delivered).includes("@") && !JSON.stringify(delivered).includes("invited"));
check("something with no type is not an event", parseEvent({ data: {} }) === null && parseEvent("nope") === null);

console.log("\nsending — refusals, and the exact request\n");

type Call = { url: string; init: RequestInit };
const calls: Call[] = [];
const stub = (status: number, body: string) => async (url: string, init: RequestInit) => {
  calls.push({ url, init });
  return new Response(body, { status });
};

const KEY = "re_resendchecks_not_a_real_key";
const saved = { key: process.env.RESEND_API_KEY, from: process.env.RESEND_FROM_EMAIL };
const setEnv = (key?: string, from?: string) => {
  if (key === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = key;
  if (from === undefined) delete process.env.RESEND_FROM_EMAIL; else process.env.RESEND_FROM_EMAIL = from;
};

try {
  setEnv(undefined, undefined);
  calls.length = 0;
  const r1 = await sendEmail({ to: "a@example.com", subject: "s", html: "<p>h</p>" }, stub(200, '{"id":"x"}'));
  check("no settings: REFUSED, both variables named, and the network was never touched",
    !r1.ok && r1.error.includes("RESEND_API_KEY") && r1.error.includes("RESEND_FROM_EMAIL") && calls.length === 0);

  setEnv(KEY, "anyone@gmail.com");
  calls.length = 0;
  const r2 = await sendEmail({ to: "a@example.com", subject: "s", html: "<p>h</p>" }, stub(200, '{"id":"x"}'));
  check("a gmail.com From is refused before the network — Resend cannot verify it",
    !r2.ok && calls.length === 0);
  check("free-mail detection is whole-domain: a real subdomain like me.karant.co is NOT refused",
    !isFreeMailFrom("Karant <invite@me.karant.co>") && isFreeMailFrom("x@me.com") && isFreeMailFrom("Name <x@yahoo.co.th>"));

  setEnv(KEY, "Karant <invite@mail.example.org>");
  calls.length = 0;
  const r3 = await sendEmail(
    { to: "person@example.com", subject: "You're invited", html: "<p>hi</p>", replyTo: "admin@example.com", idempotencyKey: "invite-123" },
    stub(200, '{"id":"49a3999c-0ce1-4ea6-ab68-afcd6dc2e794"}'),
  );
  const call = calls[0];
  const h = new Headers(call?.init.headers);
  const sent = call ? JSON.parse(String(call.init.body)) : {};
  check("a configured send returns Resend's message id", r3.ok && r3.id === "49a3999c-0ce1-4ea6-ab68-afcd6dc2e794");
  check("it POSTs to /emails with the key as a bearer token",
    call?.url === "https://api.resend.com/emails" && call.init.method === "POST" && h.get("authorization") === `Bearer ${KEY}`);
  check("the Idempotency-Key header carries what the caller named, so a retry sends once",
    h.get("idempotency-key") === "invite-123");
  check("the body: From from settings, `to` as an array, reply_to snake_case",
    sent.from === "Karant <invite@mail.example.org>" && Array.isArray(sent.to) && sent.to[0] === "person@example.com" && sent.reply_to === "admin@example.com");

  calls.length = 0;
  const r4 = await sendEmail({ to: "p@example.com", subject: "s", html: "h" },
    stub(403, '{"statusCode":403,"name":"validation_error","message":"The domain is not verified."}'));
  check("a refusal from Resend comes back in Resend's own words",
    !r4.ok && r4.status === 403 && r4.error.includes("The domain is not verified"));
  check("and the key appears in no message this module produces", !r4.ok && !r4.error.includes(KEY));

  const r5 = await sendEmail({ to: "p@example.com", subject: "s", html: "h" }, stub(200, "{}"));
  check("success WITHOUT a message id is treated as not sent", !r5.ok);

  /* A Resend that never answers. The stub honours the abort signal the way
     fetch does and otherwise hangs forever — so without the timeout this check
     never finishes, rather than passing. */
  const hang: FetchLike = (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal?.addEventListener("abort", () => reject(init.signal?.reason ?? new Error("aborted")));
    });
  /* Raced against the TEST's own deadline. AbortSignal.timeout's timer does not
     keep Node alive on its own — in the app the server does, here nothing would
     — so a send that never returned would let the process exit mid-await with
     NO summary line: a silent exit 0. The deadline's timer holds the process
     open and turns "never returned" into a FAIL. */
  let deadline: ReturnType<typeof setTimeout> | undefined;
  const t0 = performance.now();
  const r6 = await Promise.race([
    sendEmail({ to: "p@example.com", subject: "s", html: "h" }, hang, 50),
    new Promise<{ ok: false; status: 0; error: string }>((resolve) => {
      deadline = setTimeout(() => resolve({ ok: false, status: 0, error: "TEST DEADLINE: the send never returned" }), 3_000);
    }),
  ]);
  clearTimeout(deadline);
  const took = Math.round(performance.now() - t0);
  check("a Resend that never answers is given up on, as 'did not answer', not left hanging",
    !r6.ok && r6.error.startsWith("Resend did not answer") && took < 2000, `${took} ms · ${r6.ok ? "" : r6.error}`);
  check("the real limit stays inside Vercel's smallest function limit (10 s)", SEND_TIMEOUT_MS > 0 && SEND_TIMEOUT_MS < 10_000, `${SEND_TIMEOUT_MS} ms`);
} finally {
  setEnv(saved.key, saved.from);
}

console.log("\nthe route\n");

/*
  A SUBSTRING TEST, NOT A REGEX, for the reason telegram-checks gives: its import
  check once could not fail because a lost backslash made the pattern `froms+`.
  The route reaches Resend's signature and nothing else; a database import here
  would make an unauthenticated endpoint a writer.
*/
const route = readFileSync(new URL("../src/app/api/v1/email/webhook/route.ts", import.meta.url), "utf8");
const imports = route.split("\n").filter((l) => l.startsWith("import "));
check("the webhook route imports only the verifier — nothing that can reach the database",
  imports.length === 1 && imports[0].includes("@/lib/email/webhook") &&
  !route.includes("supabase") && !route.includes("@/lib/api/ctx"));
check("it refuses with 503 when unconfigured, and verifies before it parses",
  route.includes("status: 503") && route.indexOf("verifyWebhook(") < route.indexOf("JSON.parse("));

console.log("\nthe rule and its copy\n");

/*
  `env-check.mjs` restates the free-mail pattern because a .mjs script cannot
  import TypeScript on every Node this repo supports. Two copies of one rule
  drift — this repo has a migration header about four copies of one vocabulary —
  so the copies are compared as TEXT and fail together.
*/
const patternIn = (file: string) =>
  (readFileSync(new URL(file, import.meta.url), "utf8").match(/const FREE_MAIL = (\/.+\/i);/) ?? [])[1] ?? null;
const inModule = patternIn("../src/lib/email/resend.ts");
const inEnvCheck = patternIn("./env-check.mjs");
check("env-check's free-mail rule is byte-identical to the sending module's",
  inModule !== null && inModule === inEnvCheck,
  inModule === inEnvCheck ? "one rule" : `module ${inModule ?? "missing"} · env-check ${inEnvCheck ?? "missing"}`);

summary({ name: "resend-checks", passed, failed });
