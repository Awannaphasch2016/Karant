#!/usr/bin/env node
/**
 * S1 behavioural checks over HTTP against a running dev server.
 *
 *   npm run dev                       # in one terminal
 *   node scripts/s1-http-checks.mjs   # in another
 *
 * These are the S1 behaviours that a screenshot cannot show and a type-checker
 * cannot catch: where the middleware sends an unauthenticated request, and what
 * the sign-in page does with a hostile `next` parameter.
 *
 * It needs NO Supabase credentials. With an unreachable Supabase URL,
 * getUser() returns user=null, which is precisely the signed-out path under
 * test. Nothing here proves anything about a real session.
 */

const BASE = process.env.KARANT_BASE_URL ?? "http://localhost:3000";

let failed = 0;
const pass = (name, detail) => console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? ` — ${detail}` : ""}`);
const fail = (name, detail) => {
  failed++;
  console.log(`  \x1b[31mFAIL\x1b[0m  ${name} — ${detail}`);
};

// ---------------------------------------------------------------------------

async function redirectsTo(path, expected) {
  const res = await fetch(BASE + path, { redirect: "manual" });
  const loc = res.headers.get("location");
  const got = loc ? new URL(loc, BASE).pathname + new URL(loc, BASE).search : `(${res.status}, no redirect)`;
  if (got === expected) pass(`${path} -> ${expected}`);
  else fail(`${path}`, `expected ${expected}, got ${got}`);
}

/**
 * Read the `next` value AuthForm was actually rendered with.
 *
 * Next.js also embeds the raw query string and the route key in the flight
 * payload, so a plain substring search for the hostile host reports a leak
 * against a page that handled it correctly. Only the value that reaches the
 * component matters, and that is the one immediately after the mode marker.
 */
async function resolvedNext(rawNext) {
  const url = BASE + "/login" + (rawNext === null ? "" : `?next=${encodeURIComponent(rawNext)}`);
  const html = await (await fetch(url, { redirect: "manual" })).text();

  // In the flight payload every quote is escaped twice:  \\\"mode\\\":\\\"signin\\\"
  const m = /\\\\"mode\\\\":\\\\"signin\\\\",\\\\"next\\\\":\\\\"((?:[^\\]|\\.)*?)\\\\"/.exec(html);
  if (m) return m[1];

  // Prop order is not contractual. Fall back to a mode-anchored window scan.
  const anchor = html.indexOf("signin");
  if (anchor === -1) return null;
  const window = html.slice(anchor, anchor + 400);
  const m2 = /next\\*"?:?\\*"?((?:\/[^\\"]*)|)/.exec(window) ?? /next[^a-z]{1,8}(\/[^\\"]*)/.exec(window);
  return m2 ? m2[1] : null;
}

// ---------------------------------------------------------------------------

console.log(`\nS1 HTTP checks against ${BASE}\n`);

console.log("Middleware — an unauthenticated request never reaches a protected page");
await redirectsTo("/projects", "/login?next=%2Fprojects");
await redirectsTo("/admin", "/login?next=%2Fadmin");
await redirectsTo("/agents", "/login?next=%2Fagents");
await redirectsTo("/onboarding", "/login?next=%2Fonboarding");
await redirectsTo("/", "/login?next=%2F");

console.log("\nMiddleware — public paths are reachable");
for (const p of ["/login", "/signup"]) {
  const res = await fetch(BASE + p, { redirect: "manual" });
  if (res.status === 200) pass(`${p} renders (200)`);
  else fail(p, `expected 200, got ${res.status}${res.headers.get("location") ? ` -> ${res.headers.get("location")}` : ""}`);
}

console.log("\nOpen-redirect guard on ?next= (safeNext in login/page.tsx)");

const HOSTILE = [
  ["https://evil.example/steal", "absolute URL"],
  ["//evil.example/steal", "protocol-relative"],
  ["https:/evil.example", "single-slash scheme"],
  ["javascript:alert(1)", "javascript scheme"],
  ["evil.example", "bare host"],
];
const BENIGN = [
  ["/projects", "/projects"],
  ["/admin", "/admin"],
  [null, "/projects"],
];

for (const [input, label] of HOSTILE) {
  const got = await resolvedNext(input);
  if (got === null) fail(label, "could not read the rendered next prop — the payload shape changed, fix this check");
  else if (got === "/projects") pass(`${label} neutralised`, `next=${JSON.stringify(got)}`);
  else fail(label, `next resolved to ${JSON.stringify(got)}, expected "/projects"`);
}

for (const [input, expected] of BENIGN) {
  const got = await resolvedNext(input);
  if (got === expected) pass(`same-site ${JSON.stringify(input)} preserved`, `next=${JSON.stringify(got)}`);
  else fail(`same-site ${JSON.stringify(input)}`, `next resolved to ${JSON.stringify(got)}, expected ${JSON.stringify(expected)}`);
}

console.log(`\n${failed === 0 ? "\x1b[32mall checks passed\x1b[0m" : `\x1b[31m${failed} failed\x1b[0m`}\n`);
process.exit(failed > 0 ? 1 : 0);
