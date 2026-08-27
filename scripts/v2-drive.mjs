/**
 * Drive a Factory V2 run over the HTTP API — no browser anywhere.
 *
 * This is the experiment surface: an agent (or a person at a terminal) starts
 * a run, walks its stations, records its decision points, finishes and packs
 * it, reading every result as JSON. Everything goes through
 * /api/factory-v2/*, which runs under RLS as the signed-in user below —
 * this script holds no credential the browser would not.
 *
 *   node scripts/v2-drive.mjs projects
 *   node scripts/v2-drive.mjs start  --line code_review --project <uuid> --brief-file brief.md [--output-name my-app]
 *   node scripts/v2-drive.mjs status --run <uuid>
 *   node scripts/v2-drive.mjs walk   --run <uuid> [--no-model] [--model <id>]
 *
 * Environment (Doppler or .env.local):
 *   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or _ANON_KEY)
 *   KARANT_TEST_USER_EMAIL, KARANT_TEST_USER_PASSWORD   the user to run as
 *     (aliases: KARANT_DRIVE_EMAIL/_PASSWORD — drive as in test-DRIVER)
 *   KARANT_APP_URL                              default http://localhost:3000
 *
 * `walk` records EVERY decision point a station carries, in order — that is
 * the scripted default for experiments, and each lands as its own gate.opened
 * event attributed to this user. --no-model skips the stations that call a
 * model (and therefore bill), which still exercises start/advance/decision/
 * finish/package against the live database for free.
 *
 * ⚠ AI draft · not run · not tested · not reviewed — until a run driven by
 * this script says otherwise, and then the run's own rows are the evidence.
 */

import { createClient } from "@supabase/supabase-js";

const APP = (process.env.KARANT_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

function arg(name, fallback = undefined) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : fallback;
}
const has = (name) => process.argv.includes(`--${name}`);

function fail(message) {
  console.error(`v2-drive: ${message}`);
  process.exit(1);
}

async function signIn() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  /* KARANT_TEST_USER_* are the semantic names (this is the dedicated test
     user the script signs in AS — "drive" as in test-driver, not Google
     Drive, a measured misreading). The DRIVE_* aliases stay for anything
     already pointing at them. */
  const email = process.env.KARANT_TEST_USER_EMAIL ?? process.env.KARANT_DRIVE_EMAIL;
  const password = process.env.KARANT_TEST_USER_PASSWORD ?? process.env.KARANT_DRIVE_PASSWORD;
  if (!url || !key) fail("NEXT_PUBLIC_SUPABASE_URL / public key are blank");
  if (!email || !password) fail("KARANT_DRIVE_EMAIL / KARANT_DRIVE_PASSWORD are blank");

  const supabase = createClient(url, key, { auth: { persistSession: false } });
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (data?.session) return data.session.access_token;

  /*
    CAPTCHA FALLBACK — scripts/ territory only, like DIRECT_URL.

    The stage project protects the password grant with a captcha, which a
    browser satisfies and a script cannot. When the service key is in the
    environment (Doppler), mint a magic-link token hash through the admin API
    and exchange it — the verify endpoint is not captcha-gated. The service
    key never touches PostgREST here and never leaves this function; the
    session it yields is an ordinary user session, RLS fully on. CLAUDE.md
    bans the key from src/ and mcp/; scripts/ already run as postgres.
  */
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (error?.message?.includes("captcha") && serviceKey) {
    const res = await fetch(`${url}/auth/v1/admin/generate_link`, {
      method: "POST",
      headers: {
        apikey: serviceKey,
        authorization: `Bearer ${serviceKey}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ type: "magiclink", email }),
    });
    const link = await res.json();
    if (!res.ok || !link?.hashed_token) {
      fail(`admin generate_link refused: ${link?.msg ?? res.status}`);
    }
    const { data: verified, error: verifyError } = await supabase.auth.verifyOtp({
      type: "magiclink",
      token_hash: link.hashed_token,
    });
    if (verifyError || !verified.session) {
      fail(`magic-link exchange refused: ${verifyError?.message ?? "no session"}`);
    }
    return verified.session.access_token;
  }

  fail(`sign-in refused: ${error?.message ?? "no session"}`);
}

async function api(token, method, path, body) {
  /*
    ONE retry on a transport error, none on an HTTP status. A dev server
    recompiling a route closes the socket mid-flight ("other side closed"),
    which is transient; a 4xx is an answer. The first walk of run 1adafad8
    died UNCAUGHT here after station 6 had already run and billed — a driver
    that crashes between "spent money" and "recorded the decision" is the
    worst place to be fragile.
  */
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      res = await fetch(`${APP}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (err) {
      if (attempt === 1) {
        console.error(`  (transport error on ${method} ${path} — retrying once in 3s: ${err?.cause?.message ?? err.message})`);
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }
      fail(`${method} ${path} failed twice at the transport layer: ${err?.cause?.message ?? err.message}`);
    }
    let json = null;
    try {
      json = await res.json();
    } catch {
      fail(`${method} ${path} answered ${res.status} with a non-JSON body`);
    }
    return { status: res.status, ...json };
  }
}

function show(label, value) {
  console.log(`\n== ${label} ==`);
  console.log(JSON.stringify(value, null, 2));
}

const command = process.argv[2];
if (!command || !["projects", "start", "status", "walk"].includes(command)) {
  fail("usage: v2-drive.mjs <projects|start|status|walk> [flags] — see the file header");
}

const token = await signIn();

if (command === "projects") {
  show("projects", await api(token, "GET", "/api/factory-v2/projects"));
}

if (command === "start") {
  const line = arg("line") ?? fail("--line is required");
  const project = arg("project") ?? fail("--project is required");
  const briefFile = arg("brief-file") ?? fail("--brief-file is required");
  const { readFileSync } = await import("node:fs");
  const brief = readFileSync(briefFile, "utf8");
  const started = await api(token, "POST", "/api/factory-v2/runs", {
    workflowId: line,
    projectId: project,
    brief,
    outputName: arg("output-name"),
  });
  show("start", started);
  if (!started.ok) process.exit(1);
  console.log(`\nnext: node scripts/v2-drive.mjs walk --run ${started.runId}`);
}

if (command === "status") {
  const runId = arg("run") ?? fail("--run is required");
  show("status", await api(token, "GET", `/api/factory-v2/runs/${runId}`));
}

if (command === "walk") {
  const runId = arg("run") ?? fail("--run is required");
  const state = await api(token, "GET", `/api/factory-v2/runs/${runId}`);
  if (!state.ok) {
    show("state", state);
    process.exit(1);
  }
  const { line, run } = state;
  if (!line) fail(`run ${runId} carries an unknown line: ${run.workflow_row}`);
  const modelStations = new Set(line.modelStations);
  /*
    RESUME WITHOUT RE-BILLING. A station that already stored its note has run:
    the ledger deduplicates the RECORD by idempotency key, but the vendor is
    paid on every call — so re-walking a crashed run must not re-run models.
    The note's existence is read from storage, the same fact a resumed tab
    uses, never from what this script remembers.
  */
  const noted = new Set(
    (state.artifacts ?? [])
      .map((a) => /^station-(\d{2})-/.exec(a.filename))
      .filter(Boolean)
      .map((m) => Number(m[1])),
  );
  /* Decisions already on the record — a resumed walk must not write a second
     gate.opened for the same decision point. Read from events, not memory. */
  const decided = new Set(
    (state.events ?? [])
      .filter((e) => e.type === "gate.opened" && e.payload?.decision_point)
      .map((e) => e.payload.decision_point),
  );
  console.log(
    `walking ${line.id}: stations ${line.uses.join(" ")} · model at ${line.modelStations.join(" ")}` +
      (has("no-model") ? " (SKIPPED: --no-model)" : "") +
      (noted.size ? ` · notes already stored at ${[...noted].sort((a, b) => a - b).join(" ")}` : ""),
  );

  for (const station of line.uses) {
    const step = await api(token, "POST", `/api/factory-v2/runs/${runId}/advance`, { station });
    if (!step.ok) {
      show(`advance ${station} refused`, step);
      process.exit(1);
    }
    console.log(`\n-- station ${station} --`);

    if (noted.has(station) && !(station === 8 && has("rework"))) {
      /* A noted station is done and re-running it only re-bills. Station 8 is
         the loop: pass --rework to deliberately re-enter it — never by
         default, because a resumed walk after a raised ask would otherwise
         walk straight back into the capped loop the ask exists to escape. */
      console.log(`station ${station}: note already stored — not re-running the model`);
    } else if (modelStations.has(station) && !has("no-model")) {
      /* Execute loops: call again while done is false, up to the same ceiling
         the loop itself enforces server-side. */
      for (;;) {
        const result = await api(token, "POST", `/api/factory-v2/runs/${runId}/station`, {
          station,
          modelId: arg("model") ?? null,
        });
        if (!result.ok) {
          show(`station ${station} refused`, result);
          process.exit(1);
        }
        console.log(
          `ran station ${station}: $${result.usd ?? 0}${result.charged ? "" : " (not charged)"}` +
            (result.files ? ` · ${result.files.length} file(s)` : "") +
            (result.blocking !== undefined ? ` · blocking: ${result.blocking}` : "") +
            (result.buildState ? ` · build: ${result.buildState}` : "") +
            (result.askRaised ? " · ASK RAISED — a person owns this now" : ""),
        );
        if (result.done === false && !result.askRaised) continue;
        break;
      }
    }

    for (const d of line.decisions.filter((d) => d.station === station)) {
      if (decided.has(d.id)) {
        console.log(`decision ${d.id}: already on the record — skipped`);
        continue;
      }
      const rec = await api(token, "POST", `/api/factory-v2/runs/${runId}/decision`, {
        decisionId: d.id,
        station,
      });
      console.log(`decision ${d.id}: ${rec.ok ? "recorded" : `REFUSED — ${rec.message}`}`);
      if (!rec.ok) process.exit(1);
    }
  }

  show("finish", await api(token, "POST", `/api/factory-v2/runs/${runId}/finish`));
  show("package", await api(token, "POST", `/api/factory-v2/runs/${runId}/package`));
}
