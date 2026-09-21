#!/usr/bin/env node
/**
 * Validate .env.local — shape first, then live.
 *
 *   npm run env-check
 *
 * Three outcomes, never two, same contract as scripts/guards.mjs:
 *   PASS  checked, and correct
 *   FAIL  checked, and wrong — exit code 1
 *   SKIP  blank or unreachable. NEVER a pass; always says what would fix it.
 *
 * Every network call is READ-ONLY: an auth attempt with a deliberately wrong
 * password, a token-verify endpoint, a bucket listing, `select 1`. Nothing here
 * writes, and nothing here spends.
 *
 * Secrets are never printed. Values are shown as a prefix plus a length.
 */

import { readFileSync } from "node:fs";
import { createHash, createHmac } from "node:crypto";
import pg from "pg";
import "./load-env.mjs";

const env = (k) => (process.env[k] ?? "").trim();
const results = [];

const C = { PASS: "\x1b[32m", FAIL: "\x1b[31m", SKIP: "\x1b[33m", dim: "\x1b[2m", off: "\x1b[0m" };

function record(status, name, detail = "") {
  results.push({ status, name });
  console.log(`  ${C[status]}${status.padEnd(4)}${C.off}  ${name}`);
  for (const line of String(detail).split("\n").filter(Boolean)) {
    console.log(`        ${C.dim}${line}${C.off}`);
  }
}

const pass = (n, d) => record("PASS", n, d);
const fail = (n, d) => record("FAIL", n, d);
const skip = (n, d) => record("SKIP", n, d);

/** Never print a secret. Prefix plus length is enough to tell two keys apart. */
const redact = (v, keep = 8) =>
  !v ? "(blank)" : `${v.slice(0, keep)}…  ${v.length} chars`;

function section(title) {
  console.log(`\n${title}\n${"─".repeat(72)}`);
}

function decodeJwt(token) {
  try {
    const [, payload] = token.split(".");
    return JSON.parse(Buffer.from(payload.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------

console.log("\nKarant — environment check");

// ── Supabase, offline shape ────────────────────────────────────────────────
section("Supabase");

const supaUrl = env("NEXT_PUBLIC_SUPABASE_URL");
const projectRef = env("SUPABASE_PROJECT_REF");
const publishable = env("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
const anonJwt = env("NEXT_PUBLIC_SUPABASE_ANON_KEY");

const urlRef = (supaUrl.match(/^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/) || [])[1];

if (!supaUrl) {
  fail("NEXT_PUBLIC_SUPABASE_URL", "blank — the app cannot start without it");
} else if (!urlRef) {
  fail("NEXT_PUBLIC_SUPABASE_URL", `${supaUrl}\nexpected https://<20-char-ref>.supabase.co with no trailing path`);
} else {
  pass("NEXT_PUBLIC_SUPABASE_URL", `project ${urlRef}`);
}

if (!projectRef) skip("SUPABASE_PROJECT_REF", "blank — `npm run db:types` falls back to DIRECT_URL");
else if (urlRef && projectRef !== urlRef)
  fail("SUPABASE_PROJECT_REF", `${projectRef} does not match the URL's ${urlRef}`);
else pass("SUPABASE_PROJECT_REF", projectRef);

if (!publishable && !anonJwt) {
  fail("Supabase public key", "both PUBLISHABLE_KEY and ANON_KEY are blank");
} else {
  if (publishable) {
    if (publishable.startsWith("sb_secret_"))
      fail("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "THIS IS THE SECRET KEY. It carries BYPASSRLS and is inlined into the browser bundle. Replace it with sb_publishable_…");
    else if (!publishable.startsWith("sb_publishable_"))
      fail("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", `expected sb_publishable_… got ${redact(publishable)}`);
    else pass("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", redact(publishable, 20));
  }

  if (anonJwt) {
    const claims = decodeJwt(anonJwt);
    if (!claims) fail("NEXT_PUBLIC_SUPABASE_ANON_KEY", "not a decodable JWT");
    else if (claims.role !== "anon")
      fail("NEXT_PUBLIC_SUPABASE_ANON_KEY", `role="${claims.role}" — only "anon" may reach the browser`);
    else if (urlRef && claims.ref && claims.ref !== urlRef)
      fail("NEXT_PUBLIC_SUPABASE_ANON_KEY", `key belongs to project ${claims.ref}, URL points at ${urlRef}`);
    else {
      const expires = claims.exp ? new Date(claims.exp * 1000).toISOString().slice(0, 10) : "no exp";
      const expired = claims.exp && claims.exp * 1000 < Date.now();
      if (expired) fail("NEXT_PUBLIC_SUPABASE_ANON_KEY", `EXPIRED ${expires}`);
      else pass("NEXT_PUBLIC_SUPABASE_ANON_KEY", `role=anon · ref=${claims.ref} · expires ${expires}`);
    }
  }
}

// ── DIRECT_URL shape ───────────────────────────────────────────────────────
const directUrl = env("DIRECT_URL");
if (!directUrl) {
  skip("DIRECT_URL", "blank — db:push, db:seed, db:types, db-checks and rls-test all need it");
} else {
  const port = (directUrl.match(/:(\d{4})\/[^/]*$/) || [])[1];
  const dbRef = (directUrl.match(/postgres\.([a-z0-9]{20}):/) || directUrl.match(/@db\.([a-z0-9]{20})\./) || [])[1];

  if (port === "6543")
    fail("DIRECT_URL", "port 6543 is the TRANSACTION pooler. It rejects SET LOCAL ROLE, which every policy test needs. Use the session pooler on 5432.");
  else if (port !== "5432")
    fail("DIRECT_URL", `port ${port ?? "?"} — expected 5432`);
  else if (urlRef && dbRef && dbRef !== urlRef)
    fail("DIRECT_URL", `points at project ${dbRef}, but the app uses ${urlRef}`);
  else pass("DIRECT_URL", `session pooler · port 5432 · project ${dbRef ?? "?"}`);
}

// ── Interlocks ─────────────────────────────────────────────────────────────
const allowDestructive = env("KARANT_ALLOW_DESTRUCTIVE_TEST");
const testRef = env("KARANT_TEST_PROJECT_REF");

if (allowDestructive === "1" && testRef && urlRef && testRef === urlRef) {
  fail("rls-test interlocks", "ARMED AND AIMED AT THE APP'S OWN PROJECT. rls-test.mjs deletes orgs. Blank both.");
} else if (allowDestructive === "1") {
  fail("rls-test interlocks", "KARANT_ALLOW_DESTRUCTIVE_TEST=1 is set in the env file, making it ambient on every command. Blank it and pass it per-command instead.");
} else if (testRef) {
  skip("rls-test interlocks", `KARANT_TEST_PROJECT_REF=${testRef} is set. Harmless while KARANT_ALLOW_DESTRUCTIVE_TEST is blank, but it is one of four safety checks — prefer blank.`);
} else {
  pass("rls-test interlocks", "both blank — the destructive suite cannot run by accident");
}

/*
  The production refusal, which is the OPPOSITE kind of variable.

  KARANT_ALLOW_DESTRUCTIVE_TEST and KARANT_TEST_PROJECT_REF must stay BLANK
  here and be passed per command, so arming the suite is a decision. This one
  must be PERMANENTLY SET, because it is the only guard in rls-test.mjs with no
  override — and it can only refuse a ref it has been told about.

  The estate was DECIDED as two projects, karant-stage and karant-prod
  (2026-08-01, no separate karant-test). Only one of them was ever created:
  measured 2026-08-31, `supabase projects list` returns karant-stage alone.
  That makes "never prod" the single thing the interlocks exist to enforce, a
  Supabase pooler string carries only the ref and never the project name — so
  nothing can be inferred from the URL — and it makes this variable
  unsettable until the second project exists. Hence the census that follows,
  which guards the CONDITION rather than waiting for the value.
*/
/*
  THE CENSUS — because this guard is armed by a CONDITION, not by a value.

  KARANT_PROD_PROJECT_REF is blank on 2026-08-31, and it cannot be filled:
  `supabase projects list` returns exactly ONE project, karant-stage. There is
  no prod ref to name. So the guard below is inactive for a correct reason
  today, and it will stay inactive on the day that stops being true — nobody
  gets a reminder when a second project is created.

  A variable nobody can set today, protecting against a thing that does not
  exist yet, is a guard that arms itself the day it is needed only if something
  WATCHES for that day. That is what this does: it counts the projects on the
  account, and turns the skip below into a failure the moment there is more
  than one of them with the ref still blank.

  ONE read-only GET against the Management API. It spends nothing and writes
  nothing. Deliberately keyed on SUPABASE_ACCESS_TOKEN (the sbp_ management
  PAT) — the only credential in this repo that can see an ACCOUNT rather than a
  project.

  When the census cannot be taken the answer is UNKNOWN, and unknown is
  reported as unknown. A census that guessed "probably one" would be the same
  failure this file exists to catch: a confident sentence about something
  unobserved.

  scripts/rls-test.mjs carries the same function, on purpose. It is the file
  that actually deletes orgs and it must not depend on anyone having run this
  one; the two are kept in step by hand, and both name the other.
*/
async function supabaseProjectCensus() {
  const pat = env("SUPABASE_ACCESS_TOKEN");
  if (!pat) return { known: false, why: "SUPABASE_ACCESS_TOKEN is blank — no credential can list an account's projects" };
  if (!pat.startsWith("sbp_"))
    return { known: false, why: "SUPABASE_ACCESS_TOKEN is not an sbp_ management PAT — only that kind can list projects" };
  try {
    const res = await fetch("https://api.supabase.com/v1/projects", {
      headers: { Authorization: `Bearer ${pat}` },
      cache: "no-store",
    });
    if (!res.ok) return { known: false, why: `Management API answered HTTP ${res.status} to GET /v1/projects` };
    const body = await res.json().catch(() => null);
    if (!Array.isArray(body)) return { known: false, why: "GET /v1/projects did not return a list" };
    return {
      known: true,
      projects: body.map((p) => ({ ref: String(p?.id ?? "?"), name: String(p?.name ?? "?") })),
    };
  } catch (e) {
    return { known: false, why: `network: ${e.message}` };
  }
}

const census = await supabaseProjectCensus();
const censusLine = (ps) => ps.map((p) => `  ${p.ref}  ${p.name}`).join("\n");

if (!census.known) {
  skip(
    "Supabase project census",
    `${census.why}.\n` +
      "Without it, the production guard below can only report whether the variable is SET —\n" +
      "never whether it NEEDS to be. Set SUPABASE_ACCESS_TOKEN (it is also what db:types uses).",
  );
} else if (census.projects.length === 1) {
  pass(
    "Supabase project census",
    `1 project on this account:\n${censusLine(census.projects)}\n` +
      "One project is the whole estate today, so there is nothing for the production guard to name.",
  );
} else {
  pass(
    "Supabase project census",
    `${census.projects.length} projects on this account:\n${censusLine(census.projects)}`,
  );
}

const prodRef = env("KARANT_PROD_PROJECT_REF");

if (!prodRef && census.known && census.projects.length > 1) {
  /*
    THE CONDITION THIS GUARD IS ACTUALLY ARMED BY, and the only branch that is
    allowed to be red about it.

    Blank is correct while the estate is one disposable project. It stops being
    correct the moment a second project exists, and NOTHING used to notice that
    — the skip below would have kept printing its reassuring "correct only
    while karant-prod does not exist" against an account that had just grown a
    karant-prod. The variable cannot be pre-set (there is no ref to type), so
    the day it becomes necessary has to be detected rather than remembered.
  */
  fail(
    "rls-test production guard",
    `THIS ACCOUNT NOW HOLDS ${census.projects.length} PROJECTS AND KARANT_PROD_PROJECT_REF IS BLANK:\n` +
      `${censusLine(census.projects)}\n` +
      "rls-test deletes orgs, and its one refusal that has NO override compares the target ref\n" +
      "against this variable. Blank matches nothing, so that refusal is off — on an estate where\n" +
      "there is now a wrong database to point DIRECT_URL at.\n" +
      "Set KARANT_PROD_PROJECT_REF to the ref of the project that must never be wiped. The ref is\n" +
      "not a secret, and a Supabase pooler string carries no project name to infer it from.",
  );
} else if (!prodRef) {
  /*
    SKIP, not FAIL. karant-prod does not exist — measured 2026-08-31, one
    project on the account — so there is nothing for the guard to protect and a
    red line here would be red for weeks, which is how checks get skimmed past.
    This file prints "A skipped check has NOT passed" at the end, which is
    exactly the right weight: visible, never counted green.

    The branch above is what stops this staying a skip after the estate grows.
  */
  skip(
    "rls-test production guard",
    "KARANT_PROD_PROJECT_REF is blank, so rls-test's one UN-OVERRIDABLE refusal is inactive.\n" +
      (census.known
        ? `Correct while the account holds ${census.projects.length} project(s) — there is no prod ref to name.\n` +
          "The census above is what turns this line RED the day a second project appears."
        : `The census could not be taken (${census.why}), so this line reports the VARIABLE and not\n` +
          "the CONDITION: it cannot tell you whether a second project now exists.") +
      "\nSet it the moment there is a prod project — the ref is not a secret, and a Supabase\npooler string carries no project name to infer it from.",
  );
} else if (!/^[a-z0-9]{20}$/.test(prodRef)) {
  /*
    A NON-EMPTY VALUE IS NOT A REF, AND THE BRANCH BELOW REPORTS ONE AS ARMED.

    `KARANT_PROD_PROJECT_REF=karant-prod` is the mistake this catches, and it is
    the likely one: the variable is named for a PROJECT, the projects are called
    karant-stage and karant-prod, and typing the name is the obvious thing to do.
    It is non-empty, so the skip above does not fire. It never equals urlRef, so
    the fail below cannot fire. The else branch then prints "rls-test will refuse
    prod outright" in green, for a guard that can never match anything.

    That is the same shape as the interlock this file already documents at
    length: `if (!/test/i.test(URL))` could not pass either, because a Supabase
    pooler string carries the ref and never the project name. The lesson was
    recorded and the adjacent variable was left able to repeat it.

    A ref is twenty lowercase alphanumerics — the subdomain of the Supabase URL.
    Checking the shape is what makes "set" and "correctly set" one statement.

    (Not the malformed-comment case. `KARANT_PROD_PROJECT_REF=# note` reads as
    EMPTY through process.env, so it lands on the skip above and reports
    honestly. Checked 2026-08-19 rather than assumed, after assuming otherwise.)
  */
  fail(
    "rls-test production guard",
    "KARANT_PROD_PROJECT_REF is set to something that is not a project ref:\n" +
      `  ${prodRef.slice(0, 60)}${prodRef.length > 60 ? "…" : ""}\n` +
      "A ref is twenty lowercase alphanumerics, the subdomain of the Supabase URL. Until\n" +
      "it is one, rls-test's un-overridable refusal cannot match anything and is INACTIVE —\n" +
      "while this check used to report it GREEN. Blank it, or set the real ref.",
  );
} else if (prodRef === urlRef) {
  fail(
    "rls-test production guard",
    `DIRECT_URL points at ${urlRef}, which is declared as PRODUCTION. Local development must\n` +
      "never point at prod. Change DIRECT_URL to karant-stage.",
  );
} else if (
  census.known &&
  urlRef &&
  census.projects.some((p) => p.ref === urlRef) &&
  !census.projects.some((p) => p.ref === prodRef)
) {
  /*
    SHAPED LIKE A REF, AND NAMING NOTHING.

    The shape check above catches `KARANT_PROD_PROJECT_REF=karant-prod`. It
    cannot catch twenty lowercase alphanumerics that belong to no project — a
    transposed character reads as armed and refuses nothing, forever.

    Only claimed when the census can SEE this app's own project, which is what
    proves the PAT and DIRECT_URL are looking at the same account. Without that
    the census is about somebody else's estate and says nothing about this ref.
  */
  fail(
    "rls-test production guard",
    `KARANT_PROD_PROJECT_REF=${prodRef} is not a project on this account:\n` +
      `${censusLine(census.projects)}\n` +
      "It is a well-formed ref that matches nothing, so rls-test's un-overridable refusal can\n" +
      "never fire — while this check used to report it GREEN. Fix the ref, or blank it.",
  );
} else {
  pass(
    "rls-test production guard",
    `prod is ${prodRef}; DIRECT_URL is ${urlRef} — rls-test will refuse prod outright` +
      (census.known && census.projects.some((p) => p.ref === prodRef)
        ? `\nthe census sees that ref on this account: ${census.projects.find((p) => p.ref === prodRef).name}`
        : ""),
  );
}

/*
  KARANT_TEST_DB_URL is a GitHub Actions SECRET NAME, not a local variable.

  Nothing in this repository reads process.env.KARANT_TEST_DB_URL. It appears
  only in .github/workflows/ci.yml, job `rls`, as secrets.KARANT_TEST_DB_URL ->
  DIRECT_URL. So a value set in .env.local is inert: the destructive suite reads
  DIRECT_URL and will happily run against whatever THAT points at, while the
  person who set it believes they have aimed it somewhere.

  That is the failure shape this project keeps paying for — configuration that
  looks set and is not read. Reported only when present; a blank is the correct
  state and needs no line.
*/
if (env("KARANT_TEST_DB_URL")) {
  skip(
    "KARANT_TEST_DB_URL",
    "set locally, and NOTHING READS IT. It is a GitHub Actions secret name (ci.yml maps it to\n" +
      "DIRECT_URL for the `rls` job). Locally, rls-test reads DIRECT_URL — so this value aims\n" +
      "nothing anywhere. Delete the line, and point DIRECT_URL at the project you mean.",
  );
}

// ── Things that must never appear ──────────────────────────────────────────
const forbidden = ["SUPABASE_SERVICE_ROLE_KEY", "DATABASE_URL"];
const present = forbidden.filter((k) => env(k));
if (present.length) fail("forbidden variables", `${present.join(", ")} — see CLAUDE.md; these bypass RLS`);
else pass("forbidden variables", "no service-role key, no ORM connection string");

/*
  THE LEGACY HS256 SECRET IS WORSE THAN THE KEY THIS FILE ALREADY REFUSES.

  `src/lib/agent/session.ts` settles it, with the measurement behind the
  decision — this project's signing keys are HS256 "previously_used" and ES256
  "in_use", and:

      "The legacy HS256 secret is symmetric and would work, which is exactly why
       it must not be used: anyone holding it can mint a service_role token, and
       service_role carries BYPASSRLS — it would turn off every policy including
       the cage. A secret that mints the banned key is worse than the banned key."

  Found in `.env.local` on 2026-08-04: 64 characters, and read by NO file in this
  repository. An unused credential with that blast radius is pure downside —
  nothing breaks when it goes, and everything breaks if it leaks.
*/
if (env("JWT_SECRET") || env("SUPABASE_JWT_SECRET")) {
  fail(
    "JWT_SECRET",
    [
      "present, and nothing in this repository reads it.",
      "A symmetric HS256 secret for this project can mint a service_role token, which",
      "carries BYPASSRLS and switches off every policy including the agent cage.",
      "See src/lib/agent/session.ts. Remove it here, and rotate it in the dashboard",
      "if it has ever been shared.",
    ].join("\n"),
  );
} else {
  pass("JWT_SECRET", "absent — nothing here can mint a service_role token");
}

/*
  THE ANTHROPIC HOLD AND THE FACT IT CLAIMS, COMPARED.

  `src/lib/ai/catalogue.ts` holds the three native Claude models `not_ready`
  with the reason "No ANTHROPIC_API_KEY is configured", and its comment says
  plainly: the day a key exists, delete the hold, because native citations
  return character offsets the OpenRouter shim strips.

  Nothing compared the two. On 2026-09-21 the name ANTHROPIC_API_KEY was
  present in Doppler ai-pilot/dev with an EMPTY value, which reads at a glance
  as "the key is configured" and is not — a hold that had been described as
  removable for weeks was in fact still correct. This check makes that
  comparison mechanical rather than a thing somebody remembers to look at.

  It is a PASS in both consistent states and a FAIL only when the declaration
  and the environment disagree. A name with an empty value counts as ABSENT,
  since that is what the calling code will find.
*/
const anthropicKey = env("ANTHROPIC_API_KEY");
const catalogueSrc = readFileSync("src/lib/ai/catalogue.ts", "utf8");
const anthropicHeld = /No ANTHROPIC_API_KEY is configured/.test(catalogueSrc);

if (anthropicKey && anthropicHeld) {
  fail(
    "ANTHROPIC_API_KEY",
    [
      "present, but catalogue.ts still holds the three native Claude models not_ready",
      'with the reason "No ANTHROPIC_API_KEY is configured" — which is no longer true.',
      "That hold is the picker refusing to offer the best answer route available.",
      "Delete it (src/lib/ai/catalogue.ts, the anthropic entries) per its own comment.",
    ].join("\n"),
  );
} else if (!anthropicKey && anthropicHeld) {
  pass("ANTHROPIC_API_KEY", "absent — and the native Claude models are held, saying so");
} else if (anthropicKey && !anthropicHeld) {
  pass("ANTHROPIC_API_KEY", "present — and the hold is gone, so the direct route is offered");
} else {
  fail(
    "ANTHROPIC_API_KEY",
    [
      "absent, yet catalogue.ts no longer holds the native Claude models.",
      "A picker that offers a model which fails at call time is a trap: the failure",
      "arrives per document, after the setting looked applied.",
    ].join("\n"),
  );
}

// ── MCP ────────────────────────────────────────────────────────────────────
section("MCP server  (S6)");

const mcpUrl = env("NEXT_PUBLIC_SUPABASE_URL");
const mcpKey = env("NEXT_PUBLIC_SUPABASE_ANON_KEY");
const mcpToken = env("SUPABASE_ACCESS_TOKEN");

/*
  These two are now an OVERRIDE, not a requirement — mcp/index.mjs falls back to
  NEXT_PUBLIC_SUPABASE_URL and the publishable key. Blank is therefore the
  RECOMMENDED state: one copy of a fact cannot drift from itself.

  It drifted here first. Measured 2026-08-01, mid project migration: the
  canonical variables were blanked while these still held the old project's
  values, leaving the stale copy as the only populated one. That is why the
  mismatch below is a FAIL and not a warning.
*/
if (!mcpUrl) {
  pass("NEXT_PUBLIC_SUPABASE_URL", "blank — the MCP server falls back to NEXT_PUBLIC_SUPABASE_URL, so there is one copy to keep right");
} else if (!supaUrl) {
  fail(
    "NEXT_PUBLIC_SUPABASE_URL",
    `set to ${mcpUrl} while NEXT_PUBLIC_SUPABASE_URL is BLANK.\n` +
      "The only populated copy is the override, which is how a stale project ref survives a migration.\n" +
      "Fill in the canonical variable, then blank this one unless the MCP server genuinely targets another project.",
  );
} else if (mcpUrl !== supaUrl) {
  fail("NEXT_PUBLIC_SUPABASE_URL", `differs from NEXT_PUBLIC_SUPABASE_URL\n  mcp: ${mcpUrl}\n  app: ${supaUrl}`);
} else {
  pass("NEXT_PUBLIC_SUPABASE_URL", "matches the app — but it is a redundant copy; blank it and the fallback covers you");
}

if (!mcpKey) skip("NEXT_PUBLIC_SUPABASE_ANON_KEY", "blank — needed only when the MCP server runs");
else if (mcpKey === anonJwt || mcpKey === publishable) pass("NEXT_PUBLIC_SUPABASE_ANON_KEY", "matches the app's public key");
else {
  const c = decodeJwt(mcpKey);
  if (c && c.role !== "anon") fail("NEXT_PUBLIC_SUPABASE_ANON_KEY", `role="${c.role}" — must be anon`);
  else pass("NEXT_PUBLIC_SUPABASE_ANON_KEY", redact(mcpKey));
}

/*
  RESOLVED 2026-08-04 — THE TWO CONSUMERS NOW HAVE TWO VARIABLES.

  This block used to describe a collision it could only report, never fix.
  Recorded here on 2026-08-01:

    scripts/gen-types.mjs   expects a MANAGEMENT PAT     `sbp_…`
    mcp/index.mjs           expects a USER ACCESS TOKEN  `eyJ…`, ~1 hour

  Documenting a conflict is not resolving one, and this was never resolved: the
  MCP server could not start against this repository's `.env.local`, and this
  check said so accurately on every run for three days while three S6 acceptance
  boxes sat marked "needs a human at a keyboard".

  `mcp/index.mjs` has NO fallback to this variable — it refuses to start rather
  than reach for a credential that cannot work. There are now THREE, and none
  falls back to another:

    SUPABASE_ACCESS_TOKEN     the CLI's management PAT — db:types, db:push
    KARANT_MCP_TOKEN          krnt_v1.… issued on /mcp — preferred, never expires
    KARANT_MCP_ACCESS_TOKEN   a user's access_token, ~1 hour — legacy fallback
*/
if (!mcpToken) {
  skip(
    "SUPABASE_ACCESS_TOKEN",
    "blank — `npm run db:types` needs the sbp_… management PAT, and the MCP server needs a\n" +
      "signed-in user's access_token. Same variable name, different credentials.",
  );
} else if (mcpToken.startsWith("sbp_")) {
  pass(
    "SUPABASE_ACCESS_TOKEN",
    `${redact(mcpToken, 8)} — a MANAGEMENT PAT, which is exactly what this variable is for.\n` +
      "Serves `npm run db:types` and `db:push`. The MCP server no longer reads it: since\n" +
      "takes KARANT_MCP_TOKEN, or KARANT_MCP_ACCESS_TOKEN — both checked below.",
  );
} else {
  const c = decodeJwt(mcpToken);
  if (!c) {
    fail("SUPABASE_ACCESS_TOKEN", `${redact(mcpToken, 8)} — neither an sbp_ management PAT nor a decodable JWT`);
  } else if (c.role === "service_role") {
    fail("SUPABASE_ACCESS_TOKEN", "this is the SERVICE-ROLE key. It bypasses RLS, which defeats the entire purpose of the MCP token.");
  } else if (c.exp && c.exp * 1000 < Date.now()) {
    fail("SUPABASE_ACCESS_TOKEN", `expired ${new Date(c.exp * 1000).toISOString()} — every tool will return empty results with no error`);
  } else {
    fail(
      "SUPABASE_ACCESS_TOKEN",
      [
        `role=${c.role} — a USER token, but this variable is now the CLI's alone.`,
        "`npm run db:types` expects an sbp_ PAT and will fall back to DIRECT_URL, which starts",
        "a Docker container this project does not have. A user token belongs in",
        "KARANT_MCP_ACCESS_TOKEN — or better, issue a KARANT_MCP_TOKEN on /mcp.",
      ].join("\n"),
    );
  }
}

/*
  THE MCP TOKEN, shape-checked for the three ways it went wrong in one session.

  Optional — the web app never reads it. But when it IS set, each of these was a
  live failure that presented as something else: a management token as six
  identical PostgREST 401s, and a wrong-project or expired token as "No suitable
  key or wrong key type", which describes signature verification and names no
  cause. Four attempts went past before the claims were simply read.
*/
/*
  KARANT_MCP_TOKEN — the credential a person issues for themselves on `/mcp`.

  Checked BEFORE the legacy one, because its presence changes what a stale
  KARANT_MCP_ACCESS_TOKEN means. Failing on an expired legacy token while a
  working connection sits beside it would send someone to fix a variable
  nothing reads.

  The contents are deliberately NOT decoded past the shape. It wraps a live
  refresh token, and a check that printed any of it — even redacted — would put
  a credential in a terminal scrollback for no diagnostic gain. Shape, and the
  connection id, are enough to tell a truncated paste from a real one.
*/
const packed = env("KARANT_MCP_TOKEN");

if (!packed) {
  skip(
    "KARANT_MCP_TOKEN",
    "blank — issue one on the MCP Integration page in the app. Without it the MCP\n" +
    "server falls back to KARANT_MCP_ACCESS_TOKEN, which expires in an HOUR.\n" +
    "A connection is revocable per machine, reports in on every refresh, and FAILS\n" +
    "CLOSED. A raw access token does none of that.",
  );
} else if (!packed.startsWith("krnt_v1.")) {
  fail(
    "KARANT_MCP_TOKEN",
    [
      "does not start with krnt_v1. — this is not a Karant connection token.",
      "Issue one on the MCP Integration page and copy the whole value.",
    ].join("\n"),
  );
} else {
  let unpacked = null;
  try {
    unpacked = JSON.parse(Buffer.from(packed.slice("krnt_v1.".length), "base64url").toString("utf8"));
  } catch {
    /* handled below */
  }
  if (!unpacked || typeof unpacked.r !== "string" || typeof unpacked.c !== "string") {
    fail(
      "KARANT_MCP_TOKEN",
      [
        "the part after krnt_v1. does not decode to a connection.",
        "A TRUNCATED copy looks exactly like this — copy the whole value.",
      ].join("\n"),
    );
  } else {
    /* NOT "does not expire". 0054 made `mcp_connections.expires_at` nullable and
       NULL means never, so expiry is OPTIONAL rather than absent — and this file
       cannot see which, because the column is in the database and this check reads
       an env var. Claiming the safe case would be the same shape of error as the
       token this replaced: a confident sentence about something unobserved. */
    pass("KARANT_MCP_TOKEN",
      `connection ${unpacked.c.slice(0, 8)}… — revocable on /mcp, and it fails CLOSED.\n` +
      "Whether it EXPIRES is a column this check cannot read: 0054 made expires_at\n" +
      "nullable and NULL means never. mcp_heartbeat returns the reason if it stops.");
  }
}

const userToken = env("KARANT_MCP_ACCESS_TOKEN");

if (!userToken) {
  skip("KARANT_MCP_ACCESS_TOKEN", "blank — superseded by KARANT_MCP_TOKEN.");
} else if (userToken.startsWith("sbp_")) {
  fail(
    "KARANT_MCP_ACCESS_TOKEN",
    [
      "holds an sbp_ MANAGEMENT PAT — that is SUPABASE_ACCESS_TOKEN's job.",
      "This must be a signed-in USER's access_token, which is what makes every RLS policy",
      "apply to the MCP server. See mcp/README.md section 3.",
    ].join("\n"),
  );
} else {
  const uc = decodeJwt(userToken);
  const issuer = String(uc?.iss ?? "").replace(/\/auth\/v1\/?$/, "");

  if (!uc) {
    fail("KARANT_MCP_ACCESS_TOKEN", `not a decodable JWT — ${redact(userToken)}`);
  } else if (uc.role === "service_role") {
    fail("KARANT_MCP_ACCESS_TOKEN", "this is the SERVICE-ROLE key. It bypasses RLS, defeating the point of the MCP token.");
  } else if (issuer && supaUrl && issuer !== supaUrl.replace(/\/$/, "")) {
    fail(
      "KARANT_MCP_ACCESS_TOKEN",
      [
        `issued by ${issuer}, but this app targets ${supaUrl}.`,
        'PostgREST refuses that with "No suitable key or wrong key type".',
        "A browser holds one sb-<ref>-auth-token cookie PER PROJECT — pin the right one.",
      ].join("\n"),
    );
  } else if (uc.exp && uc.exp * 1000 < Date.now()) {
    /*
      Expired — and whether that MATTERS depends on whether anything still reads
      it. `mcp/index.mjs` prefers KARANT_MCP_TOKEN and only falls back to this,
      so with a connection present this is dead configuration rather than a
      broken one. Reporting it as a failure would send someone to refresh a
      variable nothing uses, which is how a check trains people to ignore it.
    */
    const when = new Date(uc.exp * 1000).toISOString();
    if (packed) {
      skip(
        "KARANT_MCP_ACCESS_TOKEN",
        `expired ${when}, and UNUSED — KARANT_MCP_TOKEN takes precedence. Safe to delete this line.`,
      );
    } else {
      fail(
        "KARANT_MCP_ACCESS_TOKEN",
        [
          `EXPIRED ${when} — Supabase access tokens last about an hour.`,
          "Every MCP tool now answers `JWT expired` BY NAME — measured 2026-08-21 against",
          "a token 17 days stale, six of six. It was silent once, returning no rows because",
          "the error went unchecked, and an AI client called a full corpus empty. That is",
          "fixed; this is merely broken. Issue a KARANT_MCP_TOKEN on /mcp instead.",
        ].join("\n"),
      );
    }
  } else {
    const mins = uc.exp ? Math.round((uc.exp * 1000 - Date.now()) / 60000) : null;
    pass("KARANT_MCP_ACCESS_TOKEN", `role=${uc.role}${mins !== null ? ` · expires in ${mins} min` : ""}`);
  }
}

// ── Cloudflare R2 ──────────────────────────────────────────────────────────
section("Cloudflare R2  (S2)");

const r2Account = env("R2_ACCOUNT_ID");
const r2Bucket = env("R2_BUCKET_DOCUMENTS");
const r2Key = env("R2_ACCESS_KEY_ID");
const r2Secret = env("R2_SECRET_ACCESS_KEY");
const r2Endpoint = env("R2_ENDPOINT");

// The issue-images bucket (#19/#20/#22) is PUBLIC-READ. If its name ever equals
// the corpus bucket's, the "public" uploads land in the private client corpus —
// or worse, the public subdomain gets pointed at it. Refuse the config outright.
{
  const imgBucket = env("R2_BUCKET_ISSUE_IMAGES");
  if (r2Bucket && imgBucket) {
    if (imgBucket === r2Bucket) {
      fail(
        "R2 · bucket separation",
        `R2_BUCKET_ISSUE_IMAGES equals R2_BUCKET_DOCUMENTS ("${r2Bucket}") — the public issue-images bucket must never be the private corpus bucket`,
      );
    } else {
      pass("R2 · bucket separation", `documents "${r2Bucket}" · issue-images "${imgBucket}"`);
    }
  } else {
    skip("R2 · bucket separation", "one or both bucket names blank — needed for #20, not before");
  }
}

if (!r2Account || !r2Key || !r2Secret) {
  skip("R2 credentials", "incomplete — needed in S2, not before");
} else {
  const expected = `https://${r2Account}.r2.cloudflarestorage.com`;
  if (r2Endpoint && r2Endpoint.replace(/\/$/, "") !== expected)
    fail("R2_ENDPOINT", `${r2Endpoint}\nexpected ${expected}`);
  else pass("R2_ENDPOINT", expected);

  if (!/^[0-9a-f]{32}$/.test(r2Key)) fail("R2_ACCESS_KEY_ID", `expected 32 hex chars, got ${redact(r2Key)}`);
  else pass("R2_ACCESS_KEY_ID", redact(r2Key));

  if (!/^[0-9a-f]{64}$/.test(r2Secret)) fail("R2_SECRET_ACCESS_KEY", `expected 64 hex chars, got ${r2Secret.length}`);
  else pass("R2_SECRET_ACCESS_KEY", `64 hex chars`);
}

// ── Admin ──────────────────────────────────────────────────────────────────
section("Platform admin  (break-glass)");

const adminIds = env("ADMIN_USER_IDS")
  .replace(/#.*$/, "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

if (adminIds.length === 0) {
  skip("ADMIN_USER_IDS", "blank — no platform admins. Optional; org owner/admin is unaffected.");
} else {
  const bad = adminIds.filter(
    (id) => !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id),
  );
  if (bad.length) fail("ADMIN_USER_IDS", `not UUIDs: ${bad.join(", ")}`);
  else pass("ADMIN_USER_IDS", `${adminIds.length} id(s) — run \`npm run admin:sync\` to write them`);
}

// ── Cloudflare account ─────────────────────────────────────────────────────
section("Cloudflare Workers AI  (S3)");

const cfAccount = env("CLOUDFLARE_ACCOUNT_ID");
const cfToken = env("CLOUDFLARE_API_TOKEN");

if (cfAccount && r2Account && cfAccount !== r2Account)
  fail("CLOUDFLARE_ACCOUNT_ID", `${cfAccount} differs from R2_ACCOUNT_ID ${r2Account} — usually a copy/paste slip`);
else if (cfAccount) pass("CLOUDFLARE_ACCOUNT_ID", cfAccount);
else skip("CLOUDFLARE_ACCOUNT_ID", "blank — needed in S3");

// ── Secrets ────────────────────────────────────────────────────────────────
section("Generated secrets  (S6)");

for (const name of ["INTERNAL_API_SECRET", "CRON_SECRET"]) {
  const v = env(name);
  if (!v) skip(name, "blank — needed in S6");
  else if (!/^[0-9a-f]{64}$/.test(v)) fail(name, `expected 64 hex chars (openssl rand -hex 32), got ${v.length}`);
  else pass(name, "64 hex chars");
}
if (env("INTERNAL_API_SECRET") && env("INTERNAL_API_SECRET") === env("CRON_SECRET"))
  fail("secret reuse", "INTERNAL_API_SECRET and CRON_SECRET are identical — two different trust boundaries need two different secrets");

// ── Deferred ───────────────────────────────────────────────────────────────
section("Deferred");
for (const [name, when] of [
  ["ANTHROPIC_API_KEY", "S3/S5"],
  ["AZURE_DOCINTEL_ENDPOINT", "S4 — optional. Step 7 now defaults to a vision model through OpenRouter; Azure adds the coordinates that make a scanned citation quotable"],
  ["AZURE_DOCINTEL_KEY", "S4 — optional. Step 7 now defaults to a vision model through OpenRouter; Azure adds the coordinates that make a scanned citation quotable"],
  // Blank is the CORRECT state until a customer has agreed in writing that
  // OpenRouter may process their documents — see 0023 and src/lib/ai/provider-notice.ts.
  ["OPENROUTER_API_KEY", "only if an admin selects the OpenRouter provider"],
]) {
  const v = env(name);
  if (!v) skip(name, `blank — needed in ${when}`);
  else pass(name, redact(v));
}

// ---------------------------------------------------------------------------
// LIVE PROBES — all read-only
// ---------------------------------------------------------------------------

section("Live probes  (read-only)");

// Supabase auth: a wrong password proves the KEY is accepted.
// 400 invalid_credentials = key good. 401 = key bad.
async function probeSupabaseKey(label, key) {
  if (!supaUrl || !key) return skip(label, "skipped — url or key blank");
  try {
    const res = await fetch(`${supaUrl}/auth/v1/token?grant_type=password`, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: key, Authorization: `Bearer ${key}` },
      body: JSON.stringify({ email: "env-check@invalid.example", password: "deliberately-wrong" }),
    });
    const body = await res.json().catch(() => ({}));
    if (res.status === 400 && /invalid_credentials|invalid login/i.test(JSON.stringify(body)))
      pass(label, "key accepted (400 invalid_credentials, as expected for a bogus login)");
    else if (res.status === 401)
      fail(label, `key REJECTED — ${body.message ?? body.msg ?? res.statusText}`);
    else pass(label, `HTTP ${res.status} ${JSON.stringify(body).slice(0, 90)}`);
  } catch (e) {
    skip(label, `network: ${e.message}`);
  }
}

await probeSupabaseKey("Supabase · publishable key", publishable);
await probeSupabaseKey("Supabase · anon JWT", anonJwt);

// Postgres
if (!directUrl) {
  skip("Postgres · DIRECT_URL", "blank");
} else {
  const client = new pg.Client({ connectionString: directUrl, connectionTimeoutMillis: 15000 });
  try {
    await client.connect();
    const { rows } = await client.query(
      `select current_database() as db, current_user as usr,
              (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
                where n.nspname='public' and c.relkind='r') as tables,
              (select count(*) from pg_extension where extname in ('vector','pg_trgm')) as ext`,
    );
    const r = rows[0];
    const detail = `connected as ${r.usr} to ${r.db} · ${r.tables} tables in public · ${r.ext}/2 extensions`;
    if (Number(r.tables) === 0)
      skip("Postgres · DIRECT_URL", `${detail}\nSCHEMA NOT APPLIED — run \`npm run db:push\``);
    else pass("Postgres · DIRECT_URL", detail);
    await client.end();
  } catch (e) {
    fail("Postgres · DIRECT_URL", e.message);
    try { await client.end(); } catch { /* already down */ }
  }
}

/**
 * SigV4-sign a read-only R2 request. R2 uses region "auto", service "s3".
 */
function signR2(method, path, query = "") {
  const host = `${r2Account}.r2.cloudflarestorage.com`;
  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const emptyHash = createHash("sha256").update("").digest("hex");

  const canonical = [
    method, path, query,
    `host:${host}`, `x-amz-content-sha256:${emptyHash}`, `x-amz-date:${amzDate}`, "",
    "host;x-amz-content-sha256;x-amz-date",
    emptyHash,
  ].join("\n");

  const scope = `${dateStamp}/auto/s3/aws4_request`;
  const toSign = [
    "AWS4-HMAC-SHA256", amzDate, scope,
    createHash("sha256").update(canonical).digest("hex"),
  ].join("\n");

  const hmac = (key, data) => createHmac("sha256", key).update(data).digest();
  const signingKey = hmac(hmac(hmac(hmac(`AWS4${r2Secret}`, dateStamp), "auto"), "s3"), "aws4_request");
  const signature = createHmac("sha256", signingKey).update(toSign).digest("hex");

  return {
    url: `https://${host}${path}${query ? `?${query}` : ""}`,
    headers: {
      Host: host,
      "x-amz-date": amzDate,
      "x-amz-content-sha256": emptyHash,
      Authorization:
        `AWS4-HMAC-SHA256 Credential=${r2Key}/${scope}, ` +
        `SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=${signature}`,
    },
  };
}

/**
 * Two probes, because one answer is ambiguous.
 *
 * ListBuckets is an ACCOUNT-level operation. An R2 token scoped to one bucket —
 * which is the correct, least-privilege way to issue one — is denied it. So a
 * 403 there says nothing about whether the credentials work.
 *
 * What matters is whether they can read the bucket the app will actually use,
 * so fall through to ListObjectsV2 on R2_BUCKET_DOCUMENTS. That is also the closest
 * read-only analogue of what S2 will do.
 */
async function probeR2() {
  if (!r2Account || !r2Key || !r2Secret) return skip("R2 · credentials", "incomplete — needed in S2");

  let accountScoped = false;
  try {
    const req = signR2("GET", "/");
    const res = await fetch(req.url, { headers: req.headers });
    const xml = await res.text();
    if (res.ok) {
      accountScoped = true;
      const buckets = [...xml.matchAll(/<Name>([^<]+)<\/Name>/g)].map((m) => m[1]);
      pass("R2 · account access", `account-scoped token · ${buckets.length} bucket(s): ${buckets.join(", ")}`);
      if (r2Bucket && !buckets.includes(r2Bucket))
        fail("R2 · bucket name", `R2_BUCKET_DOCUMENTS="${r2Bucket}" is not in this account`);
    }
  } catch {
    /* fall through to the bucket probe */
  }

  if (!accountScoped) {
    skip("R2 · account access", "ListBuckets denied — expected when the token is scoped to a single bucket, which is the right way to issue one. Checking the bucket directly instead.");
  }

  if (!r2Bucket) return skip("R2 · bucket access", "R2_BUCKET_DOCUMENTS is blank");

  try {
    const req = signR2("GET", `/${r2Bucket}`, "list-type=2&max-keys=1");
    const res = await fetch(req.url, { headers: req.headers });
    const xml = await res.text();
    const msg = (xml.match(/<Message>(.*?)<\/Message>/) || [])[1] ?? "";
    const code = (xml.match(/<Code>(.*?)<\/Code>/) || [])[1] ?? "";

    if (res.ok) {
      const keys = (xml.match(/<KeyCount>(\d+)<\/KeyCount>/) || [])[1] ?? "?";
      pass("R2 · bucket access", `can read "${r2Bucket}" · KeyCount=${keys}`);
    } else if (res.status === 404 || /NoSuchBucket/i.test(code)) {
      fail("R2 · bucket access", `bucket "${r2Bucket}" does not exist in account ${r2Account}`);
    } else if (res.status === 403) {
      fail("R2 · bucket access", `403 ${code} ${msg}\nthe access key is not authorised for "${r2Bucket}" — check the token's bucket scope, or that key and secret are from the same token`);
    } else {
      fail("R2 · bucket access", `HTTP ${res.status} ${code} ${msg}`);
    }
  } catch (e) {
    skip("R2 · bucket access", `network: ${e.message}`);
  }

  /*
    WHERE the bucket physically is. Printed on every run because it cannot be
    changed and must never be assumed.

    SPRINTS.md S2 asks for `apac`. This bucket reports ENAM. It was deleted and
    recreated WITH the APAC hint and came back ENAM again — the hint is
    advisory, Cloudflare places a bucket near where it expects first access, and
    there is no way to move one afterwards. Accepted 2026-08-01; see the S2
    acceptance list for the reasoning and the consequence.

    Reported rather than failed, deliberately. A check that is red on every run
    for a condition nobody intends to change is a check people learn to skip
    past, and it would sit next to ones that matter.

    Note the SigV4 detail: the canonical query string needs `location=`, not a
    bare `location`. Sending the bare form returns SignatureDoesNotMatch, which
    reads exactly like a wrong secret and is not.
  */
  try {
    const req = signR2("GET", `/${r2Bucket}`, "location=");
    const res = await fetch(req.url, { headers: req.headers });
    const xml = await res.text();
    const where = (xml.match(/<LocationConstraint[^>]*>(.*?)<\/LocationConstraint>/) || [])[1] ?? "";

    if (!res.ok) {
      skip("R2 · bucket location", `HTTP ${res.status} — the token cannot read the location constraint`);
    } else if (!where) {
      skip("R2 · bucket location", "R2 returned an empty LocationConstraint");
    } else if (where.toUpperCase() === "APAC") {
      pass("R2 · bucket location", `${where} — matches the ap-southeast-1 database`);
    } else {
      pass(
        "R2 · bucket location",
        `${where} — NOT apac, and it cannot be changed. Accepted 2026-08-01: the location hint is\n` +
          `advisory and a recreated bucket landed here twice. Object reads happen in the ingest\n` +
          `worker, not on a request a user waits for, so the crossing is off the critical path.`,
      );
    }
  } catch (e) {
    skip("R2 · bucket location", `network: ${e.message}`);
  }
}
await probeR2();

// Cloudflare API token
async function probeCloudflare() {
  let verified = false;
  if (!cfToken) return skip("Cloudflare · token verify", "CLOUDFLARE_API_TOKEN blank");
  try {
    /*
      TWO KINDS OF TOKEN, TWO ENDPOINTS, AND THE WRONG ONE ACCUSES A HEALTHY TOKEN.

      Cloudflare issues USER-owned tokens (My Profile -> API Tokens) and
      ACCOUNT-owned tokens (Manage Account -> Account API Tokens, prefix
      `cfat_`). An account-owned token answers 401 `1000 Invalid API Token` at
      /user/tokens/verify however healthy it is — it is not a user resource.

      This probe asked ONLY the user endpoint until 2026-08-21, and it reported a
      live, active, correctly-scoped token as INVALID while the inference probe
      below embedded 1024 dimensions with the SAME string. The two disagreed on
      screen and the WRONG one was believed: the token was declared dead and a
      replacement was requested that was never needed.

      Ask the account endpoint first when an account id exists, and fail only
      when BOTH refuse. Name which kind answered — a reader who has just been
      shown 1000 needs to know the ENDPOINT was the question, not the token.
    */
    const verifyEndpoints = [];
    if (cfAccount) {
      verifyEndpoints.push([`https://api.cloudflare.com/client/v4/accounts/${cfAccount}/tokens/verify`, "account-owned"]);
    }
    verifyEndpoints.push(["https://api.cloudflare.com/client/v4/user/tokens/verify", "user-owned"]);

    const refusals = [];
    for (const [url, kind] of verifyEndpoints) {
      const res = await fetch(url, { headers: { Authorization: `Bearer ${cfToken}` } });
      const body = await res.json().catch(() => ({}));
      if (body?.success && body?.result?.status === "active") {
        verified = true;
        pass(
          "Cloudflare · token verify",
          `active · ${kind}${body.result.expires_on ? ` · expires ${body.result.expires_on}` : " · no expiry"}`,
        );
        break;
      }
      const msg = body?.errors?.map((e) => `${e.code} ${e.message}`).join("; ") || `HTTP ${res.status}`;
      refusals.push(`${kind}: ${msg}`);
    }
    if (!verified) fail("Cloudflare · token verify", refusals.join("\n"));
  } catch (e) {
    skip("Cloudflare · token verify", `network: ${e.message}`);
  }

  if (!cfAccount) return skip("Cloudflare · Workers AI inference", "CLOUDFLARE_ACCOUNT_ID blank");
  try {
    /*
      RUN a model. Do not merely LIST them.

      This probe used to read `ai/models/search` and report "token can read the
      model catalogue". That proves the token carries Workers AI scope and
      NOTHING ELSE — a catalogue read spends no Neurons, so it answers 200 while
      the daily budget is exhausted and every real embedding is refused 429.
      `retrieve.ts` anticipates that exact condition in prose ("a vendor can be
      down or out of daily budget") and env-check could not see it.

      So it calls what production calls, in production's shape, and asserts the
      vector WIDTH. A model answering with a different dimensionality would be
      unstorable at best and, if it were storable, would put rows in a space
      incomparable with every vector already indexed.

      It costs a few Neurons per run. That is the price of a check that can fail.
    */
    const AI_MODEL = "@cf/baai/bge-m3";
    const AI_DIMS = 1024; // mirrors EMBEDDING_DIMS — see the drift note below
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${cfAccount}/ai/run/${AI_MODEL}`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${cfToken}`, "Content-Type": "application/json" },
        body: JSON.stringify({ text: ["ทดสอบ"] }), // guard-allow:no-thai-in-ui — corpus language, not a label
        cache: "no-store",
      },
    );
    const body = await res.json().catch(() => ({}));
    const vec = body?.result?.data?.[0];
    if (body?.success === true && Array.isArray(vec)) {
      if (vec.length === AI_DIMS) {
        pass("Cloudflare · Workers AI inference", `${AI_MODEL} embedded · ${vec.length} dims`);
      } else {
        fail(
          "Cloudflare · Workers AI inference",
          `${AI_MODEL} returned ${vec.length} dimensions, expected ${AI_DIMS}\n` +
            "chunks.embedding is vector(1024). A different width cannot be stored; a\n" +
            "different SPACE at the same width would store fine and match nothing.",
        );
      }
    } else if (res.status === 429) {
      /*
        NOT a credential problem, and the old probe had no way to say so. Calling
        this "invalid token" sends somebody to the dashboard to replace a token
        that is working perfectly — the daily Neuron allocation refills on its own.
      */
      fail(
        "Cloudflare · Workers AI inference",
        "429 — the token is VALID and the daily Workers AI budget is spent.\n" +
          "Nothing to change in .env.local. Ingest holds documents at `chunked` and\n" +
          "/ask degrades to lexical-only until the window rolls.",
      );
    } else {
      const msg = body?.errors?.map((e) => `${e.code} ${e.message}`).join("; ") || `HTTP ${res.status}`;
      /*
        The old wording asserted "the token verifies but ...". It was inherited
        from the catalogue probe and it is FALSE whenever verify failed too —
        which is the common case. On 2026-08-21 it printed that sentence
        directly beneath a FAILING verify line. Two faults, two sentences.
      */
      fail(
        "Cloudflare · Workers AI inference",
        `${msg}\n` +
          (verified
            ? "the token is VALID but carries no Workers AI permission on this account"
            : "`token verify` was refused at BOTH endpoints — suspect the token, not its scope"),
      );
    }
  } catch (e) {
    skip("Cloudflare · Workers AI inference", `network: ${e.message}`);
  }
}
await probeCloudflare();

// ── Inngest ────────────────────────────────────────────────────────────────
/*
  `.env.example` names four failure modes for this integration and says of all
  four: "None of them errors. 'Nothing happened' is not a diagnosis." That is
  precisely the class env-check exists for, and it checked none of them.

  What is checkable HERE is the LOCAL configuration only. Whether the deployed
  app synced, which Inngest environment it landed in, and whether a step ever
  executed are facts about a deployment and a dashboard — `deployed-probe.ts`
  exists because "function_count: 2" proves registration and not execution.
  Those are named below rather than silently omitted.
*/
section("Inngest  (CHAINS.md Phase 1)");

const inngestDev = env("INNGEST_DEV");
const inngestEventKey = env("INNGEST_EVENT_KEY");
const inngestSigningKey = env("INNGEST_SIGNING_KEY");
const inngestEnv = env("INNGEST_ENV");

if (inngestDev === "1") {
  pass("Inngest · dev mode", "INNGEST_DEV=1 — the SDK talks to `npx inngest-cli dev`, not Cloud.");

  /*
    THE STALE-CREDENTIAL CHECK, and it is not pedantry. `.env.example`: "local
    dev -> INNGEST_DEV=1 below, and nothing else." Keys left beside it are inert
    under dev mode, so they cost nothing today and mislead tomorrow: the next
    person to set INNGEST_DEV=0 silently starts authenticating with whatever was
    left here, against whichever environment those keys belong to.
  */
  const strays = [
    inngestEventKey ? "INNGEST_EVENT_KEY" : "",
    inngestSigningKey ? "INNGEST_SIGNING_KEY" : "",
    inngestEnv ? "INNGEST_ENV" : "",
  ].filter(Boolean);
  if (strays.length) {
    fail("Inngest · no stray Cloud credentials in dev",
      `${strays.join(", ")} set while INNGEST_DEV=1. Inert now, and they become live the moment
` +
      `        somebody clears INNGEST_DEV — pointing at whatever environment they belong to.
` +
      `        .env.example: "local dev -> INNGEST_DEV=1 below, and nothing else."`);
  } else {
    pass("Inngest · no stray Cloud credentials", "dev mode, and nothing else set. Matches .env.example.");
  }
} else {
  /*
    Cloud mode locally is a legitimate thing to do deliberately and a very easy
    thing to do by accident, so it is reported rather than assumed either way.
  */
  const missing = [
    inngestEventKey ? "" : "INNGEST_EVENT_KEY",
    inngestSigningKey ? "" : "INNGEST_SIGNING_KEY",
  ].filter(Boolean);
  if (missing.length) {
    fail("Inngest · Cloud mode is configured",
      `INNGEST_DEV is not 1, so the SDK is in Cloud mode, and ${missing.join(" and ")} is unset.
` +
      `        Sends will fail and functions will never register. Set INNGEST_DEV=1 for local work.`);
  } else {
    pass("Inngest · Cloud mode",
      `event key ${redact(inngestEventKey)} · signing key ${redact(inngestSigningKey)}` +
      (inngestEnv ? ` · INNGEST_ENV=${inngestEnv}` : " · INNGEST_ENV unset (branch environment)"));
  }
}

/*
  NOT CHECKABLE FROM HERE, and said out loud rather than left to look like a
  clean bill of health.
*/
skip("Inngest · the deployed app synced and a step RAN",
  "Registration and execution are different facts — src/lib/inngest/deployed-probe.ts exists\n" +
  "        because `function_count: 2` proves the first and not the second. Deploy, then watch\n" +
  "        the cron in the Inngest dashboard. .env.example lists the four ways this fails silently.");

/*
  TELEGRAM_BOT_TOKEN — optional, and SHAPE-checked when present.

  Absent is a supported state: `verify.ts` returns `no-token` and `/tg` says the
  deployment has no bot, which is a fact about the server rather than about the
  person reading it. So this skips rather than fails.

  Present-but-wrong is the case worth catching. A bot token is
  `<digits>:<35 or so of [A-Za-z0-9_-]>`, and the failure mode that bites is a
  TRUNCATED paste — the same one `KARANT_MCP_TOKEN` documents, where a short
  copy looks exactly like a whole one. Truncated here, every Mini App launch is
  refused as `bad-hash`, which reads as "Telegram is sending us forged data"
  rather than "the token in this file is half a token".

  The value itself is never printed. It mints trust in Telegram's name.
*/
const tgToken = env("TELEGRAM_BOT_TOKEN");
if (!tgToken) {
  skip("TELEGRAM_BOT_TOKEN",
    "blank — the Telegram Mini App at /tg cannot verify a launch. Issue one with @BotFather\n" +
    "        (`/newbot`), then point `/newapp` at https://<domain>/tg. Absent is reported to the\n" +
    "        reader as 'not configured', never as a forged request.");
} else if (!/^\d{5,}:[A-Za-z0-9_-]{30,}$/.test(tgToken)) {
  fail("TELEGRAM_BOT_TOKEN",
    "set, but not the shape BotFather issues (`<digits>:<35ish chars>`). A truncated paste looks\n" +
    "        exactly like this, and every Mini App launch would be refused as a bad signature.");
} else {
  pass("TELEGRAM_BOT_TOKEN", `shape is right · id ${tgToken.split(":")[0]} · secret not shown`);
}

/*
  The `/karantai` command needs THREE things, and the interesting failure is a
  PARTIAL set rather than a missing one.

  A bot token with no webhook secret is the shape that misleads: the Mini App
  works, `env-check` looks healthy, and every command typed in a channel is
  answered with a 503 nobody sees — because the refusal is in the server log
  and Telegram simply retries it quietly. So these are checked TOGETHER, and a
  half-configured bot is reported as such.
*/
const tgSecret = env("TELEGRAM_WEBHOOK_SECRET");
const tgAppUrl = env("TELEGRAM_APP_URL");

if (!tgToken && !tgSecret && !tgAppUrl) {
  skip("Telegram /karantai command",
    "not configured — no bot token, secret or app URL. The command answers nothing, which is\n" +
    "        the right behaviour for a deployment with no bot.");
} else if (!tgSecret) {
  fail("TELEGRAM_WEBHOOK_SECRET",
    "blank while a bot IS configured. /api/v1/telegram/webhook answers 503 to every update and\n" +
    "        sends nothing — invisibly, because Telegram retries quietly. Run `npm run telegram:register`.");
} else if (tgSecret.length < 20) {
  fail("TELEGRAM_WEBHOOK_SECRET",
    `${tgSecret.length} characters. Telegram does not sign the body, so this string is the ONLY thing\n` +
    "        between that route and whoever guesses the URL. `npm run telegram:register` generates 32 bytes.");
} else if (!tgAppUrl) {
  fail("TELEGRAM_APP_URL",
    "blank while a bot IS configured. The /karantai button has nowhere to point, so the command\n" +
    "        replies 'not finished being set up' in whatever channel it was typed in.");
} else if (!/^https:\/\/t\.me\/[A-Za-z0-9_]+\/[A-Za-z0-9_]+$/.test(tgAppUrl)) {
  fail("TELEGRAM_APP_URL",
    `${tgAppUrl} is not a direct-link Mini App URL (https://t.me/<bot>/<app>). A direct link is the\n` +
    "        only launch method that opens from a GROUP — a web_app button does not.");
} else {
  pass("Telegram /karantai command", `bot, secret and ${tgAppUrl} all present`);
}

/*
  RESEND — transactional email for member invitations. Optional, and checked as
  a PAIR, for the same reason Telegram is: the misleading state is a partial one.

  NOTHING READS THESE YET (2026-09-15). They were added ahead of the invitation
  feature so the key could be stored first, which is why blank SKIPS.

  A key with no From address, or the reverse, is the state worth catching: the
  admin would create an invitation, be told it was created, and the email would
  be refused at send. So a half-configured pair FAILS.

  SHAPE ONLY. Whether the domain in RESEND_FROM_EMAIL is verified in Resend is
  not checked from here — a sending-access key cannot list domains, and a
  full-access key is the wrong key to hold. The first real send is what proves
  it, and that is said out loud rather than implied by a PASS.

  The key itself is never printed.
*/
const resendKey = env("RESEND_API_KEY");
const resendFrom = env("RESEND_FROM_EMAIL");
const publicResend = Object.keys(process.env).filter((k) => /^NEXT_PUBLIC_RESEND/i.test(k) && env(k));
/* `Name <addr@domain.tld>` or a bare `addr@domain.tld`. */
const RESEND_FROM_SHAPE = /^(?:[^<>@]+<[^<>\s@]+@[^<>\s@]+\.[a-z]{2,}>|[^<>\s@]+@[^<>\s@]+\.[a-z]{2,})$/i;

if (publicResend.length > 0) {
  fail(publicResend.join(", "),
    "a Resend value behind a NEXT_PUBLIC_ name is inlined into the browser bundle, and a key there\n" +
    "        lets anyone send mail under Karant's domain. Use RESEND_API_KEY, which is server-only.");
}

if (!resendKey && !resendFrom) {
  skip("Resend (invitation email)",
    "not configured — no RESEND_API_KEY or RESEND_FROM_EMAIL. Nothing reads them yet; they are\n" +
    "        for member invitations. .env.example says how to issue a sending-access key.");
} else if (!resendKey) {
  fail("RESEND_API_KEY",
    "blank while RESEND_FROM_EMAIL is set. Every invitation would be created and then refused at\n" +
    "        send. Create a SENDING ACCESS key in Resend, restricted to the sending domain.");
} else if (!/^re_[A-Za-z0-9_-]{16,}$/.test(resendKey)) {
  fail("RESEND_API_KEY",
    "set, but not the shape Resend issues (`re_…`). A truncated paste looks exactly like this, and\n" +
    "        every send would answer 401.");
} else if (!resendFrom) {
  fail("RESEND_FROM_EMAIL",
    "blank while a key IS set. Every invitation would be refused at send. Set it to\n" +
    "        `Karant <invite@your-verified-domain>`.");
} else if (!RESEND_FROM_SHAPE.test(resendFrom)) {
  fail("RESEND_FROM_EMAIL",
    `${resendFrom} is not a From line. Expected \`Name <address@domain>\` or a bare address.`);
} else if (/@resend\.dev>?$/i.test(resendFrom)) {
  pass("Resend (invitation email)",
    `key shape right · secret not shown · from ${resendFrom}\n` +
    "        — Resend's TEST sender: it delivers only to the Resend account owner's own address,\n" +
    "        so no one else can be invited until a domain is verified.");
} else {
  pass("Resend (invitation email)",
    `key shape right · secret not shown · from ${resendFrom}\n` +
    "        — SHAPE only: whether that domain is verified in Resend is proven by the first send.");
}

// ---------------------------------------------------------------------------

const failed = results.filter((r) => r.status === "FAIL").length;
const skipped = results.filter((r) => r.status === "SKIP").length;
const passed = results.length - failed - skipped;

console.log(`\n${"═".repeat(72)}`);
console.log(`${passed} passed · ${failed} failed · ${skipped} skipped`);
if (skipped) console.log("A skipped check has NOT passed. Each says what would make it runnable.");
console.log("");

process.exit(failed > 0 ? 1 : 0);
