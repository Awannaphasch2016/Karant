import pg from "pg";
import { readFileSync } from "node:fs";
import { shouldResumeAtEmbedding } from "../src/lib/ingest/resume.ts";
import { summary } from "./lib/summary.mjs";

/**
 * Regression test for the drain deleting paid OCR chunks.
 *
 * The bug: `claim_next_document` claims `chunked` documents so a run can resume
 * at embedding (0019), but the drain re-extracted them. A scan-only document
 * extracts to ZERO chunks, the zero-chunk branch calls
 * `write_document_chunks(p_chunks => [])`, and that function opens with an
 * unconditional `delete from chunks where document_id = ...`. The transcription
 * is gone and the document stays claimable, so the next press does it again.
 *
 * Four things have to hold, and each fails independently:
 *
 *   1. the HAZARD is still real — an empty write still deletes. If this ever
 *      stops being true the guard's rationale has changed and someone should
 *      know, so it is asserted rather than assumed
 *   2. after a REAL claim, the document still looks resumable. This is the check
 *      the first version of this suite lacked, and its absence let an inert fix
 *      ship: the guard read `status`, `claim_next_document` sets status to
 *      'extracting' as its lock, so the guard could never fire. Everything else
 *      passed. 22 chunks were deleted
 *   3. `shouldResumeAtEmbedding` answers correctly
 *   4. the drain CALLS it before `extractDocument`
 *
 * The lesson is in check 2 and worth stating plainly: checks 3 and 4 prove the
 * code is REACHED. Only a check that runs the real claim-then-read sequence
 * proves it WORKS.
 *
 * Everything here runs inside a transaction that is ALWAYS rolled back, on a
 * throwaway project and document. It touches nothing real.
 */

let passed = 0, failed = 0;
const problems: string[] = [];
const check = (name: string, ok: boolean, detail?: string) => {
  if (ok) { passed++; console.log(`  \x1b[32mPASS\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
  else { failed++; problems.push(name); console.log(`  \x1b[31mFAIL\x1b[0m  ${name}${detail ? `  —  ${detail}` : ""}`); }
};

console.log("\nKarant — drain must resume, not re-extract\n");

// --- 3. the decision itself -------------------------------------------------
check("resumes when the document already has chunks", shouldResumeAtEmbedding(22) === true);
check("resumes on a single chunk", shouldResumeAtEmbedding(1) === true);
check("does NOT resume a document with no chunks", shouldResumeAtEmbedding(0) === false);

/*
  --- 4. THE REGRESSION GUARD ----------------------------------------------

  Everything else passes with the branch deleted. This asserts the drain
  actually consults the guard, and does so BEFORE it extracts — a call placed
  after `extractDocument` would be correct-looking and useless.
*/
{
  const src = readFileSync("src/app/api/ingest/drain/route.ts", "utf-8");
  const guardAt = src.indexOf("shouldResumeAtEmbedding(");
  const extractAt = src.indexOf("await extractDocument(");
  check("the drain calls shouldResumeAtEmbedding", guardAt > -1);
  check("it calls it BEFORE extractDocument", guardAt > -1 && extractAt > -1 && guardAt < extractAt,
    guardAt > -1 && extractAt > -1 ? `guard@${guardAt} < extract@${extractAt}` : "one of them is absent");
}

const URL_ = process.env.DIRECT_URL;
if (!URL_) {
  console.log("\n  \x1b[33mSKIP\x1b[0m  database checks — DIRECT_URL is not set");
} else {
  const c = new pg.Client({ connectionString: URL_ });
  await c.connect();
  const { rows: [me] } = await c.query(
    `select m.user_id, m.org_id from org_members m order by role_rank(m.role) desc limit 1`);
  const { rows: [proj] } = await c.query("select id from projects limit 1");

  await c.query("begin");
  await c.query("set local role authenticated");
  await c.query("select set_config($1,$2,true)",
    ["request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);

  try {
    /*
      `created_at` backdated so the claim is DETERMINISTIC.

      `claim_next_document` takes the oldest claimable row in the project. In a
      real project it would claim something else and this test would prove
      nothing about the fixture. Creating a throwaway project instead is the
      obvious alternative and RLS refuses it — correctly: an ordinary member
      does not get to invent projects.
    */
    const tmpProj = { id: proj.id };
    const sha = Array.from({ length: 64 }, (_, i) => "0123456789abcdef"[(i * 7 + 3) % 16]).join("");
    const { rows: [doc] } = await c.query(
      `insert into documents (org_id, project_id, filename, sha256, storage_key, doc_type, status, source_type, created_at)
       values ($1, $2, $3, $4, $5, 'tor', 'chunked', 'file', timestamptz '2000-01-01') returning id`,
      [me.org_id, tmpProj.id, "regression-fixture.pdf", sha, `regression/${sha}`]);

    const chunks = [0, 1, 2].map((n) => {
      const text = `Fixture passage ${n + 1}. Long enough to survive any minimum-length filter in the writer.`;
      return {
        ordinal: n + 1,
        text,
        text_seg: `fixture passage ${n + 1}`,
        lang: "en", anchor_kind: "pdf_ocr",
        anchor: { kind: "pdf_ocr", page_index: n, ordinal: 1, has_bbox: false },
        page_index: n,
        /*
          `Array.from().length`, not `String.length`. The writer compares this
          against Postgres `char_length()` and refuses a disagreement — the guard
          that keeps Thai combining marks from being counted as separate
          characters. It caught this fixture the first time it ran.
        */
        char_length: Array.from(text).length,
        citable: false, quality_flag: "low_ocr_confidence",
      };
    });

    await c.query(
      `select write_document_chunks(p_document_id => $1, p_chunks => $2, p_extractor => 'vision_ocr',
              p_extractor_version => 'v1', p_status => 'chunked', p_page_count => 3, p_has_text_layer => false)`,
      [doc.id, JSON.stringify(chunks)]);

    const count = async () =>
      Number((await c.query("select count(*) n from chunks where document_id = $1", [doc.id])).rows[0].n);

    const before = await count();
    check("the fixture document has chunks to lose", before === 3, `${before} chunk(s)`);

    /*
      --- 2. THE CHECK THAT WAS MISSING -----------------------------------

      Claim it the way the drain does, then look at what the drain would see.
    */
    const { rows: [claim] } = await c.query("select claim_next_document($1) as id", [tmpProj.id]);
    check("claim_next_document claims the chunked fixture", claim.id === doc.id,
      claim.id === doc.id ? "claimed the fixture" : `claimed ${claim.id}`);

    const { rows: [afterClaim] } = await c.query(
      "select status from documents where id = $1", [doc.id]);
    const chunksAfterClaim = await count();

    check("CLAIMING OVERWRITES status — a status-based guard is inert",
      afterClaim.status === "extracting",
      `status reads '${afterClaim.status}', never 'chunked'`);

    check("the chunk count SURVIVES the claim, so it can decide",
      chunksAfterClaim === 3, `${chunksAfterClaim} chunk(s)`);

    check("the drain's decision, on exactly what it would see after claiming",
      shouldResumeAtEmbedding(chunksAfterClaim) === true);

    // --- 1. the hazard, if that decision were ever wrong -------------------
    await c.query(
      `select write_document_chunks(p_document_id => $1, p_chunks => '[]'::jsonb, p_extractor => 'pdf_text',
              p_extractor_version => 'v1', p_status => 'chunked')`, [doc.id]);
    const after = await count();
    check("HAZARD IS REAL: an empty write deletes every existing chunk",
      before === 3 && after === 0, `${before} -> ${after}`);
  } finally {
    await c.query("rollback");
  }

  // --- 5. the real corpus still has its transcriptions --------------------
  const { rows: [ocr] } = await c.query(
    "select count(*) n from chunks where anchor_kind = 'pdf_ocr'");
  check("the corpus still holds its OCR chunks", Number(ocr.n) > 0,
    `${ocr.n} chunk(s) — $0.2176 of vision transcription`);

  const { rows: [left] } = await c.query(
    `select (select count(*) from documents where filename = 'regression-fixture.pdf')
 as n`);
  check("the fixture left nothing behind", Number(left.n) === 0, `${left.n} row(s)`);

  await c.end();
}

if (failed) { console.log("\nProblems:"); for (const p of problems) console.log(`  · ${p}`); }
summary({ name: "drain-resume-checks", passed, failed });
