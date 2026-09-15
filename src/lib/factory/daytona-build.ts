/**
 * THE SAME BUILD, IN SOMEBODY ELSE'S CONTAINER — `docs/spec/DAYTONA-RUNNER.md`.
 *
 * =============================================================================
 * WHY THIS EXISTS, AND WHY IT IS NOT WIRED IN YET
 * =============================================================================
 *
 * `local-build.ts` builds in Karant's OWN process: no container, so `npm
 * install` runs registry scripts as whoever started Karant, and it is refused
 * outright on Vercel. That is why the deployed product builds nothing.
 *
 * Phase 0 measured, 2026-09-13: Daytona does deny-by-default-with-one-host in
 * one parameter. `domain_allow_list="registry.npmjs.org"` installs in 577 ms;
 * `network_block_all` fails the same install with `EAI_AGAIN`. Cloudflare could
 * not produce that configuration in five shapes (`sandbox-sdk` #844, plus
 * `outbound` handlers never being invoked at all).
 *
 * **NOTHING CALLS THIS.** `v2-run.ts` still calls `buildLocally` — grep for it
 * rather than trusting a line number; it was `:992` when this was written and is
 * `:1165` today, which is why the number is not repeated here. Wiring it
 * in needs the `0053` sub-processor gate — Daytona is a sub-processor, off by
 * default for every org, notice version checked AT DISPATCH — and that is
 * `DAYTONA-RUNNER.md`'s open decision list, not this file's. Shipping the venue
 * before the gate would be exactly the "folded in quietly" that #152 warns
 * against.
 *
 * =============================================================================
 * THE CONTRACT IS `BuildOutcome`, AND THAT IS THE WHOLE DESIGN
 * =============================================================================
 *
 * This returns what `buildLocally` returns, with the same `[karant] …` log
 * vocabulary — because `v2-repo.ts` reads `build.log` to choose which AI-draft
 * banner the archive carries, and looks for `[karant] build exited N`. A venue
 * that returned a different shape would silently pick the wrong banner, which
 * is the failure `CLAUDE.md` calls "a banner does not have to drift to become
 * false; the product can move underneath it".
 *
 * So swapping venues is one line at the call site and nothing else.
 *
 * =============================================================================
 * WHAT A GREEN RUN HERE DOES AND DOES NOT MEAN — `RUNNER.md` §7
 * =============================================================================
 *
 * Karant still executes nothing itself. It reports what a container reported,
 * and it CANNOT verify the container told the truth. A zero exit says those
 * commands returned zero on that machine at that time — not that the software
 * is correct, and not that the request was met.
 */

import { Daytona } from "@daytonaio/sdk";
import { JOB_SHAPE, type BuildOutcome } from "./build-outcome.ts";

/**
 * The hosts an `npm install` is allowed to reach. **A SEED, NOT THE ANSWER.**
 *
 * `prompt/cloudflare-runner.md` §5: "npm reaches CDN hosts, and any package
 * carrying a native binary fetches a tarball from elsewhere during install.
 * Too narrow presents as A BROKEN REPOSITORY, not as a blocked request."
 *
 * Phase 0 row 3 is to DERIVE this from one real generated repository with
 * denials logged, then pin it here WITH THE DATE. Until that is done this list
 * is a guess, and a guess that is too narrow looks like a bug in the generated
 * code rather than like a blocked request.
 */
export const INSTALL_ALLOWLIST = ["registry.npmjs.org"] as const;

/** Daytona's own wording: `domainAllowList` is "unbypassable network-layer
 *  enforcement", where `outboundProxyUrl` is "not a security boundary on its
 *  own". Only the first is used here, and never both. */
const ALLOW = INSTALL_ALLOWLIST.join(",");

/**
 * Whether this process may dispatch to Daytona, and why not when it may not.
 *
 * Mirrors `buildAvailability()` deliberately: a refusal is REPORTED, never
 * silent, because a build that did not happen must not look like a build that
 * found nothing.
 */
export function daytonaAvailability(): { available: true } | { available: false; reason: string } {
  if (!process.env.DAYTONA_API_KEY) {
    return {
      available: false,
      reason:
        "No sandbox credential is configured on this deployment, so nothing was built. " +
        "Download the repository and run it yourself — the README carries the commands.",
    };
  }
  return { available: true };
}

/** One command, its output, and what it exited with. */
type Step = { code: number; out: string };

async function step(
  sandbox: { process: { executeCommand: (c: string, cwd?: string, env?: Record<string, string>, t?: number) => Promise<{ exitCode: number; result: string }> } },
  command: string,
  timeoutSeconds: number,
): Promise<Step> {
  try {
    const r = await sandbox.process.executeCommand(command, "/home/daytona", undefined, timeoutSeconds);
    return { code: r.exitCode, out: r.result ?? "" };
  } catch (e) {
    /* A transport failure is NOT a failing build, and must not be reported as
       one. It comes back as a non-zero code with the reason in the log, so the
       caller can tell "the build failed" from "the build never ran". */
    return { code: -1, out: `[karant] could not run \`${command}\`: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/**
 * `install · lint · build` in a Daytona sandbox, deny-by-default on egress.
 *
 * The sandbox is deleted in `finally`, always — a leaked sandbox bills, and on
 * a metered tier it occupies the concurrency the next run needs.
 */
export async function buildInDaytona(
  files: readonly { path: string; content: string }[],
): Promise<BuildOutcome> {
  const availability = daytonaAvailability();
  if (!availability.available) {
    return { state: "skipped", phase: "none", exitCode: null, log: "", reason: availability.reason };
  }
  /* Same refusal as `local-build.ts`: no manifest, nothing to install. Saying
     so beats dispatching a container to discover it. */
  if (!files.some((f) => f.path === "package.json")) {
    return {
      state: "skipped",
      phase: "none",
      exitCode: null,
      log: "",
      reason: "This output carries no package.json, so there is nothing to install or build.",
    };
  }

  const lines: string[] = [];
  const root = "/home/daytona/build";
  let sandbox: Awaited<ReturnType<Daytona["create"]>> | null = null;

  try {
    const daytona = new Daytona();
    sandbox = await daytona.create({ domainAllowList: ALLOW });

    lines.push(`[karant] sandbox ${sandbox.id} — egress allows ${ALLOW} and nothing else`);
    lines.push(`[karant] job shape: ${JOB_SHAPE.join(" · ")}`);

    await sandbox.process.executeCommand(`rm -rf ${root} && mkdir -p ${root}`);
    for (const f of files) {
      const dir = f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")) : "";
      if (dir) await sandbox.process.executeCommand(`mkdir -p ${root}/${dir}`);
      await sandbox.fs.uploadFile(Buffer.from(f.content, "utf8"), `${root}/${f.path}`);
    }
    lines.push(`[karant] ${files.length} file(s) uploaded to the sandbox`);

    /* `--ignore-scripts`: RUNNER.md §6's 2026-08-08 amendment — install has
       network and no scripts, execution has neither. The container is the
       second layer, not the only one. */
    lines.push("", "$ npm install --no-audit --no-fund --ignore-scripts");
    const install = await step(sandbox, `cd ${root} && npm install --no-audit --no-fund --ignore-scripts`, 900);
    lines.push(install.out);
    if (install.code !== 0) {
      lines.push("", `[karant] install failed with exit ${install.code}; nothing further was run.`);
      return { state: "failed", phase: "install", exitCode: install.code, log: lines.join("\n"), reason: null };
    }

    const manifest = files.find((f) => f.path === "package.json");
    /* PARSED, never scraped from `npm run`'s listing — CLAUDE.md: "a green run
       that ran nothing is the worst answer a runner can give." */
    let scripts: Record<string, unknown> = {};
    try {
      scripts = (JSON.parse(manifest?.content ?? "{}") as { scripts?: Record<string, unknown> }).scripts ?? {};
    } catch {
      lines.push("", "[karant] package.json could not be parsed; lint and build were not attempted.");
      return { state: "failed", phase: "install", exitCode: 0, log: lines.join("\n"), reason: null };
    }

    if (!scripts.lint) {
      lines.push("", "[karant] no lint script declared, skipping");
    } else {
      lines.push("", "$ npm run lint");
      const lint = await step(sandbox, `cd ${root} && npm run lint`, 600);
      lines.push(lint.out);
      lines.push("", `[karant] lint exited ${lint.code}`);
    }

    if (!scripts.build) {
      lines.push("", "[karant] no build script declared, so nothing was built.");
      return { state: "skipped", phase: "none", exitCode: null, log: lines.join("\n"),
               reason: "This output declares no build script, so nothing was built." };
    }

    lines.push("", "$ npm run build");
    const build = await step(sandbox, `cd ${root} && npm run build`, 1800);
    lines.push(build.out);
    /* The line `v2-repo.ts` looks for when it decides which banner the archive
       carries. Its exact shape is load-bearing. */
    lines.push("", `[karant] build exited ${build.code}`);
    return {
      state: build.code === 0 ? "ok" : "failed",
      phase: "build",
      exitCode: build.code,
      log: lines.join("\n"),
      reason: null,
    };
  } catch (e) {
    lines.push("", `[karant] the build could not be attempted: ${e instanceof Error ? e.message : String(e)}`);
    return { state: "skipped", phase: "none", exitCode: null, log: lines.join("\n"),
             reason: "The sandbox could not be reached, so nothing was built." };
  } finally {
    if (sandbox) {
      try {
        await sandbox.delete();
      } catch {
        /* Reported in the log rather than thrown: a sandbox that outlives its
           run is a billing problem, not a wrong build result. */
        lines.push("", `[karant] WARNING: sandbox ${sandbox.id} could not be deleted`);
      }
    }
  }
}
