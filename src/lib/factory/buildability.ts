/**
 * What can be known about a generated repository WITHOUT running it.
 *
 * =============================================================================
 * WHY THIS EXISTS, AND WHAT IT IS CAREFUL NOT TO CLAIM
 * =============================================================================
 *
 * Run 7450ad44 produced a Next.js project that did not build. Measured on
 * 2026-08-08: `npm install` was clean, then `next build` failed with
 *
 *     ./app/page.tsx
 *     Module not found: Can't resolve '@/components/Calculator'
 *     Module not found: Can't resolve '@/components/DarkModeToggle'
 *
 * Two errors, ONE cause: `app/page.tsx` imports through the `@/` alias and the
 * generated `tsconfig.json` declared neither `baseUrl` nor `paths`. Adding
 *
 *     "baseUrl": ".", "paths": { "@/*": ["./*"] }
 *
 * made `next build` exit 0 and `next start` serve the page. The whole failure
 * was three lines, and every part of it was decidable by READING the files.
 *
 * That is the class this module covers: a reference that cannot resolve against
 * the files and the manifest in front of it. Nothing here executes anything.
 *
 * -----------------------------------------------------------------------------
 * IT CAN SAY "THIS IS WRONG". IT CAN NEVER SAY "THIS BUILDS"
 * -----------------------------------------------------------------------------
 *
 * An empty finding list means nothing was found by these checks — not that the
 * project compiles, not that it runs, and not that it does what the brief
 * asked. A type error, a runtime crash, a wrong algorithm and a missing peer
 * dependency all pass this silently. Only `npm install && npm run build` on a
 * real machine can say the other thing, and Karant has no machine.
 *
 * So every message here is phrased as a defect found, never as a verdict, and
 * nothing in this file returns a boolean called `ok`.
 *
 * -----------------------------------------------------------------------------
 * A FALSE BLOCKING FINDING COSTS MONEY
 * -----------------------------------------------------------------------------
 *
 * Blocking findings are fed back into Execute as open items, so a wrong one
 * makes the loop spend a pass rewriting something that was already correct, and
 * possibly break it. Every check here is therefore conservative: where a rule
 * has a legitimate exception this module has no way to see, the finding is
 * `advisory` — reported to a person, never fed to the loop.
 */

export type Severity = "blocking" | "advisory";

export type Finding = {
  /** Stable slug, so the same defect is the same open item across passes. */
  id: string;
  severity: Severity;
  /** The file the defect is in, or "" when it is about the project as a whole. */
  file: string;
  /** One sentence, in the imperative, naming the fix. */
  message: string;
};

type SourceFile = { path: string; content: string };

const CODE = /\.(?:[cm]?[jt]sx?)$/i;
const STYLE = /\.(?:css|scss|sass)$/i;

/** Extensions tried when a specifier names no file extension of its own. */
const TRY_EXT = ["", ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ".css"];
const TRY_INDEX = ["/index.ts", "/index.tsx", "/index.js", "/index.jsx"];

/**
 * Node built-ins, so `import fs from "fs"` is not reported as undeclared.
 *
 * The list is the stable surface rather than every module Node has ever had —
 * anything prefixed `node:` is handled separately and covers the rest.
 */
const BUILTINS = new Set([
  "assert", "buffer", "child_process", "cluster", "console", "constants", "crypto",
  "dgram", "dns", "domain", "events", "fs", "http", "http2", "https", "inspector",
  "module", "net", "os", "path", "perf_hooks", "process", "punycode", "querystring",
  "readline", "repl", "stream", "string_decoder", "timers", "tls", "trace_events",
  "tty", "url", "util", "v8", "vm", "worker_threads", "zlib",
]);

/**
 * `import x from "y"`, `import "y"`, `export … from "y"`, `require("y")`.
 *
 * Deliberately NOT a parser. A regex over generated source is enough to find a
 * specifier and cannot be fooled in the direction that matters: a specifier it
 * misses is a check not run, never a false accusation. The one shape it will
 * over-report is a specifier inside a string literal or a comment, which is why
 * a dangling relative import is checked against the file list before it is
 * reported rather than assumed broken.
 */
const SPECIFIER =
  /(?:\bfrom\s*|\bimport\s*|\brequire\s*\(\s*)["']([^"'\n]+)["']/g;

/** `@import "x"` and `@import url(x)` in a stylesheet. */
const CSS_IMPORT = /@import\s+(?:url\(\s*)?["']([^"'\n)]+)["']/g;

/**
 * JSON with comments and trailing commas — what a `tsconfig.json` may legally
 * contain, and what `JSON.parse` refuses.
 *
 * Returning null for genuinely broken JSON is the point: the caller reports it
 * rather than guessing, because a manifest that does not parse is a defect on
 * its own and not a reason to skip every check that depends on it.
 */
/* The two characters this scanner compares against, NAMED rather than
   written: a literal of either inside this file is a source of exactly the
   escaping mistakes the scanner exists to avoid. */
const STRING_DELIM = String.fromCharCode(34);
const NL = String.fromCharCode(10);

export function parseJsonc(text: string): unknown | null {
  /*
    A SCANNER, NOT A CHAIN OF REGEXES.

    The obvious implementation stashes every string literal, strips comments
    from what is left, then puts the strings back. It is wrong, and wrong in a
    way that looks like it works: whatever marker replaces a stashed string has
    to be found again, and any pattern loose enough to find it also matches
    bare JSON values. `{ "a": 1, "b": 2 }` contains a lone ` 2 `, which a
    restore pass would decode as though it were a stashed string and turn into
    nonsense. Numeric config values only — so every object of strings would
    parse fine and the bug would surface on somebody else's tsconfig.

    One left-to-right pass tracking whether it is inside a string cannot make
    that mistake: a `//` inside a string is copied, a `//` outside it is not.
  */
  let out = "";
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      out += ch;
      if (ch === "\\") { out += text[++i] ?? ""; continue; }
      if (ch === STRING_DELIM) inString = false;
      continue;
    }
    if (ch === STRING_DELIM) { inString = true; out += ch; continue; }
    if (ch === "/" && text[i + 1] === "/") {
      while (i < text.length && text[i] !== NL) i++;
      out += NL;
      continue;
    }
    if (ch === "/" && text[i + 1] === "*") {
      i += 2;
      while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++;
      i++;
      continue;
    }
    out += ch;
  }
  /* Trailing commas, safe now that no comma inside a string can be reached. */
  try {
    return JSON.parse(out.replace(/,(\s*[}\]])/g, "$1"));
  } catch {
    return null;
  }
}

function dirOf(path: string): string {
  const i = path.lastIndexOf("/");
  return i === -1 ? "" : path.slice(0, i);
}

/** `components` + `../lib/x` -> `lib/x`. Plain, because these paths are shallow. */
function resolveRelative(dir: string, ref: string): string {
  const stack: string[] = [];
  for (const part of (dir ? `${dir}/${ref}` : ref).split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") stack.pop();
    else stack.push(part);
  }
  return stack.join("/");
}

/** The package a specifier belongs to: `@scope/name/sub` -> `@scope/name`. */
function packageOf(spec: string): string {
  const parts = spec.split("/");
  return spec.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

/** A specifier that names a package rather than a file or an alias. */
function isBare(spec: string): boolean {
  return !spec.startsWith(".") && !spec.startsWith("/") && !spec.startsWith("~");
}

/**
 * Every file a specifier could mean, given where it was written and what the
 * tsconfig maps.
 *
 * ONE resolver, because two would disagree — and they did. The "is this
 * stylesheet imported?" rule followed only relative paths, so a real project
 * whose root layout said `import "@/globals.css"` was reported as importing
 * nothing, and the Execute loop spent four passes and about $0.11 rewriting a
 * file that was correct. A false blocking finding is not a smaller mistake
 * than a missed one; it is a more expensive one.
 */
function candidatesFor(
  fromFile: string,
  spec: string,
  aliases: { prefix: string; targets: string[] }[],
): string[] {
  const bases: string[] = [];
  if (!isBare(spec)) {
    bases.push(resolveRelative(dirOf(fromFile), spec));
  } else {
    for (const a of aliases) {
      if (!a.prefix || !spec.startsWith(a.prefix)) continue;
      const rest = spec.slice(a.prefix.length);
      for (const target of a.targets) bases.push(target ? `${target}/${rest}` : rest);
    }
  }
  const out: string[] = [];
  for (const base of bases) {
    for (const e of TRY_EXT) out.push(base + e);
    for (const e of TRY_INDEX) out.push(base + e);
  }
  return out;
}

export function checkBuildability(files: readonly SourceFile[]): Finding[] {
  const findings: Finding[] = [];
  const add = (f: Finding) => {
    /* One finding per (id, file). A file importing four missing modules is one
       broken import rule, not four — and as open items, four lines saying the
       same thing would push the real work off the list. */
    if (!findings.some((x) => x.id === f.id && x.file === f.file)) findings.push(f);
  };

  const present = new Set(files.map((f) => f.path));
  const byPath = new Map(files.map((f) => [f.path, f.content]));
  const code = files.filter((f) => CODE.test(f.path));
  const styles = files.filter((f) => STYLE.test(f.path));

  // --------------------------------------------------------------- manifest
  const manifestFile = byPath.get("package.json");
  let manifest: Record<string, unknown> | null = null;
  if (manifestFile !== undefined) {
    const parsed = parseJsonc(manifestFile);
    if (parsed === null || typeof parsed !== "object") {
      add({
        id: "manifest-unparseable",
        severity: "blocking",
        file: "package.json",
        message: "`package.json` is not valid JSON. Nothing can be installed until it parses.",
      });
    } else {
      manifest = parsed as Record<string, unknown>;
    }
  }

  const deps = new Set<string>();
  for (const key of ["dependencies", "devDependencies", "peerDependencies", "optionalDependencies"]) {
    const block = manifest?.[key];
    if (block && typeof block === "object") for (const name of Object.keys(block)) deps.add(name);
  }

  // --------------------------------------------------------------- tsconfig
  const tsconfigPath = present.has("tsconfig.json")
    ? "tsconfig.json"
    : present.has("jsconfig.json") ? "jsconfig.json" : null;
  /* The mapping, not just the prefixes. `"@/*": ["./*"]` means `@/x` IS `./x`,
     and a checker that knows the prefix exists but cannot follow it will report
     a file as unimported while a bundler resolves it perfectly well. */
  let aliases: { prefix: string; targets: string[] }[] = [];
  if (tsconfigPath) {
    const parsed = parseJsonc(byPath.get(tsconfigPath)!);
    if (parsed === null || typeof parsed !== "object") {
      add({
        id: "tsconfig-unparseable",
        severity: "blocking",
        file: tsconfigPath,
        message: `\`${tsconfigPath}\` is not valid JSON. TypeScript will not compile until it parses.`,
      });
    } else {
      const opts = (parsed as {
        compilerOptions?: { paths?: Record<string, unknown>; baseUrl?: string };
      }).compilerOptions;
      /* A `paths` key is a pattern like `@/*`; its value is where that resolves.
         Both halves are kept: the prefix decides whether an import is aliased,
         the targets decide what file it means. */
      const baseUrl = (opts?.baseUrl ?? "").replace(/^\.\/?/, "").replace(/\/$/, "");
      for (const [pattern, value] of Object.entries(opts?.paths ?? {})) {
        const targets = (Array.isArray(value) ? value : [])
          .filter((v): v is string => typeof v === "string")
          .map((v) => {
            const cleaned = v.replace(/\*$/, "").replace(/^\.\//, "").replace(/\/$/, "");
            return baseUrl ? `${baseUrl}/${cleaned}`.replace(/\/$/, "") : cleaned;
          });
        aliases.push({ prefix: pattern.replace(/\*$/, ""), targets });
      }
    }
  }

  // ------------------------------------------------------- every specifier
  for (const file of code) {
    for (const m of file.content.matchAll(SPECIFIER)) {
      const spec = m[1].trim();
      if (!spec) continue;

      if (!isBare(spec)) {
        /*
          A RELATIVE IMPORT MUST NAME A FILE THAT IS IN THE BUNDLE.

          Resolved from the IMPORTING file's directory, which is how a bundler
          resolves it — resolving from the root would pass things the build
          then fails on.
        */
        if (spec.startsWith("~")) continue;
        const base = resolveRelative(dirOf(file.path), spec);
        const hit =
          TRY_EXT.some((e) => present.has(base + e)) ||
          TRY_INDEX.some((e) => present.has(base + e));
        if (!hit) {
          add({
            id: "unresolved-relative-import",
            severity: "blocking",
            file: file.path,
            message: `\`${file.path}\` imports \`${spec}\`, and no file in this repository answers to it. Add the file, or correct the path.`,
          });
        }
        continue;
      }

      /*
        AN ALIAS IS NOT A PACKAGE, AND THIS IS THE DEFECT THAT SHIPPED.

        `@/components/Calculator` looks like a scoped package and is not one:
        a scope is `@scope/name`, so `@/` — an empty scope — can only be a path
        alias. `~/` is the other common one. Either needs a `paths` entry in
        tsconfig, and without it the module resolver simply does not find it.
      */
      const looksAliased = spec.startsWith("@/") || spec.startsWith("~/");
      const declared = aliases.some((a) => a.prefix && spec.startsWith(a.prefix));
      if (looksAliased && !declared) {
        add({
          id: "alias-without-paths",
          severity: "blocking",
          file: tsconfigPath ?? "tsconfig.json",
          message:
            `Imports use the \`${spec.slice(0, 2)}\` path alias — \`${file.path}\` imports \`${spec}\` — but ` +
            `${tsconfigPath ? `\`${tsconfigPath}\`` : "no tsconfig"} declares no matching \`compilerOptions.paths\`. ` +
            'Add `"baseUrl": "."` and `"paths": { "@/*": ["./*"] }`, or change every such import to a relative path.',
        });
        continue;
      }
      if (declared) {
        /* An alias that IS declared still has to land on a file. `@/x` with a
           mapping and no `x` fails exactly as a relative import would, and
           waving it through was the gap that let the mapping go unchecked. */
        const hit = candidatesFor(file.path, spec, aliases).some((p) => present.has(p));
        if (!hit) {
          add({
            id: "unresolved-alias-import",
            severity: "blocking",
            file: file.path,
            message: `\`${file.path}\` imports \`${spec}\`, and the \`paths\` mapping in ${tsconfigPath ?? "tsconfig"} does not lead to any file in this repository. Add the file, or correct the import.`,
          });
        }
        continue;
      }

      /*
        A PACKAGE MUST BE DECLARED, or `npm install` will not fetch it and the
        import fails at build time on a machine that is not the author's.

        Skipped entirely when there is no manifest: a repository with no
        package.json is not a Node project, and every bare specifier in it is
        somebody else's concern.
      */
      if (!manifest) continue;
      if (spec.startsWith("node:")) continue;
      const pkg = packageOf(spec);
      if (BUILTINS.has(pkg) || deps.has(pkg)) continue;
      add({
        id: "undeclared-dependency",
        severity: "blocking",
        file: "package.json",
        message: `\`${file.path}\` imports \`${pkg}\`, which is not in \`package.json\`. Add it to dependencies, or stop importing it.`,
      });
    }
  }

  // ------------------------------------------------------------- Next.js
  if (deps.has("next")) {
    const appDir = ["app", "src/app"].find((d) =>
      [...present].some((p) => p.startsWith(`${d}/`)));
    const layout = [...present].find((p) => /^(?:src\/)?app\/layout\.[jt]sx?$/.test(p));
    const pagesApp = [...present].find((p) => /^(?:src\/)?pages\/_app\.[jt]sx?$/.test(p));

    if (!layout && !pagesApp) {
      add({
        id: "next-no-entry",
        severity: "blocking",
        file: "",
        message:
          "`next` is a dependency but there is no `app/layout.tsx` and no `pages/_app.tsx`. " +
          "Next.js has no entry point to build.",
      });
    }

    if (layout) {
      const text = byPath.get(layout)!;
      if (!text.includes("<html") || !text.includes("<body")) {
        add({
          id: "next-layout-no-html",
          severity: "blocking",
          file: layout,
          message: `\`${layout}\` is the root layout, so it must render both \`<html>\` and \`<body>\`. Next.js fails the build without them.`,
        });
      }
    }

    /*
      A SERVER COMPONENT CANNOT HOLD STATE OR A HANDLER.

      Everything under `app/` is a server component unless the file opens with
      `"use client"`, and using a hook or an event handler in one is a BUILD
      error, not a runtime surprise. It is also the single easiest mistake to
      make when writing a React file by hand.
    */
    const CLIENT_ONLY = /\b(?:useState|useEffect|useLayoutEffect|useRef|useReducer|useContext|useMemo|useCallback)\s*\(|\son(?:Click|Change|Submit|Input|KeyDown|KeyUp|Focus|Blur)\s*=/;
    for (const f of code) {
      if (!appDir || !f.path.startsWith(`${appDir}/`)) continue;
      if (!CLIENT_ONLY.test(f.content)) continue;
      const head = f.content.slice(0, 400);
      if (/^\s*(?:\/\*[\s\S]*?\*\/\s*)?["']use client["']/.test(head)) continue;
      add({
        id: "missing-use-client",
        severity: "blocking",
        file: f.path,
        message: `\`${f.path}\` uses a React hook or an event handler but has no \`"use client"\` at the top. Under \`app/\` that is a build error.`,
      });
    }
  }

  // ------------------------------------------------------------- Tailwind
  if (deps.has("tailwindcss")) {
    const config = [...present].find((p) => /^tailwind\.config\.[cm]?[jt]s$/.test(p));
    const postcss = [...present].find((p) => /^postcss\.config\.[cm]?[jt]s$/.test(p))
      ?? [...present].find((p) => /^postcss\.config\.json$/.test(p));
    const sheet = styles.find((s) => /@tailwind\b|@import\s+["']tailwindcss["']/.test(s.content));

    if (!config) {
      add({
        id: "tailwind-no-config",
        severity: "blocking",
        file: "",
        message: "`tailwindcss` is a dependency but there is no `tailwind.config.*`. No utility classes will be generated.",
      });
    }
    if (!postcss) {
      add({
        id: "tailwind-no-postcss",
        severity: "blocking",
        file: "",
        message: "`tailwindcss` is a dependency but there is no `postcss.config.*`. Tailwind runs as a PostCSS plugin; without it the directives are emitted as-is.",
      });
    }
    if (!sheet) {
      add({
        id: "tailwind-no-stylesheet",
        severity: "blocking",
        file: "",
        message: "`tailwindcss` is a dependency but no stylesheet contains `@tailwind` or `@import \"tailwindcss\"`. Nothing pulls the utilities in.",
      });
    } else {
      /*
        THE STYLESHEET HAS TO BE IMPORTED BY SOMETHING.

        A globals.css nobody imports is the quietest failure in this list: the
        build succeeds, the page renders, and every class silently does
        nothing. It presents as "the styling did not work", which sends people
        to look at Tailwind's config.
      */
      const imported = [...code, ...styles].some((f) => {
        if (f.path === sheet.path) return false;
        const specs = [
          ...[...f.content.matchAll(SPECIFIER)].map((m) => m[1]),
          ...[...f.content.matchAll(CSS_IMPORT)].map((m) => m[1]),
        ];
        /* Through the SAME resolver as everything else, so an aliased
           `import "@/globals.css"` counts. It did not, and a correct project
           was reported broken for four paid passes. */
        return specs.some((s) => candidatesFor(f.path, s, aliases).includes(sheet.path));
      });
      if (!imported) {
        add({
          id: "tailwind-sheet-not-imported",
          severity: "blocking",
          file: sheet.path,
          message: `\`${sheet.path}\` holds the Tailwind directives and no file imports it, so no styling reaches the page. Import it from the root layout or entry.`,
        });
      }
    }
  }

  return findings;
}

/** What Execute is asked to fix. Advisory findings are for a person to read. */
export function blockingOf(findings: readonly Finding[]): Finding[] {
  return findings.filter((f) => f.severity === "blocking");
}

/**
 * WHAT THIS MODULE ACTUALLY LOOKED AT.
 *
 * -----------------------------------------------------------------------------
 * SILENCE IS THE FAILURE THIS EXISTS TO PREVENT
 * -----------------------------------------------------------------------------
 *
 * Every rule above is about JavaScript, TypeScript, Next.js and Tailwind. Hand
 * this a Python service or a Go binary and it finds nothing — not because
 * nothing is wrong, but because no rule here can read a single line of it. The
 * empty finding list that comes back is INDISTINGUISHABLE from the empty list a
 * clean Next.js project produces.
 *
 * That is precisely the error this product exists to refuse: reporting absence
 * of a finding as absence of a problem. It was sitting inside the module built
 * to prevent it, which is the only reason it is worth this much prose.
 *
 * So coverage is reported as a first-class fact, beside the findings, and every
 * sentence this module writes names what it read and what it could not.
 */
export type Coverage = {
  /** What it recognised and therefore checked, in plain words. */
  recognised: string[];
  /** File extensions present that no rule here understands, e.g. `.py`. */
  unchecked: string[];
  /** Nothing was recognised. An empty finding list here means NOTHING. */
  blind: boolean;
};

/**
 * Code this module cannot read.
 *
 * A list of what it does NOT understand rather than a catch-all "anything
 * else", because a `.md`, a `.yml` or a `.gitignore` being unread is not a gap
 * worth reporting — nobody expects a build check to read a readme. A `.py` is.
 */
const FOREIGN_CODE = new Set([
  ".py", ".go", ".rs", ".rb", ".php", ".java", ".kt", ".swift", ".cs", ".c",
  ".cpp", ".cc", ".h", ".hpp", ".ex", ".exs", ".scala", ".clj", ".hs", ".dart",
  ".lua", ".pl", ".r", ".jl", ".zig", ".vb", ".fs",
]);

export function assessCoverage(files: readonly SourceFile[]): Coverage {
  const present = new Set(files.map((f) => f.path));
  const manifest = files.find((f) => f.path === "package.json");

  let deps: Set<string> = new Set();
  if (manifest) {
    const parsed = parseJsonc(manifest.content);
    if (parsed && typeof parsed === "object") {
      for (const key of ["dependencies", "devDependencies", "peerDependencies"]) {
        const block = (parsed as Record<string, unknown>)[key];
        if (block && typeof block === "object") for (const n of Object.keys(block)) deps.add(n);
      }
    }
  }

  const recognised: string[] = [];
  if (manifest) recognised.push("a Node manifest — imports resolved against its dependencies");
  if (present.has("tsconfig.json") || present.has("jsconfig.json")) {
    recognised.push("a TypeScript config — path aliases followed");
  }
  if (files.some((f) => CODE.test(f.path))) {
    recognised.push("JavaScript/TypeScript sources — every import checked");
  }
  if (deps.has("next")) recognised.push("Next.js — entry point, root layout and client components");
  if (deps.has("tailwindcss")) recognised.push("Tailwind — config, PostCSS and the stylesheet's import");

  const unchecked = [...new Set(
    files
      .map((f) => {
        const dot = f.path.lastIndexOf(".");
        return dot > 0 ? f.path.slice(dot).toLowerCase() : "";
      })
      .filter((ext) => FOREIGN_CODE.has(ext)),
  )].sort();

  return { recognised, unchecked, blind: recognised.length === 0 };
}

/**
 * The findings AND the coverage, as prose for a station note somebody reads.
 *
 * It always says what was read and what was not. An empty finding list over a
 * project this module cannot parse is not a clean bill, and the difference has
 * to be on the page rather than in the reader's head.
 */
export function describeReport(
  findings: readonly Finding[],
  coverage: Coverage,
): string[] {
  const out: string[] = [];

  const blocking = findings.filter((f) => f.severity === "blocking");
  const advisory = findings.filter((f) => f.severity === "advisory");

  if (blocking.length) {
    out.push(`${blocking.length} problem(s) that would stop a build:`, "");
    for (const f of blocking) out.push(`- ${f.message}`);
    out.push("");
  }
  if (advisory.length) {
    out.push(`${advisory.length} thing(s) worth a look:`, "");
    for (const f of advisory) out.push(`- ${f.message}`);
    out.push("");
  }

  /*
    THE BLIND CASE COMES FIRST AND IS UNMISTAKABLE. A reader who skims must not
    be able to come away thinking the project was examined and found sound.
  */
  if (coverage.blind) {
    out.unshift(
      "NOTHING HERE WAS CHECKED.",
      "",
      "No rule in this module understands a project of this shape — every check it",
      "has is for JavaScript, TypeScript, Next.js or Tailwind. An empty list above",
      "is the absence of a CHECK, not the absence of a problem, and it is not a",
      "statement that anything works.",
      "",
    );
    return out;
  }

  if (!blocking.length && !advisory.length) {
    out.push(
      "No unresolved import, undeclared dependency or missing framework wiring was",
      "found by reading the files.",
      "",
    );
  }

  out.push("What was read:", "");
  for (const r of coverage.recognised) out.push(`- ${r}`);
  out.push("");

  if (coverage.unchecked.length) {
    out.push(
      `What was NOT read: ${coverage.unchecked.join(", ")} file(s). No rule here`,
      "reads them, so nothing above says anything at all about that part of this",
      "repository.",
      "",
    );
  }

  out.push(
    "Found by reading the files, not by building them. Nothing here has been",
    "installed or compiled, so this is a floor and not a ceiling: a type error, a",
    "wrong algorithm or a missing peer dependency would all pass unnoticed.",
  );
  return out;
}
