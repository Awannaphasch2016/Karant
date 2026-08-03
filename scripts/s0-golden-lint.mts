import pg from "pg";
import { readFileSync } from "node:fs";
import { nfc } from "../src/lib/ingest/normalise.ts";

/**
 * Triage for the golden set. Which candidates could ever score, and which are
 * unusable no matter how well the question is written?
 *
 * ---------------------------------------------------------------------------
 * WHY THIS EXISTS AND WHAT IT REFUSES TO DO
 * ---------------------------------------------------------------------------
 *
 * S0's box says the golden set is hand-written and that no tool substitutes for
 * it. That is right, and this does not try to: **nothing here sets
 * `reviewed: true`.** Promotion stays a human act, which is the whole point of
 * the flag — a draft must not become a measurement by being left alone.
 *
 * What a tool CAN do is stop a person spending an afternoon on entries that
 * could never have worked. Measured on the current file:
 *
 *   - all 104 `clause` candidates carry an EMPTY answer, no `question_en`, and
 *     a "question" that is the first ~80 characters of the passage itself
 *   - so they are not draft questions at all. The only thing in them worth
 *     keeping is the `(filename, quote, anchor)` triple
 *
 * The check that actually decides usability is neither of those. It is whether
 * the quote can still be found in the index, and whether the chunk holding it is
 * CITABLE. A golden entry whose quote lives in a `citable = false` chunk demands
 * a verbatim quotation the product is forbidden to give — it would fail forever
 * while looking like a retrieval problem.
 *
 * Read-only, on both the database and the JSON.
 */

let ready = 0, work = 0, unusable = 0;

const URL_ = process.env.DIRECT_URL;
if (!URL_) { console.error("DIRECT_URL is not set — resolving quotes needs the live index."); process.exit(1); }

const c = new pg.Client({ connectionString: URL_ });
await c.connect();

/*
  THE TYPED CANDIDATES RUN AS A SIGNED-IN USER, NOT AS `postgres`.

  `verifiable_by` calls things like `failed_test_cases()`, which are SECURITY
  DEFINER and open with `if (select auth.uid()) is null then raise 'not
  authenticated'`. Run on a bare connection every one of them failed, and the
  first version of this script reported that as a defect in all 16 candidates
  rather than as a defect in itself.

  Worth keeping the shape in mind: those functions refuse an unauthenticated
  caller even though this connection could read the tables directly. That is the
  cage doing its job.
*/
const { rows: [me] } = await c.query(
  `select m.user_id from org_members m order by role_rank(m.role) desc limit 1`);
if (!me) { console.error("No org members — nothing to authenticate as."); process.exit(1); }
await c.query("begin");
await c.query("set local role authenticated");
await c.query("select set_config($1, $2, true)",
  ["request.jwt.claims", JSON.stringify({ sub: me.user_id, role: "authenticated" })]);

/*
  How far the index has moved since these were drafted. A quote that cannot be
  found is ambiguous on its own — a bad draft, or a corpus that was re-chunked
  underneath it — and the two call for opposite responses.
*/
const { rows: [now] } = await c.query(
  `select (select count(*) from documents) d, (select count(*) from chunks) k`);

type Candidate = {
  id: string;
  family: string;
  question?: string;
  question_en?: string;
  answer?: string;
  verifiable_by?: string;
  reviewed?: boolean;
  expected_source: { filename: string; quote?: string };
};

const candidates: Candidate[] = JSON.parse(readFileSync("eval/golden-candidates.json", "utf-8"));

/*
  A BOUNDED PROBE, NOT THE WHOLE QUOTE.

  Chunking overlaps by 150 characters but does not guarantee any given passage
  sits inside one chunk, so matching a 200-character quote whole would report a
  false "missing" for a quote that is present and merely split. 60 characters is
  long enough to be distinctive in this corpus and short enough to survive a
  boundary.
*/
const PROBE = 60;

/*
  WHITESPACE IS NOT PART OF THE QUOTE.

  A spreadsheet chunk stores its cells newline-separated — `ชื่อโครงการ: ...\nA:
  ...\nC: ...` — while the candidate quotes were written with those collapsed to
  spaces. Comparing them literally reported 76 quotes "not found" that were
  sitting in the index the whole time.

  Collapsed on BOTH sides, in JavaScript rather than in SQL. `regexp_replace(k.text,
  '\s+', ' ', 'g')` is the obvious SQL form and this repo has been bitten by it
  three times: the backslash is eaten on the way through a shell or a template
  literal, leaving `'s+'`, which silently deletes every letter s and produces a
  confident wrong answer. CLAUDE.md records it. Not worth a fourth.

  NFC IS applied, matching `scripts/s3-eval.mjs`'s `flatten` exactly. This is a
  comparison copy, so it shifts no stored offset and is not the second-NFC-pass
  mistake CLAUDE.md warns about — that rule governs the INGEST path. The quotes
  come out of a JSON file that ingest never touched, so skipping it here would
  let this tool call an entry resolvable that the harness then cannot match, or
  the reverse. A lint that disagrees with the harness is worse than none.
*/
const flat = (t: string) => nfc(t).replace(/\s+/g, " ").trim();

/*
  Chunks fetched once per document, not once per candidate: 61 of the 120
  candidates name the same spreadsheet.
*/
const chunkCache = new Map<string, { flat: string; citable: boolean }[]>();
async function chunksOf(filename: string) {
  const cached = chunkCache.get(filename);
  if (cached) return cached;
  const { rows } = await c.query(
    `select k.text, k.citable from chunks k
       join documents d on d.id = k.document_id
      where d.filename = $1`, [filename]);
  const mapped = rows.map((r) => ({ flat: flat(r.text as string), citable: r.citable as boolean }));
  chunkCache.set(filename, mapped);
  return mapped;
}

const reasonCounts = new Map<string, number>();
const note = (r: string) => reasonCounts.set(r, (reasonCounts.get(r) ?? 0) + 1);

const rows: { id: string; verdict: string; reasons: string[] }[] = [];

for (const k of candidates) {
  const reasons: string[] = [];
  let fatal = false;

  const q = (k.question ?? "").trim();
  const quote = (k.expected_source?.quote ?? "").trim();

  if (!(k.answer ?? "").trim()) { reasons.push("no answer"); }
  if (!(k.question_en ?? "").trim()) { reasons.push("no question_en"); }
  if (!q) { reasons.push("no question"); }

  /*
    THE LEAK. A question copied out of the passage shares its vocabulary, so
    retrieval matches on wording the user would never have used and the score
    flatters the system. Detected as a prefix rather than by word overlap,
    because that is literally how these were drafted.
  */
  if (q && quote && quote.startsWith(q.slice(0, 40))) {
    reasons.push("question is a slice of the passage");
  }

  /*
    RESOLVE THE FILENAME SEPARATELY FROM THE QUOTE.

    Two different faults that one check cannot tell apart, and they need
    opposite work: a filename that matches nothing is a metadata fix, while a
    quote that cannot be found means the passage is no longer in the index.

    (A truncated filename was briefly blamed for 60 of these. It was not that —
    the candidate names are correct; the truncation was in the diagnostic's own
    console output. The real cause is whitespace, handled below.)
  */
  const fname = k.expected_source?.filename ?? "";
  const { rows: docHit } = await c.query(
    `select id, filename from documents where filename = $1
      union all
     select id, filename from documents
      where $1 <> '' and filename like $1 || '%' and filename <> $1
      limit 3`, [fname]);

  const exact = docHit.some((d) => d.filename === fname);
  if (!fname) { reasons.push("no filename"); fatal = true; }
  else if (!docHit.length) { reasons.push("filename matches no document"); fatal = true; }
  else if (!exact) {
    // Recoverable, and named precisely so it can be fixed rather than hunted.
    reasons.push(`filename truncated (real: "${docHit[0].filename.slice(-12)}")`);
  }

  const realName = exact ? fname : docHit[0]?.filename;

  if (!quote) {
    /*
      NOT FATAL FOR A TYPED ENTRY. "How many tests failed?" is answered from a
      count, and a computed answer has no verbatim source — carrying a quote
      would ask the citation leg to prove a claim the answer never made.
      `s3-eval.mjs` already skips citation validity where no quote is present.
      A `clause` entry with no quote is still broken; there is nothing else in it.
    */
    if (k.family !== "typed") { reasons.push("no quote"); fatal = true; }
  } else if (realName) {
    const probe = flat(quote).slice(0, PROBE);
    const hit = (await chunksOf(realName)).filter((ch) => ch.flat.includes(probe));

    if (!hit.length) {
      // Cannot be measured at all: nothing in the index contains it, so citation
      // validity is 0 for this entry no matter what retrieval does.
      reasons.push("quote not found in the indexed chunks"); fatal = true;
    } else if (!hit.some((h) => h.citable)) {
      /*
        Present, but only in chunks the product may never quote — an OCR
        transcription or an image caption. Asking the golden set to prove a
        verbatim quotation from one is asking it to prove a rule violation.
      */
      reasons.push("quote exists only in citable = false chunks"); fatal = true;
    }
  }

  // Typed entries claim to be checkable against SQL. Check them.
  if (k.family === "typed" && k.verifiable_by) {
    try {
      const { rows: r } = await c.query(k.verifiable_by);
      /*
        Compared against the FIELD VALUES, flattened — not against
        `JSON.stringify(rows)`.

        Stringifying turns a newline into the two characters `\` and `n`, so a
        quote spanning one never matches however the whitespace is normalised.
        Checking the blob reported 13 typed candidates as unverifiable for that
        reason alone, which is the same mistake the quote probe made one
        iteration earlier and is worth naming twice.
      */
      const values = r.flatMap((row) =>
        Object.values(row as Record<string, unknown>)
          .filter((v): v is string => typeof v === "string")
          .map(flat));
      const has = (needle: string) => {
        const n = flat(needle);
        return values.some((v) => v.includes(n));
      };
      if (!r.length) { reasons.push("verifiable_by returned no rows"); fatal = true; }
      else {
        const answerOk = (k.answer ?? "").trim() ? has(k.answer!) : false;
        const quoteOk = quote ? has(quote) : false;

        /*
          THE ANSWER LANDING WITHOUT THE QUOTE IS A SPECIFIC, FIXABLE SHAPE.

          13 candidates point `verifiable_by` at an AGGREGATE — `test_case_summary()`,
          `defect_summary()`, `risk_summary()`, `register_versus_reality()` — which
          return counts. "How many tests failed?" is answered by `total_failed = 6`,
          and no row of totals will ever contain a passage from a spreadsheet cell.

          Reported as its own reason rather than as "quote not found", because the
          fix is the opposite of a hunt: a summary answer is COMPUTED, not quoted,
          so the entry should either drop `expected_source.quote` or be re-pointed
          at a row-level fact. Told the wrong way round, a reviewer goes looking in
          the corpus for a quote that was never supposed to be there.
        */
        /*
          An aggregate is one row whose every value is a count. Detected by
          shape rather than by function name, so a new summary function is
          caught without being listed here.
        */
        const isAggregate = r.length === 1 && values.length > 0 &&
          values.every((v) => /^\d+$/.test(v));

        /*
          THE QUOTE IS THE VERIFIABLE LINK. THE ANSWER IS NOT.

          `answer` is written as a person would give it — `golden.json`'s own
          template says so — and people add context. `defect-def-001` answers
          "...ปฏิทินได้ (TC_Calendar_8)", where the row holds only the summary.
          Demanding the answer verbatim flagged 12 entries whose quotes had just
          been verified against the exact row they came from, which would have
          sent a reviewer to edit correct answers into worse ones.

          So: where a quote exists it must resolve. Where one does not, the entry
          is a computed answer and the NUMBERS in it must appear instead — that
          is what "verifiable" can mean when nothing is quoted.
        */
        if (quote) {
          if (isAggregate && !quoteOk) {
            reasons.push("verifiable_by is an aggregate (one row of counts) — re-point it at a row-level query");
          } else if (!quoteOk) {
            reasons.push("verifiable_by rows do not contain the quote");
          }
        } else {
          const numbers = (k.answer ?? "").match(/\d+/g) ?? [];
          const missing = numbers.filter((n) => !values.includes(n));
          if (!numbers.length) {
            reasons.push("no quote and no number in the answer — nothing here can be verified");
          } else if (missing.length) {
            reasons.push(`computed answer cites ${missing.join(", ")}, absent from verifiable_by`);
          }
        }
      }
    } catch (e) {
      reasons.push(`verifiable_by failed: ${(e as Error).message.slice(0, 40)}`); fatal = true;
    }
  }

  for (const r of reasons) note(r);

  const verdict = fatal ? "UNUSABLE" : reasons.length ? "NEEDS WORK" : "READY FOR REVIEW";
  if (fatal) unusable++; else if (reasons.length) work++; else ready++;
  rows.push({ id: k.id, verdict, reasons });
}

console.log("\nKarant — golden candidate triage\n");
const draftedAt = (candidates[0] as unknown as { drafted_at_corpus?: string }).drafted_at_corpus;
console.log(`  drafted against: ${draftedAt ?? "unrecorded"}`);
console.log(`  index today    : ${now.d} documents, ${now.k} chunks\n`);
console.log(`  ${candidates.length} candidate(s): ` +
  `${ready} ready for review · ${work} need work · ${unusable} unusable\n`);

console.log("  why:");
for (const [reason, n] of [...reasonCounts.entries()].sort((a, b) => b[1] - a[1])) {
  console.log(`    ${String(n).padStart(4)}  ${reason}`);
}

const good = rows.filter((r) => r.verdict !== "UNUSABLE");
if (good.length) {
  console.log(`\n  worth a human's time (${good.length}):`);
  for (const r of good.slice(0, 40)) {
    console.log(`    ${r.verdict === "READY FOR REVIEW" ? "•" : "~"} ${r.id.padEnd(30)} ${r.reasons.join("; ")}`);
  }
  if (good.length > 40) console.log(`    … and ${good.length - 40} more`);
}

/*
  Said out loud every run, because a triage tool sitting beside a review flag is
  exactly the thing someone will later mistake for the review.
*/
console.log("\n  ! This sets nothing to reviewed: true and never will.");
console.log("    It only says which candidates COULD score if a human writes a");
console.log("    real question for them. Promotion stays a human act.");

const stillDraft = candidates.filter((k) => k.reviewed !== true).length;
console.log(`    ${stillDraft} of ${candidates.length} remain reviewed: false.`);

await c.query("rollback");
await c.end();
