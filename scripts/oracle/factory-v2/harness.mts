/**
 * The machinery underneath the FactoryV2 oracle: a DOM, a controllable clock,
 * a bundler, and one React root.
 *
 * Nothing here knows anything about FactoryV2. It is separated from the
 * scenario catalogue for the reason station 6 of `/refactor` gives — the
 * plumbing is proved before any subject-matter moves through it, so a red
 * result has a short suspect list.
 *
 * ---------------------------------------------------------------------------
 * THE CLOCK IS FAKE ON PURPOSE, AND IT IS NOT FAKE FOR REACT
 * ---------------------------------------------------------------------------
 *
 * FactoryV2 advances itself on a `setTimeout(STEP_MS)` and counts seconds on a
 * `setInterval(1000)`. Both are behaviour: a refactor that drops the cleanup
 * on either produces a run that skips a station, which is precisely the defect
 * the founding refactor's byte-diff caught in another form. So the timers are
 * virtual and the oracle advances them explicitly.
 *
 * React's own scheduler must NOT run on that clock, or a virtual clock that is
 * never advanced would deadlock rendering. The real `setTimeout` is therefore
 * kept and handed back to the scheduler under `queueMicrotask`/`MessageChannel`
 * — measured: React 19 does not reach for `setTimeout` on the paths this
 * harness exercises, and the fake clock's `pendingCount()` is asserted to be
 * zero between scenarios so a stray React timer could not hide in it.
 */

import { build } from "esbuild";
import { Window } from "happy-dom";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync, mkdirSync, statSync } from "node:fs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const REPO = path.resolve(HERE, "../../..");

/* ---- the clock ----------------------------------------------------------- */

type Timer = { id: number; at: number; fn: () => void; every: number | null };

class FakeClock {
  now = 0;
  private seq = 1;
  private timers = new Map<number, Timer>();
  readonly realSetTimeout = globalThis.setTimeout.bind(globalThis);

  setTimeout = (fn: () => void, ms = 0): number => {
    const id = this.seq++;
    this.timers.set(id, { id, at: this.now + ms, fn, every: null });
    return id;
  };
  setInterval = (fn: () => void, ms = 0): number => {
    const id = this.seq++;
    this.timers.set(id, { id, at: this.now + ms, fn, every: Math.max(1, ms) });
    return id;
  };
  clear = (id: number | undefined): void => {
    if (id !== undefined) this.timers.delete(id);
  };
  /** rAF is a timer too: FactoryV2 drives the inter-station bar with one. */
  requestAnimationFrame = (fn: (t: number) => void): number =>
    this.setTimeout(() => fn(this.now), 16);
  cancelAnimationFrame = (id: number): void => this.clear(id);

  pendingCount(): number {
    return this.timers.size;
  }

  /** Fire everything due within `ms`, in due order, then in id order. */
  advance(ms: number): void {
    const target = this.now + ms;
    for (;;) {
      const due = [...this.timers.values()]
        .filter((t) => t.at <= target)
        .sort((a, b) => a.at - b.at || a.id - b.id);
      if (due.length === 0) break;
      const t = due[0];
      this.now = Math.max(this.now, t.at);
      if (t.every === null) this.timers.delete(t.id);
      else t.at = this.now + t.every;
      t.fn();
    }
    this.now = target;
  }

  reset(): void {
    this.timers.clear();
    this.now = 0;
  }
}

export const clock = new FakeClock();

/* ---- the DOM ------------------------------------------------------------- */

let installed = false;

export function installDom(): void {
  if (installed) return;
  installed = true;
  const w = new Window({ url: "https://karant.test/factory-v2" });
  const g = globalThis as unknown as Record<string, unknown>;
  for (const key of Object.getOwnPropertyNames(w)) {
    if (key === "undefined" || key in g) continue;
    try {
      const v = (w as unknown as Record<string, unknown>)[key];
      g[key] = typeof v === "function" ? (v as (...a: unknown[]) => unknown).bind(w) : v;
    } catch {
      /* a getter that throws off-document is not something this harness needs */
    }
  }
  const define = (key: string, value: unknown) => {
    Object.defineProperty(g, key, { value, writable: true, configurable: true });
  };
  define("window", w);
  define("document", w.document);
  define("navigator", w.navigator);
  define("location", w.location);
  define("HTMLElement", w.HTMLElement);
  define("Element", w.Element);
  define("Node", w.Node);
  define("Event", w.Event);
  define("MouseEvent", w.MouseEvent);
  define("File", w.File);
  define("FormData", w.FormData);
  define("getComputedStyle", w.getComputedStyle.bind(w));

  const fakes: Record<string, unknown> = {
    setTimeout: clock.setTimeout,
    setInterval: clock.setInterval,
    clearTimeout: clock.clear,
    clearInterval: clock.clear,
    requestAnimationFrame: clock.requestAnimationFrame,
    cancelAnimationFrame: clock.cancelAnimationFrame,
  };
  for (const target of [g, w as unknown as Record<string, unknown>]) {
    for (const [key, value] of Object.entries(fakes)) {
      Object.defineProperty(target, key, { value, writable: true, configurable: true });
    }
  }

  define("IS_REACT_ACT_ENVIRONMENT", true);
}

/* ---- the bundle ---------------------------------------------------------- */

/**
 * The three server-action modules, replaced by the recorder. Matched by the
 * tail of the import specifier rather than by resolved path, because
 * `../factory/[orgSlug]/attach-actions` contains characters that are a route
 * group on disk and a glob metacharacter everywhere else.
 */
const SERVER_ACTION_MODULES = [
  "/factory-v2/actions",
  "/attach-actions",
  "/build-actions",
];

export async function buildBundle(): Promise<string> {
  /* Inside the repo, not the system temp dir: the bundle keeps `react` and
     `react-dom` external so the runner and the component share one instance,
     and a file in /tmp cannot resolve them. `node_modules/.cache/` is already
     ignored, so nothing new enters the tree. */
  const dir = path.join(REPO, "node_modules", ".cache", "factory-v2-oracle");
  mkdirSync(dir, { recursive: true });
  const out = path.join(dir, "bundle.mjs");
  await build({
    entryPoints: [path.join(HERE, "entry.tsx")],
    outfile: out,
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node20",
    jsx: "automatic",
    logLevel: "silent",
    external: ["react", "react-dom", "react/jsx-runtime", "react-dom/client"],
    plugins: [
      {
        name: "karant-oracle-resolve",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (a) => {
            const stub = path.join(HERE, "stub-actions.ts");
            /* Resolved against the importer, because the V2 loop is imported as
               a bare `./actions` and would otherwise slip past the seam — which
               it did on the first run, and the tell was `server-only` appearing
               in the bundle graph. */
            const resolved = a.path.startsWith(".")
              ? path.resolve(a.resolveDir, a.path)
              : a.path;
            for (const tail of SERVER_ACTION_MODULES) {
              if (resolved.endsWith(tail)) return { path: stub };
            }
            if (a.path.startsWith("@/")) {
              const base = path.join(REPO, "src", a.path.slice(2));
              /* `paths` in tsconfig is a bundler concern; esbuild is given the
                 same extension ladder Next uses, explicitly. */
              for (const ext of ["", ".tsx", ".ts", ".json", "/index.tsx", "/index.ts"]) {
                if (existsSync(base + ext) && statSync(base + ext).isFile()) {
                  return { path: base + ext };
                }
              }
              return { errors: [{ text: `oracle: cannot resolve ${a.path}` }] };
            }
            return null;
          });
        },
      },
    ],
  });
  return out;
}

/* ---- rendering ----------------------------------------------------------- */

/**
 * A snapshot is the body's HTML, one tag per line so a diff points at the
 * element that moved rather than at "line 1".
 */
export function snapshotHtml(el: Element): string {
  return el.innerHTML
    .replace(/></g, ">\n<")
    .split("\n")
    .map((s) => s.trimEnd())
    .join("\n");
}
