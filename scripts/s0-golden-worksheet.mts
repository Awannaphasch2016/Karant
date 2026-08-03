import pg from "pg";
import { readFileSync, writeFileSync } from "node:fs";
import { nfc } from "../src/lib/ingest/normalise.ts";

/**
 * Turn the candidate pool into a worksheet a person can actually fill in.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS THE UNBLOCKER, AND WHY IT STILL WRITES NO QUESTIONS
 * ---------------------------------------------------------------------------
 *
 * S0's golden-set box needs 100–150 triples and has 0. Everything around that
 * work is now built — `golden:lint` triages, `golden:repoint` fixed the broken
 * verification queries, `npm run eval` measures vocabulary leak — but the
 * writing itself is human, deliberately, and this does not do it.
 *
 * What it removes is the friction. Reviewing 120 entries of raw JSON, each
 * carrying a passage prefix masquerading as a question, is a miserable job that
 * invites rubber-stamping — and a rubber-stamped golden set is worse than an
 * empty one, because `npm run eval` would then report a number nobody trusts as
 * though it were the measurement.
 *
 * So: one block per passage, the quote in context, and three blank lines. Fill
 * what you can, skip the rest.
 *
 * ---------------------------------------------------------------------------
 * THE ONE RULE THAT MATTERS WHEN FILLING IT
 * ---------------------------------------------------------------------------
 *
 * Write the question a CLIENT would ask, not one derived from the passage. The
 * machine drafts were literally the first 80 characters of the passage, which is
 * why the existing 94-case set measures **100% vocabulary leak** and its 84%
 * recall is the index agreeing with itself. `npm run eval` now flags any
 * question above 50% overlap with its own passage, so a leaky one will be
 * caught — but it is far easier not to write it.
 */

const LIMIT = Number(process.argv.find((a) => a.startsWith("--limit="))?.split("=")[1] ?? 40);
const CONTEXT = 260;

const flat = (t: string) => nfc(t).replace(/\s+/g, " ").trim();

const c = new pg.Client({ connectionString: process.env.DIRECT_URL });
await c.connect();

type Candidate = {
  id: string; family: string; question?: string; question_en?: string; answer?: string;
  verifiable_by?: string; doc_type?: string; commercial?: boolean;
  expected_source: { filename: string; quote?: string; page_index?: number };
};
const all: Candidate[] = JSON.parse(readFileSync("eval/golden-candidates.json", "utf-8"));

/*
  Typed candidates first. They already carry a real question and an answer that a
  SQL query verifies, so they need wording approval rather than authorship — the
  cheapest triples in the pool and the ones most likely to get finished.
*/
const ordered = [...all].sort((a, b) => {
  if (a.family !== b.family) return a.family === "typed" ? -1 : 1;
  return (b.expected_source?.quote?.length ?? 0) - (a.expected_source?.quote?.length ?? 0);
});
const chosen = ordered.filter((k) => (k.expected_source?.quote ?? "").trim()).slice(0, LIMIT);

const chunkCache = new Map<string, string[]>();
async function contextFor(filename: string, quote: string): Promise<string> {
  let texts = chunkCache.get(filename);
  if (!texts) {
    const { rows } = await c.query(
      `select k.text from chunks k join documents d on d.id = k.document_id
        where d.filename = $1 order by k.ordinal`, [filename]);
    texts = rows.map((r) => flat(r.text as string));
    chunkCache.set(filename, texts);
  }
  const needle = flat(quote).slice(0, 60);
  for (const t of texts) {
    const i = t.indexOf(needle);
    if (i >= 0) {
      const from = Math.max(0, i - CONTEXT);
      const to = Math.min(t.length, i + needle.length + CONTEXT);
      return (from > 0 ? "… " : "") + t.slice(from, to) + (to < t.length ? " …" : "");
    }
  }
  return "";
}

const out: string[] = [];
out.push("# Karant — golden set worksheet");
out.push("");
out.push("Fill in what you can. **Leave anything blank and it is simply skipped** — a");
out.push("partial set of real questions beats a complete set of rubber-stamped ones.");
out.push("");
out.push("## How to write these");
out.push("");
out.push("- **Write the question a client would actually ask.** Not one derived from the");
out.push("  passage. The existing machine-drafted set scores **100% vocabulary leak**, and");
out.push("  its 84% recall is the index agreeing with its own wording.");
out.push("- `npm run eval` flags any question sharing more than 50% of its character");
out.push("  trigrams with its own passage. Easier not to write one than to fix it.");
out.push("- **The answer is written as a person would give it** — plain, complete, in the");
out.push("  language the question was asked in. It does not have to be a verbatim quote.");
out.push("- **If the documents do not answer it, that IS the answer.** Record that, and");
out.push("  name the file that would have said so. Those cases are the most valuable ones");
out.push("  in the set: reporting absence of a clause as absence of an obligation is the");
out.push("  worst output this product can produce.");
out.push("- Thai or English, either is fine. Both is better.");
out.push("");
out.push(`Then run \`npm run golden:import\` to fold the filled entries into \`eval/golden.json\`.`);
out.push("");
out.push("---");
out.push("");

let typed = 0, clause = 0;
for (const k of chosen) {
  const q = (k.expected_source.quote ?? "").trim();
  const ctx = await contextFor(k.expected_source.filename, q);
  if (k.family === "typed") typed++; else clause++;

  out.push(`## \`${k.id}\``);
  out.push("");
  out.push(`**${k.expected_source.filename}**` +
    (k.expected_source.page_index != null ? ` · page ${k.expected_source.page_index + 1}` : "") +
    (k.commercial ? " · commercial" : ""));
  out.push("");
  if (k.family === "typed") {
    out.push(`*Typed row — already verified by:* \`${k.verifiable_by ?? "—"}\``);
    out.push(`*Machine-drafted question:* ${k.question ?? "—"}`);
    out.push(`*Machine-drafted answer:* ${k.answer ?? "—"}`);
    out.push("");
    out.push("These two are usually close to right. Approve or rewrite.");
  } else {
    out.push("*The passage this question must be answerable from:*");
  }
  out.push("");
  out.push("> " + q.slice(0, 400).replace(/\n/g, " ") + (q.length > 400 ? " …" : ""));
  out.push("");
  if (ctx) {
    out.push("<details><summary>surrounding text</summary>");
    out.push("");
    out.push("```");
    out.push(ctx);
    out.push("```");
    out.push("</details>");
    out.push("");
  }
  out.push("- question_th: ");
  out.push("- question_en: ");
  out.push("- answer: ");
  out.push("");
}

const skipped = all.length - chosen.length;
out.push("---");
out.push("");
out.push(`${chosen.length} passage(s) above — ${typed} typed, ${clause} clause.`);
if (skipped > 0) {
  out.push("");
  out.push(`**${skipped} candidate(s) are NOT in this worksheet.** Raise \`--limit\` to include`);
  out.push("more. They are omitted to keep this human-sized, not because they are unusable —");
  out.push("`npm run golden:lint` reports 0 unusable candidates.");
}

writeFileSync("eval/golden-worksheet.md", out.join("\n") + "\n", "utf-8");
console.log(`\nKarant — golden set worksheet\n`);
console.log(`  ${chosen.length} passage(s): ${typed} typed (question already drafted), ${clause} clause (write from scratch)`);
if (skipped > 0) console.log(`  ${skipped} candidate(s) omitted — raise --limit to include them`);
console.log(`  written to eval/golden-worksheet.md`);
console.log(`\n  Nothing was set to reviewed: true. Filling this in is the review.`);

await c.end();
