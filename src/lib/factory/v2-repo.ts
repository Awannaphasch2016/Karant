import { AI_DRAFT_BANNER } from "../ai/draft-banner.ts";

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

/** What a station left behind, already named `docs/NN-id.md`. */
export type RepoNote = { path: string; content: string };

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

  /* Everything the model wrote EXCEPT the two Karant composes itself. Those
     two are not dropped — their content is folded in below. */
  for (const f of input.deliverables) {
    if (f.path === "README.md" || f.path === ".gitignore") continue;
    place(f.path, f.content);
  }
  for (const n of input.notes) place(n.path, n.content);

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
    AI_DRAFT_BANNER,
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
    `A Factory V2 run of the \`${input.line}\` production line. Each station`,
    `produced the note beside it in \`docs/\`, and a person decided at every gate`,
    `the line carries.`,
    ``,
    `## What was NOT checked`,
    ``,
    `Nothing here was installed, built, started or exercised, by Karant or by`,
    `anybody else, before it was written. Karant has no filesystem and no shell:`,
    `it cannot run code, run a test suite, build, or deploy. The files being`,
    `present is not evidence that they do anything.`,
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
