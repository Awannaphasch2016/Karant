import "server-only";
import { spawn } from "node:child_process";
import { mkdtemp, rm, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

/**
 * Running `npm run lint && npm run build` on the machine Karant is running on.
 *
 * =============================================================================
 * THIS IS NOT A HOLE IN "KARANT EXECUTES NOTHING". IT IS THAT RULE, RESTATED
 * =============================================================================
 *
 * `CLAUDE.md` says the DEPLOYED product has no execution environment, and that
 * is still exactly true: Vercel gives a function a read-only filesystem, no npm
 * toolchain, and tens of seconds. `npm install` for a Next.js project writes
 * ~300 MB and takes a minute. It cannot happen there and this module refuses to
 * try.
 *
 * What changed is that a developer running `npm run dev` is NOT on Vercel. That
 * process has a real filesystem, a real npm, and no timeout — so on that
 * machine, and only there, the build can actually run.
 *
 * -----------------------------------------------------------------------------
 * IT RUNS CODE A MODEL WROTE, AS WHOEVER STARTED KARANT
 * -----------------------------------------------------------------------------
 *
 * There is no container here. `npm install` executes `postinstall` scripts from
 * the registry — arbitrary code by strangers — and then the generated code runs.
 * All of it with the privileges of the process hosting Karant.
 *
 * On a developer's own laptop, deciding that is acceptable is a reasonable call
 * and it is the call this project has made. On a shared server it is not, which
 * is why enabling it needs a deliberate act rather than an absent variable:
 *
 *   development   on by default — you are the person who typed `npm run dev`
 *   anything else OFF, unless KARANT_LOCAL_BUILD=1 is set on purpose
 *   Vercel        refused outright, whatever the variables say
 *
 * The refusal is REPORTED, never silent. A build that did not happen must not
 * look like a build that found nothing wrong — that is the same error as
 * reporting absence of a clause as absence of an obligation.
 */

/** Long enough for a cold `npm install`; short enough not to hang a run. */
const INSTALL_TIMEOUT_MS = Number(process.env.KARANT_BUILD_INSTALL_MS ?? 5 * 60 * 1000);
const BUILD_TIMEOUT_MS = Number(process.env.KARANT_BUILD_TIMEOUT_MS ?? 5 * 60 * 1000);
/** The tail is what carries the error, so the head is what gets dropped. */
const MAX_LOG_CHARS = 120_000;

/**
 * The steps a job attempts, in order — and the reason this is a NAMED CONSTANT
 * rather than a comment.
 *
 * `RUNNER.md` §12 recorded that two job shapes existed and nothing reconciled
 * them. Counted 2026-08-20, there were THREE, and two of them were inside §6:
 *
 *   §6 headline        install · typecheck · test · report
 *   §6's own amendment install, then build + test
 *   this file          install · lint · build
 *
 * §6 is now amended to this one, and `typecheck` and `test` were dropped for
 * reasons written down there rather than here. What matters at this end is that
 * the shape is RECORDED IN THE LOG, so a result read a year from now says which
 * steps were attempted instead of leaving a reader to infer it from which ones
 * appear. §7's rule — "a result that does not say cannot be read".
 */
/*
  MOVED to `build-outcome.ts` and RE-EXPORTED here, 2026-09-13.

  This file opens with `import "server-only"`, which is right — it spawns
  processes. But it meant the CONTRACT could not be read outside Next, so no
  check script could assert it and a second venue could not share it without
  dragging the process-spawning along. The same reasoning `CLAUDE.md` records
  for `TTL_DAYS` and praises `key.ts` for.

  Re-exported rather than relocated, so every existing import of
  `{ JOB_SHAPE, type BuildOutcome } from "./local-build"` keeps working —
  `v2-run.ts` among them — and nothing had to be chased across the codebase.
*/
export { JOB_SHAPE, type BuildOutcome } from "./build-outcome.ts";
/* Re-exporting does not bind the name locally, and this file USES both. */
import { JOB_SHAPE, type BuildOutcome } from "./build-outcome.ts";

/**
 * Whether this process may build at all, and why not when it may not.
 *
 * Returns the REASON rather than a boolean, so the interface can print it. "No
 * build ran" and "no build ran because this is Vercel" are different facts, and
 * a person looking at an empty panel deserves the second one.
 */
export function buildAvailability(): { available: true } | { available: false; reason: string } {
  /* Vercel sets this on every deployment. Refused first and unconditionally:
     no combination of other variables should be able to talk this into trying,
     because it cannot work and the failure would be a confusing timeout. */
  if (process.env.VERCEL) {
    return {
      available: false,
      reason:
        "This deployment runs on Vercel, which has a read-only filesystem, no npm and " +
        "a short execution limit. Nothing can be built here. Download the repository " +
        "and run it yourself — the README carries the commands.",
    };
  }
  if (process.env.KARANT_LOCAL_BUILD === "0") {
    return { available: false, reason: "Local building is switched off (KARANT_LOCAL_BUILD=0)." };
  }
  if (process.env.KARANT_LOCAL_BUILD === "1") return { available: true };
  if (process.env.NODE_ENV === "development") return { available: true };
  return {
    available: false,
    reason:
      "Local building is off outside development. It runs model-written code and " +
      "registry install scripts as this process — set KARANT_LOCAL_BUILD=1 only on a " +
      "machine where that is acceptable.",
  };
}

function run(
  command: string,
  args: string[],
  cwd: string,
  timeoutMs: number,
): Promise<{ code: number | null; out: string }> {
  return new Promise((resolve) => {
    /*
      `shell: true` on Windows, because `npm` is `npm.cmd` there and spawning it
      without a shell fails with ENOENT — which reads as "npm is not installed"
      on a machine where it plainly is.
    */
    const child = spawn(command, args, {
      cwd,
      shell: process.platform === "win32",
      /*
        STDIN IS CLOSED. A tool that decides to ask a question must fail rather
        than wait: `next lint` with no config prints "How would you like to
        configure ESLint?" and would otherwise sit on a pipe nobody writes to
        until the timeout, reporting a hang where there was a prompt.
      */
      stdio: ["ignore", "pipe", "pipe"] as const,
      env: (() => {
        const env: NodeJS.ProcessEnv = {
          ...process.env,
          /* Colour codes in a log rendered as text are noise. */
          NO_COLOR: "1",
          FORCE_COLOR: "0",
          /* Non-interactive, so a tool that wants to ask picks its default or
             fails rather than waiting on the closed stdin above. */
          CI: "1",
          /* No telemetry ping from somebody else's build, and no notice about
             it in the middle of their log. */
          NEXT_TELEMETRY_DISABLED: "1",
        };
        /*
          NODE_ENV IS DELETED, NOT PASSED ON.

          Karant's dev server runs with `NODE_ENV=development`, and inheriting
          it made `next build` warn "you are using a non-standard NODE_ENV
          value" and build the generated project in the wrong mode — a
          production build carried out as though it were development, on
          somebody else's code, because of an environment variable that
          belonged to US.

          Every build tool sets this itself. Handing it ours is the bug.
        */
        delete (env as Record<string, unknown>).NODE_ENV;
        return env;
      })(),
    });

    let out = "";
    const take = (d: Buffer) => {
      out += d.toString();
      if (out.length > MAX_LOG_CHARS) out = out.slice(-MAX_LOG_CHARS);
    };
    child.stdout?.on("data", take);
    child.stderr?.on("data", take);

    const timer = setTimeout(() => {
      child.kill();
      out += `\n[karant] killed after ${Math.round(timeoutMs / 1000)}s\n`;
    }, timeoutMs);

    child.on("error", (e) => {
      clearTimeout(timer);
      resolve({ code: -1, out: `${out}\n[karant] could not start ${command}: ${e.message}\n` });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, out });
    });
  });
}

/**
 * Is there an ESLint configuration for `next lint` to use?
 *
 * MEASURED 2026-08-09. Without one, `next lint` does not lint — it opens an
 * INTERACTIVE PROMPT ("How would you like to configure ESLint? Strict / Base /
 * Cancel") and exits 1 when nothing answers. Every generated Next.js project
 * lacks that config, so lint failed on all of them for a reason that had
 * nothing to do with the code, and the loop was sent back to rewrite something
 * that was never wrong.
 *
 * A FILE CHECK, not a pattern over the output: deterministic, and it cannot be
 * fooled by the wording changing between versions.
 */
function hasEslintConfig(files: readonly { path: string; content: string }[]): boolean {
  return files.some(
    (f) =>
      /^(?:\.eslintrc(?:\.(?:js|cjs|mjs|json|ya?ml))?|eslint\.config\.[cm]?[jt]s)$/.test(f.path) ||
      (f.path === "package.json" && /"eslintConfig"\s*:/.test(f.content)),
  );
}

/** Does the manifest declare this script? Read, never scraped from `npm run`. */
function declares(files: readonly { path: string; content: string }[], script: string): boolean {
  const manifest = files.find((f) => f.path === "package.json");
  if (!manifest) return false;
  try {
    const parsed = JSON.parse(manifest.content) as { scripts?: Record<string, string> };
    return Boolean(parsed.scripts?.[script]);
  } catch {
    return false;
  }
}

/**
 * Write the files to a temporary directory, install, lint, build, and report.
 *
 * The directory is removed afterwards WHATEVER happens. A failed build leaves
 * its log, not 300 MB of node_modules in the user's temp folder for every run
 * they have ever done.
 */
export async function buildLocally(
  files: readonly { path: string; content: string }[],
): Promise<BuildOutcome> {
  const availability = buildAvailability();
  if (!availability.available) {
    return { state: "skipped", phase: "none", exitCode: null, log: "", reason: availability.reason };
  }
  if (!files.some((f) => f.path === "package.json")) {
    return {
      state: "skipped",
      phase: "none",
      exitCode: null,
      log: "",
      reason:
        "There is no package.json, so there is nothing to install or build. That is not a " +
        "defect — it is a project of a kind these commands do not apply to.",
    };
  }

  const dir = await mkdtemp(join(tmpdir(), "karant-build-"));
  const lines: string[] = [];
  try {
    for (const f of files) {
      const dest = join(dir, f.path);
      await mkdir(dirname(dest), { recursive: true });
      await writeFile(dest, f.content, "utf8");
    }

    lines.push(`[karant] ${files.length} file(s) written to a temporary directory`);
    /*
      THE SHAPE, AT THE TOP OF THE LOG.

      `build.log` travels in the archive and outlives every screen that showed
      it. A reader finding no `npm test` in it cannot otherwise tell whether the
      suite passed silently, was skipped, or was never part of the job at all —
      three very different facts that an absent line renders identically.
    */
    lines.push(`[karant] job shape: ${JOB_SHAPE.join(" · ")}` +
      " (a step is skipped when the manifest does not declare it, and the skip is logged)", "");

    lines.push("$ npm install --no-audit --no-fund --ignore-scripts");
    /*
      `--ignore-scripts` because this is the phase with network access, and a
      `postinstall` hook is arbitrary code from the registry. It is the one
      protection available without a container and it costs nothing.
    */
    const install = await run("npm", ["install", "--no-audit", "--no-fund", "--ignore-scripts"], dir, INSTALL_TIMEOUT_MS);
    lines.push(install.out);
    if (install.code !== 0) {
      lines.push("", `[karant] install failed with exit ${install.code}; nothing further was run.`);
      return { state: "failed", phase: "install", exitCode: install.code, log: lines.join("\n"), reason: null };
    }
    /*
      LINT IS REPORTED AND DOES NOT DECIDE.

      It ran first and stopped everything on a non-zero exit, so a project whose
      lint was unhappy never reached `npm run build` — and the build is the
      signal that matters. Worse, the failure was usually not about the code at
      all: see `hasEslintConfig`.

      So lint runs where it can, its output goes in the log, and the BUILD
      decides. A style complaint must not send the loop back to rewrite working
      code.
    */
    if (!declares(files, "lint")) {
      lines.push("", "[karant] no lint script declared, skipping");
    } else if (!hasEslintConfig(files)) {
      lines.push(
        "",
        "[karant] a lint script is declared but this project carries no ESLint",
        "         configuration. `next lint` would open an interactive prompt and",
        "         fail for a reason unrelated to the code, so it was not run.",
      );
    } else {
      lines.push("", "$ npm run lint");
      const lint = await run("npm", ["run", "lint"], dir, BUILD_TIMEOUT_MS);
      lines.push(lint.out);
      lines.push(
        "",
        "[karant] lint exited " + lint.code +
          (lint.code === 0 ? "" : " — reported, but the build decides the outcome."),
      );
    }

    if (!declares(files, "build")) {
      lines.push("", "[karant] no build script declared, so nothing was built.");
      return {
        state: "skipped",
        phase: "none",
        exitCode: null,
        log: lines.join("\n"),
        reason: "The manifest declares no `build` script, so there is no build to run.",
      };
    }

    lines.push("", "$ npm run build");
    const build = await run("npm", ["run", "build"], dir, BUILD_TIMEOUT_MS);
    lines.push(build.out);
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
    return { state: "failed", phase: "none", exitCode: null, log: lines.join("\n"), reason: null };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

/**
 * The compiler's own words, turned into work the loop can act on.
 *
 * DELIBERATELY THE TAIL, and deliberately whole lines. A build failure's useful
 * part is at the end, and an error split across lines means nothing on its own —
 * so this takes the last stretch verbatim rather than pattern-matching for
 * something that looks like an error. A regex that hunts for `error TS` would
 * find nothing on a webpack failure, and silence would read as "no problem".
 */
export function buildFailureItem(outcome: BuildOutcome): string {
  const lines = outcome.log.split("\n").filter((l) => l.trim());

  /*
    THE TAIL IS THE FLOOR, NOT THE ANSWER.

    Measured on a real failure: `next build` ends with twenty lines of React
    internals and `webpack://` frames, and the sentence that says WHAT went
    wrong is hundreds of lines earlier. Feeding the loop the tail alone handed
    Execute a stack trace and no error.

    So the summary is ADDED to the tail rather than replacing it. A marker this
    misses costs nothing — the tail is still there — which is the only safe
    shape for a pattern that guesses where an error starts.
  */
  const MARKER = /(?:^|\s)(?:error|failed to compile|type error|module not found|syntaxerror|referenceerror|typeerror)\b/i;
  const first = lines.findIndex((l) => MARKER.test(l) && !l.includes("webpack://"));
  const summary = first === -1 ? [] : lines.slice(first, first + 12);

  const tail = lines.slice(-20);
  const body = summary.length
    ? [...summary, "…", ...tail].join("\n")
    : tail.join("\n");

  return (
    `\`npm run ${outcome.phase}\` failed with exit ${outcome.exitCode}. ` +
    `Fix what it reports and change nothing else:\n${body}`
  );
}
