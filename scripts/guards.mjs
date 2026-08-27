#!/usr/bin/env node
/**
 * Static guards — the checks that six acceptance boxes in PHASE-1.md §A/§D call
 * "a CI grep". They run here rather than in YAML so they run identically on a
 * developer's Windows machine and in CI, and so each one can carry the reason
 * it exists.
 *
 *   node scripts/guards.mjs            # source guards only
 *   node scripts/guards.mjs --bundle   # also scan .next/static (run after build)
 *
 * Three outcomes, never two:
 *   PASS  — the check ran and found nothing
 *   FAIL  — the check ran and found something; exit code 1
 *   SKIP  — the check could not run. NEVER counted as a pass, always printed
 *           with the reason and what would make it runnable.
 *
 * An exemption is written at the offending line as a marker comment:
 *
 *     const nfkc = s.normalize('NFKC').length   // guard-allow:no-nfkc why...
 *
 * The marker names the rule id, so it exempts that one line from that one rule
 * and nothing else. A central allowlist file would rot silently; this cannot.
 */

import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep, extname, dirname, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { summary } from "./lib/summary.mjs";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const SCAN_BUNDLE = process.argv.includes("--bundle");

const IGNORED_DIRS = new Set([
  "node_modules", ".next", ".git", ".vercel", "dist", "build", "coverage", ".turbo",
  // The bench directories are gitignored working material, not repo content: a
  // corpus, its outputs, and the Python venvs the extractors run in. Every rule
  // below reads a candidate with readFileSync(f, "utf8"), and
  // venv-unstructured carries a 517 MB CUDA object (libcublasLt.so.13) — past
  // V8's maximum string length, so guards did not fail a check, it CRASHED with
  // ERR_STRING_TOO_LONG before reaching the end of its own rule list. They also
  // accounted for 102,997 of the 103,716 files walked, so excluding them is the
  // difference between scanning the repository and scanning a machine.
  // (First added in 5392160; LOST in merge 8f33fa8, which resolved this file to
  // the pre-fix side — re-applied 2026-08-19. A merge can revert a fix without
  // a conflict marker in sight; the hang it brought back is how this was found.)
  "bench-corpus", "bench-tools", "bench-out",
]);

// ---------------------------------------------------------------------------
// file collection
// ---------------------------------------------------------------------------

/** @returns {string[]} repo-relative paths, POSIX-separated */
function walk(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    if (e.name.startsWith(".") && e.name !== ".github" && !e.name.startsWith(".env")) continue;
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      if (IGNORED_DIRS.has(e.name)) continue;
      walk(full, out);
    } else if (e.isFile()) {
      out.push(relative(ROOT, full).split(sep).join("/"));
    }
  }
  return out;
}

const ALL_FILES = walk(ROOT);

/**
 * Files no rule may scan.
 *
 * This file names every banned construct in order to ban it, so it fails all of
 * its own greps. Vendored bundles are third-party bytes nobody here writes —
 * flagging them trains people to ignore the whole report, which is the only way
 * a guard truly fails.
 */
const EXEMPT_FILES = new Set(["scripts/guards.mjs"]);
const isVendored = (p) => /\.min\.(js|mjs|css)$/.test(p) || p.includes("/vendor/");

function inScope(path, scope, exclude = []) {
  if (EXEMPT_FILES.has(path) || isVendored(path)) return false;
  if (exclude.some((s) => (s.endsWith("/") ? path.startsWith(s) : path === s))) return false;
  return scope.some((s) =>
    s.endsWith("/") ? path.startsWith(s) : path === s || path.endsWith(s),
  );
}

const CODE_EXT = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);

// ---------------------------------------------------------------------------
// comment stripping
//
// Without this, every rule fires on the comment that explains it — CLAUDE.md's
// "never getSession()" note in middleware.ts would fail the getSession guard
// against a codebase that is doing exactly the right thing. Comments are
// replaced with spaces so line and column numbers survive.
// ---------------------------------------------------------------------------

function stripComments(src, kind) {
  const blank = (m) => m.replace(/[^\n]/g, " ");
  if (kind === "sql") {
    return src
      .replace(/\/\*[\s\S]*?\*\//g, blank)
      .replace(/--[^\n]*/g, blank);
  }
  return src
    .replace(/\/\*[\s\S]*?\*\//g, blank)
    .replace(/(^|[^:])\/\/[^\n]*/g, (m, p1) => p1 + blank(m.slice(p1.length)));
}

function kindOf(path) {
  if (path.endsWith(".sql")) return "sql";
  if (CODE_EXT.has(extname(path))) return "code";
  return "text";
}

// ---------------------------------------------------------------------------
// the runner
// ---------------------------------------------------------------------------

const results = [];

function report(id, status, detail, hits = []) {
  results.push({ id, status, detail, hits });
}

const COMMENT_LINE = /^\s*(\/\/|\/\*|\*|--|#)/;

/** True when `guard-allow:<id>` sits on the line, or in the comment block above it. */
function isExempt(rawLines, i, id) {
  const marker = `guard-allow:${id}`;
  if (rawLines[i].includes(marker)) return true;
  for (let j = i - 1; j >= 0 && COMMENT_LINE.test(rawLines[j]); j--) {
    if (rawLines[j].includes(marker)) return true;
  }
  return false;
}

/**
 * @param {{id: string, why: string, scope: string[], pattern: RegExp,
 *          strip?: boolean}} rule
 */
function grepRule(rule) {
  const { id, why, scope, pattern, strip = true, exclude = [] } = rule;
  const files = ALL_FILES.filter((f) => inScope(f, scope, exclude));
  if (files.length === 0) {
    report(id, "SKIP", `${why}\n      no files matched scope: ${scope.join(", ")}`);
    return;
  }

  const hits = [];
  for (const path of files) {
    let raw;
    try {
      raw = readFileSync(join(ROOT, path), "utf8");
    } catch {
      continue;
    }
    const kind = kindOf(path);
    const body = strip ? stripComments(raw, kind) : raw;
    const rawLines = raw.split(/\r?\n/);
    const lines = body.split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
      const re = new RegExp(pattern.source, pattern.flags.replace("g", ""));
      if (!re.test(lines[i])) continue;
      // The marker lives in a comment, so look for it in the RAW lines: on the
      // offending line, or anywhere in the unbroken comment block directly
      // above it. An exemption worth granting usually needs a paragraph, and
      // that paragraph must not push the marker out of range.
      if (isExempt(rawLines, i, id)) continue;
      hits.push(`${path}:${i + 1}: ${rawLines[i].trim().slice(0, 120)}`);
    }
  }

  if (hits.length) report(id, "FAIL", why, hits);
  else report(id, "PASS", `${why}  (${files.length} files)`);
}

// ---------------------------------------------------------------------------
// 1. secrets and connection routes
// ---------------------------------------------------------------------------

grepRule({
  id: "no-service-role",
  why: "The service-role key carries BYPASSRLS. Importing it under src/ or mcp/ turns every policy off, including the agent cage. PHASE-1.md §A.",
  scope: ["src/", "mcp/"],
  pattern: /service[_-]?role/i,
});

grepRule({
  id: "no-hyperdrive",
  why: "Hyperdrive authenticates as a database role, so it bypasses RLS entirely. PHASE-1.md §A.",
  scope: ["src/", "mcp/", "scripts/", "tools/", "supabase/", "package.json", "next.config.ts", "next.config.mjs", "wrangler.toml", "wrangler.jsonc"],
  pattern: /hyperdrive/i,
});

/*
  THE PDF PATH THAT PICKS ITS OWN VENDOR.

  Posting a PDF to OpenRouter's `/chat/completions` with no `engine` named runs
  `mistral-ocr` — on OpenRouter's OWN key, regardless of BYOK, billed to the
  OpenRouter account. One careless code path therefore sends NDA-bound Thai
  government scans through a vendor nobody chose, and it succeeds, so nothing
  reports it.

  `src/lib/ai/client.ts` speaks only `/v1/messages`. This makes that a property
  of the build rather than of one file's discipline: the endpoint cannot
  reappear anywhere without failing the guard.
*/
grepRule({
  id: "no-chat-completions",
  why: "A PDF posted to /chat/completions with no engine runs mistral-ocr on OpenRouter's own key regardless of BYOK. Karant speaks only /v1/messages. PHASE-1.md §4.2.",
  scope: ["src/", "mcp/", "scripts/", "tools/"],
  pattern: /chat\/completions/,
});

grepRule({
  id: "no-public-connstring",
  why: "A connection string behind a NEXT_PUBLIC_ name is inlined into the client bundle by Next.js and is then public. PHASE-1.md §A.",
  scope: ["src/", "mcp/", "scripts/", "tools/", ".env", ".env.local", ".env.example", ".env.production", "next.config.ts", "next.config.mjs"],
  pattern: /NEXT_PUBLIC_[A-Z0-9_]*\s*[=:]\s*['"`]?\s*(postgres(ql)?:\/\/|.*(DB_URL|DATABASE_URL|POOLER))/i,
  strip: false,
});

// ---------------------------------------------------------------------------
// 2. auth
// ---------------------------------------------------------------------------

grepRule({
  id: "no-get-session",
  why: "getSession() reads the cookie without verifying its signature, so a forged cookie passes. getUser() calls the auth server. SPRINTS.md S1.4.",
  scope: ["src/", "mcp/"],
  pattern: /\.auth\s*\.\s*getSession\s*\(/,
});

// ---------------------------------------------------------------------------
// 3. Thai correctness
// ---------------------------------------------------------------------------

grepRule({
  id: "no-nfkc",
  why: "NFKC decomposes ำ (U+0E33), which shifts every offset after it. It presents as a highlighter that is slightly off and drifts with each ำ. PHASE-1.md §D.",
  scope: ["src/", "mcp/", "scripts/", "tools/"],
  pattern: /normalize\s*\(\s*['"`]NFK/,
});

grepRule({
  id: "no-wt-regex",
  why: "/<w:t[^>]*>(.*?)<\\/w:t>/ also matches <w:tab/>, which inflated one measured DOCX extraction 6x. CLAUDE.md.",
  scope: ["src/", "mcp/", "scripts/", "tools/"],
  pattern: /<w:t\[\^>\]\*>/,
});

/*
  A Thai string in `src/` is a HARD-CODED LABEL unless it lives in `src/messages/`.

  ---------------------------------------------------------------------------
  AMENDED 2026-08-04, WHEN THE INTERFACE GAINED A THAI TRANSLATION
  ---------------------------------------------------------------------------

  This rule used to read "the interface is English, full stop", and the reason it
  gave was precise and still holds: a Thai literal in a component is a label
  somebody typed inline, because real Thai CONTENT arrives from the database at
  runtime and never appears in source.

  The product now ships an EN/TH switcher, so there is a third category the old
  wording had no room for: Thai that is neither a slipped-in label nor corpus
  content, but a deliberate translation of the interface. Those live in exactly
  one place — `src/messages/th.json` — and nowhere else.

  So the rule is not relaxed, it is aimed. Everything under `src/` still fails on
  a Thai character; `src/messages/` is excluded because that directory's entire
  purpose is to hold them. A Thai literal in a `.tsx` is still the bug it always
  was, and now it is also a translation that would never switch back to English.

  `scripts/` and `mcp/` remain out of scope: the first holds the corpus fixtures
  that prove segmentation works, the second the U+0E33 explanation.
*/

/*
  THE PAGE THAT LISTS THE TOOLS AND THE SERVER THAT REGISTERS THEM.

  `/mcp` shows a person what their connection can do. That table lived in
  `McpPanel.tsx` and the tools lived in `mcp/index.mjs`, and nothing kept them
  in step — the page cannot import from `mcp/`, which is a separate module
  tree with its own node_modules.

  Measured 2026-08-07: the server registered ELEVEN tools and the page listed
  seven, under a heading that said "The seven tools". Neither number was
  wrong when it was written.

  Both directions matter and neither is cosmetic:
    on the server, not on the page  — a capability nobody is told they have
    on the page, not on the server  — a promise the connection cannot keep,
                                      discovered by an AI client at 11pm
*/
try {
  const serverSrc = readFileSync(join(ROOT, "mcp/index.mjs"), "utf8");
  const panelSrc = readFileSync(join(ROOT, "src/app/(app)/mcp/McpPanel.tsx"), "utf8");

  const registered = [...serverSrc.matchAll(/registerTool\(\s*['"]([a-z_]+)['"]/g)]
    .map((m) => m[1]).sort();
  const listed = [...panelSrc.matchAll(/name:\s*"(karant_[a-z_]+)"/g)]
    .map((m) => m[1]).sort();

  if (!registered.length || !listed.length) {
    report("mcp-tools-match", "SKIP",
      "Could not read both lists — mcp/index.mjs or McpPanel.tsx did not parse.");
  } else {
    const missingFromPage = registered.filter((t) => !listed.includes(t));
    const missingFromServer = listed.filter((t) => !registered.includes(t));
    const detail = missingFromPage.length || missingFromServer.length
      ? [
          missingFromPage.length ? `on the server, not on /mcp: ${missingFromPage.join(", ")}` : "",
          missingFromServer.length ? `on /mcp, not on the server: ${missingFromServer.join(", ")}` : "",
        ].filter(Boolean).join(" · ")
      : `${registered.length} tools, both lists agree`;

    report("mcp-tools-match",
      missingFromPage.length || missingFromServer.length ? "FAIL" : "PASS",
      detail);
  }
} catch (e) {
  report("mcp-tools-match", "SKIP", `Could not compare: ${e.message}`);
}

/*
  THE SAME PROBLEM ONE FLOOR UP: /mcp lists the PROMPTS too.

  `mcp-tools-match` exists because the page said seven while the server
  registered eleven, and nothing but somebody remembering kept them aligned —
  McpPanel.tsx cannot import from `mcp/`, a separate module tree with its own
  node_modules. Prompts arrived with exactly the same seam on the day they were
  added, so they get the same guard rather than waiting to drift first.

  Both directions, and neither is cosmetic:
    on the server, not on the page  — a slash command nobody is told exists
    on the page, not on the server  — a `/karant:…` that does not resolve, found
                                      by somebody who read this page and typed it
*/
try {
  const serverSrc = readFileSync(join(ROOT, "mcp/index.mjs"), "utf8");
  const panelSrc = readFileSync(join(ROOT, "src/app/(app)/mcp/McpPanel.tsx"), "utf8");

  const registered = [...serverSrc.matchAll(/registerPrompt\(\s*['"]([a-z_]+)['"]/g)]
    .map((m) => m[1]).sort();
  /* Scoped to the PROMPTS array. An unscoped `name:` match also swallows the
     TOOLS array two declarations above, and the guard then reports every tool
     as a missing prompt — noise that would get it muted inside a week. */
  const promptsBlock = panelSrc.match(/const PROMPTS = \[([\s\S]*?)\] as const;/)?.[1] ?? "";
  const listed = [...promptsBlock.matchAll(/name:\s*"([a-z_]+)"/g)]
    .map((m) => m[1]).sort();

  if (!registered.length || !listed.length) {
    report("mcp-prompts-match", "SKIP",
      `Could not read both lists — server=${registered.length} page=${listed.length}`);
  } else {
    const missingFromPage = registered.filter((x) => !listed.includes(x));
    const missingFromServer = listed.filter((x) => !registered.includes(x));
    const detail = missingFromPage.length || missingFromServer.length
      ? [
          missingFromPage.length ? `on the server, not on /mcp: ${missingFromPage.join(", ")}` : "",
          missingFromServer.length ? `on /mcp, not on the server: ${missingFromServer.join(", ")}` : "",
        ].filter(Boolean).join(" · ")
      : `${registered.length} prompts, both lists agree`;

    report("mcp-prompts-match",
      missingFromPage.length || missingFromServer.length ? "FAIL" : "PASS", detail);
  }
} catch (e) {
  report("mcp-prompts-match", "SKIP", `Could not compare: ${e.message}`);
}

/*
  EVERY KEY THE V2 MODEL DERIVES MUST EXIST IN BOTH DICTIONARIES.

  `messages-checks` compares en.json against th.json. That catches a key added
  to one and not the other — and is blind, by construction, to a key deleted
  from BOTH. Parity holds perfectly over two identically broken files.

  Which is exactly what happened: adding the loop strings REPLACED
  `factoryV2.ask` instead of merging into it, taking all eleven station
  guidance strings with it. Both dictionaries lost them, messages-checks stayed
  green, and the page rendered the literal `factoryV2.ask.execute` where a
  sentence belonged.

  A grep for `t("…")` would not have found it either: these keys are BUILT —
  `factoryV2.ask.${id}` — so the only way to check them is to enumerate the ids
  the model defines and ask the dictionary for each one.
*/
try {
  const modelSrc = readFileSync(join(ROOT, "src/lib/factory/v2-model.ts"), "utf8");
  const en = JSON.parse(readFileSync(join(ROOT, "src/messages/en.json"), "utf8"));
  const th = JSON.parse(readFileSync(join(ROOT, "src/messages/th.json"), "utf8"));

  const functionIds = [...(modelSrc.match(/export const FUNCTION_IDS = \[([\s\S]*?)\] as const;/)?.[1] ?? "")
    .matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
  const workflowIds = [...modelSrc.matchAll(/^\s{4}id: "([a-z_]+)",$/gm)].map((m) => m[1]);
  const decisionIds = [...modelSrc.matchAll(/\{ id: "([a-z_]+)", at:/g)].map((m) => m[1]);

  const wanted = [
    ...functionIds.flatMap((id) => [
      `factoryV2.function.${id}.name`,
      `factoryV2.function.${id}.desc`,
      `factoryV2.ask.${id}`,
    ]),
    ...workflowIds.flatMap((id) => [
      `factoryV2.workflow.${id}.name`,
      `factoryV2.workflow.${id}.desc`,
    ]),
    ...decisionIds.map((id) => `factoryV2.decision.${id}`),
  ];

  const lookup = (obj, path) =>
    path.split(".").reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), obj);

  const missing = wanted.filter((k) => typeof lookup(en, k) !== "string"
    || typeof lookup(th, k) !== "string");

  if (!functionIds.length || !workflowIds.length) {
    report("v2-message-keys", "SKIP",
      `Could not read the model: ${functionIds.length} functions, ${workflowIds.length} workflows.`);
  } else {
    report("v2-message-keys", missing.length === 0 ? "PASS" : "FAIL",
      missing.length === 0
        ? `${wanted.length} derived keys, all present in en and th`
        : `missing from a dictionary: ${missing.slice(0, 12).join(", ")}` +
          (missing.length > 12 ? ` (+${missing.length - 12} more)` : "") +
          "\n      A built key that is absent renders ITSELF on the page.");
  }
} catch (e) {
  report("v2-message-keys", "SKIP", `Could not compare: ${e.message}`);
}

/*
  EVERY LITERAL t("…") KEY MUST RESOLVE IN BOTH DICTIONARIES.

  `v2-message-keys` above covers the keys that are BUILT from the model, and its
  header explains why a grep could not find those. This is the other half: the
  1,300-odd keys written out literally, which nothing checked at all.

  `messages-checks` compares the two dictionaries against EACH OTHER, so a key
  that is missing from both — or present in both in an unusable shape — passes
  every check in that file. Measured 2026-08-20: 54 strings were added as FLAT
  keys (`"chainsNew.title"` at the top level), `messages-checks` reported 8
  passed, and every one of them was unreachable because `t()` splits on "." and
  walks the object. The dictionaries were consistent; they were consistently
  wrong, and the page would have rendered `chainsNew.title` in both languages.

  `messages-checks` now refuses a dot inside a key, which stops that specific
  shape. This is the general form: ask the dictionary for what the code actually
  asks it for. A key that does not resolve renders ITSELF on the page, and that
  is a defect nobody notices until a customer reads it.

  Only literal keys are checked, because only literal keys are knowable here — a
  template key is `v2-message-keys`'s problem and it is handled by enumerating
  the ids rather than by pattern-matching.
*/
try {
  const en = JSON.parse(readFileSync(join(ROOT, "src/messages/en.json"), "utf8"));
  const th = JSON.parse(readFileSync(join(ROOT, "src/messages/th.json"), "utf8"));
  const lookup = (obj, path) =>
    path.split(".").reduce((o, k) => (o && typeof o === "object" ? o[k] : undefined), obj);

  let seen = 0;
  const unresolvable = [];
  for (const file of walk(join(ROOT, "src"))) {
    if (!/\.(ts|tsx)$/.test(file)) continue;
    const src = readFileSync(file, "utf8");
    /* `t("…")` and `await t("…")`, single or double quoted. Deliberately not
       matching a template literal or a variable — see the note above. */
    for (const m of src.matchAll(/\bt\(\s*["']([^"'`]+)["']/g)) {
      const key = m[1];
      seen++;
      if (typeof lookup(en, key) !== "string" || typeof lookup(th, key) !== "string") {
        /* `walk` already returns repo-relative POSIX paths — passing one
           through `relative()` again produced `src\app\(app)\…` with Windows
           separators, which is not a path anything can click. */
        unresolvable.push(`${key}  (${file})`);
      }
    }
  }

  if (seen === 0) {
    /* A regex that matches nothing is a guard that cannot fail — this file has
       been bitten by exactly that before, when a CRLF assumption made a guard
       read zero lines and report a confident SKIP. */
    report("message-keys-resolve", "SKIP",
      "Found no literal t(\"…\") calls under src/, which cannot be right. The matcher is broken.");
  } else {
    report("message-keys-resolve", unresolvable.length === 0 ? "PASS" : "FAIL",
      unresolvable.length === 0
        ? `${seen} literal t() keys, all resolve in en and th`
        : `these render as their own name: ${unresolvable.slice(0, 10).join(", ")}` +
          (unresolvable.length > 10 ? ` (+${unresolvable.length - 10} more)` : ""));
  }
} catch (e) {
  report("message-keys-resolve", "SKIP", `Could not check: ${e.message}`);
}

/*
  THE COMMAND LIST MUST NAME COMMANDS THAT EXIST, AND MUST NAME ALL OF THEM.

  CHAINS.md §12 records the failure and asks for exactly this:

    "`runner-checks`, counted 31 and 20 … neither entry named a command that
     exists. The suite was deleted with the runner."
    "A count in prose has no constraint behind it — which is the same class of
     problem `0060` solved for `decision_points` by making `guards` fail on
     drift, and the command list has no equivalent."

  This is that equivalent, and it enforces the two halves a static check CAN
  enforce:

    · every `npm run X` named in CLAUDE.md exists in package.json. A list that
      names a deleted command is worse than one that omits it — somebody runs
      it, gets "Missing script", and concludes their checkout is broken.
    · every `*-checks` script in package.json is MENTIONED somewhere in
      CLAUDE.md. Counted 2026-08-21: there were 50 and the file mentioned 28,
      so twenty-two suites existed that no reader could learn about — including
      `v2-loop-checks`, which was being extended the same week.

  WHAT IT CANNOT ENFORCE, stated so nobody mistakes a pass for more than it is:
  the COUNTS. "27 passed" in prose is checkable only by running the suite, and
  several need a live database and a `.env.local`. §12's complaint about counts
  therefore stands — this closes the names, not the numbers.
*/
try {
  const md = readFileSync(join(ROOT, "CLAUDE.md"), "utf8");
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
  const scripts = pkg.scripts ?? {};

  /* Only lines that INVOKE a command, so prose mentioning a name in passing is
     not mistaken for a list entry. */
  const named = [...md.matchAll(/^npm run ([a-z0-9:_-]+)/gm)].map((m) => m[1]);
  const ghosts = [...new Set(named)].filter((n) => !(n in scripts));

  const suites = Object.keys(scripts).filter((k) => k.endsWith("-checks"));
  const unmentioned = suites.filter((k) => !md.includes(k));

  if (named.length === 0) {
    /* A matcher that finds nothing is a guard that cannot fail — this file has
       been bitten by exactly that when a CRLF assumption made one read zero
       lines and report a confident SKIP. */
    report("command-list-is-real", "SKIP",
      "Found no `npm run …` lines in CLAUDE.md, which cannot be right. The matcher is broken.");
  } else if (ghosts.length || unmentioned.length) {
    report("command-list-is-real", "FAIL",
      [
        ghosts.length
          ? `CLAUDE.md names commands that do not exist: ${ghosts.join(", ")}\n` +
            "      Somebody runs one, gets \"Missing script\", and concludes their checkout is broken."
          : "",
        unmentioned.length
          ? `${unmentioned.length} check suite(s) exist and are named nowhere in CLAUDE.md: ` +
            `${unmentioned.slice(0, 8).join(", ")}` +
            (unmentioned.length > 8 ? ` (+${unmentioned.length - 8} more)` : "") + "\n" +
            "      A suite no reader can learn about is a suite nobody runs."
          : "",
      ].filter(Boolean).join("\n      "));
  } else {
    report("command-list-is-real", "PASS",
      `${new Set(named).size} commands named, all real; all ${suites.length} check suites mentioned.\n` +
      "      The COUNTS in that list are still unconstrained — only running a suite can check one.");
  }
} catch (e) {
  report("command-list-is-real", "SKIP", `Could not check: ${e.message}`);
}

/*
  NO HARD-CODED CLAIM ABOUT WHICH LINES THE DATABASE ACCEPTS.

  `v2-model.ts` carried `inFactory: boolean` per line, meaning "the CHECK on
  `runs.workflow_row` accepts this". It went stale for FOUR of ten lines when
  `0055` widened that CHECK, and four cards went on telling people a line could
  not be run for months after the database had accepted it.

  Correcting the values was not the fix — a hard-coded fact about the database
  is what went stale, and re-hard-coding it just resets the clock.
  `workflow-row-vocabulary` above already requires this list, the CHECK and
  `karant_workflow_rows()` to be IDENTICAL, which makes `inFactory: false`
  unreachable beside a passing guard: the field could no longer be anything but
  `true`, so its border, chips and note were branches nothing could take.

  It is DERIVED now — `isKnownRow()` reads `WORKFLOW_ROWS`, the copy of the
  CHECK. This guard fails if the declaration comes back, because the next person
  to add a line will reach for the field they see beside the others.
*/
try {
  const model = readFileSync(join(ROOT, "src/lib/factory/v2-model.ts"), "utf8");
  const declared = [...model.matchAll(/^\s*inFactory\s*:/gm)].length;
  if (declared > 0) {
    report("no-declared-infactory", "FAIL",
      `v2-model.ts declares \`inFactory\` ${declared} time(s).` + "\n" +
      "      It is a hard-coded claim about a CHECK, and that is what went stale for four lines\n" +
      "      when 0055 widened it. Derive it with isKnownRow() from WORKFLOW_ROWS instead.");
  } else {
    report("no-declared-infactory", "PASS",
      "no line declares whether the database accepts it; the UI derives it from WORKFLOW_ROWS");
  }
} catch (e) {
  report("no-declared-infactory", "SKIP", `Could not check: ${e.message}`);
}

/*
  ONE DECISION-POINT VOCABULARY, IN TWO FILES.

  `0060` puts a CHECK on `asks.decision_point` and `decisions.decision_point`;
  `v2-model.ts` carries the same vocabulary as the decisions each production
  line stops at. Two places holding one list is two places that drift, and this
  is the third time in this repository — `WORKFLOW_ROWS` against 0055's CHECK
  and the bundle path rules against the key rules were the first two.

  The drift is silent in the worst direction: add a decision to a line in
  TypeScript, and the run walks to it, stops a person there, and the database
  refuses to record the ask — at the moment somebody is waiting to answer it.

  Compared as SETS. Order is the model's and is not a correctness property.
*/
try {
  const modelSrc = readFileSync(join(ROOT, "src/lib/factory/v2-model.ts"), "utf8");
  const sql = readFileSync(join(ROOT, "supabase/migrations/0060_decision_points.sql"), "utf8");

  /* Each workflow block, so a decision is paired with the line it belongs to —
     the stored value is `line.decision` and a bare id would compare clean while
     being wrong. */
  const fromModel = new Set();
  for (const block of modelSrc.split(/\n  \{/)) {
    const line = block.match(/id:\s*"([a-z_]+)",/);
    if (!line) continue;
    for (const m of block.matchAll(/\{\s*id:\s*"([a-z_]+)",\s*at:/g)) {
      fromModel.add(`${line[1]}.${m[1]}`);
    }
  }

  const fromSql = new Set(
    [...sql.matchAll(/'([a-z_]+\.[a-z_]+)'/g)].map((m) => m[1]),
  );

  const missingInSql = [...fromModel].filter((v) => !fromSql.has(v));
  const missingInModel = [...fromSql].filter((v) => !fromModel.has(v));

  if (fromModel.size === 0 || fromSql.size === 0) {
    report("decision-point-vocabulary", "SKIP",
      `Could not read both lists: ${fromModel.size} from the model, ${fromSql.size} from 0060.`);
  } else if (missingInSql.length === 0 && missingInModel.length === 0) {
    report("decision-point-vocabulary", "PASS",
      `${fromModel.size} decision points, identical in v2-model.ts and 0060's CHECK`);
  } else {
    report("decision-point-vocabulary", "FAIL",
      [
        missingInSql.length ? `in the model, NOT in 0060: ${missingInSql.join(", ")}` : "",
        missingInModel.length ? `in 0060, NOT in the model: ${missingInModel.join(", ")}` : "",
        "      A line that stops at a decision the database refuses fails when somebody is waiting to answer it.",
      ].filter(Boolean).join(String.fromCharCode(10) + "      "));
  }
} catch (e) {
  report("decision-point-vocabulary", "SKIP", `Could not compare: ${e.message}`);
}

/*
  ONE LINE VOCABULARY, NOW IN THREE FILES.

  `v2-model.ts` carries WORKFLOW_TYPES. `0055` puts the same ten values in
  `runs.workflow_row`'s CHECK. `0065` adds a third copy — `karant_workflow_rows()`
  — because a CHECK cannot subquery, so constraining `run_chains.plan_lines`
  needed the list reachable from an IMMUTABLE function.

  This guard's own predecessor already names the pattern: "Two places holding one
  list is two places that drift, and this is the third time in this repository."
  Three places is worse, and the third was added knowingly, so it arrives with
  the check rather than before it.

  The drift is silent and it lands on a person. Add a line in TypeScript only,
  and the planner offers it, somebody picks it, and `run_chains` refuses the
  plan. Add it to 0065 only, and a plan stores clean and then every `runs` row
  it tries to create is refused by 0055's CHECK — one layer further in, with the
  money already spent on station 0.

  Compared as SETS across all three. Order is presentational.
*/
try {
  const modelSrc = readFileSync(join(ROOT, "src/lib/factory/v2-model.ts"), "utf8");
  const sql55 = readFileSync(join(ROOT, "supabase/migrations/0055_workflow_rows_ten.sql"), "utf8");
  const sql65 = readFileSync(join(ROOT, "supabase/migrations/0065_run_chains.sql"), "utf8");

  /* The model's ids are the `id:` of each WORKFLOW_TYPES entry — the same shape
     the decision-point guard above walks, minus the nested decisions. */
  const fromModel = new Set(
    /*
      `\s*` between the fields, not a literal newline and indent.

      The first version of this read ZERO lines and reported a confident SKIP:
      v2-model.ts is CRLF on this checkout, so `,\n    uses:` could never match.
      A guard that cannot read its input is not a guard, and SKIP is exactly the
      status that makes that comfortable to walk past — the runner prints "A
      skipped guard has NOT passed" for this reason.
    */
    [...modelSrc.matchAll(/id:\s*"([a-z_]+)",\s*uses:/g)].map((m) => m[1]),
  );
  const inCheck = sql55.slice(sql55.indexOf("runs_workflow_row_check"));
  const from55 = new Set([...inCheck.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]));
  const fnBody = sql65.slice(sql65.indexOf("karant_workflow_rows()"));
  const from65 = new Set(
    [...fnBody.slice(0, fnBody.indexOf("$$", fnBody.indexOf("$$") + 2)).matchAll(/'([a-z_]+)'/g)].map((m) => m[1]),
  );

  const sizes = [fromModel.size, from55.size, from65.size];
  if (sizes.some((n) => n === 0)) {
    report("workflow-row-vocabulary", "SKIP",
      `Could not read all three lists: model ${sizes[0]}, 0055 ${sizes[1]}, 0065 ${sizes[2]}.`);
  } else {
    const all = new Set([...fromModel, ...from55, ...from65]);
    const gaps = [];
    for (const v of all) {
      const missing = [
        !fromModel.has(v) ? "v2-model.ts" : "",
        !from55.has(v) ? "0055" : "",
        !from65.has(v) ? "0065" : "",
      ].filter(Boolean);
      if (missing.length) gaps.push(`${v} missing from ${missing.join(" and ")}`);
    }
    if (gaps.length === 0) {
      report("workflow-row-vocabulary", "PASS",
        `${all.size} production lines, identical in v2-model.ts, 0055's CHECK and 0065's karant_workflow_rows()`);
    } else {
      report("workflow-row-vocabulary", "FAIL",
        gaps.concat([
          "A line the planner offers and the database refuses fails AFTER station 0 has been paid for.",
        ]).join(String.fromCharCode(10) + "      "));
    }
  }
} catch (e) {
  report("workflow-row-vocabulary", "SKIP", `Could not compare: ${e.message}`);
}

/*
  AN EXIT CODE IS NOT A VERDICT ABOUT THE SOFTWARE.

  This guard used to require the finished-job string to name the MACHINE and
  the TIME, because a remote runner reported the result and Karant had no
  standing to speak for it. Factory V2 no longer builds that way — it runs
  `npm run lint` and `npm run build` in Karant's own process, on a machine the
  person is sitting at — so "who" stopped being the interesting question.

  What survives is the part that was never about the runner: RUNNER.md section
  7's rule that a green result says what some COMMANDS returned and never
  whether the code does what was asked. `no-overclaim` catches the banned
  phrasings; this catches the copy going quiet about the distinction, which no
  word list can.
*/
try {
  const en = JSON.parse(readFileSync(join(ROOT, "src/messages/en.json"), "utf8"));
  const th = JSON.parse(readFileSync(join(ROOT, "src/messages/th.json"), "utf8"));
  const bad = [];

  for (const [lang, dict] of [["en", en], ["th", th]]) {
    const s = dict?.factoryV2?.build?.ranNote;
    if (typeof s !== "string" || !s.trim()) {
      bad.push(`${lang}: factoryV2.build.ranNote is missing`);
      continue;
    }
    /* `exit 0` is a literal and survives translation, so it is checkable in
       both. The disclaimer is pattern-matched in English only: messages-checks
       already refuses an absent or empty Thai value, and a Thai regex here
       would be a guard about wording rather than about meaning. */
    if (!s.includes("exit 0")) bad.push(`${lang}: never names the exit code it is talking about`);
  }

  if (!/does not mean/i.test(en?.factoryV2?.build?.ranNote ?? "")) {
    bad.push("en: does not separate a zero exit from the code being correct");
  }

  report("build-result-is-not-a-verdict", bad.length === 0 ? "PASS" : "FAIL",
    bad.length === 0
      ? "the build note names the exit code and refuses to call it correctness"
      : bad.join("; ") + [
          "",
          "      A green exit rendered without that distinction is the sentence a client acts on.",
        ].join(String.fromCharCode(10)));
} catch (e) {
  report("build-result-is-not-a-verdict", "SKIP", `Could not read the dictionaries: ${e.message}`);
}

/*
  THREE FILES NAME THE MERMAID BUNDLE, AND NOTHING KEPT THEM IN STEP.

    scripts/build-mermaid-bundle.mjs   WRITES it, in prebuild
    next.config.ts                     TRACES it into the deployment
    src/lib/answer/mermaid-asset.ts    READS it at runtime

  Rename it in one and every generated plan silently loses its charts: the
  renderer is simply absent, `loadMermaid()` returns undefined, and the document
  prints its diagrams as mermaid SOURCE with a polite note. Nothing errors. The
  build is green. It looks like a design choice.

  That is not a hypothetical — it is what shipped, by a different route: the file
  was gitignored and hand-made, so the trace in next.config.ts pointed at
  something no deployment had. Measured 2026-08-07 on two real plans.

  So the three paths are compared, by string, every run.
*/
try {
  const buildSrc = readFileSync(join(ROOT, "scripts/build-mermaid-bundle.mjs"), "utf8");
  const configSrc = readFileSync(join(ROOT, "next.config.ts"), "utf8");
  const assetSrc = readFileSync(join(ROOT, "src/lib/answer/mermaid-asset.ts"), "utf8");

  const written = buildSrc.match(/const OUT = "([^"]+)"/)?.[1];
  const traced = configSrc.match(/"\.\/(tools\/[A-Za-z0-9._-]+)"/)?.[1];
  /* mermaid-asset.ts builds the path with path.join("tools", "mermaid.min.js"). */
  const readParts = assetSrc.match(/path\.join\(process\.cwd\(\),\s*"([^"]+)",\s*"([^"]+)"\)/);
  const read = readParts ? `${readParts[1]}/${readParts[2]}` : undefined;

  if (!written || !traced || !read) {
    report("mermaid-bundle-path", "SKIP",
      `Could not read all three: written=${written} traced=${traced} read=${read}`);
  } else {
    const agree = written === traced && written === read;
    report("mermaid-bundle-path", agree ? "PASS" : "FAIL",
      agree
        ? `${written} — written, traced and read all name the same file`
        : `DRIFT: build writes ${written} · next.config traces ${traced} · runtime reads ${read}. ` +
          `Charts would degrade to source with no error anywhere.`);
  }
} catch (e) {
  report("mermaid-bundle-path", "SKIP", `Could not compare: ${e.message}`);
}

grepRule({
  id: "no-thai-in-ui",
  why: "Thai in src/ is a hard-coded label. Translations belong in src/messages/, which is excluded; everywhere else still fails.",
  scope: ["src/"],
  exclude: ["src/messages/"],
  pattern: /[฀-๿]/,
});

/*
  A SENTENCE IN A COMPONENT IS A STRING NOBODY CAN TRANSLATE.

  The interface has two languages as of 2026-08-04, and every user-facing string
  moved to `src/messages/`. What makes that stay true is not the migration — it
  is this. A literal typed into JSX next month renders English to a Thai reader
  with nothing failing, nothing logging, and no way to notice short of opening
  the page in Thai and reading it.

  DELIBERATELY NARROW. It matches two shapes only, both of which are prose by
  construction:

    <p>Two or more English words</p>     a JSX text node
    placeholder="Two or more words"      the four attributes a reader SEES:
                                          placeholder, title, aria-label, label

  It does NOT try to catch every string in `src/`. `className`, `href`, a
  Postgres error code, a `doc_type`, a mermaid fragment and a model id are all
  string literals and none of them are interface copy; a rule wide enough to
  reach the last few sentences would fail on hundreds of those, get muted, and
  then catch nothing. A guard that cries wolf is worse than no guard.

  Attribute values are checked in the RAW line rather than the comment-stripped
  one, because `title="…"` inside a JSX comment is not code — but `strip` would
  also remove `//` inside a URL, so the pattern requires two words and a letter
  start, which no URL has.

  The exemption is `guard-allow:no-hardcoded-ui-string`, and nothing in the tree
  needs it today. The wordmark `Karant` and the env-var name `TURNSTILE_SITE_KEY`
  survive on their own, because both are single words and the pattern demands
  two — a proper noun is not prose, and neither is translated in any language.
*/
grepRule({
  id: "no-hardcoded-ui-string",
  why: "A user-facing sentence in a component cannot be translated. It belongs in src/messages/, reached through t().",
  scope: ["src/app/", "src/components/"],
  exclude: ["src/app/api/"],
  pattern:
    />\s*[A-Z][A-Za-z']*(?:\s+[A-Za-z'][A-Za-z']*){1,}[.?!]?\s*</,
});

grepRule({
  id: "no-hardcoded-ui-attribute",
  why: "placeholder / title / aria-label / label are read by a person. A literal there is untranslatable; use t().",
  scope: ["src/app/", "src/components/"],
  exclude: ["src/app/api/"],
  pattern: /\b(?:placeholder|title|aria-label|label)="[A-Za-z][^"]*\s[^"]*"/,
});

/*
  The role ladder lives in ONE place.

  `role_rank()` in 0003_roles.sql is the source of truth, and its own comment
  says the ranks are spaced by 10 so "you change ONE number and not a single
  policy breaks". That guarantee dies the moment a component restates `>= 30`.

  Found on 2026-07-31: five bare thresholds across four files, plus the entire
  ladder duplicated as literal ranks in MemberRow.tsx. Now
  `src/lib/auth/clearance.ts` names them once — and better, most call sites use
  the booleans `karant_whoami()` already computes server-side, so no threshold
  is re-derived in TypeScript at all.
*/
grepRule({
  id: "no-bare-clearance",
  why: "Clearance thresholds belong in src/lib/auth/clearance.ts, or better, use the booleans karant_whoami() already returns. A bare >= 30 is a second copy of a number 0003_roles.sql owns.",
  scope: ["src/"],
  pattern: /\b(clearance|rank)\s*[<>]=?\s*\d+|\bclearance\s*===?\s*\d+/i,
});

grepRule({
  id: "no-empty-tail-separator",
  why: "A splitter whose separator ladder ends in '' falls back to splitting mid-character-cluster, which silently destroys Thai. CLAUDE.md.",
  scope: ["src/", "mcp/", "scripts/", "tools/"],
  // An array LITERAL of string elements whose last element is empty. A bare
  // `, '',` anywhere would match half the SQL fixtures in rls-test.mjs and mean
  // nothing.
  pattern: /\[\s*(['"`][^'"`]*['"`]\s*,\s*)+(""|''|``)\s*\]/,
});

// ---------------------------------------------------------------------------
// 4. SQL structure — checkable without a database
// ---------------------------------------------------------------------------

sqlStructureRules();

function sqlStructureRules() {
  const migrations = ALL_FILES.filter(
    (f) => f.startsWith("supabase/migrations/") && f.endsWith(".sql"),
  ).sort();

  if (migrations.length === 0) {
    report("sql-rls-every-table", "SKIP", "No migrations found under supabase/migrations/.");
    report("sql-no-permissive-for-all", "SKIP", "No migrations found under supabase/migrations/.");
    report("sql-hoisted-auth-uid", "SKIP", "No migrations found under supabase/migrations/.");
    return;
  }

  const created = [];      // { table, file, line }
  const rlsEnabled = new Set();
  const forAllHits = [];
  const bareUidHits = [];

  for (const path of migrations) {
    const raw = readFileSync(join(ROOT, path), "utf8");
    const body = stripComments(raw, "sql");
    const lines = body.split(/\r?\n/);
    const rawLines = raw.split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];

      const create = /^\s*create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?"?([a-z_][a-z0-9_]*)"?/i.exec(line);
      if (create) created.push({ table: create[1].toLowerCase(), file: path, line: i + 1 });

      const enable = /alter\s+table\s+(?:only\s+)?(?:public\.)?"?([a-z_][a-z0-9_]*)"?\s+enable\s+row\s+level\s+security/i.exec(line);
      if (enable) rlsEnabled.add(enable[1].toLowerCase());

      // `create policy ... for all` is only legitimate when RESTRICTIVE — the
      // agent cage. A PERMISSIVE FOR ALL grants insert/update/delete by
      // accident while looking like a read policy.
      if (/create\s+policy/i.test(line)) {
        const stmt = lines.slice(i, i + 3).join(" ");
        if (/\bfor\s+all\b/i.test(stmt) && !/as\s+restrictive/i.test(stmt)) {
          if (!isExempt(rawLines, i, "sql-no-permissive-for-all")) {
            forAllHits.push(`${path}:${i + 1}: ${rawLines[i].trim().slice(0, 120)}`);
          }
        }
      }

      // (select auth.uid()) lets the planner hoist it to an InitPlan, one
      // evaluation per statement instead of one per row.
      for (const m of line.matchAll(/auth\.uid\s*\(\s*\)/gi)) {
        const before = line.slice(0, m.index);
        if (!/\(\s*select\s+$/i.test(before)) {
          if (!isExempt(rawLines, i, "sql-hoisted-auth-uid")) {
            bareUidHits.push(`${path}:${i + 1}: ${rawLines[i].trim().slice(0, 120)}`);
          }
        }
      }
    }

    /*
      0005 enables RLS inside a `do $$ ... loop`, because eight identical policy
      sets hand-copied is eight chances to omit one. A literal-only scan would
      report those eight tables as unprotected, which is the exact false alarm
      that teaches people to ignore a guard. Read the loop's array literal.
    */
    for (const block of body.matchAll(/do\s*\$\$[\s\S]*?\$\$/gi)) {
      if (!/enable\s+row\s+level\s+security/i.test(block[0])) continue;
      for (const arr of block[0].matchAll(/array\s*\[([^\]]*)\]/gi)) {
        for (const ident of arr[1].matchAll(/'([a-z_][a-z0-9_]*)'/gi)) {
          rlsEnabled.add(ident[1].toLowerCase());
        }
      }
    }
  }

  const unprotected = created.filter((c) => !rlsEnabled.has(c.table));
  if (unprotected.length) {
    report(
      "sql-rls-every-table",
      "FAIL",
      "Every table in public must have RLS enabled. Invariant 1.",
      unprotected.map((c) => `${c.file}:${c.line}: table ${c.table} has no ENABLE ROW LEVEL SECURITY`),
    );
  } else {
    report(
      "sql-rls-every-table",
      "PASS",
      `Every table in public has RLS enabled. Invariant 1.  (${created.length} tables across ${migrations.length} migrations)`,
    );
  }

  if (forAllHits.length) {
    report("sql-no-permissive-for-all", "FAIL", "A PERMISSIVE policy must be per-command; FOR ALL is reserved for the RESTRICTIVE agent cage. CLAUDE.md.", forAllHits);
  } else {
    report("sql-no-permissive-for-all", "PASS", "No permissive FOR ALL policies. CLAUDE.md.");
  }

  if (bareUidHits.length) {
    report("sql-hoisted-auth-uid", "FAIL", "auth.uid() must be written (select auth.uid()) so the planner hoists it to an InitPlan. CLAUDE.md.", bareUidHits);
  } else {
    report("sql-hoisted-auth-uid", "PASS", "Every auth.uid() is hoisted as (select auth.uid()). CLAUDE.md.");
  }
}

// ---------------------------------------------------------------------------
// 5. client bundle
//
// PHASE-1.md §A says to grep .next/static for `eyJ`. That grep fails against a
// CORRECT build: NEXT_PUBLIC_SUPABASE_ANON_KEY is itself a JWT beginning `eyJ`
// and is inlined on purpose. Decoding the payload and reading `role` is the
// check that was meant — it passes the anon key and fails the service-role key,
// which is the only distinction that matters. PHASE-1.md §A has been corrected
// to say so.
// ---------------------------------------------------------------------------

bundleRule();

function bundleRule() {
  const staticDir = join(ROOT, ".next", "static");

  if (!SCAN_BUNDLE) {
    report("bundle-no-secrets", "SKIP", "Not requested. Run `npm run build` then `node scripts/guards.mjs --bundle`.");
    return;
  }
  if (!existsSync(staticDir)) {
    report("bundle-no-secrets", "SKIP", "No .next/static on disk — the build has not run. This guard cannot pass without one.");
    return;
  }

  const files = [];
  (function collect(dir) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, e.name);
      if (e.isDirectory()) collect(full);
      else if (statSync(full).size < 20 * 1024 * 1024) files.push(full);
    }
  })(staticDir);

  const hits = [];
  let jwtsSeen = 0;

  for (const full of files) {
    let src;
    try {
      src = readFileSync(full, "utf8");
    } catch {
      continue; // binary asset
    }
    const rel = relative(ROOT, full).split(sep).join("/");

    if (src.includes("sk-ant-")) hits.push(`${rel}: contains an Anthropic key prefix 'sk-ant-'`);
    if (/postgres(ql)?:\/\/[^\s"']+/.test(src)) hits.push(`${rel}: contains a Postgres connection string`);

    /*
      Supabase's current key format is NOT a JWT, so the decoder below cannot
      see it. `sb_publishable_…` is browser-safe by design and expected here;
      `sb_secret_…` is the service-role equivalent and must never be inlined.
      They differ by one word, they are adjacent in the dashboard, and copying
      the wrong one produces a working app that has silently turned RLS off.
    */
    if (/\bsb_secret_[A-Za-z0-9_-]{8,}/.test(src)) {
      hits.push(`${rel}: contains a Supabase SECRET key ('sb_secret_…') — that is the service-role key`);
    }

    for (const m of src.matchAll(/eyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}/g)) {
      const payload = decodeJwtPayload(m[0]);
      if (!payload) continue;
      jwtsSeen++;
      const role = String(payload.role ?? "");
      if (role && role !== "anon") {
        hits.push(`${rel}: JWT with role='${role}' is in the client bundle`);
      }
    }
  }

  if (hits.length) {
    report("bundle-no-secrets", "FAIL", "No secret VALUE may reach the client bundle. PHASE-1.md §A.", [...new Set(hits)]);
    return;
  }

  /*
    A build made with NEXT_PUBLIC_SUPABASE_ANON_KEY empty inlines nothing, so
    this guard finds nothing and reports green having proved nothing at all.
    That is the exact shape of a check that stops anyone looking again. Say so
    instead.
  */
  const publicKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
    "";
  const sawPublishable = files.some((full) => {
    try {
      return /\bsb_publishable_[A-Za-z0-9_-]{8,}/.test(readFileSync(full, "utf8"));
    } catch {
      return false;
    }
  });
  if (jwtsSeen === 0 && !sawPublishable && publicKey.trim() === "") {
    report(
      "bundle-no-secrets",
      "SKIP",
      "Scanned a build made with an EMPTY Supabase public key — no key was inlined, so finding none proves nothing.\n" +
        "      Set NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (or the legacy NEXT_PUBLIC_SUPABASE_ANON_KEY)\n" +
        "      in .env.local, rebuild, and re-run.",
    );
    return;
  }

  const inlined = sawPublishable
    ? `sb_publishable_ key inlined (browser-safe by design)`
    : `${jwtsSeen} inlined JWT${jwtsSeen === 1 ? "" : "s"}, all role='anon'`;

  report(
    "bundle-no-secrets",
    "PASS",
    `No secret values in the client bundle. PHASE-1.md §A.  (${files.length} files, ${inlined})`,
  );
}

function decodeJwtPayload(token) {
  try {
    const part = token.split(".")[1];
    const json = Buffer.from(part.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");
    const parsed = JSON.parse(json);
    return typeof parsed === "object" && parsed !== null ? parsed : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// 5b. the agent cage, app side
// ---------------------------------------------------------------------------

agentCagedRule();

/**
 * Everything under `src/lib/agent/` must reach the database ONLY through an
 * RPC that enters the cage.
 *
 * This is not stylistic. `set_config('karant.claims', …, is_local => true)`
 * lasts until the end of the transaction, and PostgREST gives every request its
 * own transaction — so the cage can only be entered INSIDE the function that
 * does the work. A `.from("chunks")` here would run in a transaction where no
 * claims were ever set, is_agent() is false, and every RESTRICTIVE cage policy
 * short-circuits to true. The query would succeed, return the signed-in user's
 * full org-wide visibility, and look completely normal.
 *
 * That is the failure this guard exists for: not a crash, not a denial — a
 * silently uncaged agent.
 *
 * The allow-list is the set of functions in 0010 whose FIRST statement is
 * karant_agent_begin(). Adding an RPC here without that property defeats the
 * guard, so the migration is the place to check, not this array.
 */
function agentCagedRule() {
  const CAGED_RPCS = ["karant_agent_begin", "agent_search_chunks"];
  const files = ALL_FILES.filter((f) => inScope(f, ["src/lib/agent/"]));

  if (files.length === 0) {
    report("agent-uses-caged-rpc", "SKIP",
      "No files under src/lib/agent/ — nothing to check. This is a SKIP, not a pass.");
    return;
  }

  const hits = [];
  for (const path of files) {
    const raw = readFileSync(join(ROOT, path), "utf8");
    const rawLines = raw.split(/\r?\n/);
    const lines = stripComments(raw, kindOf(path)).split(/\r?\n/);

    for (let i = 0; i < lines.length; i++) {
      if (isExempt(rawLines, i, "agent-uses-caged-rpc")) continue;

      if (/\.from\s*\(/.test(lines[i])) {
        hits.push(`${path}:${i + 1}: reaches a table directly — the cage is not entered\n        ${rawLines[i].trim().slice(0, 110)}`);
        continue;
      }

      const rpc = /\.rpc\s*\(\s*["'`]([a-z0-9_]+)["'`]/i.exec(lines[i]);
      if (rpc && !CAGED_RPCS.includes(rpc[1])) {
        hits.push(`${path}:${i + 1}: rpc("${rpc[1]}") does not enter the cage — allowed: ${CAGED_RPCS.join(", ")}`);
      }
    }
  }

  if (hits.length) {
    report("agent-uses-caged-rpc", "FAIL",
      "The agent principal must reach Postgres only through an RPC that calls karant_agent_begin() first. 0010, SPRINTS.md S1.5.",
      hits);
  } else {
    report("agent-uses-caged-rpc", "PASS",
      `The agent path uses only caged RPCs (${files.length} files, ${CAGED_RPCS.length} allowed calls). 0010.`);
  }
}

// ---------------------------------------------------------------------------
// 6. checks that need a database, declared so they are never mistaken for green
// ---------------------------------------------------------------------------

generatedTypesRule();

/**
 * `database.types.ts` starts life as a permissive placeholder so the wiring
 * compiles before a schema exists. That is the correct starting state and a
 * dangerous resting state: everything type-checks, nothing is actually typed.
 * Reported as SKIP — visible on every run, never counted as a pass.
 */
function generatedTypesRule() {
  const path = "src/lib/supabase/database.types.ts";
  const full = join(ROOT, path);

  if (!existsSync(full)) {
    report("db-generated-types", "FAIL",
      `${path} is missing, but client.ts, server.ts and middleware.ts import Database from it.`,
      [`run: npm run db:types`]);
    return;
  }

  const src = readFileSync(full, "utf8");
  if (src.includes("KARANT_TYPES_PLACEHOLDER")) {
    report("db-generated-types", "SKIP",
      "src/lib/supabase/database.types.ts is still the PLACEHOLDER — `Database` is `any`, so no query is\n" +
      "      actually type-checked. The wiring is done; only the file needs replacing:\n" +
      "        npm run db:push     apply 0001 -> 0006\n" +
      "        npm run db:types    overwrite the placeholder");
    return;
  }

  const tables = (src.match(/^ {6}\w+: \{$/gm) ?? []).length;
  if (!src.includes("export type Database") || tables === 0) {
    report("db-generated-types", "FAIL",
      `${path} exists but declares no tables — it was generated against an empty database.`,
      ["run: npm run db:push, then npm run db:types"]);
    return;
  }

  report("db-generated-types", "PASS",
    `Generated Supabase types are in place (~${tables} type blocks). Queries are type-checked against the real schema.`);
}

report("db-thai-lexemes", "SKIP",
  "to_tsvector('simple', text_seg) yielding >1 lexeme on a real Thai clause needs a live database. `npm run rls-test` territory — DIRECT_URL is not set here.");
report("db-show-trgm", "SKIP",
  "show_trgm('ค่าใช้จ่าย') needs a live database. S0 item 6, blocked on DIRECT_URL.");
report("db-rls-runtime", "SKIP",
  "relrowsecurity = true for every table in public is asserted at runtime by `npm run rls-test` (invariant 1). The static guard above proves the DDL says so; only the database proves it took effect.");

// ---------------------------------------------------------------------------
// output
// ---------------------------------------------------------------------------

const RESET = "[0m";
const colour = { PASS: "[32m", FAIL: "[31m", SKIP: "[33m" };

let failed = 0;
let skipped = 0;

console.log("");
console.log("Karant static guards");
console.log("=".repeat(72));

/*
  ---------------------------------------------------------------------------
  THE AI-DRAFT BANNER IS ONE STRING, NOT TWO
  ---------------------------------------------------------------------------

  S6: "Every completed run card and every generated `.md` carries the AI-draft
  header — the same English string as CLAUDE.md, VERBATIM."

  That box records the dashboard once carrying a Thai paraphrase, and says the
  two texts "are now one". They were not: the dashboard had the right words
  joined by an em dash where CLAUDE.md uses a line break, and nothing compared
  them. A banner that drifts is worse than no banner — it is a promise about
  what the software did NOT do, and once two versions exist nobody can say which
  one a client was shown.

  This compares the constant in `src/lib/ai/draft-banner.ts` against the fenced
  block in CLAUDE.md, character for character. Editing either alone turns it red.
*/
function draftBannerRule() {
  const id = "ai-draft-banner-verbatim";
  const why =
    "The AI-draft banner must be one string. CLAUDE.md is the authority; src/lib/ai/draft-banner.ts must match it exactly.";

  /*
    TWO BLOCKS NOW, AND BOTH ARE PINNED.

    A single fenced block was enough until `local-build.ts` made Karant execute
    something: on a run that built, "not run" is ambiguous and "It cannot
    execute code" is false. This guard could not see that — it compares CLAUDE.md
    against the constant, and the two still agreed while both were wrong. So the
    second banner is now checked the same way, and a THIRD block or a missing one
    is a failure rather than something the first match quietly skips.
  */
  const claude = readFileSync("CLAUDE.md", "utf8");
  const blocks = [...claude.matchAll(/```\r?\n(⚠ AI draft[\s\S]*?)\r?\n```/g)]
    .map((x) => x[1].replace(/\r/g, "").trim());
  if (blocks.length !== 3) {
    return report(id, "FAIL",
      `${why}\n      CLAUDE.md holds ${blocks.length} fenced AI-draft block(s); expected 3 ` +
      "(the draft banner, the one for a run Karant built, then the one for a page listing many runs).");
  }

  const bannerPath = "src/lib/ai/draft-banner.ts";
  if (!existsSync(bannerPath)) {
    return report(id, "FAIL", `${why}\n      ${bannerPath} does not exist.`);
  }
  const src = readFileSync(bannerPath, "utf8");

  /* Rebuild each constant from its literal parts rather than importing it — a
     guard that imports the thing it checks inherits whatever that module does.
     `(?![_A-Z])` so `AI_DRAFT_BANNER` does not match `AI_DRAFT_BANNER_BUILT`. */
  const literalOf = (name) => {
    const lit = src.match(new RegExp(`${name}(?![_A-Z])\\s*=\\s*([\\s\\S]*?);`));
    if (!lit) return null;
    return [...lit[1].matchAll(/"([^"]*)"/g)]
      .map((x) => x[1].split(String.fromCharCode(92) + "n").join(String.fromCharCode(10)))
      .join("")
      .trim();
  };

  /* ORDER IS THE CONTRACT — the blocks are matched positionally against
     CLAUDE.md. Moving one in the document without moving it here compares the
     wrong pair, which fails loudly rather than silently; that is what makes
     positional acceptable at three. */
  const wanted = [
    ["AI_DRAFT_BANNER", blocks[0]],
    ["AI_DRAFT_BANNER_BUILT", blocks[1]],
    ["AI_DRAFT_BANNER_MANY", blocks[2]],
  ];
  for (const [name, spec] of wanted) {
    const actual = literalOf(name);
    if (actual === null) {
      return report(id, "FAIL", `${why}\n      Could not find the ${name} literal.`);
    }
    if (actual !== spec) {
      return report(id, "FAIL",
        `${why}\n      ${name}\n      CLAUDE.md: ${JSON.stringify(spec)}\n      constant : ${JSON.stringify(actual)}`);
    }
  }

  /* And each has to be USED — a constant nobody renders is not a banner. */
  const users = ALL_FILES.filter(
    (f) => !f.endsWith("draft-banner.ts") && readFileSync(f, "utf8").includes("AI_DRAFT_BANNER"),
  );
  if (!users.length) {
    return report(id, "FAIL", `${why}\n      Nothing imports AI_DRAFT_BANNER, so no banner is rendered.`);
  }
  const builtUsers = ALL_FILES.filter(
    (f) => !f.endsWith("draft-banner.ts") && readFileSync(f, "utf8").includes("AI_DRAFT_BANNER_BUILT"),
  );
  if (!builtUsers.length) {
    return report(id, "FAIL",
      `${why}\n      Nothing imports AI_DRAFT_BANNER_BUILT, so a run that BUILT still ships the ` +
      "banner saying Karant cannot execute code.");
  }
  const manyUsers = ALL_FILES.filter(
    (f) => !f.endsWith("draft-banner.ts") && readFileSync(f, "utf8").includes("AI_DRAFT_BANNER_MANY"),
  );
  if (!manyUsers.length) {
    return report(id, "FAIL",
      `${why}\n      Nothing imports AI_DRAFT_BANNER_MANY, so a page listing many runs is either ` +
      "carrying a per-run banner that is wrong about most of the rows, or carrying none at all.");
  }

  /*
    Nothing in the RUNNING CODE may retype the wording instead of importing it.

    Scoped to `src/` and `mcp/`, not everything. A first version scanned every
    file and failed on PHASE-1.md, README.md and this guard itself — all of
    which quote the banner on purpose, because documentation about a string has
    to contain the string. What must not happen is a second RENDERED copy.
  */
  const retyped = ALL_FILES.filter(
    (f) =>
      !f.endsWith("draft-banner.ts") &&
      (inScope(f, ["src/"]) || inScope(f, ["mcp/"])) &&
      /⚠ AI draft/.test(readFileSync(f, "utf8")),
  );
  if (retyped.length) {
    return report(id, "FAIL",
      `${why}\n      The wording is retyped instead of imported.`, retyped);
  }

  report(id, "PASS",
    `${why}\n      All three blocks match CLAUDE.md verbatim; rendered by ${users.length} file(s) — ` +
    `${builtUsers.length} can emit the built form, ${manyUsers.length} the many-run form.`);
}
draftBannerRule();

/*
  ---------------------------------------------------------------------------
  NOTHING CLAIMS IT BUILT, TESTED OR SHIPPED ANYTHING
  ---------------------------------------------------------------------------

  S6: "No generated artifact or UI string claims a build, a test run, or
  production readiness."

  CLAUDE.md gives the reason in full: the deployed product has no execution
  environment. Vercel has no filesystem and no subprocess, so the running agent
  cannot clone, install, build or test. A sentence claiming otherwise is not
  optimistic, it is false — and it is false in the direction a client acts on.

  Scoped to text a USER or a generated document can see. The words are perfectly
  legitimate in a test suite that really does run, which is why `scripts/` is
  not in scope.
*/
grepRule({
  id: "no-overclaim",
  why:
    "The deployed product cannot build, test or deploy anything (CLAUDE.md). A UI string or generated artifact claiming it did is false in the direction a client acts on.",
  scope: ["src/", "mcp/"],
  pattern:
    /\b(all tests? (?:pass|passed|passing)|tests? (?:pass|passed) (?:successfully|cleanly)|build (?:succeeded|successful|passed)|successfully built|ready for production|production[- ]ready|fully tested|verified working|deployed successfully|it builds|builds (?:fine|cleanly|without errors)|compiles (?:fine|cleanly|successfully)|runs correctly|tests? are green|the build is green)\b/i,
});

/*
  ---------------------------------------------------------------------------
  ONE DOOR — A SERVER ACTION IS A THIN WRAPPER OVER A MODULE A ROUTE ALSO CALLS
  ---------------------------------------------------------------------------

  docs/adr/0006-one-door.md. Every operation lives in a caller-agnostic module
  under src/lib/ and has an HTTP route; a "use server" file may only assemble a
  context, call the module and return. Logic that lives in an action exists for
  the browser and silently not for an agent, and an agent that then grows its
  own way in is the colleague who bypasses the team's interface.

  Four things, per "use server" file under src/app (minus the cookie-writers,
  which exist precisely to touch the Next request and response):
    1. every exported async function body is at most 12 lines;
    2. no body — and no helper beside them — contains a token that does work:
       supabase.from(  .rpc(  fetch(  signedRequest(  generate(
    3. the file carries `// one-door: src/lib/<module>.ts` and that file exists;
    4. at least one route.ts under src/app/api imports that module, so the
       same operation is reachable over a bearer token.
  One line per failing function or file. The red list IS the lift backlog.
*/
function oneDoorRule() {
  const id = "one-door";
  const why =
    "A server action may only be a thin wrapper (ctx → module → return) over a src/lib module that an api route also calls (docs/adr/0006-one-door.md). Logic in an action exists for the browser and not for an agent.";
  const MAX_BODY_LINES = 12;
  const FORBIDDEN = ["supabase.from(", ".rpc(", "fetch(", "signedRequest(", "generate("];
  const EXEMPT = new Set([
    "src/app/(auth)/actions.ts",
    "src/app/locale-action.ts",
    "src/app/org-action.ts",
  ]);

  const isUseServer = (stripped) => {
    const first = stripped.split(/\r?\n/).find((l) => l.trim() !== "") ?? "";
    return /^\s*["']use server["'];?\s*$/.test(first);
  };

  const actionFiles = ALL_FILES.filter((f) => {
    if (!f.startsWith("src/app/") || !/\.tsx?$/.test(f) || EXEMPT.has(f)) return false;
    try {
      return isUseServer(stripComments(readFileSync(join(ROOT, f), "utf8"), "ts"));
    } catch {
      return false;
    }
  });
  if (actionFiles.length === 0) {
    report(id, "SKIP", `${why}\n      no "use server" files found under src/app/`);
    return;
  }

  /* Every module a route.ts under src/app/api imports, resolved to a repo path. */
  const resolveImport = (fromFile, spec) => {
    let base;
    if (spec.startsWith("@/")) base = "src/" + spec.slice(2);
    else if (spec.startsWith(".")) base = normalize(join(dirname(fromFile), spec));
    else return null;
    for (const cand of [base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`]) {
      if (/\.tsx?$/.test(cand) && existsSync(join(ROOT, cand))) return cand;
    }
    return null;
  };
  const routeImports = new Set();
  for (const f of ALL_FILES.filter((p) => p.startsWith("src/app/api/") && /\/route\.ts$/.test(p))) {
    const src = stripComments(readFileSync(join(ROOT, f), "utf8"), "ts");
    for (const m of src.matchAll(/\bfrom\s+["']([^"']+)["']/g)) {
      const r = resolveImport(f, m[1]);
      if (r) routeImports.add(r);
    }
  }

  /* Exported async functions: start at the declaration, find the body's `{`
     at paren depth 0, brace-match to its end. Lines strictly inside count. */
  const exportedFunctions = (src) => {
    const out = [];
    const decl = /^export\s+async\s+function\s+([A-Za-z0-9_$]+)/gm;
    for (const m of src.matchAll(decl)) {
      let i = m.index + m[0].length;
      let paren = 0;
      let open = -1;
      for (; i < src.length; i++) {
        const c = src[i];
        if (c === "(") paren++;
        else if (c === ")") paren--;
        else if (c === "{" && paren === 0) { open = i; break; }
      }
      if (open < 0) continue;
      let depth = 0;
      let close = -1;
      for (let j = open; j < src.length; j++) {
        if (src[j] === "{") depth++;
        else if (src[j] === "}" && --depth === 0) { close = j; break; }
      }
      if (close < 0) continue;
      const body = src.slice(open + 1, close);
      const lines = body.split(/\r?\n/).filter((l) => l.trim() !== "").length;
      out.push({ name: m[1], body, lines });
    }
    return out;
  };

  const hits = [];
  for (const path of actionFiles) {
    const raw = readFileSync(join(ROOT, path), "utf8");
    const src = stripComments(raw, "ts");
    const fns = exportedFunctions(src);
    const rawLines = raw.split(/\r?\n/);

    for (const fn of fns) {
      if (fn.lines > MAX_BODY_LINES) {
        hits.push(`${path}: ${fn.name}() — body is ${fn.lines} lines (max ${MAX_BODY_LINES})`);
      }
      const found = FORBIDDEN.filter((tok) => fn.body.includes(tok));
      if (found.length) hits.push(`${path}: ${fn.name}() — does work itself: ${found.join(" ")}`);
    }
    /* A helper beside the exports is the same work under a different name. */
    const outside = src
      .split(/\r?\n/)
      .map((l, i) => ({ l, i }))
      .filter(({ l }) => FORBIDDEN.some((tok) => l.includes(tok)))
      .filter(({ l }) => !fns.some((fn) => fn.body.includes(l)));
    for (const { l, i } of outside) {
      if (isExempt(rawLines, i, id)) continue;
      hits.push(`${path}:${i + 1}: work outside any exported function: ${l.trim().slice(0, 100)}`);
    }

    const marker = raw.match(/^\s*\/\/\s*one-door:\s*(\S+)\s*$/m);
    if (!marker) {
      hits.push(`${path}: no \`// one-door: src/lib/<module>.ts\` marker`);
      continue;
    }
    const mod = marker[1];
    if (!existsSync(join(ROOT, mod))) {
      hits.push(`${path}: one-door module does not exist: ${mod}`);
      continue;
    }
    if (!routeImports.has(mod)) {
      hits.push(`${path}: no route.ts under src/app/api imports ${mod}`);
    }
  }

  if (hits.length) report(id, "FAIL", why, hits);
  else report(id, "PASS", `${why}  (${actionFiles.length} action files, ${routeImports.size} modules behind routes)`);
}
oneDoorRule();

for (const r of results) {
  if (r.status === "FAIL") failed++;
  if (r.status === "SKIP") skipped++;
  console.log(`${colour[r.status]}${r.status.padEnd(4)}${RESET}  ${r.id}`);
  console.log(`      ${r.detail.replace(/\n/g, "\n      ")}`);
  for (const h of r.hits.slice(0, r.id === "one-door" ? 200 : 20)) console.log(`      → ${h}`);
  if (r.hits.length > 20) console.log(`      → ...and ${r.hits.length - 20} more`);
  console.log("");
}

console.log("=".repeat(72));
console.log(
  `${results.length - failed - skipped} passed · ${failed} failed · ${skipped} skipped`,
);
if (skipped > 0) {
  console.log("A skipped guard has NOT passed. Each one prints what would make it runnable.");
}
console.log("");

summary({ name: "guards", passed: results.length - failed - skipped, failed, skipped });
