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

import { randomBytes } from "node:crypto";
import { summary } from "./lib/summary.mjs";

const BASE = process.env.KARANT_BASE_URL ?? "http://localhost:3000";

let failed = 0;
let passed = 0;
const pass = (name, detail) => { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? ` — ${detail}` : ""}`); };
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
 * component matters, and that is the one beside the `mode` prop.
 *
 * ---------------------------------------------------------------------------
 * THE ANCHOR IS THE PROP, NOT THE WORD. MEASURED 2026-08-04.
 * ---------------------------------------------------------------------------
 *
 * This function used to try a double-escaped regex first and fall back to
 * `html.indexOf("signin")` — the bare WORD — plus a 400-character window.
 *
 * Both halves were wrong, and the second hid the first:
 *
 *   1. The payload is escaped ONCE, not twice. The bytes on the wire are
 *      `\"mode\":\"signin\"`. Counted in both locales: zero double-escaped
 *      `mode` markers, ever. So the "primary" regex had never matched in the
 *      life of this check — every green run came from the fallback.
 *
 *   2. `indexOf("signin")` matches any occurrence of those six letters. On
 *      2026-08-04 the interface dictionary moved into the flight payload, and
 *      `auth.signUp.alreadyRegistered` reads "Try sign<b>ing</b> in instead."
 *      That substring lands ~11,000 characters BEFORE the real prop, so the
 *      window scanned the wrong region and returned null. All eight cases went
 *      red against an open-redirect guard that was working perfectly — verified
 *      by hand: every hostile input still resolved to `/projects`.
 *
 * The English dictionary is present in EVERY locale, not just English, because
 * `I18nProvider` carries it as the per-key `fallback`. Switching to Thai does
 * not move the collision — checked, and it does not.
 *
 * So: anchor on the prop-shaped marker `\"mode\":\"signin\"`, which cannot
 * appear inside a translated sentence, and read `next` from the props object
 * that follows. Returning null when the shape genuinely changes is deliberate —
 * the caller reports it as a failure rather than passing on a value it guessed.
 */
const MODE_MARKER = String.raw`\"mode\":\"signin\"`;

async function resolvedNext(rawNext) {
  const url = BASE + "/login" + (rawNext === null ? "" : `?next=${encodeURIComponent(rawNext)}`);
  const html = await (await fetch(url, { redirect: "manual" })).text();

  const anchor = html.indexOf(MODE_MARKER);
  if (anchor === -1) return null;

  /*
    Prop order is not contractual, so read `next` out of the window that
    follows rather than demanding it sit immediately after `mode`. The window
    is bounded so a later component's own `next` prop cannot be picked up.
  */
  const window = html.slice(anchor, anchor + 400);
  const m = /\\"next\\":\\"((?:[^\\"]|\\.)*?)\\"/.exec(window);
  return m ? m[1] : null;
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

/* ---------------------------------------------------------------------------
   WHERE A STRAY `code` GOES — and why signUp must name its own destination.

   middleware.ts rescues an auth `code` that landed on a page instead of the
   callback, and its `next` DEFAULTS to `/reset-password`, which is right for a
   recovery link and wrong for every other kind. Until 2026-09-21 `signUp` sent
   no `emailRedirectTo` at all, so Supabase substituted the project's Site URL,
   the confirmation code arrived at `/`, and a person confirming a brand-new
   account met "Set a new password" as their first authenticated screen.

   These two checks are the oracle for that fix. The first OBSERVES the default
   — the fix does not remove it, because recovery still needs it. The second
   observes that a NAMED `next` survives, which is the whole of why naming one
   in `signUp` works. If somebody ever deletes the `emailRedirectTo` again, the
   second check still passes and the first still shows what the person would
   meet instead: the pair says what the destination is, not merely that one
   exists.
--------------------------------------------------------------------------- */

console.log("");
await redirectsTo("/?code=probe-not-a-real-code",
  "/auth/callback?code=probe-not-a-real-code&next=%2Freset-password");
await redirectsTo("/?code=probe-not-a-real-code&next=%2Fonboarding",
  "/auth/callback?code=probe-not-a-real-code&next=%2Fonboarding");

/* ---------------------------------------------------------------------------
   THE INVITATION ACCEPT SCREEN, SIGNED OUT — 0086.

   `/invite` is in PUBLIC_PATHS because the link opens in whatever browser is
   nearest, and a redirect to /login?next=/invite/krnt_inv_… tells a person
   nothing about what they are signing in FOR. That is indistinguishable from
   phishing, and the right response to phishing is not to sign in.

   THE ANCHOR IS THE <h1>, NOT THE WORDS ANYWHERE ON THE PAGE, and that is the
   same measurement this file already carries about `resolvedNext`. The dictionary
   is serialised into the client provider, so EVERY message key appears in the
   payload of every page — a substring search for "cannot be used" matches a page
   that correctly rendered the other branch. Measured while writing this check: a
   naive grep reported both branches on both URLs.

   Two URLs, two branches, because the pair is what discriminates. A page that
   always said "invited to Karant" would pass the first alone; one that always
   said "cannot be used" would pass the second alone.
--------------------------------------------------------------------------- */

console.log("");

async function inviteHeading(token) {
  const res = await fetch(`${BASE}/invite/${token}`, { redirect: "manual" });
  if (res.status !== 200) return `(status ${res.status})`;
  const m = (await res.text()).match(/<h1[^>]*>([^<]*)<\/h1>/);
  return m ? m[1] : "(no h1)";
}

/* 32 bytes base64url — the shape `parseInviteToken` accepts. Random, so it
   resolves to no invitation: this checks the SIGNED-OUT branch, not a lookup. */
const wellFormed = "krnt_inv_" + randomBytes(32).toString("base64url");
const mangled = "krnt_inv_tooshort";

{
  const h = await inviteHeading(wellFormed);
  if (/invited to Karant/i.test(h)) {
    pass("a well-formed invite link is readable signed out", `h1 = ${JSON.stringify(h)}`);
  } else {
    fail("a well-formed invite link signed out",
      `h1 = ${JSON.stringify(h)} — expected the neutral "invited to Karant" heading. ` +
      `A login wall or a "cannot be used" here is how an invitation gets reported as phishing.`);
  }
}

{
  const h = await inviteHeading(mangled);
  if (/cannot be used/i.test(h)) {
    pass("a MANGLED link is told it is mangled", `h1 = ${JSON.stringify(h)}`);
  } else {
    fail("a mangled invite link",
      `h1 = ${JSON.stringify(h)} — a copy error must not be reported as a missing invitation, ` +
      `which sends the person to ask somebody to investigate a bug that is not there.`);
  }
}

{
  /* It must not name the organisation while signed out — `org_invite_peek` is
     authenticated-only (0086 §7) and the page is built so that holds. */
  const res = await fetch(`${BASE}/invite/${wellFormed}`, { redirect: "manual" });
  /*
    THE TWO FAILURE MODES ARE REPORTED SEPARATELY. The first version of this
    check collapsed them into one boolean, and under the canary — /invite removed
    from PUBLIC_PATHS — it answered 307 and reported "it rendered an organisation
    name", which is the opposite of what happened. A message that names the wrong
    cause is worse than a bare fail, because somebody will act on it.
  */
  if (res.status !== 200) {
    fail("signed-out invite page", `status ${res.status} — it never rendered, so this proves nothing`);
  } else if (/\bJoin [A-Z]/.test(await res.text())) {
    fail("signed-out invite page", "it named an organisation — peek is authenticated-only (0086 §7)");
  } else {
    pass("and it does not name an organisation signed out");
  }
}

console.log("");
summary({ name: "http-checks", passed, failed });
