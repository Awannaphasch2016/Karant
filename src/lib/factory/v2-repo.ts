import { AI_DRAFT_BANNER, AI_DRAFT_BANNER_BUILT } from "../ai/draft-banner.ts";
import { BUILD_LOG_NAME } from "./formats.ts";

/**
 * The shape of the folder a run hands over.
 *
 * -----------------------------------------------------------------------------
 * WHY THE DELIVERABLES ARE AT THE ROOT AND NOT UNDER `output/`
 * -----------------------------------------------------------------------------
 *
 * The archive used to be:
 *
 *     README.md · .gitignore · output/… · docs/…
 *
 * which is a sensible layout for a DOCUMENT — one deliverable, some notes
 * beside it. It is the wrong layout for a REPOSITORY. `output/package.json` is
 * not a Node project; `npm install` run at the root finds nothing, every tool
 * that looks for `tsconfig.json` at the root finds nothing, and the first thing
 * anybody receiving it has to do is move fourteen files up one level and fix
 * the paths. A repository is defined by what sits at its root.
 *
 * So the deliverables ARE the root, and `docs/` stays beside them — a directory
 * a real repository would plausibly have anyway, holding what each station
 * produced.
 *
 * -----------------------------------------------------------------------------
 * WHICH MEANS TWO FILES CAN NOW COLLIDE, AND SILENCE WOULD BE THE BUG
 * -----------------------------------------------------------------------------
 *
 * Under `output/` nothing the model wrote could clash with anything Karant
 * wrote. At the root, `README.md` and `.gitignore` are exactly the two files a
 * generated project is most likely to include — the last run produced a
 * README.md, and it is a good one.
 *
 * Dropping either side silently is the failure to avoid. So:
 *
 *   README.md    Karant owns the file and the model's content is KEPT, under
 *                its own heading. Karant's half carries the draft banner and
 *                the run's provenance, which is the part that must not be
 *                editable away by a model deciding to write its own README.
 *   .gitignore   merged. Karant's entries first, then any line the model wrote
 *                that is not already there.
 *   anything else  first writer wins and the loser is RENAMED, never dropped,
 *                and the rename is reported so the README can say so.
 */

export type RepoFile = { path: string; content: string };

/**
 * What a station left behind, already named `docs/NN-id.md`.
 *
 * `correctedAt` is set when a PERSON replaced this station's output. It changes
 * which header the note carries, and that is not cosmetic: stamping "AI draft"
 * on a paragraph somebody typed is a false claim in the opposite direction from
 * the one the banner exists to prevent, and it is the one nobody would think to
 * check for.
 */
export type RepoNote = { path: string; content: string; correctedAt?: string | null };

/**
 * What `npm install` and `npm run build` did, when they ran at all.
 *
 * `null` means no build was attempted — on Vercel, or outside development,
 * where `buildAvailability()` refuses. It is NOT the same as a build that ran
 * and failed, and the README must not render them the same way.
 */
export type RepoBuild = {
  /** `passed`, `failed`, or `skipped` — from `local-build.ts`. */
  state: string;
  /** Which command decided it: `install`, `lint`, `build`. */
  phase: string | null;
  exitCode: number | null;
  /** The log file in the archive, so the reader is pointed at the evidence. */
  logFile: string | null;
};

export type ComposedRepo = {
  files: RepoFile[];
  /** Paths that had to move to avoid a collision. Empty in the normal case. */
  renamed: { from: string; to: string }[];
};

/**
 * The entries every generated repository wants ignored.
 *
 * The trailing newline is written rather than produced by an empty last
 * element: `no-empty-tail-separator` flags an array ending in `""` because that
 * is the shape of a splitter ladder, and a ladder ending in `""` splits Thai
 * mid-cluster.
 */
const KARANT_IGNORES = [
  "node_modules/",
  ".next/",
  "dist/",
  "build/",
  ".DS_Store",
  "Thumbs.db",
  "*.log",
  ".env",
  ".env.*",
];

/**
 * How a person actually starts this thing, READ OFF THE FILES.
 *
 * Not a fixed sentence. A repository with no `package.json` is not started with
 * `npm install`, and telling somebody to run it would send them to a terminal
 * to watch a command fail on a project that was never a Node project. What the
 * files say is what gets printed.
 *
 * The scripts are read from the manifest the model actually wrote, so a project
 * whose dev script is `next dev` and one whose dev script is missing entirely
 * get different instructions — which is the only reason to derive it at all.
 */
export function howToRun(files: readonly RepoFile[]): string[] {
  const manifest = files.find((f) => f.path === "package.json");
  const html = files.find((f) => /^index\.html?$/i.test(f.path))
    ?? files.find((f) => /\.html?$/i.test(f.path));

  if (manifest) {
    let scripts: Record<string, string> | null = null;
    let parseFailed = false;
    try {
      const parsed = JSON.parse(manifest.content) as { scripts?: Record<string, string> };
      scripts = parsed.scripts ?? {};
    } catch {
      parseFailed = true;
    }

    if (parseFailed) {
      return [
        "`package.json` is present but is not valid JSON, so the commands below",
        "could not be read off it. Fixing that file is the first step.",
        "",
        "```bash",
        "npm install",
        "```",
      ];
    }

    const names = Object.keys(scripts ?? {});
    /* dev, then start, then serve — the first one this project actually has.
       Naming a script that is not in the manifest is worse than naming none. */
    const runnable = ["dev", "start", "serve"].find((n) => names.includes(n));

    const out = ["```bash", "npm install"];
    if (runnable) out.push(`npm run ${runnable}`);
    out.push("```", "");

    if (names.length > 0) {
      out.push("Every script in `package.json`:", "");
      for (const n of names) out.push(`- \`npm run ${n}\` — \`${scripts![n]}\``);
      out.push("");
    } else {
      out.push("`package.json` declares no scripts, so there is no command to start it.", "");
    }

    out.push(
      "The dependency versions in `package.json` were written by a model and have",
      "not been installed by anybody. If `npm install` refuses, or the app does not",
      "start, that file is the first place to look.",
    );
    return out;
  }

  if (html) {
    return [
      `Open \`${html.path}\` in a browser. There is no build step and nothing to install.`,
    ];
  }

  return [
    "These files name no `package.json` and no HTML entry point, so how this is",
    "meant to be run is not stated by the files themselves.",
  ];
}

/**
 * The header on a station note, which has to say WHO WROTE IT.
 *
 * -----------------------------------------------------------------------------
 * THESE FILES LEAVE THE BUILDING, AND THEY LEFT UNLABELLED
 * -----------------------------------------------------------------------------
 *
 * `CLAUDE.md` requires the banner on every generated `.md`. The composed README
 * carried it and `docs/*.md` never did — so eight AI-written analyses travelled
 * out of Karant as plain prose in a folder somebody would go on to commit,
 * share, and quote from. On screen the banner is beside them; in the archive
 * there is no screen.
 *
 * And since a person can now REPLACE a station's output, the same header is
 * wrong for some of them. A note somebody typed is not an AI draft, and saying
 * it is would misattribute a human decision to a model at exactly the moment
 * the human took responsibility for it.
 */
export function noteHeader(note: RepoNote, built: boolean): string {
  if (note.correctedAt) {
    return [
      "> **Written by a person, not by a model.**",
      ">",
      "> This station's output was replaced by hand on " + note.correctedAt + ". The run",
      "> was then rebuilt from it, so everything after this step follows from these",
      "> words rather than from what the model first proposed.",
    ].join("\n");
  }
  /*
    `built` is passed in, and it is not pedantry.

    The first draft always used `AI_DRAFT_BANNER` here, which put "It cannot
    execute code" into `docs/03-interpret.md` inside an archive whose root held
    a `build.log`. That is the SAME contradiction the README was just fixed for,
    one directory down — and it is the more dangerous copy, because nobody
    re-reads a file they have already accepted the README of.

    One archive says one true thing about itself, in every file Karant wrote.
  */
  const banner = built ? AI_DRAFT_BANNER_BUILT : AI_DRAFT_BANNER;
  return banner.split("\n").map((l) => `> ${l}`).join("\n");
}

/**
 * What the build log says happened, read out of the log itself.
 *
 * -----------------------------------------------------------------------------
 * THE LOG IS THE SOURCE, NOT AN EVENT WRITTEN BESIDE IT
 * -----------------------------------------------------------------------------
 *
 * The obvious design records the outcome in `run_events` at build time and
 * reads it back at packaging time. It was written that way first and it was
 * wrong twice: Factory V2 never emitted such an event, so the lookup would have
 * found nothing on every run and reported "no build" while `build.log` sat in
 * the archive — a silent no-op of exactly the kind this repository keeps
 * finding. And every run packed before today would have been described the same
 * wrong way for ever, because no event can be written retroactively.
 *
 * The log cannot drift from itself. It is also the file the reader opens, so
 * the README can never describe a build its own evidence contradicts.
 *
 * `local-build.ts` ends with `[karant] build exited N`, or says earlier why it
 * stopped. Anything this cannot parse returns `skipped` — an unreadable log is
 * not a passing build, and the honest default is the one that claims least.
 */
export function summariseBuildLog(log: string): RepoBuild {
  const base = { logFile: BUILD_LOG_NAME };

  const exited = log.match(/\[karant\] build exited (-?\d+)/);
  if (exited) {
    const code = Number(exited[1]);
    return { ...base, state: code === 0 ? "passed" : "failed", phase: "build", exitCode: code };
  }

  const install = log.match(/\[karant\] install failed with exit (-?\d+)/);
  if (install) {
    return { ...base, state: "failed", phase: "install", exitCode: Number(install[1]) };
  }

  /* Ran, and there was nothing to build. NOT a pass — the distinction between
     "the build succeeded" and "no build was attempted" is the whole reason
     `local-build.ts` reports `skipped` rather than a boolean. */
  if (/\[karant\] no build script declared/.test(log)) {
    return { ...base, state: "skipped", phase: null, exitCode: null };
  }
  if (/\[karant\] the build could not be attempted/.test(log)) {
    return { ...base, state: "skipped", phase: null, exitCode: null };
  }

  return { ...base, state: "skipped", phase: null, exitCode: null };
}

/**
 * The section that has to be true of THIS run.
 *
 * -----------------------------------------------------------------------------
 * IT WAS A FIXED PARAGRAPH, AND THE PARAGRAPH BECAME FALSE
 * -----------------------------------------------------------------------------
 *
 * It read "Nothing here was installed, built, started or exercised, by Karant or
 * by anybody else" — written when that was simply true of every run. Then
 * `local-build.ts` landed, and the same sentence shipped inside archives whose
 * root held a `build.log` contradicting it.
 *
 * Three outcomes, three different truths, and collapsing them is how a reader
 * learns to skip this section:
 *
 *   no build      nothing ran — the original sentence, unchanged
 *   build passed  the commands ran and exited 0. What that does NOT prove is
 *                 the whole point, and it gets more words than the result does
 *   build failed  it ran and did not succeed. Saying so is not embarrassing;
 *                 leaving it to the reader to open the log and discover it is
 *
 * `CLAUDE.md`: Karant may report what a build reported, naming where and when.
 * It may never speak as though it had verified anything itself.
 */
export function whatWasNotChecked(build: RepoBuild | null): string[] {
  if (build == null || build.state === "skipped") {
    return [
      "Nothing here was installed, built, started or exercised, by Karant or by",
      "anybody else, before it was written. Karant has no filesystem and no shell",
      "where this run happened: it could not run the code, run a test suite, build,",
      "or deploy. The files being present is not evidence that they do anything.",
    ];
  }

  const log = build.logFile ? `\`${build.logFile}\`` : "the build log";
  const exit = build.exitCode === null ? "an unrecorded exit code" : `exit code ${build.exitCode}`;

  if (build.state === "passed") {
    return [
      "`npm install` and `npm run build` were RUN, in Karant's own process, on the",
      `machine Karant itself was running on. They exited 0 — ${log} is the raw`,
      "output, and it is in this repository so the claim can be checked rather than",
      "believed.",
      "",
      "That is the whole of what is known. **Nobody has used this.** No test suite",
      "was written or run, the application was never started, no page was opened, and",
      "nothing was deployed. A build exiting 0 says the compiler accepted the files;",
      "it says nothing about whether the software is correct, whether it does what",
      "the request asked for, or whether it is safe to put in front of anybody.",
      "",
      "Karant did not review this either. It compiled it.",
    ];
  }

  return [
    "`npm install` and `npm run build` were RUN, in Karant's own process, on the",
    `machine Karant itself was running on, and they did NOT succeed — ${exit}` +
      `${build.phase ? `, during \`${build.phase}\`` : ""}. ${log} is the raw output.`,
    "",
    "So this repository is handed over knowing it does not build as it stands. It",
    "was packaged anyway because the run reached its rework limit; the log names",
    "what failed. Nothing was tested, started or deployed either.",
  ];
}

/** Karant's ignores, plus any line the model wrote that is not already there. */
function mergeGitignore(theirs: string | null): string {
  const lines = [...KARANT_IGNORES];
  const seen = new Set(lines.map((l) => l.trim()));
  for (const raw of (theirs ?? "").split(/\r?\n/)) {
    const line = raw.trim();
    /* A comment carries no rule, and keeping one out of context reads as
       Karant's opinion about a directory it has never seen. */
    if (!line || line.startsWith("#") || seen.has(line)) continue;
    seen.add(line);
    lines.push(line);
  }
  return lines.join("\n") + "\n";
}

/**
 * Assemble the folder.
 *
 * `deliverables` are root-relative exactly as the model produced them, and
 * `notes` are already `docs/NN-id.md`.
 */
export function composeRepo(input: {
  stem: string;
  brief: string;
  line: string;
  runId: string;
  deliverables: readonly RepoFile[];
  notes: readonly RepoNote[];
  /** What a build did, or null when none was attempted. */
  build?: RepoBuild | null;
}): ComposedRepo {
  /*
    -------------------------------------------------------------------------
    THE ARCHIVE HOLDS ONE FOLDER, AND EVERYTHING IS INSIDE IT
    -------------------------------------------------------------------------

    `stem` is the folder — either what the person typed, or the production
    line's name when they typed nothing. A ZIP whose members sit at the top
    level unpacks by scattering fourteen files into whatever directory somebody
    happened to be in, and the first thing they do is undo it.

    This is NOT the `output/` level that was removed. That one sat INSIDE the
    repository, between its root and its source, so `npm install` at the root
    found no manifest. This is the repository's own directory: `package.json`
    is still directly at the repo root, the root is just called something.

    The prefix is applied at the very END, so everything above — the inventory,
    the collision handling, the "what is in here" list — works in paths
    relative to the README, which is how a person reading it will resolve them.
    A list saying `my-app/package.json` in a file that is already inside
    `my-app/` sends them one level too deep.
  */
  const renamed: { from: string; to: string }[] = [];
  const taken = new Map<string, string>();

  /* First writer wins, and the loser MOVES. A silent drop here would remove a
     file from a repository that the run reported storing. */
  const place = (path: string, content: string) => {
    if (!taken.has(path)) { taken.set(path, content); return path; }
    const dot = path.lastIndexOf(".");
    const stem = dot > 0 ? path.slice(0, dot) : path;
    const ext = dot > 0 ? path.slice(dot) : "";
    for (let i = 2; i < 100; i++) {
      const candidate = `${stem}-${i}${ext}`;
      if (!taken.has(candidate)) {
        taken.set(candidate, content);
        renamed.push({ from: path, to: candidate });
        return candidate;
      }
    }
    return null;
  };

  const theirReadme = input.deliverables.find((f) => f.path === "README.md") ?? null;
  const theirIgnore = input.deliverables.find((f) => f.path === ".gitignore") ?? null;

  /*
    -------------------------------------------------------------------------
    DID KARANT EXECUTE ANYTHING FOR THIS RUN
    -------------------------------------------------------------------------

    Decided ONCE, up here, because both the README banner and every station
    note's header depend on it — and they were computed in two places for one
    edit, which is how an archive ends up disagreeing with itself.

    On a run where `local-build.ts` executed, `AI_DRAFT_BANNER` is false: "not
    run" is ambiguous and "It cannot execute code" is untrue. Run `14cf1399`
    shipped an archive whose ROOT held `build.log` — `next build`, exit 0 —
    beside a README saying nothing had been built by anybody. The evidence and
    the denial were in the same folder.

    Keyed on whether a build was ATTEMPTED, not on whether it passed. A failed
    build still means Karant executed something, and the sentence that must not
    survive is the one about being unable to.
  */
  const built = input.build != null && input.build.state !== "skipped";

  /* Everything the model wrote EXCEPT the two Karant composes itself. Those
     two are not dropped — their content is folded in below. */
  for (const f of input.deliverables) {
    if (f.path === "README.md" || f.path === ".gitignore") continue;
    place(f.path, f.content);
  }
  /* Each note carries a header naming who wrote it — see `noteHeader`. Applied
     HERE rather than where the note was produced, because the header is about
     the file leaving Karant, and inside Karant the banner is already on screen. */
  for (const n of input.notes) place(n.path, `${noteHeader(n, built)}\n\n${n.content.trim()}\n`);

  /*
    The two Karant composes are named explicitly, because they are not in
    `taken` yet — they are written after this list, from this list. Leaving
    them out produced a "What is in here" that omitted the file being read and
    the one directly beside it, which reads as an incomplete inventory rather
    than a deliberate one.
  */
  const rootFiles = ["README.md", ".gitignore", ...[...taken.keys()].filter((p) => !p.startsWith("docs/"))]
    .sort();
  const docFiles = [...taken.keys()].filter((p) => p.startsWith("docs/")).sort();

  const readme = [
    `# ${input.stem}`,
    ``,
    built ? AI_DRAFT_BANNER_BUILT : AI_DRAFT_BANNER,
    ``,
    `## The request`,
    ``,
    input.brief.trim() || `(no brief was recorded)`,
    ``,
    `## How to run it locally`,
    ``,
    ...howToRun(input.deliverables),
    ``,
    `## What is in here`,
    ``,
    ...rootFiles.map((p) => `- \`${p}\``),
    ...(docFiles.length
      ? [
          ``,
          `\`docs/\` holds what each station of the run produced, in order:`,
          ``,
          ...docFiles.map((p) => `- \`${p}\``),
        ]
      : []),
    ...(renamed.length
      ? [
          ``,
          `Two files wanted the same name, so these were moved rather than dropped:`,
          ``,
          ...renamed.map((r) => `- \`${r.from}\` → \`${r.to}\``),
        ]
      : []),
    ``,
    /* The model's own README, kept whole and clearly attributed. It usually
       describes the application, which Karant cannot do as well. */
    ...(theirReadme
      ? [`## Notes written by the run`, ``, theirReadme.content.trim(), ``]
      : []),
    `## How it was produced`,
    ``,
    /* "decision point", NOT "gate". A gate is a row in `run_gates` with an
       agent cage and `opened_by = auth.uid()`; V2 records its decisions as run
       EVENTS and deliberately never writes that table. Calling them gates in a
       file the client keeps would claim an authority trail that does not
       exist for this run. `docs/spec/FACTORY.md` §17. */
    `A Factory V2 run of the \`${input.line}\` production line. Each station`,
    `produced the note beside it in \`docs/\`, and a person recorded a decision at`,
    `every decision point the line carries.`,
    ``,
    `## What was NOT checked`,
    ``,
    ...whatWasNotChecked(input.build ?? null),
    ``,
    `Run \`${input.runId}\`.`,
    ``,
  ].join("\n");

  taken.set("README.md", readme);
  taken.set(".gitignore", mergeGitignore(theirIgnore?.content ?? null));

  /* README and .gitignore first, then the root, then docs/ — the order a
     person reads a repository in, and the order `ls` would show anyway. */
  const order = (p: string) =>
    p === "README.md" ? 0 : p === ".gitignore" ? 1 : p.startsWith("docs/") ? 3 : 2;

  const files = [...taken.entries()]
    .map(([path, content]) => ({ path: `${input.stem}/${path}`, content }))
    .sort((a, b) => order(a.path.slice(input.stem.length + 1))
                  - order(b.path.slice(input.stem.length + 1))
                  || a.path.localeCompare(b.path));

  return { files, renamed };
}
