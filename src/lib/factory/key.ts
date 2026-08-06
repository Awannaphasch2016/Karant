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
export function workflowOutputKey(orgId: string, runId: string, filename: string): string {
  if (!UUID.test(orgId)) {
    throw new Error("Refusing to build a workflow key from a malformed org id.");
  }
  if (!UUID.test(runId)) {
    throw new Error("Refusing to build a workflow key from a malformed run id.");
  }
  if (!isSafeArtifactName(filename)) {
    throw new Error(`Refusing to build a workflow key from an unsafe filename: ${filename.slice(0, 40)}`);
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
