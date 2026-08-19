/**
 * What the factory can write, and how a brief becomes the text of one.
 *
 * Pure, and separate from `engine.ts` for the same reason `key.ts` is:
 * `engine.ts` is `server-only` and calls a vendor, so nothing in it can be
 * asked a question from a check suite. These two rules decide whether a file
 * is written at all and what ends up inside it, which makes them exactly the
 * rules worth being able to ask.
 */

/**
 * THE STRING TIER, AND ONLY THE STRING TIER.
 *
 * `.docx` and `.xlsx` are ZIPs of XML and `src/lib/ingest/zip.ts` exports
 * `readZipEntries` and `extractZipEntry` — a reader, with no writer behind it.
 * `.pdf` needs a writer AND an embedded Sarabun for Thai, which is the exact
 * territory `quality_flag` and `citable = false` exist because of.
 *
 * Refusing them by absence is deliberate: a format that is not in this map
 * cannot be half-supported.
 */
export const MEDIA_TYPES: Record<string, string> = {
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  /* Not a format the factory EMITS as a deliverable — `local-build.ts` writes
     it. Listed so `mediaTypeFor(BUILD_LOG_NAME)` answers, rather than every
     caller spelling `text/plain; charset=utf-8` out again. */
  ".log": "text/plain; charset=utf-8",
};

/**
 * What `local-build.ts` writes, and what the delivered README points a reader at.
 *
 * Named because it was spelled out in EIGHT places across four modules — the
 * two build actions, the panel that reads it back, and `v2-repo.ts`, which
 * prints the name into the archive's README as the evidence for a claim about
 * whether Karant compiled anything. Rename the file at seven of those and the
 * eighth still tells the reader to open something that is not there, which is
 * worse than no pointer at all.
 */
export const BUILD_LOG_NAME = "build.log";

/**
 * What gate 7 emits.
 *
 * Named rather than spelled out at each site: the run page decides whether to
 * offer "download the folder" by comparing against this, and a second literal
 * would eventually disagree with the first. It already did — a run finished
 * before the archive existed has a stage-7 `README.md`, and a button that keyed
 * on the STAGE rather than the TYPE offered a folder and delivered markdown.
 */
export const ARCHIVE_MEDIA_TYPE = "application/zip";

/**
 * Is this artifact the git-ready folder?
 *
 * One predicate, used by the run page to decide whether to offer "download the
 * folder" and by the action to decide whether a repeat press may reuse what is
 * already there. Two copies of this question disagreed once already, on
 * 2026-08-06: the page asked "is it stage 7?" and got `README.md` from a run
 * that finished before the archive existed.
 */
export function isFactoryArchive(mediaType: string | null | undefined): boolean {
  return mediaType === ARCHIVE_MEDIA_TYPE;
}

export function mediaTypeFor(filename: string): string | null {
  const ext = /\.[a-z0-9]{1,8}$/i.exec(filename)?.[0].toLowerCase() ?? "";
  return MEDIA_TYPES[ext] ?? null;
}

/**
 * `Hello {NAME}` + `{NAME: "Ploy"}` -> `Hello Ploy`.
 *
 * An unknown placeholder is LEFT IN PLACE, never blanked. Blanking it would
 * produce `Hello ` — which reads as a finished sentence and hides that an input
 * was missing. Leaving `{MISSING}` is ugly on purpose: it survives into the
 * artifact, and `runAssertions` refuses any artifact still carrying one.
 */
export function substitute(text: string, values: Record<string, string>): string {
  return text.replace(/\{([A-Za-z0-9_]{1,64})\}/g, (whole, name: string) => values[name] ?? whole);
}
