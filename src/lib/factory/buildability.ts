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
 * =============================================================================
 * shadcn/ui, AND WHY A MODEL CANNOT PRODUCE IT FROM MEMORY
 * =============================================================================
 *
 * shadcn/ui is not a package. `npx shadcn init` GENERATES the wiring — a
 * `components.json`, a block of CSS custom properties under `:root`, and a
 * `theme.extend.colors` map pointing at them — and `npx shadcn add button`
 * copies a component in. Execute cannot run a CLI, so a model asked for shadcn
 * writes the half it has read a thousand times, `button.tsx`, and omits the
 * generated half that gives its class names any meaning.
 *
 * Run 764fce10 is the measurement, 2026-08-09. The brief said "NextJS
 * (TypeScript) and shadcn ui". What came back:
 *
 *   components/ui/button.tsx   uses bg-primary, text-primary-foreground,
 *                              border-input, ring-ring, ring-offset-background,
 *                              bg-destructive, bg-secondary, bg-accent …
 *   tailwind.config.ts         theme: { extend: {} }        ← defines none of them
 *   app/globals.css            @tailwind + a reset          ← no :root variables
 *   components.json            absent
 *
 * `npm install && npm run build` exited **0** and printed *Compiled
 * successfully*, because an undefined Tailwind class is not a compile error —
 * it emits nothing. Every button on that page renders unstyled, and the only
 * signal anybody gets is that it looks wrong.
 *
 * That is the exact failure shape this module exists for: decidable by reading,
 * invisible to a build. So it is checked here rather than left to the compiler,
 * which has already been asked and already said yes.
 */
const SHADCN_TOKENS = [
  "background", "foreground", "card", "card-foreground", "popover",
  "popover-foreground", "primary", "primary-foreground", "secondary",
  "secondary-foreground", "muted", "muted-foreground", "accent",
  "accent-foreground", "destructive", "destructive-foreground",
  "border", "input", "ring",
] as const;

/**
 * A utility built on one of those tokens, e.g. `bg-primary`.
 *
 * The token alternation is LONGEST-FIRST so `text-primary-foreground` is read
 * as the `primary-foreground` token and not as `primary` with a stray suffix —
 * they are different keys and reporting the wrong one sends the fix to the
 * wrong line. `ring-offset` precedes `ring` for the same reason.
 *
 * None of these are Tailwind built-ins: stock Tailwind has no `primary`, no
 * `background`, no `input`. Seeing one is therefore proof that SOMETHING was
 * expected to define it, which is what makes the check safe to run at all.
 */
const TOKEN_UTILITY = new RegExp(
  "\\b(?:bg|text|border|ring-offset|ring|divide|outline|fill|stroke|from|via|to|placeholder|caret|decoration|shadow)-(" +
    [...SHADCN_TOKENS].sort((a, b) => b.length - a.length).join("|") +
    ")\\b",
  "g",
);

/** `var(--foo)` inside a Tailwind config's colour values. */
const CSS_VAR_REF = /var\(\s*--([A-Za-z0-9_-]+)\s*\)/g;

/**
 * Is this token declared anywhere the config could see it?
 *
 * Deliberately TEXTUAL. A `tailwind.config.ts` is TypeScript — it can compute
 * its colours, spread a shared object, or import them from another file — so
 * there is no parse that is both correct and cheap. Every form below errs
 * towards saying "declared", which is the safe direction: a missed defect costs
 * a reader ten minutes, and a false blocking finding costs a paid Execute pass
 * rewriting something that was already right.
 *
 * -----------------------------------------------------------------------------
 * THREE FORMS, AND THE FIRST DRAFT ONLY HAD ONE
 * -----------------------------------------------------------------------------
 *
 * A single "does the word appear, not glued to another word" test looks
 * sufficient and is not. shadcn declares the paired tokens as CSS variables —
 * `foreground: "hsl(var(--primary-foreground))"` — where the character before
 * the name is a DASH, so a guard excluding dashes rejects the very form the
 * library ships. Running the canary against a correctly fixed copy of run
 * 764fce10 reported four tokens still missing, which is how it was found rather
 * than shipped.
 *
 * And the nested form has no textual occurrence at all. Written with literal
 * colours,
 *
 *     primary: { DEFAULT: "#111", foreground: "#fff" }
 *
 * declares `primary-foreground` while containing no such string anywhere — so
 * head-and-tail is checked separately, or every hand-written palette earns a
 * blocking finding it does not deserve.
 */
function configDeclaresToken(configText: string, token: string): boolean {
  /* `primary:` or `"primary":` — an object key. */
  const asKey = (name: string) =>
    new RegExp(`(?:^|[^\\w-])["']?${name}["']?\\s*:`).test(configText);
  /* `var(--primary-foreground)` — the shadcn idiom. A dash may precede it. */
  const asVar = (name: string) => new RegExp(`--${name}(?![\\w-])`).test(configText);

  if (asKey(token) || asVar(token)) return true;

  const dash = token.indexOf("-");
  if (dash > 0) {
    const head = token.slice(0, dash);
    const tail = token.slice(dash + 1);
    if ((asKey(head) || asVar(head)) && asKey(tail)) return true;
  }
  return false;
}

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
  const aliases: { prefix: string; targets: string[] }[] = [];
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
  /*
    TAILWIND 4 NEEDS NO CONFIG FILE, AND `tailwind-no-config` USED TO FAIL IT.

    v4 moved configuration into CSS: `@import "tailwindcss"` and a `@theme`
    block, with `tailwind.config.js` optional. So that rule reported every
    legitimate v4 project as broken — a blocking finding, fed straight into the
    Execute loop, which would have spent a paid pass adding a file v4 does not
    read. Found while writing the shadcn rules below, 2026-08-09; no v4 project
    had reached the checker yet, which is the only reason it had not cost
    anything.

    Two signals, either one sufficient: the declared version, and the CSS idiom.
    A project pinned to `^4` that still writes `@tailwind base` is caught by the
    second being absent, and vice versa.

    Hoisted out of the Tailwind block because the shadcn rules need both — where
    a token must be DECLARED differs between the two majors.
  */
  const tailwindConfigPath = [...present].find((p) => /^tailwind\.config\.[cm]?[jt]s$/.test(p));
  const tailwindVersion = ((): string => {
    for (const key of ["dependencies", "devDependencies", "peerDependencies"]) {
      const block = manifest?.[key];
      if (block && typeof block === "object") {
        const v = (block as Record<string, unknown>)["tailwindcss"];
        if (typeof v === "string") return v;
      }
    }
    return "";
  })();
  const isTailwindV4 =
    /^[^0-9]*4(?:\.|$)/.test(tailwindVersion) ||
    styles.some((s) => /@import\s+["']tailwindcss["']/.test(s.content) && !/@tailwind\b/.test(s.content));

  if (deps.has("tailwindcss")) {
    const config = tailwindConfigPath;
    const postcss = [...present].find((p) => /^postcss\.config\.[cm]?[jt]s$/.test(p))
      ?? [...present].find((p) => /^postcss\.config\.json$/.test(p));
    const sheet = styles.find((s) => /@tailwind\b|@import\s+["']tailwindcss["']/.test(s.content));
    const isV4 = isTailwindV4;

    if (!config && !isV4) {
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

  // ------------------------------------------------------------- shadcn/ui
  /*
    THE PROJECT HAS TO BE CLAIMING TO BE shadcn BEFORE ANY OF THIS RUNS.

    Two independent signals, both required: a component under `components/ui/`,
    and at least one utility built on the token vocabulary. Either alone is
    innocent — a `components/ui/` folder is an ordinary way to organise
    components, and someone may define a `primary` colour having never heard of
    shadcn. Together they are what `npx shadcn add` leaves behind.

    Everything below is then about the half that CLI generates and a model
    forgets. Nothing here asks whether the component is good.
  */
  const uiFiles = code.filter((f) => /^(?:src\/)?components\/ui\//.test(f.path));
  const tokenUses = new Map<string, string[]>();
  for (const f of code) {
    const found = [...new Set([...f.content.matchAll(TOKEN_UTILITY)].map((m) => m[1]))];
    if (found.length) tokenUses.set(f.path, found);
  }
  const looksShadcn = uiFiles.length > 0 && tokenUses.size > 0;

  if (looksShadcn) {
    const configText = tailwindConfigPath ? byPath.get(tailwindConfigPath)! : "";
    /*
      A PLUGIN CAN DEFINE THESE NAMES, AND THEN NONE OF IT IS MISSING.

      daisyUI ships `primary`, `secondary`, `accent` and more as a plugin, so a
      config that loads one may legitimately declare nothing itself. Reading a
      plugin's palette is out of reach here, so the honest move is to stand
      down: a check that cannot see the answer must not report one.
    */
    const hasPlugin =
      /\bdaisyui\b/.test(configText) ||
      /plugins\s*:\s*\[\s*[^\]\s]/.test(configText) ||
      [...deps].some((d) => /^daisyui$|^@?tailwind.*plugin|plugin$/.test(d));

    /* v3 declares tokens in the JS config; v4 declares them as `--color-x`
       inside a CSS `@theme` block. Asking the wrong one is a false finding. */
    const styleText = styles.map((s) => s.content).join(NL);
    const declared = (token: string): boolean =>
      isTailwindV4
        ? new RegExp(`--color-${token}\\s*:`).test(styleText)
        : configDeclaresToken(configText, token);

    const missing = new Set<string>();
    for (const tokens of tokenUses.values()) {
      for (const token of tokens) if (!declared(token)) missing.add(token);
    }

    if (!hasPlugin && missing.size) {
      /*
        THE ONE THAT SHIPPED. An undefined Tailwind colour emits NO CSS — not a
        warning, not a fallback, nothing — so the build stays green and every
        component styled with it renders bare. Blocking, because the deliverable
        is visibly wrong and the fix is a block of config.
      */
      const shown = [...missing].sort().slice(0, 8);
      const where = [...tokenUses.entries()]
        .filter(([, ts]) => ts.some((t) => missing.has(t)))
        .map(([p]) => p);
      add({
        id: "shadcn-tokens-undefined",
        severity: "blocking",
        file: tailwindConfigPath ?? (isTailwindV4 ? (styles[0]?.path ?? "") : "tailwind.config.ts"),
        message:
          `${where[0]}${where.length > 1 ? ` and ${where.length - 1} other file(s)` : ""} use the shadcn colour ` +
          `token(s) \`${shown.join("`, `")}\`${missing.size > shown.length ? ` and ${missing.size - shown.length} more` : ""}, ` +
          `and ${isTailwindV4 ? "no `@theme` block declares them as `--color-*`" : "`" + (tailwindConfigPath ?? "tailwind.config.ts") + "` declares none of them"}. ` +
          "Tailwind emits nothing for an undefined colour, so the build succeeds and the components render unstyled. " +
          (isTailwindV4
            ? "Declare each one in `@theme`."
            : "Add them under `theme.extend.colors`, mapped to CSS variables in the shadcn way — `primary: { DEFAULT: \"hsl(var(--primary))\", foreground: \"hsl(var(--primary-foreground))\" }`."),
      });
    }

    /*
      THE OTHER HALF OF THE SAME WIRING: a config may map `hsl(var(--primary))`
      correctly and no stylesheet ever define `--primary`. The utility is then
      generated, resolves to `hsl()`, and the browser discards the declaration —
      the same invisible result by a different route, so it gets its own id
      rather than being folded into the one above.
    */
    if (!isTailwindV4 && configText) {
      const referenced = [...new Set([...configText.matchAll(CSS_VAR_REF)].map((m) => m[1]))];
      const undefinedVars = referenced.filter(
        (name) => !new RegExp(`--${name}\\s*:`).test(styleText),
      );
      if (undefinedVars.length) {
        const shown = undefinedVars.sort().slice(0, 8);
        add({
          id: "shadcn-css-variables-undefined",
          severity: "blocking",
          file: styles[0]?.path ?? "",
          message:
            `\`${tailwindConfigPath}\` maps colours to \`${shown.map((v) => `--${v}`).join("`, `")}\`` +
            `${undefinedVars.length > shown.length ? ` and ${undefinedVars.length - shown.length} more` : ""}, ` +
            "and no stylesheet defines them. The utilities are generated but resolve to an invalid colour, " +
            "which the browser drops silently. Define them under `:root` (and under `.dark`, if a dark theme is offered).",
        });
      }
    }

    /*
      `components.json` IS WHAT MAKES THE NEXT COMPONENT POSSIBLE.

      It is not read at build time, and this is still blocking — the same
      standing as `tailwind-sheet-not-imported`, which also builds fine and
      still delivers something that does not work. Without it `npx shadcn add
      dialog` cannot run in the handed-over repository, so the deliverable is a
      copy of two shadcn files rather than a project anybody can carry on with.
    */
    if (!present.has("components.json")) {
      add({
        id: "shadcn-no-components-json",
        severity: "blocking",
        file: "components.json",
        message:
          `\`${uiFiles[0].path}\` is a shadcn/ui component and there is no \`components.json\`, so \`npx shadcn add …\` ` +
          "cannot run in this repository and no further component can be installed. Add it, naming the style, the " +
          "Tailwind config and stylesheet paths, and the `@/*` aliases actually used here.",
      });
    }
  }

  /*
    `asChild` IS A RADIX Slot IDIOM AND DOES NOTHING WITHOUT IT.

    Checked repo-wide rather than inside the shadcn block: the prop is
    meaningful wherever Slot is, and a component that accepts it while
    forwarding to a plain `<button>` silently ignores it — `<Button asChild><Link
    /></Button>` then renders a button wrapping an anchor, which is invalid HTML
    and a real bug that no compiler mentions.

    If the package IS imported but undeclared, `undeclared-dependency` has
    already said so, and this stays quiet rather than saying it twice.
  */
  const importsSlot = code.some((f) => /@radix-ui\/react-slot/.test(f.content));
  if (!importsSlot) {
    const user = code.find((f) => /\basChild\b/.test(f.content));
    if (user) {
      add({
        id: "aschild-without-slot",
        severity: "blocking",
        file: user.path,
        message:
          `\`${user.path}\` uses \`asChild\`, and nothing in this repository imports \`@radix-ui/react-slot\`. ` +
          "Without `Slot` the prop is accepted and ignored, so the element renders as itself and wraps its child. " +
          "Import `Slot`, add `@radix-ui/react-slot` to dependencies, and render it when `asChild` is set — or drop the prop.",
      });
    }
  }

  return findings;
}

/** What Execute is asked to fix. Advisory findings are for a person to read. */
/**
 * Should a job be DISPATCHED when reading the source already found faults?
 *
 * prompt/CHAINS.md §9 Phase 5 asks for "the cascade holds — blocking findings
 * mean the sandbox never runs". Answering it uncovered that the two builds this
 * product can perform want OPPOSITE answers, and giving them one would be wrong
 * for whichever got the other's.
 *
 * -----------------------------------------------------------------------------
 * A PAID BUILD IS GATED. A FREE ONE IS NOT
 * -----------------------------------------------------------------------------
 *
 *   PAID (a sandbox)  a blocking finding means don't spend. Money on a build
 *                     that reading says is broken buys a failure already known.
 *
 *   FREE (local-build) run it ANYWAY, and this is the half that surprises.
 *
 * The reason is in this file's own history. The first shadcn matcher produced
 * FOUR blocking findings against a repository that had already been fixed
 * correctly — the word-boundary guard refused `hsl(var(--primary-foreground))`
 * because the character before the name is a dash. Had a cascade suppressed the
 * build on blocking findings, that run would have lost the only thing capable of
 * refuting them: `next build`'s own exit code.
 *
 * This module can say "this is wrong". It can NEVER say "this builds" — its
 * header says so, and `CLAUDE.md` repeats it. A reading that suppresses the
 * compiler has promoted itself from evidence to verdict, and the one class of
 * error it cannot detect is its own false positive.
 *
 * So: a free build is ground truth and always runs. A paid one is a purchase,
 * and a purchase against known-broken input is refused. Neither answer is the
 * timid one; they differ because what is at stake differs.
 */
export function shouldDispatchBuild(
  findings: readonly Finding[],
  /** `free` is Karant's own process; `paid` is any metered sandbox. */
  cost: "free" | "paid",
): { dispatch: boolean; reason: string | null } {
  if (cost === "free") {
    /* Always. The compiler is the only thing that can contradict a false
       blocking finding, and suppressing it would make this module unfalsifiable
       — the exact property `cite.ts`'s `{undefined}.has(undefined)` bug had. */
    return { dispatch: true, reason: null };
  }
  const blocking = blockingOf(findings);
  if (blocking.length === 0) return { dispatch: true, reason: null };
  return {
    dispatch: false,
    /* NAMES them. "Refused" with no list is a refusal nobody can act on, and the
       whole point is that the fix is already known. */
    reason:
      `${blocking.length} blocking finding(s) were read out of the source, so no paid build ` +
      `was dispatched: ${blocking.map((b) => b.id).join(", ")}. Nothing was spent, and this ` +
      `is not a statement that the project would otherwise have built.`,
  };
}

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

  const deps: Set<string> = new Set();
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

  /*
    Reported only when the shadcn rules could actually have fired, on the same
    two signals `checkBuildability` requires. Listing it because the project
    merely has Tailwind would tell a reader their component library was examined
    when no rule had anything to look at.
  */
  /* Through `matchAll`, never `TOKEN_UTILITY.test`. A /g/ regex carries
     `lastIndex` between calls, so `.test` across a list of files starts each
     one part-way through the previous match and misses real hits — a bug that
     reads as intermittent and would make this line untrustworthy. */
  const usesTokens = files.some(
    (f) => CODE.test(f.path) && [...f.content.matchAll(TOKEN_UTILITY)].length > 0,
  );
  if ([...present].some((p) => /^(?:src\/)?components\/ui\//.test(p)) && usesTokens) {
    recognised.push("shadcn/ui — colour tokens, the CSS variables behind them, and the component registry");
  }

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

  /*
    "MUST BE FIXED", NOT "WOULD STOP A BUILD" — the old wording was false.

    `tailwind-sheet-not-imported` and `shadcn-tokens-undefined` both compile
    perfectly and deliver a page with no styling on it, so a heading promising
    that everything under it stops a build described the list wrongly in the
    exact direction that matters: a reader who then saw the build go green
    would conclude the findings were spurious. Corrected 2026-08-09.
  */
  if (blocking.length) {
    out.push(`${blocking.length} problem(s) that must be fixed:`, "");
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
