/**
 * demo-preflight — the automated half of the Thursday demo dry-run.
 *
 * docs/record/home-carry/demo-dry-run.md is THE script; this file checks only
 * the MACHINERY it depends on — credentials, vendor credit, the app answering,
 * sign-in, the demo org's data preconditions, the chain-creation door, and the
 * three demo-ops artifacts. It proves THE MACHINERY ANSWERED at the moment it
 * ran — never that the demo will land. The performance half (talk track,
 * timing, the F8/F11 phrasings, one visual pass through the browser) stays
 * human, and so does pressing Propose: /api/chains/propose is cookie-transport
 * only (middleware excludes only api/v1 and api/factory-v2), so the paid step
 * the sponsor asked for can only be rehearsed by a person in a browser.
 *
 * Auth: GoTrue password sign-in as the stage owner (KARANT_DRIVE_EMAIL /
 * KARANT_DRIVE_PASSWORD, aliases KARANT_TEST_USER_*), with v2-drive.mjs's
 * captcha fallback — the service key mints a magic-link hash and never touches
 * PostgREST; the session it yields is an ordinary user session, RLS fully on.
 * Every data read goes through PostgREST as that user. NEVER the service key.
 *
 * Writes: NOTHING in the demo org, ever. The one optional write
 * (KARANT_PREFLIGHT_PROPOSE=1) creates a single $0 `planning` chain in the
 * karant-team org only — tenant zero, never shown on stage.
 *
 *   doppler run --project ai-pilot --config dev -- node scripts/demo-preflight.mjs
 *
 * A refusal (missing env) prints NO summary line; results end with
 * `SUMMARY demo-preflight <passed>/<total>` per scripts/lib/summary.mjs.
 */
import { readFileSync, existsSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { summary } from "./lib/summary.mjs";
import { GATE_POLICY } from "../src/lib/answer/gate.ts";

/* Doppler (process.env) wins; .env.local fills only what Doppler did not set,
   so the documented `doppler run --` command is authoritative. */
const env = (() => {
  const merged = { ...process.env };
  try {
    for (const l of readFileSync(".env.local", "utf8").split(/\r?\n/)) {
      if (!l || l.startsWith("#") || !l.includes("=")) continue;
      const i = l.indexOf("=");
      const k = l.slice(0, i).trim();
      if (!merged[k]) merged[k] = l.slice(i + 1).trim().replace(/^['"]|['"]$/g, "");
    }
  } catch { /* no file — doppler-only is fine */ }
  return merged;
})();

const APP = (env.KARANT_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
const SUPABASE_URL = env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY =
  env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

/* Below this the demo's own "verify balance Sunday night" line has already
   failed: trail 1 cost $0.86 and the propose step is budgeted $0.10–0.30, so
   $2 keeps one full walk plus propose plus headroom for a retry. */
const CREDIT_FLOOR_USD = 2;

/* The demo's fixtures, from demo-dry-run.md and the seeded stage database. */
const DEMO_PROJECT_SLUG = "hello-workflow";
const FIXTURE_CHAIN_ID = "9d6fab48-0336-4fa2-8268-ad42b59693f3";
const KARANT_TEAM_ORG_ID = "a1000000-0000-4000-8000-000000000004"; // tenant zero — the ONLY org this script may write in
const ARTIFACTS = [
  "docs/reports/demo-arc.md",
  "docs/reports/demo-leave-behind.md",
  "docs/reports/demo-objections.md",
];

/* ---- refusal: no summary line, exit non-zero ---- */
const missing = [];
if (!SUPABASE_URL) missing.push("NEXT_PUBLIC_SUPABASE_URL");
if (!SUPABASE_KEY) missing.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or _ANON_KEY)");
if (!env.OPENROUTER_API_KEY) missing.push("OPENROUTER_API_KEY");
if (missing.length) {
  console.error(
    `demo-preflight: refusing — missing env: ${missing.join(", ")}.\n` +
      "Run under Doppler: doppler run --project ai-pilot --config dev -- node scripts/demo-preflight.mjs",
  );
  process.exit(2);
}

let passed = 0, failed = 0, skipped = 0;
const check = (name, state, detail) => {
  if (state === "PASS") passed++; else if (state === "FAIL") failed++; else skipped++;
  const colour = state === "PASS" ? "\x1b[32m" : state === "FAIL" ? "\x1b[31m" : "\x1b[33m";
  console.log(`  ${colour}${state}\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`);
};

console.log("\ndemo-preflight — the machinery under docs/record/home-carry/demo-dry-run.md");
console.log(`app: ${APP} · stage: ${SUPABASE_URL}\n`);

/* ---- 1 · OpenRouter credit (the vendor-402 sharp edge) ---- */
try {
  const res = await fetch("https://openrouter.ai/api/v1/credits", {
    headers: { authorization: `Bearer ${env.OPENROUTER_API_KEY}` },
  });
  const body = await res.json().catch(() => null);
  const d = body?.data;
  if (!res.ok || typeof d?.total_credits !== "number") {
    check("openrouter credit readable", "FAIL", `HTTP ${res.status} ${body?.error?.message ?? ""}`.trim());
  } else {
    const remaining = d.total_credits - (d.total_usage ?? 0);
    check(
      `openrouter credit >= $${CREDIT_FLOOR_USD}`,
      remaining >= CREDIT_FLOOR_USD ? "PASS" : "FAIL",
      `remaining $${remaining.toFixed(2)} (bought $${d.total_credits.toFixed(2)}, used $${(d.total_usage ?? 0).toFixed(2)})`,
    );
  }
} catch (e) {
  check("openrouter credit readable", "FAIL", e.message);
}

/* ---- 2 · deployment reachable ---- */
const get = async (path) => {
  try {
    const res = await fetch(`${APP}${path}`, { redirect: "follow" });
    return { status: res.status, body: await res.text() };
  } catch (e) {
    return { status: 0, body: e?.cause?.message ?? e.message };
  }
};
const landing = await get("/");
check("landing answers 200", landing.status === 200 ? "PASS" : "FAIL",
  landing.status ? `GET ${APP}/ -> ${landing.status}` : `GET ${APP}/ -> ${landing.body}`);
const openapi = await get("/api/v1/openapi.json");
let openapiOk = false;
try { openapiOk = openapi.status === 200 && !!JSON.parse(openapi.body).openapi; } catch { /* not JSON */ }
check("/api/v1/openapi.json answers 200 with a spec", openapiOk ? "PASS" : "FAIL",
  openapi.status ? `-> ${openapi.status}` : `-> ${openapi.body}`);

/* ---- 3 · sign in as the demo user (the same account step 2 of the script uses) ---- */
const email = env.KARANT_DRIVE_EMAIL ?? env.KARANT_TEST_USER_EMAIL;
const password = env.KARANT_DRIVE_PASSWORD ?? env.KARANT_TEST_USER_PASSWORD;
let token = null;
let supabase = null;
if (!email || !password) {
  check("sign in as the demo user", "SKIP",
    "KARANT_DRIVE_EMAIL/_PASSWORD not in the environment — not inventing credentials; data checks below skip too");
} else {
  supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (data?.session) {
    token = data.session.access_token;
    check("sign in as the demo user", "PASS", `password grant, GoTrue session for ${email}`);
  } else if (error?.message?.includes("captcha") && env.SUPABASE_SERVICE_ROLE_KEY) {
    /* v2-drive.mjs's captcha fallback, verbatim in shape: scripts/ territory
       only; the key mints a magic-link hash and never touches PostgREST. */
    const res = await fetch(`${SUPABASE_URL}/auth/v1/admin/generate_link`, {
      method: "POST",
      headers: {
        apikey: env.SUPABASE_SERVICE_ROLE_KEY,
        authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ type: "magiclink", email }),
    });
    const link = await res.json().catch(() => null);
    if (res.ok && link?.hashed_token) {
      const { data: verified, error: verifyError } = await supabase.auth.verifyOtp({
        type: "magiclink", token_hash: link.hashed_token,
      });
      if (verified?.session) {
        token = verified.session.access_token;
        check("sign in as the demo user", "PASS",
          `password grant is captcha-gated (the browser will satisfy it on stage); magic-link exchange verified ${email}`);
      } else {
        check("sign in as the demo user", "FAIL", `magic-link exchange refused: ${verifyError?.message ?? "no session"}`);
      }
    } else {
      check("sign in as the demo user", "FAIL", `admin generate_link refused: ${link?.msg ?? res.status}`);
    }
  } else {
    check("sign in as the demo user", "FAIL", `sign-in refused: ${error?.message ?? "no session"}`);
  }
}

/* PostgREST as the signed-in user — RLS answers, never the service key. */
const rest = async (path) => {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${token}`, prefer: "count=exact" },
  });
  return { status: res.status, rows: await res.json().catch(() => null), range: res.headers.get("content-range") };
};

/* ---- 4 · demo org data preconditions ---- */
let demoProject = null;
if (!token) {
  check("demo project + org visible", "SKIP", "no session (see sign-in above)");
  check("demo project has indexed chunks", "SKIP", "no session");
  check("coverage gate answers on the demo project", "SKIP", "no session");
  check(`fixture chain ${FIXTURE_CHAIN_ID.slice(0, 8)} present`, "SKIP", "no session");
} else {
  const proj = await rest(`projects?slug=eq.${DEMO_PROJECT_SLUG}&select=id,name,org_id,orgs(slug)`);
  demoProject = proj.rows?.[0] ?? null;
  check("demo project + org visible", demoProject ? "PASS" : "FAIL",
    demoProject
      ? `project "${DEMO_PROJECT_SLUG}" ${demoProject.id} in org "${demoProject.orgs?.slug ?? demoProject.org_id}"`
      : `PostgREST ${proj.status}: no project with slug ${DEMO_PROJECT_SLUG} visible to this user`);

  if (demoProject) {
    const chunks = await rest(`chunks?project_id=eq.${demoProject.id}&select=id&limit=1`);
    const count = Number(chunks.range?.split("/")[1] ?? NaN);
    check("demo project has indexed chunks", Number.isFinite(count) && count > 0 ? "PASS" : "FAIL",
      `chunk count = ${Number.isFinite(count) ? count : `unreadable (${chunks.status})`}`);

    /* check_coverage is LANGUAGE sql STABLE (0002) — a free read, no model. */
    const cov = await fetch(`${SUPABASE_URL}/rest/v1/rpc/check_coverage`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ p_project_id: demoProject.id }),
    });
    const covRow = (await cov.json().catch(() => null))?.[0];
    /*
      Report the CLASSIFIED verdict, never raw (ready, reason) side by side.
      gate.ts's header is the law here: "BRANCH ON reason === 'ok'. NEVER ON
      ready" — two of the three refusing states carry ready=true, so printing
      the pair invites exactly the misreading this script's first run made
      (filed and closed 2026-09-01: a documented trap re-discovered as an
      "oddity"). `ready` is pipeline health; `reason` is the coverage story.

      READ FROM GATE_POLICY, NOT RESTATED. This used to spell the verdict out
      per reason, and by 2026-09-15 it said "commercial questions PENDING" for
      a state that holds EVERY question. A second copy of a policy is a second
      policy.
    */
    const cell = covRow && Object.hasOwn(GATE_POLICY, covRow.reason) ? GATE_POLICY[covRow.reason] : undefined;
    const covVerdict = !covRow
      ? ""
      : !cell
        ? `unrecognised reason ${covRow.reason} — every question refuses`
        : `${covRow.reason}: commercial questions ${cell.commercial.toUpperCase()} · ` +
          `other questions ${cell.nonCommercial.toUpperCase()}` +
          (cell.commercial === "absent" ? " — the refusal is the demo's magic moment" : "");
    check("coverage gate answers on the demo project", covRow && typeof covRow.ready === "boolean" ? "PASS" : "FAIL",
      covRow
        ? `gate verdict: ${covVerdict} · ${covRow.docs_embedded}/${covRow.docs_total} docs embedded`
        : `rpc check_coverage -> ${cov.status}`);
  } else {
    check("demo project has indexed chunks", "SKIP", "no demo project row");
    check("coverage gate answers on the demo project", "SKIP", "no demo project row");
  }

  const fx = await rest(`run_chains?id=eq.${FIXTURE_CHAIN_ID}&select=id,status,position`);
  const fxRow = fx.rows?.[0];
  check(`fixture chain ${FIXTURE_CHAIN_ID.slice(0, 8)} present`, fxRow ? "PASS" : "FAIL",
    fxRow ? `status=${fxRow.status} — the abort-line exhibit exists` : `PostgREST ${fx.status}: fixture chain not visible`);
}

/* ---- 5 · propose-step machinery, karant-team org ONLY ---- */
if (!token) {
  check("chain door answers a well-formed refusal", "SKIP", "no session");
  check("chain creation exercised in karant-team", "SKIP", "no session");
} else {
  /* The free half: the bearer chain door must refuse an empty projectId with a
     sentence, BEFORE any write (createChain validates before its insert). This
     writes nothing anywhere. */
  const refusal = await fetch(`${APP}/api/v1/chains`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ projectId: "", prompt: "preflight — expects a refusal, writes nothing" }),
  });
  const refusalBody = await refusal.json().catch(() => null);
  const wellFormed = refusal.status === 400 && refusalBody?.ok === false && typeof refusalBody?.message === "string";
  check("chain door answers a well-formed refusal", wellFormed ? "PASS" : "FAIL",
    `POST /api/v1/chains {projectId:""} -> ${refusal.status} ok=${refusalBody?.ok} "${refusalBody?.message ?? ""}" (refused before any write)`);

  /* The opt-in half: one real $0 `planning` chain in KARANT-TEAM ONLY. Off by
     default because it writes a row (no model call, no money — Propose itself
     costs $0.10–0.30 and is cookie-transport only, so it stays human). */
  if (env.KARANT_PREFLIGHT_PROPOSE === "1") {
    /* Membership first: the stage demo user lives in test-org only (measured
       2026-09-01 — karant-team belongs to Anak's own account), and RLS hiding
       tenant zero from this user is correct, not a fault. Nothing safe to
       write against -> SKIP with the reason, never a write anywhere else. */
    const teamOrg = await rest(`orgs?id=eq.${KARANT_TEAM_ORG_ID}&select=id,slug`);
    const teamProj = teamOrg.rows?.[0]
      ? await rest(`projects?org_id=eq.${KARANT_TEAM_ORG_ID}&select=id,slug&limit=1`)
      : { rows: [] };
    const tp = teamProj.rows?.[0];
    if (!teamOrg.rows?.[0]) {
      check("chain creation exercised in karant-team", "SKIP",
        `org ${KARANT_TEAM_ORG_ID} (karant-team) is not visible to ${email} — RLS working; the write-path canary needs an account that is a member of tenant zero`);
    } else if (!tp) {
      check("chain creation exercised in karant-team", "FAIL",
        `karant-team is visible but holds no project — nothing safe to create against`);
    } else {
      const created = await fetch(`${APP}/api/v1/chains`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({
          projectId: tp.id,
          prompt: `demo-preflight ${new Date().toISOString()} — a $0 planning row in tenant zero; never started, never proposed`,
        }),
      });
      const createdBody = await created.json().catch(() => null);
      check("chain creation exercised in karant-team", createdBody?.ok ? "PASS" : "FAIL",
        createdBody?.ok
          ? `chain ${createdBody.chainId} created in project "${tp.slug}" — status planning, $0, karant-team only`
          : `-> ${created.status} ${createdBody?.message ?? ""}`);
    }
  } else {
    check("chain creation exercised in karant-team", "SKIP",
      "KARANT_PREFLIGHT_PROPOSE=1 not set — would write one $0 planning chain in karant-team (never the demo org); Propose itself ($0.10–0.30, cookie-only) stays human");
  }
}

/* ---- 6 · the three demo-ops artifacts ---- */
for (const path of ARTIFACTS) {
  check(`artifact ${path}`, existsSync(path) ? "PASS" : "FAIL",
    existsSync(path) ? `${readFileSync(path, "utf8").length} chars` : "missing");
}

console.log(
  "\nWhat this run proved: the machinery above answered at run time. What it can" +
    "\nnever prove: that the demo lands — the talk track, the F8/F11 phrasings, the" +
    "\npropose button, and one visual pass through both tabs stay human.\n",
);
summary({ name: "demo-preflight", passed, failed, skipped });
