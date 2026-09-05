import { isSafeArtifactName } from "./key.ts";

/**
 * Many files out of one gate — an application rather than a document.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS NEEDS NO RUNNER, AND WHERE THAT STOPS
 * ---------------------------------------------------------------------------
 *
 * A vanilla HTML/CSS/JS application has no build step and no dependencies: you
 * open `index.html` and it works. The runtime is the reader's own browser,
 * which is not Karant executing anything — it is the artifact being opened by
 * the person who asked for it. That distinction is what makes a working
 * calculator reachable today while `docs/spec/RUNNER.md` steps 2-6 are unbuilt.
 *
 * It stops precisely where a build step begins. React, a bundler, `npm
 * install`, a test suite, Python — all of those need something to RUN, and
 * nothing here pretends otherwise.
 *
 * ---------------------------------------------------------------------------
 * THE SHAPE FOLLOWS THE REQUIREMENT
 * ---------------------------------------------------------------------------
 *
 * There is no "how many files" control. A brief asking for a greeting yields
 * one file; a brief asking for a calculator with history and keyboard input
 * yields four. The model decides the tree, this module decides whether the tree
 * is safe and coherent, and a person decides whether to keep it.
 */

export const BUNDLE_SYSTEM = [
  "You are the build stage of a document and application factory.",
  "",
  "Return ONLY a JSON object: { \"entry\": string, \"files\": [{ \"path\": string,",
  "\"content\": string }] }",
  "",
  "RULES:",
  "1. `path` is relative, uses forward slashes, and never begins with `/` or",
  "   contains `..`. Example: `index.html`, `css/styles.css`, `js/app.js`.",
  "2. `entry` is the path a person opens first — `index.html` for anything with",
  "   a user interface. It MUST appear in `files`.",
  "3. Produce a WORKING, SELF-CONTAINED result. No build step, no bundler, no",
  "   package manager, and no CDN or network request of any kind: the reader may",
  "   open it with no internet. Plain HTML, CSS and JavaScript only.",
  "4. Every `<script src>`, `<link href>` and `<img src>` must point at a file",
  "   you are also returning. A reference to a file that is not in `files` is a",
  "   broken application, and it is the most common way generated output fails.",
  "5. Produce as many files as the brief actually needs and no more. A greeting",
  "   is one file. Do not split a small thing across four files to look thorough.",
  "6. You cannot run, test, build or deploy this. Never claim you did, and never",
  "   write a comment saying something was verified.",
].join("\n");

export type ProposedFile = { path?: string; content?: string };

export type BundleFile = { path: string; content: string };

export type ValidatedBundle = {
  files: BundleFile[];
  /** The file a person opens. Always present in `files` when `files` is not empty. */
  entry: string;
  /** Refused for path safety, emptiness, or being a duplicate. */
  dropped: { path: string; why: string }[];
};

/** One directory deep is a real layout; five is a model padding. */
/*
  RAISED FROM 4 AND 40 ON 2026-08-08, for a real project rather than a page.

  Those numbers fitted the Factory's deliverable — a document, or a small
  self-contained page. Factory V2 produces a REPOSITORY, and an ordinary
  Next.js layout goes deeper and wider than that: `src/app/components/ui/x.tsx`
  is five segments, and a project with config, styles, components and tests
  passes forty files without padding.

  Still bounded, and for the same reason as before: the depth stops a model
  burying an object where nobody will look for it, and the count stops one brief
  producing an archive nobody will read. What changed is the shape being
  produced, not the intent.
*/
const MAX_DEPTH = 6;
const MAX_FILES = 80;
/** Generous for hand-written source, small enough that one file cannot blow the archive. */
const MAX_FILE_BYTES = 256 * 1024;

/**
 * A relative path that cannot leave the bundle.
 *
 * `isSafeArtifactName` governs each SEGMENT — it already refuses whitespace,
 * `..`, a leading dot, control characters and anything without an extension.
 * Applying it per segment means the two rules cannot drift apart, and a
 * filename refused at the top level cannot sneak in one directory down.
 */
export function isSafeBundlePath(path: string): boolean {
  if (!path || path.length > 200) return false;
  if (path !== path.normalize("NFC")) return false;
  if (path.startsWith("/") || path.includes("\\")) return false;
  if (path.includes("..")) return false;

  const segments = path.split("/");
  if (segments.length > MAX_DEPTH) return false;

  const filename = segments[segments.length - 1];
  if (!isSafeArtifactName(filename)) return false;

  /* Directory segments have no extension, so they get the rest of the rules
     without the extension requirement. */
  return segments.slice(0, -1).every(
    (d) => d.length > 0 && d.length <= 60 && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(d) && !d.includes(".."),
  );
}

/**
 * Keep what is safe and coherent, and say what was refused.
 *
 * Refusals are RETURNED, never swallowed. A bundle silently missing the file
 * that would have made it work is worse than one that says which file it threw
 * away and why — the second can be fixed, and the first looks finished.
 */
export function validateBundle(input: {
  proposed: readonly ProposedFile[];
  entry?: string;
}): ValidatedBundle {
  const files: BundleFile[] = [];
  const dropped: { path: string; why: string }[] = [];
  const seen = new Set<string>();

  for (const f of input.proposed) {
    const path = (f.path ?? "").trim().replace(/^\.\//, "");
    const content = f.content ?? "";

    if (!path) { dropped.push({ path: "(unnamed)", why: "no path" }); continue; }
    if (files.length >= MAX_FILES) { dropped.push({ path, why: `more than ${MAX_FILES} files` }); continue; }
    if (!isSafeBundlePath(path)) { dropped.push({ path, why: "unsafe path" }); continue; }
    if (seen.has(path)) { dropped.push({ path, why: "duplicate path" }); continue; }
    if (!content.trim()) { dropped.push({ path, why: "empty" }); continue; }
    if (Buffer.byteLength(content, "utf8") > MAX_FILE_BYTES) {
      dropped.push({ path, why: `larger than ${MAX_FILE_BYTES / 1024} KB` });
      continue;
    }

    seen.add(path);
    files.push({ path, content: content.normalize("NFC") });
  }

  /*
    The entry is what a person opens. A model-named entry that did not survive
    validation would send a reader to a file that is not there, so it falls back
    to `index.html` if that landed, then to the first file — never to a name
    nothing in the bundle answers to.
  */
  const named = (input.entry ?? "").trim();
  const entry =
    (named && seen.has(named) && named) ||
    (seen.has("index.html") && "index.html") ||
    files[0]?.path ||
    "";

  return { files, entry, dropped };
}

/** `<script src="js/app.js">`, `<link href="css/x.css">`, `<img src="a.png">`. */
const REFERENCE = /(?:src|href)\s*=\s*["']([^"'#?]+)["']/gi;

/** Anything that leaves the bundle: a URL, a protocol-relative host, a data URI. */
const EXTERNAL = /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i;

/**
 * Which local references a bundle makes that it does not satisfy.
 *
 * A dangling `<script src>` is the single most common way generated multi-file
 * output breaks, and it is invisible until someone opens the page and finds a
 * blank screen with an error in a console they were not looking at. It is also
 * trivially checkable, which is the combination that makes it worth checking.
 *
 * Resolution is relative to the referring file's directory, because that is how
 * a browser resolves it — a check that resolved from the root would pass things
 * the browser then fails on.
 */
export function danglingReferences(files: readonly BundleFile[]): {
  from: string;
  ref: string;
}[] {
  const present = new Set(files.map((f) => f.path));
  const out: { from: string; ref: string }[] = [];

  for (const file of files) {
    if (!/\.(html?|css)$/i.test(file.path)) continue;
    const dir = file.path.includes("/") ? file.path.slice(0, file.path.lastIndexOf("/")) : "";

    for (const m of file.content.matchAll(REFERENCE)) {
      const ref = m[1].trim();
      if (!ref || EXTERNAL.test(ref)) continue;

      const resolved = resolveRelative(dir, ref);
      if (!present.has(resolved)) out.push({ from: file.path, ref });
    }
  }
  return out;
}

/** `css` + `../js/app.js` -> `js/app.js`. Plain, because the paths are shallow. */
function resolveRelative(dir: string, ref: string): string {
  const parts = (dir ? `${dir}/${ref}` : ref).split("/");
  const stack: string[] = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") stack.pop();
    else stack.push(part);
  }
  return stack.join("/");
}

/**
 * References that leave the machine.
 *
 * Rule 3 says self-contained, and a CDN `<script src="https://...">` breaks it
 * in a way nobody notices until the reader is offline or the CDN is blocked —
 * which, for a Thai government network, is a realistic Tuesday.
 */
export function externalReferences(files: readonly BundleFile[]): {
  from: string;
  ref: string;
}[] {
  const out: { from: string; ref: string }[] = [];
  for (const file of files) {
    if (!/\.(html?|css)$/i.test(file.path)) continue;
    for (const m of file.content.matchAll(REFERENCE)) {
      const ref = m[1].trim();
      if (ref && EXTERNAL.test(ref) && !/^data:/i.test(ref)) out.push({ from: file.path, ref });
    }
  }
  return out;
}

/** Total bytes, so a caller can show a size before anyone downloads it. */
export function bundleBytes(files: readonly BundleFile[]): number {
  return files.reduce((n, f) => n + Buffer.byteLength(f.content, "utf8"), 0);
}
