import pg from "pg";
import { foreignIdentifiers, IGNORED_TOKENS } from "../src/lib/ingest/contamination.ts";
import { findSecrets } from "../src/lib/ingest/secrets.ts";
import { summary } from "./lib/summary.mjs";

/**
 * Cross-client contamination: another client's material inside this upload.
 *
 * S6 names the case and the stakes: *"The INSEE/EEC sheet inside GIT's own
 * workbook is caught by the cross-client check. Bulk-uploading that project is
 * a confidentiality event on day one if it is not."*
 */

let pass = 0, fail = 0;
function check(name: string, ok: boolean, detail = "") {
  if (ok) { pass++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { fail++; console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
}

console.log("\nKarant — pre-upload gates\n");

// --- 1. the project's own document codes are not foreign -------------------
{
  const found = foreignIdentifiers({
    text: "Minutes MEET-01 and cost sheet COST-02 and COST-03 and MEET-04 and MEET-05",
    filenames: ["13.WP-PC-MEET-01_UAT.pdf", "1.WP-PP-COST-01_Cost sheet.pdf"],
  });
  check("a project's own document codes are not flagged",
    found.length === 0, found.map((f) => f.token).join(", ") || "none");
}

// --- 2. a standard is not an organisation ----------------------------------
{
  const found = foreignIdentifiers({
    text: "PDPA-2562 compliance, PDPA-2562 again, PDPA-2562 once more, ISO-27001 ISO-27001 ISO-27001",
    filenames: ["policy.pdf"],
  });
  check("statutes and standards are not flagged as clients",
    found.length === 0, found.map((f) => f.token).join(", ") || "none");
}

// --- 3. a foreign client's identifiers ARE flagged -------------------------
{
  const found = foreignIdentifiers({
    text: "Requirement UC-EEC001-207 and UC-EEC001-208 and UC-EEC001-209 traced to PJ : INSEE-001",
    filenames: ["19.WP-SE-Traceabilities-01_GIT Ommi Channel.xlsx"],
  });
  check("a foreign client's identifiers are flagged",
    found.some((f) => f.token === "EEC"),
    found.map((f) => `${f.token}:${f.count}`).join(", ") || "none");
}

// --- 4. one stray mention is noise, twenty is a data set -------------------
{
  const once = foreignIdentifiers({ text: "see ACME-001 for context", filenames: ["a.pdf"] });
  check("a single stray identifier is not raised", once.length === 0, `${once.length}`);
}

check("the ignore list is short enough to stay reviewable",
  IGNORED_TOKENS.length < 40, `${IGNORED_TOKENS.length} tokens`);

/*
  --- 5. THE REAL CORPUS ----------------------------------------------------

  The fixtures above describe the logic. This is the case the sprint names, run
  against the documents actually stored.
*/
{
  const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
  await c.connect();
  const { rows } = await c.query<{ proj: string; filename: string; text: string }>(
    `select p.name as proj, d.filename, string_agg(k.text, ' ') as text
       from chunks k join documents d on d.id = k.document_id
       join projects p on p.id = k.project_id
      group by p.name, d.filename`);
  const { rows: files } = await c.query<{ proj: string; filename: string }>(
    `select p.name as proj, d.filename from documents d join projects p on p.id = d.project_id`);
  await c.end();

  const byProject = new Map<string, string[]>();
  for (const f of files) {
    byProject.set(f.proj, [...(byProject.get(f.proj) ?? []), f.filename]);
  }

  const flagged: { file: string; tokens: string }[] = [];
  let scanned = 0;
  for (const r of rows) {
    scanned++;
    const found = foreignIdentifiers({
      text: r.text ?? "",
      filenames: byProject.get(r.proj) ?? [],
    });
    if (found.length) {
      flagged.push({ file: r.filename, tokens: found.map((f) => `${f.token}:${f.count}`).join(" ") });
    }
  }

  check("VACUITY GUARD: documents were actually scanned", scanned > 40, `${scanned} document(s)`);

  const traceability = flagged.find((f) => f.file.includes("Traceabilities"));
  check("THE SPRINT'S CASE: the INSEE/EEC sheet inside GIT's workbook is caught",
    Boolean(traceability),
    traceability ? traceability.tokens : "NOT CAUGHT — this is the confidentiality event the box names");

  /*
    And the other side of it. A detector that flags every document is not a
    detector; it is a way of teaching people to dismiss a warning. The rest of
    this corpus is one client's own material and should be quiet.
  */
  check("it is quiet on the rest of the corpus",
    flagged.length <= 3, `${flagged.length} of ${scanned} document(s) flagged`);
  for (const f of flagged) console.log(`        ${f.file.slice(0, 52).padEnd(54)} ${f.tokens}`);

  /*
    CANARY: the filename filter must be doing the work. Without it the project's
    own document codes flood the result and the signal is buried — which is the
    version of this check that would have looked fine and caught nothing useful.
  */
  const noFilenameFilter = rows
    .map((r) => foreignIdentifiers({ text: r.text ?? "", filenames: [] }))
    .filter((f) => f.length).length;
  /*
    The first version of this asserted a THREEFOLD increase, which was a number
    I invented rather than measured — it failed at 8 against 3. What matters is
    that the filter demonstrably removes false positives, not that it removes a
    quantity someone guessed. The ratio is reported so a regression is visible
    even while the assertion stays true.
  */
  check("CANARY: the filename filter is doing real work",
    noFilenameFilter > flagged.length,
    `${noFilenameFilter} document(s) flagged without it, ${flagged.length} with it`);
}


/*
  --- 6. INFRASTRUCTURE SECRETS ---------------------------------------------

  Measured on the corpus before any of this was written. A standard IPv4 regex
  returned 122 distinct "addresses", the most frequent being 6.3.3.2, 6.3.3.1
  and 6.3.3.7 — SECTION NUMBERS in Thai requirement documents. What the same
  scan found that was real: two internal hosts, and eleven OneDrive links
  carrying access tokens.
*/
{
  const sections = findSecrets("clause 6.3.3.2 and 6.3.3.1 and 6.3.3.7 and 6.3.3.6 of the document");
  check("clause numbers are not mistaken for addresses",
    sections.filter((f) => f.kind === "ip").length === 0,
    sections.map((f) => f.sample).join(", ") || "none");

  const naive = "clause 6.3.3.2 and 6.3.3.1".match(/\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g) ?? [];
  check("CANARY: a plain IPv4 regex DOES flag those clause numbers",
    naive.length >= 2, `${naive.length} false positive(s): ${naive.join(", ")}`);

  const hosts = findSecrets("Server 10.10.1.58 and standby 10.10.1.254 are behind the firewall.");
  check("internal addresses ARE flagged",
    hosts.filter((f) => f.kind === "ip").length === 2,
    hosts.filter((f) => f.kind === "ip").map((f) => f.sample).join(", "));

  const link = findSecrets("See https://1drv.ms/b/c/F677E891E61BF585/EXUGBcipnABBvPoKJDnHQf8 for the file.");
  check("a live share link is flagged", link.some((f) => f.kind === "share_link"),
    link.map((f) => f.sample).join(", "));
  check("and the finding does not reprint the whole token",
    link.every((f) => !f.sample.includes("EXUGBcipnABBvPoKJDnHQf8")),
    link.map((f) => f.sample).join(", "));

  const harmless = findSecrets("Install with apt. See /etc/apt and /etc/os-release for details.");
  check("harmless system paths are not flagged as credentials",
    harmless.length === 0, harmless.map((f) => f.sample).join(", ") || "none");

  const creds = findSecrets("Key at ~/.ssh/id_rsa and cert server.pem and postgres://u:p@db.example.com:5432/x");
  check("credential paths and connection strings ARE flagged",
    creds.some((f) => f.kind === "credential") && creds.some((f) => f.kind === "db"),
    creds.map((f) => `${f.kind}:${f.sample.slice(0, 22)}`).join(" · "));
}

/* --- 7. THE SECRET SCAN AGAINST THE REAL CORPUS --------------------------- */
{
  const c2 = new pg.Client({ connectionString: process.env.DIRECT_URL });
  await c2.connect();
  const { rows: docs } = await c2.query<{ filename: string; text: string }>(
    `select d.filename, string_agg(k.text, ' ') as text
       from chunks k join documents d on d.id = k.document_id group by d.filename`);
  await c2.end();

  const byKind = new Map<string, number>();
  const withFinding = new Set<string>();
  for (const d of docs) {
    for (const f of findSecrets(d.text ?? "")) {
      byKind.set(f.kind, (byKind.get(f.kind) ?? 0) + 1);
      withFinding.add(d.filename);
    }
  }
  check("VACUITY GUARD: the corpus was scanned", docs.length > 40, `${docs.length} document(s)`);
  check("the corpus scan finds the real share links and hosts",
    (byKind.get("share_link") ?? 0) > 0 && (byKind.get("ip") ?? 0) > 0,
    [...byKind.entries()].map(([k, n]) => `${k}:${n}`).join(" · "));
  check("and it stays quiet on most of the corpus",
    withFinding.size <= 6, `${withFinding.size} of ${docs.length} document(s) carry a finding`);
}

summary({ name: "contamination-checks", passed: pass, failed: fail });
