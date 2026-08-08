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
/* Its own budget. `npm install` on a cold cache is slow and is not the phase
   anybody is waiting to learn about — a shared clock would have a long install
   eat the time the build needed and report the BUILD as the thing that hung. */
const INSTALL_TIMEOUT_MS = Number(process.env.KARANT_RUNNER_INSTALL_TIMEOUT_MS ?? 10 * 60 * 1000);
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
 * Run one job, in TWO disposable containers.
 *
 * ---------------------------------------------------------------------------
 * WHY TWO, AND WHY THIS DEVIATES FROM RUNNER.md SECTION 6
 * ---------------------------------------------------------------------------
 *
 * Section 6 says no network egress from the container. Section 12 lists the
 * consequence as explicitly undecided: "whether `npm install` is allowed at
 * all, or whether the factory must vendor dependencies into the archive".
 *
 * It had to be decided, because `--network=none` with `npm install --offline`
 * and no warm cache cannot resolve `next`, `react` or anything else, so a
 * generated repository could never install and every job failed at step one
 * for a reason that had nothing to do with the code.
 *
 * Decided 2026-08-08: the phases are split.
 *
 *   1. INSTALL, with network, and `--ignore-scripts`. A postinstall hook is
 *      arbitrary code from the registry, and this is the phase that can reach
 *      the internet — so it is exactly the phase where a package must not be
 *      allowed to run anything.
 *   2. BUILD AND TEST, with `--network=none`, over the tree phase 1 produced.
 *
 * What section 6 was protecting is intact: MODEL-WRITTEN CODE NEVER EXECUTES
 * WITH NETWORK ACCESS. What changed is that resolving a dependency is no
 * longer treated as the same act as running one. Vendoring remains the safer
 * answer and remains more work; this is the honest interim, and it is written
 * down rather than discovered later in a flag.
 *
 * Every other flag is unchanged and none is a preference:
 *
 *   --read-only      plus a tmpfs, so nothing survives and nothing is written
 *                    outside the workspace
 *   --memory/--pids  a runaway is killed rather than taking the host with it
 *   --rm             no reused container, no cache one job can poison for the next
 *
 * A killed job is a RESULT — failed, with the output so far — never a hang.
 */
function dockerRun(args, timeoutMs) {
  return new Promise((resolve) => {
    const child = spawn("docker", args, { stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    const take = (d) => { out += d; if (out.length > 400_000) out = out.slice(-400_000); };
    child.stdout.on("data", take);
    child.stderr.on("data", take);

    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      out += `\n\n[karant] killed after ${timeoutMs / 1000}s`;
    }, timeoutMs);

    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ code: -1, out: `docker could not be started: ${e.message}` });
    });
    child.on("close", (code) => { clearTimeout(timer); resolve({ code, out }); });
  });
}

const COMMON = [
  "--rm",
  "--read-only",
  "--tmpfs", "/tmp:rw,exec,size=1g",
  "--memory=2g",
  "--pids-limit=512",
  "--workdir", "/work",
  /*
    npm NEEDS A WRITABLE HOME, AND `--read-only` DOES NOT GIVE IT ONE.

    Measured 2026-08-08: with only /tmp writable, `npm install` fails with
    "Log files were not written due to an error writing to the directory:
    /root/.npm/_logs" and exits non-zero — on a project that installs perfectly
    well. It reads as a broken repository, and it is a container flag.

    Both point INSIDE the tmpfs, so nothing survives the container and the
    read-only root stands.
  */
  "-e", "HOME=/tmp/home",
  "-e", "npm_config_cache=/tmp/.npm",
];

/* Created in every phase: the tmpfs starts empty, and npm will not create
   either of them itself. */
const PREPARE = "mkdir -p /tmp/home /tmp/.npm && ";

/*
  DOES THE MANIFEST DECLARE THIS SCRIPT?

  Read from package.json, not scraped from `npm run`. The first version grepped
  that listing for a two-space-indented name and matched NOTHING — so a project
  with a perfectly good `build` script was reported as having none, and the job
  passed by doing nothing at all. A green run that ran nothing is the worst
  possible answer from a runner.
*/
const HAS_SCRIPT =
  'has(){ node -e "const s=(require(\\"/tmp/w/package.json\\").scripts)||{};process.exit(s[\\"$1\\"]?0:1)"; } && ';

async function execute(workdir) {
  const banner = (phase, network) =>
    `\n[karant] ---- ${phase} · network ${network} · image ${IMAGE} ----\n`;

  /*
    PHASE 1 — install. Network, no scripts, and the volume is READ-ONLY:
    node_modules is written into a named volume rather than into the mounted
    source, so nothing this phase does can alter the archive the factory
    produced. The same volume is mounted in phase 2 and destroyed after.
  */
  const volume = `karant-job-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  let out = banner("install", "on");
  const install = await dockerRun([
    "run", ...COMMON,
    "-v", `${workdir}:/work:ro`,
    "-v", `${volume}:/tmp/w`,
    IMAGE, "sh", "-lc",
    PREPARE +
    "cp -r /work/. /tmp/w/ && cd /tmp/w && " +
    "if [ -f package.json ]; then npm install --no-audit --no-fund --ignore-scripts 2>&1; " +
    "else echo '[karant] no package.json — nothing to install'; fi",
  ], INSTALL_TIMEOUT_MS);
  out += install.out;

  if (install.code !== 0) {
    out += `\n[karant] install failed with exit ${install.code}; build and test were not attempted.\n`;
    await dockerRun(["volume", "rm", "-f", volume], 30_000);
    return { code: install.code, out, phase: "install" };
  }

  /*
    PHASE 2 — build and test, with NO network. This is the phase that executes
    code a model wrote, and it is the phase that cannot reach anything.

    `npm run build` only if the manifest declares it: `npm run` on a missing
    script exits non-zero, and reporting a project as failed because it has no
    build step would be the runner inventing a defect.
  */
  out += banner("build + test", "none");
  const run = await dockerRun([
    "run", ...COMMON,
    "--network=none",
    "-v", `${volume}:/tmp/w`,
    "--workdir", "/tmp/w",
    IMAGE, "sh", "-lc",
    PREPARE + "cd /tmp/w && " + HAS_SCRIPT + "status=0 && " +
    "if has build; then echo '[karant] npm run build'; npm run build 2>&1 || status=$?; " +
    "else echo '[karant] no build script declared'; fi && " +
    "if has test; then echo '[karant] npm test'; npm test 2>&1 || status=$?; " +
    "else echo '[karant] no test script declared'; fi && " +
    "echo \"[karant] finished with status $status\" && exit $status",
  ], JOB_TIMEOUT_MS);
  out += run.out;

  await dockerRun(["volume", "rm", "-f", volume], 30_000);
  return { code: run.code, out, phase: "build" };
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

/**
 * Put the log where the interface can read it.
 *
 * Returns whether it landed, so the summary can say so — a panel that shows
 * nothing should be able to tell "the job produced no output" from "the upload
 * failed", and those are different problems with different fixes.
 */
async function uploadLog(jobId, text) {
  try {
    const res = await fetch(`${KARANT_URL}/api/runner/log`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${await currentJwt()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ job: jobId }),
    });
    if (!res.ok) {
      log(`log upload refused: ${res.status} ${(await res.text()).slice(0, 160)}`);
      return false;
    }
    const { url } = await res.json();
    const put = await fetch(url, {
      method: "PUT",
      body: text,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
    if (!put.ok) {
      log(`log upload failed: ${put.status}`);
      return false;
    }
    return true;
  } catch (e) {
    log(`log upload error: ${e.message}`);
    return false;
  }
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

    const { code, out, phase } = await execute(workdir);
    const results = verdicts(out);

    /*
      THE LOG IS UPLOADED BEFORE THE RESULT IS POSTED.

      A job that reports `failed` with no log is the state this whole change
      exists to remove — an exit code and no reason. Posting first and
      uploading after would leave exactly that window on every crash.

      The KEY is not chosen here. `/api/runner/log` asks `runner_job_log()`
      (0059), which derives it from the job's own org and run and reserves it
      on the row, so a runner cannot name an object it should not reach. This
      daemon never learns any key but its own, and does not need to.
    */
    const uploaded = await uploadLog(job.job_id, out);

    const { error: postError } = await db.rpc("runner_post_result", {
      p_job_id: job.job_id,
      p_state: code === 0 ? "done" : "failed",
      p_summary: {
        exitCode: code,
        phase,
        reported: results.length,
        image: IMAGE,
        bytes: Buffer.byteLength(out, "utf8"),
        log: uploaded,
      },
      /* Ignored since 0059 and passed as null to say so at the call site. */
      p_log_key: null,
      p_results: results,
    });
    if (postError) throw new Error(`could not post: ${postError.message}`);

    log(`${job.job_id} finished exit=${code} in ${phase}, ${results.length} verdict(s), log ${uploaded}`);
  } catch (e) {
    log(`${job.job_id} failed: ${e.message}`);
    /* Best effort: the job already failed, and failing to store the reason must
       not stop the failure being reported. */
    const uploaded = await uploadLog(job.job_id, `[karant] the runner could not complete this job.

${e.stack ?? e.message}
`)
      .catch(() => false);
    await db.rpc("runner_post_result", {
      p_job_id: job.job_id,
      p_state: "failed",
      p_summary: { error: e.message.slice(0, 500), log: uploaded },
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
