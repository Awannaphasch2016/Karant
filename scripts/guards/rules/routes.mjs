/**
 * A LINK THIS PRODUCT EMITS MUST RESOLVE TO A ROUTE THIS PRODUCT HAS.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS RULE EXISTS
 * -----------------------------------------------------------------------------
 *
 * `2bfd2ac` cut Factory V1 and deleted `factory/[orgSlug]/runs/[runId]/page.tsx`
 * with the rest of it. `src/lib/runs/href.ts` — the ONE shared answer to "where
 * does a run live", read by /agents and /pane — kept returning
 * `/factory/<slug>/runs/<id>` for any run whose engine is not `v2`. Nothing
 * complained. `tsc` has nothing to say about a string, the build renders the
 * link happily, and the 404 only arrives for the person who clicks it. It
 * survived from the cut until this audit, and `runs.engine` DEFAULTS to
 * `'factory'`, so it was not a link only historical rows could reach.
 *
 * Two other surfaces had the same defect independently — `/agents/[runId]`'s
 * Resume button and `/factory-v2/[runId]`'s redirect both sent a non-v2 run to
 * a page that `notFound()`s anything but v2 — which is the argument for a rule
 * rather than three fixes: they were written at different times by people
 * reading different files, and the only thing they share is that no check
 * compared a URL against the route table.
 *
 * -----------------------------------------------------------------------------
 * WHAT IT CAN AND CANNOT SAY
 * -----------------------------------------------------------------------------
 *
 * It reads the route table off disk — `page.tsx` and `route.ts` under
 * `src/app` — and matches every app-path literal in `src/` against it, with a
 * dynamic segment matching exactly one path segment. Static beats dynamic, the
 * way Next resolves.
 *
 * It CANNOT prove a link is reachable, that the page renders, or that RLS lets
 * this reader see it. It proves one thing: the address names a route that
 * exists. An empty finding list here is not "navigation works".
 *
 * A path built from a variable (`` `/projects/${id}` ``) is checked with the
 * interpolation standing in for one segment, which is what it always is. A
 * literal that is prose rather than a link — a path named inside a comment —
 * is not scanned, because comments are stripped first.
 */

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ROOT, ALL_FILES } from "../lib/files.mjs";
import { stripComments, kindOf, CODE_EXT } from "../lib/source.mjs";
import { report, isExempt } from "../lib/report.mjs";

const APP = "src/app/";

/** Route groups `(app)` and parallel segments `@x` are not part of the URL. */
function toUrl(file) {
  const segs = file.slice(APP.length).split("/").slice(0, -1)
    .filter((s) => !(s.startsWith("(") && s.endsWith(")")))
    .filter((s) => !s.startsWith("@"));
  return "/" + segs.join("/");
}

const META = new Set([".", "*", "+", "?", "^", "$", "{", "}", "(", ")", "|", "[", "]"]);
const esc = (s) => [...s].map((c) => (META.has(c) ? "\\" + c : c)).join("");

function toRegExp(url) {
  const body = url.split("/").filter(Boolean).map((s) =>
    s.startsWith("[[...") ? "(.*)" :
    s.startsWith("[...") ? "(.+)" :
    s.startsWith("[") ? "([^/]+)" : esc(s),
  ).join("/");
  return new RegExp("^/" + body + "$");
}

/*
  `/lib/factory/demo-repo.ts` and its neighbours emit the HTML of a GENERATED
  application. `href="/refunds"` there is a route of the thing Karant built for
  somebody else, and checking it against Karant's own route table is a category
  error — it would fail forever and teach people to ignore this rule.
*/
const EMITS_FOREIGN_HTML = [
  "src/lib/factory/demo-repo.ts",
  "src/lib/factory/bundle.ts",
  "src/lib/factory/v2-repo.ts",
  "src/lib/answer/doc-style.ts",
];

export function checkInternalLinks() {
  const routeFiles = ALL_FILES.filter(
    (f) => f.startsWith(APP) && (f.endsWith("/page.tsx") || f.endsWith("/route.ts")),
  );
  if (routeFiles.length === 0) {
    report("no-dead-internal-link", "SKIP",
      "No route files found under src/app — nothing to compare links against.");
    return;
  }

  /* Static before dynamic, longest first — how Next itself resolves. */
  const dyn = (u) => u.split("/").filter((s) => s.startsWith("[")).length;
  const routes = [...new Set(routeFiles.map(toUrl))]
    .sort((a, b) => dyn(a) - dyn(b) || b.length - a.length)
    .map((u) => ({ u, re: toRegExp(u) }));

  /* The top-level segments that exist. A literal whose first segment is not one
     of these is not an app path — it is a vendor URL path, an R2 key, a regex. */
  const TOP = new Set(routes.map((r) => r.u.split("/")[1]).filter(Boolean));

  const hits = [];
  for (const f of ALL_FILES) {
    if (!f.startsWith("src/")) continue;
    if (!CODE_EXT.has(f.slice(f.lastIndexOf(".")))) continue;
    if (EMITS_FOREIGN_HTML.includes(f)) continue;

    let raw;
    try { raw = readFileSync(join(ROOT, f), "utf8"); } catch { continue; }
    const rawLines = raw.split("\n");
    /* Comments stripped: a path NAMED in prose (this file names several) is
       documentation, not a link, and must not fail the rule it documents. */
    const code = stripComments(raw, kindOf(f));
    const lines = code.split("\n");

    for (let i = 0; i < lines.length; i++) {
      for (const m of lines[i].matchAll(/["`](\/[^"`\n]*)["`]/g)) {
        const rawPath = m[1];
        const head = rawPath.split("/")[1]?.split(/[?#]/)[0] ?? "";
        if (!TOP.has(head)) continue;

        const url = rawPath.split(/[?#]/)[0]
          .replace(/\$\{[^}]*\}/g, "X")
          .replace(/\/+$/, "") || "/";
        /* An interpolation this crude substitution could not flatten — a path
           assembled across a ternary, say. Not judged rather than guessed at. */
        if (/[${}]/.test(url)) continue;
        if (routes.some((r) => r.re.test(url))) continue;
        if (isExempt(rawLines, i, "no-dead-internal-link")) continue;
        hits.push(`${f}:${i + 1}  ${rawPath}`);
      }
    }
  }

  report("no-dead-internal-link", hits.length ? "FAIL" : "PASS",
    hits.length
      ? `${hits.length} link(s) name a route that does not exist. tsc cannot see a string, ` +
        `the build stays green, and the 404 arrives for whoever clicks it.`
      : `Every app-path literal under src/ resolves against the ${routes.length} routes on disk.`,
    hits);
}

/**
 * A `#fragment` in an internal link must name an id that the target renders.
 *
 * `WorkflowRail` sent "+ Start" to `/projects/<id>?tab=workflows#start`. No
 * element in this repository has ever carried `id="start"` — the starter's own
 * panel is `start-workflow`, and it only existed while the disclosure was open,
 * so even the right spelling would have resolved to nothing on arrival. The
 * link scrolled nowhere and the reader landed at the top of the page.
 *
 * The id is looked for ANYWHERE under src/, not in the target route's own
 * files: a page composes components from across the tree, and resolving which
 * of them renders at a given URL is not something a grep can do honestly. So
 * this is the weaker claim — "something renders this id" — and it is still
 * enough to catch a fragment that names nothing at all.
 */
export function checkLinkFragments() {
  const ids = new Set();
  const links = [];

  for (const f of ALL_FILES) {
    if (!f.startsWith("src/")) continue;
    if (!CODE_EXT.has(f.slice(f.lastIndexOf(".")))) continue;
    if (EMITS_FOREIGN_HTML.includes(f)) continue;

    let raw;
    try { raw = readFileSync(join(ROOT, f), "utf8"); } catch { continue; }
    const code = stripComments(raw, kindOf(f));
    for (const m of code.matchAll(/\bid=["'{`]?["'`]?([A-Za-z][\w-]*)["'`]?\}?/g)) ids.add(m[1]);
    /* An id built from a template — `id={`row-${i}`}` — cannot be compared to a
       literal fragment, so record the static prefix as present. */
    for (const m of code.matchAll(/\bid=\{`([A-Za-z][\w-]*)\$\{/g)) ids.add(m[1]);

    const lines = code.split("\n");
    for (let i = 0; i < lines.length; i++) {
      for (const m of lines[i].matchAll(/href=\{?["`][^"`\n]*#([A-Za-z][\w-]*)["`]/g)) {
        links.push({ f, line: i + 1, frag: m[1], raw });
      }
    }
  }

  const hits = links
    .filter((l) => !ids.has(l.frag))
    .filter((l) => !isExempt(l.raw.split("\n"), l.line - 1, "link-fragment-exists"))
    .map((l) => `${l.f}:${l.line}  #${l.frag}`);

  report("link-fragment-exists", hits.length ? "FAIL" : "PASS",
    hits.length
      ? `${hits.length} link(s) point at a fragment no element renders — the browser scrolls nowhere.`
      : `Every #fragment in an internal link names an id something under src/ renders (${links.length} checked).`,
    hits);
}
