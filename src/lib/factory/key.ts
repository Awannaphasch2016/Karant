/**
 * Where a Software Factory artifact lives, and what it may be called.
 *
 * ---------------------------------------------------------------------------
 * NOT IN `r2/sign.ts`, AND THE REASON IS TESTABILITY
 * ---------------------------------------------------------------------------
 *
 * `objectKey` sits beside the signer, and symmetry says these belong there too.
 * But `sign.ts` opens with `import "server-only"`, which cannot be imported
 * from a plain Node script — so a path-traversal guard living there is a guard
 * no check suite can reach. `factory-checks` asks this module directly whether
 * `../` climbs out of the prefix, and gets an answer.
 *
 * There is no secret here and nothing to sign: these are pure string rules.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Where a Software Factory artifact lives.
 *
 *   workflow-output/{org_id}/{run_id}/{filename}
 *
 * NOT content-addressed, and that is the difference from `objectKey` above.
 * An artifact is regenerated when a run loops back from a failed Validate, and
 * two attempts at the same document are two different files with the same name
 * — hashing them would silently collapse a rewrite onto its predecessor and
 * hand back the version that failed.
 *
 * ---------------------------------------------------------------------------
 * THE ORG PREFIX IS NOT DECORATION
 * ---------------------------------------------------------------------------
 *
 * R2 has no row-level security. Whoever holds a presigned URL may write to the
 * key it names, so the prefix is the ONLY thing keeping one tenant out of
 * another's namespace. A flat `workflow-output/{filename}` is a cross-tenant
 * collision waiting for two orgs to generate `report.md`.
 *
 * ---------------------------------------------------------------------------
 * THE FILENAME IS THE ONLY PART A HUMAN TYPED
 * ---------------------------------------------------------------------------
 *
 * So it is the only part that can carry an attack. `..` would climb out of the
 * prefix and a `/` would forge one, which is the whole game here — both are
 * refused rather than stripped. Stripping invites a caller to discover which
 * mangling survives; refusing tells them plainly that the name is not allowed.
 */
/**
 * A DERIVED path may contain directories. A TYPED name may not.
 *
 * -----------------------------------------------------------------------------
 * WHY THIS IS A SECOND FUNCTION AND NOT A LOOSER `isSafeArtifactName`
 * -----------------------------------------------------------------------------
 *
 * `isSafeArtifactName` refuses `/` because it guards a filename a PERSON typed
 * into a form, where a slash is a mistake or an attack. That has to stay.
 *
 * But a bundle path is not typed by anybody — the model returns it, and
 * `validateBundle` already accepts up to four segments deep, because a real
 * application has a `css/` directory. So the two disagreed: the bundle
 * validator said `css/styles.css` was fine and the key builder refused it,
 * which stopped a run mid-repository with "unsafe filename" on a path that was
 * never unsafe. Measured on a live run, 2026-08-08.
 *
 * CLAUDE.md already names this distinction — sanitise what the product DERIVES,
 * validate what a person TYPED — so the rule is split rather than weakened.
 *
 * The final segment still goes through `isSafeArtifactName`, so nothing about a
 * FILENAME has been relaxed. What is added is the directory grammar, which is
 * deliberately narrow: no traversal, no leading dot, no whitespace, and a cap on
 * depth so a model cannot bury an object where nobody will look for it.
 */
/* Matches MAX_DEPTH in bundle.ts. The two are separate constants on purpose —
   this one guards an R2 key and that one guards an archive — but a key rule
   tighter than the bundle rule refuses paths the bundle just accepted, which is
   the disagreement that stopped a run on 2026-08-08. */
const MAX_KEY_DEPTH = 6;

export function isSafeArtifactPath(path: string): boolean {
  if (!path || path.length > 200) return false;
  if (path !== path.normalize("NFC")) return false;
  if (path.startsWith("/") || path.includes("\\")) return false;
  if (path.includes("..")) return false;

  const segments = path.split("/");
  if (segments.length > MAX_KEY_DEPTH) return false;

  /* The file itself is held to the ordinary rule — no whitespace, an extension,
     no control characters, no leading dot. */
  if (!isSafeArtifactName(segments[segments.length - 1])) return false;

  return segments.slice(0, -1).every(
    (d) => d.length > 0 && d.length <= 60 && /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(d) && !d.includes(".."),
  );
}

export function workflowOutputKey(orgId: string, runId: string, filename: string): string {
  if (!UUID.test(orgId)) {
    throw new Error("Refusing to build a workflow key from a malformed org id.");
  }
  if (!UUID.test(runId)) {
    throw new Error("Refusing to build a workflow key from a malformed run id.");
  }
  /* A path, because a bundle legitimately has directories. A flat name passes
     this identically — `isSafeArtifactPath` delegates the last segment to
     `isSafeArtifactName`, so nothing about a filename is relaxed. */
  if (!isSafeArtifactPath(filename)) {
    throw new Error(`Refusing to build a workflow key from an unsafe path: ${filename.slice(0, 60)}`);
  }
  return `workflow-output/${orgId}/${runId}/${filename}`;
}

/**
 * A filename that cannot leave its prefix.
 *
 * Exported because the same rule has to run on the FORM, where a person can be
 * told what is wrong while they are still typing. Two copies of this predicate
 * would eventually disagree, and the disagreement would be a form that accepts
 * a name the key builder then throws on — an error with no field to attach to.
 */
export function isSafeArtifactName(filename: string): boolean {
  if (filename.length < 1 || filename.length > 120) return false;
  if (filename !== filename.normalize("NFC")) return false;
  /*
    NO WHITESPACE ANYWHERE.

    Found by a real run on 2026-08-06: someone typed `greeting .html` and this
    accepted it, because a space is a legal filename character. The archive that
    lands in a git repo then holds a file nothing on a command line can name
    without quoting, and `greeting .html` is a typo in every case that matters —
    nobody means the space.

    Refusing is better than trimming. Trimming would silently rename the file a
    person asked for, and they would find out from the download.
  */
  if (/\s/.test(filename)) return false;
  // No separators, no traversal, no leading dot, no control characters.
  if (/[/\\]/.test(filename)) return false;
  if (filename.includes("..")) return false;
  if (filename.startsWith(".")) return false;
  /* Codepoints rather than a character-class literal: a control character
     inside a regex source is invisible in a diff, and writing one into a .ts
     file is how a NUL byte ends up in a source tree nobody can grep. */
  for (const ch of filename) {
    const code = ch.codePointAt(0) ?? 0;
    if (code < 0x20 || code === 0x7f) return false;
  }
  return /\.[a-z0-9]{1,8}$/.test(filename);
}

/**
 * A folder name a PERSON typed — the name their repository comes out under.
 *
 * -----------------------------------------------------------------------------
 * VALIDATED, NOT SANITISED, AND THAT IS THE WHOLE POINT
 * -----------------------------------------------------------------------------
 *
 * CLAUDE.md splits these two deliberately: sanitise what the product DERIVES,
 * validate what a person TYPED. `toSafeStem` quietly repairs a name nobody is
 * standing next to — gate 7 naming an archive from a filename stored months
 * ago. This is the other case. Somebody is at a keyboard, so they can be told
 * which character to remove, and repairing it silently would hand them a
 * download named something they did not ask for.
 *
 * -----------------------------------------------------------------------------
 * THE SAME GRAMMAR AS A DIRECTORY SEGMENT IN A BUNDLE
 * -----------------------------------------------------------------------------
 *
 * `isSafeBundlePath` already decides what a directory may be called, because
 * the model produces directories too. This is that rule, for the one segment a
 * person supplies — deliberately identical, since a folder name that a bundle
 * path would refuse is a folder name the archive cannot contain.
 *
 * No extension, unlike a filename: `my-app` is a folder, `my-app.zip` is not.
 * A trailing extension is allowed rather than refused — `app.v2` is a legal
 * directory name and refusing it would be inventing a rule.
 */
export function isSafeFolderName(name: string): boolean {
  if (name.length < 1 || name.length > 60) return false;
  if (name !== name.normalize("NFC")) return false;
  return /^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(name) && !name.includes("..");
}

/**
 * Turn any filename into a stem safe to build a DERIVED name from.
 *
 * ---------------------------------------------------------------------------
 * SANITISE WHAT WE INVENT, VALIDATE WHAT A PERSON TYPED
 * ---------------------------------------------------------------------------
 *
 * `isSafeArtifactName` REFUSES, because a person is at a keyboard and can be
 * told which character to remove. Nobody is at a keyboard when gate 7 names its
 * archive — the name is derived from an artifact that may have been stored
 * before the rule existed, and refusing there produces a crash for input the
 * product already accepted.
 *
 * Found 2026-08-06, immediately: a run holding `greeting .html` was repacked,
 * the stem came out as `greeting ` and the archive as `greeting .zip`, which the
 * newly tightened rule threw on. The rule was right; inheriting a legacy name
 * into a new one was not.
 *
 * Never returns something `isSafeArtifactName` would reject.
 */
export function toSafeStem(filename: string): string {
  const withoutExtension = filename.normalize("NFC").replace(/\.[a-z0-9]{1,8}$/i, "");
  const cleaned = withoutExtension
    .replace(/[^A-Za-z0-9._-]+/g, "-")   // whitespace and everything exotic
    .replace(/-{2,}/g, "-")
    .replace(/^[-._]+|[-._]+$/g, "")     // no leading dot: that is a hidden file
    .slice(0, 80);
  return cleaned.length ? cleaned : "output";
}
