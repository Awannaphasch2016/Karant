/**
 * ADR-0006 — a server action is a thin wrapper over a module a route also calls.
 */

import { existsSync, readFileSync } from "node:fs";
import { dirname, join, normalize } from "node:path";
import { ALL_FILES, ROOT } from "../lib/files.mjs";
import { stripComments } from "../lib/source.mjs";
import { isExempt, report } from "../lib/report.mjs";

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
export function checkOneDoor() {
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
