import { foreignIdentifiers } from "./contamination.ts";
import { findSecrets } from "./secrets.ts";

/**
 * Both pre-upload gates, in one call and one vocabulary.
 *
 * ---------------------------------------------------------------------------
 * WHERE THIS RUNS, AND WHY NOT EARLIER
 * ---------------------------------------------------------------------------
 *
 * S6 says secrets are detected *"before upload"*. This runs at EXTRACTION —
 * after the bytes are stored, before anything is indexed or searchable — and
 * the difference is worth stating rather than glossing.
 *
 * The reason is the case the sprint itself names. The cross-client leak in this
 * corpus is inside `19.WP-SE-Traceabilities-01_GIT Ommi Channel.xlsx`: a sheet
 * called `INSEE Traceability`, carrying another client's requirement ids 21
 * times. A browser can hash that file before uploading it — the upload panel
 * already does — but it cannot READ it: the text is inside zipped XML parts,
 * and pulling it out client-side means shipping a spreadsheet parser to every
 * browser and running it before the user is allowed to proceed.
 *
 * So the gate sits where the text first exists. What it protects is the thing
 * that matters: **nothing reaches the searchable corpus unflagged.** What it
 * does not do is stop the bytes landing in storage, and a design that claimed
 * otherwise would be claiming a guarantee it does not have.
 */

export type DocumentFinding = {
  kind: "foreign_client" | "secret_ip" | "secret_db" | "secret_credential" | "secret_share_link";
  sample: string;
  occurrences: number;
  advice: string;
};

const SECRET_KIND = {
  ip: "secret_ip",
  db: "secret_db",
  credential: "secret_credential",
  share_link: "secret_share_link",
} as const;

/**
 * Everything both gates find in one document.
 *
 * @param text      the extracted text, all of it
 * @param filenames every filename already in this project — the cross-client
 *                  check reads the project's own vocabulary out of them
 */
export function scanDocument(args: {
  text: string;
  filenames: readonly string[];
}): DocumentFinding[] {
  const { text, filenames } = args;
  const out: DocumentFinding[] = [];

  for (const f of foreignIdentifiers({ text, filenames })) {
    out.push({
      kind: "foreign_client",
      sample: f.token,
      occurrences: f.count,
      advice:
        `"${f.token}" is used ${f.count} times here and appears in no filename in this project. ` +
        "Check whether this document contains another client's material before anyone searches it.",
    });
  }

  for (const s of findSecrets(text)) {
    out.push({
      kind: SECRET_KIND[s.kind],
      sample: s.sample,
      occurrences: s.count,
      advice: s.advice,
    });
  }

  /*
    Bounded. A document that trips a rule a thousand times is one decision, not
    a thousand, and a findings list nobody can read is a findings list nobody
    reads. The count on each row still reflects every occurrence.
  */
  return out.slice(0, 25);
}

/** True when anything here should stop a document being treated as clean. */
export const hasBlockingFinding = (findings: readonly DocumentFinding[]): boolean =>
  findings.some((f) => f.kind === "foreign_client" || f.kind === "secret_share_link" || f.kind === "secret_credential");
