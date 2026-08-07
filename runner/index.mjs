#!/usr/bin/env node
/**
 * The Karant runner. `prompt/RUNNER.md` step 3.
 *
 * ---------------------------------------------------------------------------
 * WHAT THIS IS
 * ---------------------------------------------------------------------------
 *
 * A daemon a customer runs on their own hardware. It claims a job, downloads
 * the archive the factory produced, executes it in a disposable container, and
 * posts back what happened. It is deliberately boring: every interesting
 * decision in this design is a container flag or a database policy, and none of
 * them are the daemon's to make.
 *
 * KARANT STILL EXECUTES NOTHING. This does, on hardware Karant cannot see, and
 * Karant records what it reported and names it. §2 and §7 of RUNNER.md.
 *
 * ---------------------------------------------------------------------------
 * IT FAILS CLOSED
 * ---------------------------------------------------------------------------
 *
 * No claim, no work. Cannot reach Karant, stop. Credential revoked, stop.
 *
 * An expired credential that silently returned NO JOBS would present as "the
 * factory is quiet" — the same class of error as an expired MCP token reporting
 * a fully indexed corpus as empty, which cost 2,485 minutes in August and said
 * nothing anywhere about why. So a refusal is loud and the process exits.
 *
 * ---------------------------------------------------------------------------
 * WHAT IT NEVER RECEIVES
 * ---------------------------------------------------------------------------
 *
 * The corpus. A Supabase service key. An R2 key. A model API key. It gets a job
 * id, a signed URL to one archive, and a signed URL to upload one log. That is
 * the entire surface, and it is what makes the sandbox transport survivable
 * later — the rule is enforced by what is sent, not by what the runner promises.
 *
 * Usage:
 *   KARANT_RUNNER_TOKEN=krnr_v1.… NEXT_PUBLIC_SUPABASE_URL=… \
 *   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=… node runner/index.mjs
 */
import { createClient } from "@supabase/supabase-js";
import { spawn } from "node:child_process";
import { mkdtemp, rm, writeFile, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

/* --------------------------------------------------------------- settings */

const POLL_MS = Number(process.env.KARANT_RUNNER_POLL_MS ?? 5000);
/** A job that has not finished by here is killed and reported failed. */
const JOB_TIMEOUT_MS = Number(process.env.KARANT_RUNNER_TIMEOUT_MS ?? 10 * 60 * 1000);
/** Refresh with margin, so a long job cannot expire mid-flight. */
const REFRESH_MARGIN_MS = 120_000;
const IMAGE = process.env.KARANT_RUNNER_IMAGE ?? "node:22-alpine";
/** Where Karant is. The runner talks to ONE host and nothing else. */
const KARANT_URL = (process.env.KARANT_URL ?? "http://localhost:3000").replace(/\/$/, "");

const log = (...a) => console.error(new Date().toISOString(), ...a);

function required(name) {
  const v = process.env[name]?.trim();
  if (!v) {
    log(`FATAL ${name} is not set. The runner will not start.`);
    process.exit(1);
  }
  return v;
}

/**
 * `krnr_v1.<base64url({r, c})>` — a refresh token and the runner id.
 *
 * A container, not an encryption. Everything inside is a secret the holder is
 * entitled to, and a reversible cipher would only make it look safer to leave
 * lying around than it is. Same shape as `krnt_v1` for MCP, deliberately.
 */
function unpackToken(raw) {
  if (!raw.startsWith("krnr_v1.")) {
    log("FATAL KARANT_RUNNER_TOKEN is not a Karant runner token (expected krnr_v1.…).");
    log("      Issue one on /admin — this is not a Supabase key and not an MCP token.");
    process.exit(1);
  }
  try {
    const body = JSON.parse(Buffer.from(raw.slice("krnr_v1.".length), "base64url").toString("utf8"));
    if (!body.r || !body.c) throw new Error("missing fields");
    return { refreshToken: body.r, runnerId: body.c };
  } catch (e) {
    log(`FATAL KARANT_RUNNER_TOKEN could not be read: ${e.message}`);
    process.exit(1);
  }
}

/* ------------------------------------------------------------- the session */

const SUPABASE_URL = required("NEXT_PUBLIC_SUPABASE_URL").replace(/\/$/, "");
const SUPABASE_KEY = required("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
const { refreshToken: initialRefresh, runnerId } = unpackToken(required("KARANT_RUNNER_TOKEN"));

let refreshToken = initialRefresh;
let accessToken = null;
let expiresAt = 0;

/**
 * A live access token, refreshed on a margin.
 *
 * Supabase ROTATES the refresh token on every grant, so the new one must be
 * kept or the next refresh fails — and the failure would look like a revoked
 * runner rather than a lost token.
 */
async function currentJwt() {
  if (accessToken && Date.now() < expiresAt - REFRESH_MARGIN_MS) return accessToken;

  const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
    method: "POST",
    headers: { apikey: SUPABASE_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ refresh_token: refreshToken }),
  });
  if (!res.ok) {
    const body = await res.text();
    log(`FATAL the runner credential was refused: ${res.status} ${body.slice(0, 160)}`);
    log("      It has been revoked, or the token was replaced. Stopping rather than");
    log("      polling forever — a runner that cannot authenticate must not look idle.");
    process.exit(1);
  }
  const session = await res.json();
  accessToken = session.access_token;
  refreshToken = session.refresh_token ?? refreshToken;
  expiresAt = Date.now() + (session.expires_in ?? 3600) * 1000;
  return accessToken;
}

const db = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
  accessToken: () => currentJwt(),
});

/* ---------------------------------------------------------------- the work */

/**
 * Run one job in a disposable container.
 *
 * Every flag here is load-bearing and none is a preference:
 *
 *   --network=none   a generated test suite does not need the internet, and
 *                    model-written code with network access inside a customer's
 *                    network is the thing this design exists to avoid
 *   --read-only      plus a tmpfs, so nothing survives and nothing is written
 *                    outside the workspace
 *   --memory/--pids  a runaway is killed rather than taking the host with it
 *   --rm             no reused container, no cache one job can poison for the next
 *
 * A killed job is a RESULT — failed, with the output so far — never a hang.
 */
async function execute(workdir) {
  return new Promise((resolve) => {
    const args = [
      "run", "--rm",
      "--network=none",
      "--read-only",
      "--tmpfs", "/tmp:rw,exec,size=256m",
      "--memory=512m",
      "--pids-limit=256",
      "--workdir", "/work",
      "-v", `${workdir}:/work:ro`,
      IMAGE,
      "sh", "-lc",
      /* One job shape only: install, typecheck, test, report. No deploys, no
         migrations, no shell. The moment it can do arbitrary things, the
         customer is operating a remote code execution service. */
      "cp -r /work /tmp/w && cd /tmp/w && " +
      "(test -f package.json && npm install --no-audit --no-fund --offline 2>&1 || true) && " +
      "(test -f package.json && npm test 2>&1 || echo 'no package.json — nothing to run')",
    ];

    const child = spawn("docker", args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    const take = (d) => { out += d; if (out.length > 200_000) out = out.slice(-200_000); };
    child.stdout.on("data", take);
    child.stderr.on("data", take);

    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      out += `\n\n[karant] killed after ${JOB_TIMEOUT_MS / 1000}s`;
    }, JOB_TIMEOUT_MS);

    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ code: -1, out: `docker could not be started: ${e.message}` });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, out });
    });
  });
}

/**
 * Which tests the output reports, by ref.
 *
 * DELIBERATELY CONSERVATIVE. It reports only what it can see in the output, and
 * a ref it cannot find is left alone rather than assumed to pass — Karant's
 * whole discipline is that absence is reported as absence. A `TC-07 … ok` line
 * is a pass; `TC-07 … fail` is a fail; a ref that appears in neither shape
 * stays `not_run`, which is the truth.
 */
function verdicts(output) {
  const results = [];
  for (const m of output.matchAll(/\b(TC-\d+)\b[^\n]*/g)) {
    const line = m[0];
    const result = /\b(pass|passed|ok|✓)\b/i.test(line)
      ? "pass"
      : /\b(fail|failed|error|✗|✘)\b/i.test(line)
        ? "fail"
        : null;
    if (result) results.push({ ref: m[1], result, output: line.slice(0, 500) });
  }
  /* First mention wins: a summary line at the end repeating every ref must not
     overwrite the individual verdicts above it. */
  const seen = new Set();
  return results.filter((r) => !seen.has(r.ref) && seen.add(r.ref));
}

async function runOnce() {
  const { data, error } = await db.rpc("runner_claim_job", { p_runner_id: runnerId });
  if (error) {
    log(`FATAL could not claim: ${error.message}`);
    log("      Stopping. A runner that cannot reach Karant must not run unsupervised.");
    process.exit(1);
  }

  const job = data?.[0];
  if (!job) return false;

  log(`claimed ${job.job_id} for run ${job.run_id}`);
  const workdir = await mkdtemp(join(tmpdir(), "karant-runner-"));

  try {
    /*
      The archive is the ONLY thing that crosses. Not the corpus, not a key.

      Through Karant's own route rather than an RPC, because Postgres cannot
      presign an R2 URL — the credentials are not in the database and must not
      be. `0052` decides WHETHER this runner may have the archive; the route
      only signs. See RUNNER.md §6.
    */
    const sourceRes = await fetch(
      `${KARANT_URL}/api/runner/source?job=${encodeURIComponent(job.job_id)}`,
      { headers: { Authorization: `Bearer ${await currentJwt()}` } },
    );
    if (!sourceRes.ok) {
      throw new Error(`source refused: ${sourceRes.status} ${(await sourceRes.text()).slice(0, 160)}`);
    }
    const { url: signed } = await sourceRes.json();

    const res = await fetch(signed);
    if (!res.ok) throw new Error(`source download failed: ${res.status}`);
    await writeFile(join(workdir, "source.zip"), Buffer.from(await res.arrayBuffer()));

    const unzip = spawn("unzip", ["-o", "-q", "source.zip"], { cwd: workdir });
    await new Promise((r) => unzip.on("close", r));

    const { code, out } = await execute(workdir);
    const results = verdicts(out);

    const { error: postError } = await db.rpc("runner_post_result", {
      p_job_id: job.job_id,
      p_state: code === 0 ? "done" : "failed",
      p_summary: { exitCode: code, reported: results.length, image: IMAGE },
      p_log_key: null,
      p_results: results,
    });
    if (postError) throw new Error(`could not post: ${postError.message}`);

    log(`${job.job_id} finished exit=${code}, reported ${results.length} verdict(s)`);
  } catch (e) {
    log(`${job.job_id} failed: ${e.message}`);
    await db.rpc("runner_post_result", {
      p_job_id: job.job_id,
      p_state: "failed",
      p_summary: { error: e.message.slice(0, 500) },
      p_log_key: null,
      p_results: [],
    });
  } finally {
    await rm(workdir, { recursive: true, force: true });
  }
  return true;
}

log(`karant runner ${runnerId} starting · image ${IMAGE} · polling every ${POLL_MS}ms`);
await currentJwt();
log("credential accepted");

for (;;) {
  const did = await runOnce();
  if (!did) await new Promise((r) => setTimeout(r, POLL_MS));
}
