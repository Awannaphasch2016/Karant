/**
 * The LINE channel's pure surface — PURE + STUBBED. No live LINE call, no
 * token needed, no network touched.
 *
 * Four families:
 *   · verifySignature against a KNOWN VECTOR (the base64 HMAC below was
 *     computed once with node:crypto and hardcoded, so the check is against a
 *     constant rather than against the same code path twice), plus a CANARY:
 *     one byte of the valid signature tampered, expect reject.
 *   · parseEvents on message/follow/unfollow fixtures, and the drops.
 *   · the client REFUSING with env absent — the refusal is a returned Result,
 *     never a throw (a throw in a server action is a crash page).
 *   · pushText / replyText / getBotInfo composing the right request against a
 *     stubbed fetch, and the two failure shapes (HTTP error, network error).
 *
 * Run: npm run line-checks
 */
import { verifySignature, parseEvents } from "../src/lib/line/webhook.ts";
import { pushText, replyText, getBotInfo, type FetchLike } from "../src/lib/line/client.ts";
import { summary } from "./lib/summary.mjs";

let passed = 0;
let failed = 0;
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

/* ── signature ─────────────────────────────────────────────────────────── */
console.log("\nSignature verification (known vector)\n");

const SECRET = "karant-line-known-vector-secret";
const BODY = '{"destination":"Uxxx","events":[]}';
/* HMAC-SHA256(BODY, SECRET), base64 — computed 2026-09-07 with node:crypto
   and hardcoded so this line is a fixture, not a mirror of the code under test. */
const GOOD_SIG = "fBmEhDczJABBSM/7CuNeaKhRBeVKJmqN1t4WGQ8xlio=";

check("known vector verifies", verifySignature(BODY, GOOD_SIG, SECRET) === true);

/* CANARY — tamper exactly one byte of the signature; a verifier that accepts
   this verifies nothing. */
const tampered = (GOOD_SIG[0] === "A" ? "B" : "A") + GOOD_SIG.slice(1);
check("canary: one tampered signature byte is rejected", verifySignature(BODY, tampered, SECRET) === false);
check("tampered body is rejected", verifySignature(BODY + " ", GOOD_SIG, SECRET) === false);
check("wrong secret is rejected", verifySignature(BODY, GOOD_SIG, SECRET + "x") === false);
check("absent header is rejected", verifySignature(BODY, null, SECRET) === false);
check("empty header is rejected", verifySignature(BODY, "", SECRET) === false);
check("empty secret is rejected", verifySignature(BODY, GOOD_SIG, "") === false);
check("short base64 header is rejected, not thrown", verifySignature(BODY, "AAAA", SECRET) === false);

/* ── event parsing ─────────────────────────────────────────────────────── */
console.log("\nEvent parsing\n");

const fixture = {
  destination: "U_dest",
  events: [
    { type: "message", timestamp: 1725700000001, replyToken: "rt-1", source: { type: "user", userId: "U_alice" }, message: { id: "m1", type: "text", text: "สวัสดี Karant" } }, // guard-allow:no-thai-in-ui — a corpus-style fixture: a Thai chat message a real follower would send
    { type: "follow", timestamp: 1725700000002, replyToken: "rt-2", source: { type: "user", userId: "U_bob" } },
    { type: "unfollow", timestamp: 1725700000003, source: { type: "user", userId: "U_carol" } },
    { type: "postback", timestamp: 1725700000004, source: { userId: "U_dave" } },
    { type: "message", timestamp: 1725700000005, replyToken: "rt-3", source: { type: "user", userId: "U_eve" }, message: { id: "m2", type: "image" } },
  ],
};
const events = parseEvents(fixture);
check("keeps message/follow/unfollow, drops the unknown type", events.length === 4, `got ${events.length}`);
const [msg, follow, unfollow, img] = events;
check("text message: type, userId, replyToken, text, timestamp",
  msg?.type === "message" && msg.userId === "U_alice" && msg.replyToken === "rt-1" && msg.text === "สวัสดี Karant" && msg.timestamp === 1725700000001); // guard-allow:no-thai-in-ui — same fixture asserted back
check("follow carries userId and replyToken", follow?.type === "follow" && follow.userId === "U_bob" && follow.replyToken === "rt-2");
check("unfollow has no replyToken", unfollow?.type === "unfollow" && unfollow.userId === "U_carol" && unfollow.replyToken === undefined);
check("non-text message keeps type without inventing text", img?.type === "message" && img.text === undefined && img.userId === "U_eve");
check("body without events → []", parseEvents({ destination: "x" }).length === 0);
check("non-object body → []", parseEvents("nope").length === 0 && parseEvents(null).length === 0);
check("malformed event entries are skipped, not thrown", parseEvents({ events: [null, 42, { type: 7 }] }).length === 0);

/* ── client refusal with env absent ────────────────────────────────────── */
console.log("\nClient refusal (no env)\n");

delete process.env.LINE_CHANNEL_ACCESS_TOKEN;
delete process.env.LINE_CHANNEL_SECRET;

const neverFetch: FetchLike = () => { throw new Error("fetch must not be called without a token"); };
{
  const r = await pushText("U_x", "hi", neverFetch);
  check("pushText with no token REFUSES as a Result, not a throw",
    r.ok === false && r.status === 0 && !r.ok && r.error.includes("LINE_CHANNEL_ACCESS_TOKEN"));
  check("the refusal never contains a secret value", !r.ok && !r.error.includes("Bearer"));
  const r2 = await getBotInfo(neverFetch);
  check("getBotInfo refuses the same way", r2.ok === false);
}

/* ── request composition against a stubbed fetch ───────────────────────── */
console.log("\nRequest shape (stubbed fetch)\n");

process.env.LINE_CHANNEL_ACCESS_TOKEN = "test-token-not-real";
type Seen = { url: string; init: RequestInit };
const seen: Seen[] = [];
const stub = (status: number, body: unknown = {}): FetchLike => (url, init) => {
  seen.push({ url, init });
  return Promise.resolve(new Response(JSON.stringify(body), { status }));
};

{
  seen.length = 0;
  const r = await pushText("U_target", "hello from checks", stub(200));
  const s = seen[0];
  const parsed = JSON.parse(String(s.init.body));
  check("pushText → POST https://api.line.me/v2/bot/message/push",
    s.url === "https://api.line.me/v2/bot/message/push" && s.init.method === "POST");
  check("pushText bearer header from env", (s.init.headers as Record<string, string>).Authorization === "Bearer test-token-not-real");
  check("pushText body is {to, messages:[{type:'text',text}]}",
    parsed.to === "U_target" && parsed.messages?.length === 1 && parsed.messages[0].type === "text" && parsed.messages[0].text === "hello from checks");
  check("pushText 200 → ok:true", r.ok === true && r.status === 200);
}
{
  seen.length = 0;
  const r = await replyText("rt-token", "reply text", stub(200));
  const s = seen[0];
  const parsed = JSON.parse(String(s.init.body));
  check("replyText → POST .../v2/bot/message/reply", s.url === "https://api.line.me/v2/bot/message/reply");
  check("replyText body carries replyToken", parsed.replyToken === "rt-token" && parsed.messages[0].text === "reply text");
  check("replyText 200 → ok:true", r.ok === true);
}
{
  seen.length = 0;
  const r = await getBotInfo(stub(200, { userId: "Ubot", basicId: "@542sasep", displayName: "Karant" }));
  const s = seen[0];
  check("getBotInfo → GET .../v2/bot/info with no body", s.url === "https://api.line.me/v2/bot/info" && s.init.method === "GET" && s.init.body === undefined);
  check("getBotInfo returns the parsed info", r.ok === true && r.ok && r.data?.basicId === "@542sasep");
}
{
  const r = await pushText("U_x", "hi", stub(401, { message: "invalid token" }));
  check("HTTP 401 → ok:false with the status", r.ok === false && r.status === 401 && r.error.includes("401"));
}
{
  const failing: FetchLike = () => Promise.reject(new Error("ECONNREFUSED"));
  const r = await pushText("U_x", "hi", failing);
  check("network failure → ok:false status 0, not a throw", r.ok === false && r.status === 0 && r.error.includes("ECONNREFUSED"));
}

/* ── the gate, statically ──────────────────────────────────────────────── */
console.log("\nGate discipline (static)\n");
{
  const { readFileSync } = await import("node:fs");
  const route = readFileSync(new URL("../src/app/api/v1/line/webhook/route.ts", import.meta.url), "utf8");
  check("the webhook route never CALLS pushText or replyText",
    !/\b(pushText|replyText)\s*\(/.test(route),
    "Phase 1 sends nothing; the per-send gate governs outbound");
  check("the webhook route has no client import at all", !/from ["']@\/lib\/line\/client["']/.test(route));
}

summary({ name: "line-checks", passed, failed });
