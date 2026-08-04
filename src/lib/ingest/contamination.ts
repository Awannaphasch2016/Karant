/**
 * Another client's material, inside this client's upload.
 *
 * ---------------------------------------------------------------------------
 * THE CASE THIS IS BUILT ON, WHICH IS REAL
 * ---------------------------------------------------------------------------
 *
 * S6: *"The INSEE/EEC sheet inside GIT's own workbook is caught by the
 * cross-client check. **Bulk-uploading that project is a confidentiality event
 * on day one if it is not**."*
 *
 * Measured on the corpus 2026-08-03, and it is worse than a stray mention:
 * `19.WP-SE-Traceabilities-01_GIT Ommi Channel.xlsx` — a GIT deliverable —
 * contains a sheet named `INSEE Traceability` whose rows carry `PJ : INSEE-001`
 * and requirement ids `UC-EEC001-2xx`. **EEC occurs 21 times across 14 chunks.**
 *
 * ---------------------------------------------------------------------------
 * WHY NOT COMPARE AGAINST THE CLIENT LIST
 * ---------------------------------------------------------------------------
 *
 * The obvious check — "does this document name a different client?" — cannot
 * catch this one. Neither INSEE nor EEC is a row in `clients`; they are someone
 * else's customers, and the whole risk is material from a client you do not
 * have on file. A check that can only recognise clients you already know is a
 * check that passes on the first real leak.
 *
 * ---------------------------------------------------------------------------
 * WHAT ACTUALLY SEPARATES THEM, MEASURED
 * ---------------------------------------------------------------------------
 *
 * Identifier-shaped tokens in `GIT Conf` content, by frequency:
 *
 *     MEET:45  COST:27  EEC:21  PDPA:18  DEF:11  PLAN:6  RISK:4  INSEE:1
 *
 * `MEET`, `COST`, `PLAN`, `RISK`, `DEF` are the project's own document codes —
 * every one appears in its FILENAMES (`WP-PC-MEET-01`, `WP-PP-COST-01`).
 * `EEC` and `INSEE` appear only in content, never in a filename of this project.
 *
 * So the signal is: **an identifier prefix that the content uses and the
 * project's own filenames never do.** `PDPA` would also qualify and is not an
 * organisation at all, which is what the stopword list is for.
 *
 * ---------------------------------------------------------------------------
 * THIS FLAGS. IT NEVER RESOLVES.
 * ---------------------------------------------------------------------------
 *
 * S6's sibling box requires a disagreement to be *"flagged as a conflict, never
 * silently resolved"*. This is a heuristic over acronyms; it will sometimes
 * point at a standard, a place or a product. Being wrong in that direction
 * costs someone ten seconds. Being wrong in the other direction sends one
 * client's requirements to another, which is the event the sprint names.
 */

export type Finding = {
  /** The identifier prefix, as it appears. */
  token: string;
  /** How many times it occurs in the text examined. */
  count: number;
};

/**
 * Tokens that look like an organisation but are not.
 *
 * Standards, statutes, formats and job titles — all of which legitimately
 * appear in Thai government delivery documents. `PDPA` earns its place from the
 * measurement above: 18 occurrences in GIT's corpus, and it is the Personal
 * Data Protection Act.
 *
 * Deliberately short. Every entry here is a case the detector will NEVER raise,
 * so a long list quietly becomes a long list of things nobody will be warned
 * about.
 */
const NOT_ORGANISATIONS = new Set([
  "PDPA", "NCSA", "ISO", "IEC", "ITIL", "OWASP", "GDPR",
  "API", "SLA", "SOW", "TOR", "SRS", "UAT", "CMS", "SSO", "URL", "PDF",
  "HTTP", "HTTPS", "JSON", "HTML", "CSV", "XML", "SQL", "REST",
  "THB", "USD", "VAT", "CEO", "CTO", "PMO", "QA",
  /*
    `DEF` earns its place the same way `PDPA` did — by being measured, not
    guessed. It was flagged on two documents until the context was read:

        TC_Service fee_01: DEF-001 ระบบบริหารจั…

    Defect identifiers in UAT and test reports. Added because the evidence says
    so; a token nobody has looked at does not belong on this list, since every
    entry here is a warning that will never be raised.
  */
  "DEF",
]);

/** 3–6 capitals bound to a number: `INSEE-001`, `EEC001`, `MEET-01`. */
const IDENTIFIER = /\b([A-Z]{3,6})[-_ ]?\d{2,4}\b/g;

const prefixes = (text: string): Map<string, number> => {
  const out = new Map<string, number>();
  for (const m of (text ?? "").matchAll(IDENTIFIER)) {
    const p = m[1];
    out.set(p, (out.get(p) ?? 0) + 1);
  }
  return out;
};

/**
 * Identifier prefixes the CONTENT uses that the project's own filenames never
 * do, ordered by how often they occur.
 *
 * @param text       everything extracted from the document under examination
 * @param filenames  every filename already in the project, INCLUDING this one —
 *                   a document whose own name carries the code is describing
 *                   itself, not importing someone else
 * @param minCount   how many occurrences before it is worth a human's attention.
 *                   One stray acronym in a 200-page document is noise; a
 *                   requirement id used twenty times is a data set.
 */
export function foreignIdentifiers(args: {
  text: string;
  filenames: readonly string[];
  minCount?: number;
}): Finding[] {
  const { text, filenames, minCount = 3 } = args;

  /*
    The project's own vocabulary, taken from filenames rather than from a list
    someone maintains. A new document code invented next quarter is recognised
    the moment a file is named after it.
  */
  const own = new Set<string>();
  for (const f of filenames) {
    for (const m of (f ?? "").toUpperCase().matchAll(/\b[A-Z]{2,6}\b/g)) own.add(m[0]);
  }

  const out: Finding[] = [];
  for (const [token, count] of prefixes(text)) {
    if (own.has(token)) continue;
    if (NOT_ORGANISATIONS.has(token)) continue;
    if (count < minCount) continue;
    out.push({ token, count });
  }
  return out.sort((a, b) => b.count - a.count);
}

/** The tokens this module will never raise — exported so a test can assert it. */
export const IGNORED_TOKENS = [...NOT_ORGANISATIONS];
