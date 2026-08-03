import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { nfc } from "../src/lib/ingest/normalise.ts";

/**
 * Fold a filled worksheet back into `eval/golden.json`.
 *
 * ---------------------------------------------------------------------------
 * THIS IS THE ONLY THING IN THE REPO THAT SETS `reviewed: true`
 * ---------------------------------------------------------------------------
 *
 * And it does so on the strength of a human having typed a question, which is
 * exactly what that flag is supposed to record. Every other tool built for this
 * box — `golden:lint`, `golden:repoint`, `golden:worksheet` — refuses to touch
 * it, because a draft must never become a measurement by being left alone.
 *
 * So the guards here are the point, not paperwork:
 *
 *   - **an empty question is skipped**, never imported as a blank case
 *   - **a question identical to the machine draft is skipped.** Leaving the
 *     drafted line in place is not review, it is the absence of review, and it
 *     is what an unattended import would otherwise promote wholesale
 *   - **an answer is required.** A question with no answer cannot score the
 *     citation leg, which is the leg that matters most
 *   - **high vocabulary leak is reported loudly and still imported.** The
 *     author may have a good reason; `npm run eval` flags it on every run
 *     afterwards, so it cannot hide
 *   - **`--apply` is required.** The default run shows what would be imported
 *     and writes nothing
 */

const APPLY = process.argv.includes("--apply");
const WORKSHEET = "eval/golden-worksheet.md";
const TARGET = "eval/golden.json";
const LEAK_LIMIT = 0.5;

const flat = (t: string) => nfc(t).replace(/\s+/g, " ").trim();

function trigramLeak(question: string, passage: string): number {
  const grams = (t: string) => {
    const a = Array.from(flat(t).replace(/\s/g, ""));
    const out = new Set<string>();
    for (let i = 0; i + 3 <= a.length; i++) out.add(a.slice(i, i + 3).join(""));
    return out;
  };
  const Q = grams(question);
  if (!Q.size) return 0;
  const P = grams(passage);
  let shared = 0;
  for (const g of Q) if (P.has(g)) shared++;
  return shared / Q.size;
}

if (!existsSync(WORKSHEET)) {
  console.error(`${WORKSHEET} does not exist. Run \`npm run golden:worksheet\` first.`);
  process.exit(1);
}

const md = readFileSync(WORKSHEET, "utf-8");
const candidates = JSON.parse(readFileSync("eval/golden-candidates.json", "utf-8")) as any[];
const byId = new Map(candidates.map((c) => [c.id, c]));

/*
  Parsed by section rather than line-by-line, so a filled field can wrap over
  several lines without silently losing everything after the first.
*/
const sections = md.split(/^## `/m).slice(1);
const field = (block: string, name: string): string => {
  const m = block.match(new RegExp(`^- ${name}:([\\s\\S]*?)(?=\\n- |\\n---|\\n## |$)`, "m"));
  return m ? m[1].split("\n").map((l) => l.replace(/^\s+/, "")).join(" ").trim() : "";
};

const imported: any[] = [];
const skipped: string[] = [];
const leaks: string[] = [];

for (const raw of sections) {
  const id = raw.slice(0, raw.indexOf("`"));
  const block = raw;
  const cand = byId.get(id);
  if (!cand) { skipped.push(`${id}: not in golden-candidates.json`); continue; }

  const qTh = field(block, "question_th");
  const qEn = field(block, "question_en");
  const answer = field(block, "answer");
  const question = qTh || qEn;

  if (!question) { skipped.push(`${id}: no question written`); continue; }
  if (flat(question) === flat(cand.question ?? "")) {
    skipped.push(`${id}: question is unchanged from the machine draft — that is not review`);
    continue;
  }
  if (!answer) { skipped.push(`${id}: question written but no answer`); continue; }

  const quote = (cand.expected_source?.quote ?? "").trim();
  if (quote) {
    const leak = trigramLeak(question, quote);
    if (leak >= LEAK_LIMIT) leaks.push(`${id} (${(leak * 100).toFixed(0)}%)`);
  }

  imported.push({
    id: cand.id,
    family: cand.family,
    question,
    ...(qEn && qTh ? { question_en: qEn } : {}),
    answer,
    expected_source: cand.expected_source,
    ...(cand.verifiable_by ? { verifiable_by: cand.verifiable_by } : {}),
    ...(cand.commercial != null ? { commercial: cand.commercial } : {}),
    reviewed: true,
    reviewed_via: "golden:import from eval/golden-worksheet.md",
  });
}

console.log(`\nKarant — import filled worksheet entries\n`);
console.log(`  ${sections.length} section(s) in the worksheet`);
console.log(`  ${imported.length} ready to import · ${skipped.length} skipped\n`);

for (const s of skipped.slice(0, 12)) console.log(`  skip  ${s}`);
if (skipped.length > 12) console.log(`  … and ${skipped.length - 12} more`);

if (leaks.length) {
  console.log(`\n  \x1b[33m! ${leaks.length} question(s) reuse more than ${LEAK_LIMIT * 100}% of their own passage:\x1b[0m`);
  for (const l of leaks) console.log(`      ${l}`);
  console.log(`    Imported anyway — the author may have a reason — but \`npm run eval\``);
  console.log(`    reports leak on every run, so these will keep showing up.`);
}

if (!imported.length) {
  console.log(`\n  Nothing to import. \`eval/golden.json\` is untouched.`);
  process.exit(0);
}

if (APPLY) {
  /*
    Merged, not overwritten. Someone filling the worksheet in two sittings must
    not lose the first sitting's work to the second import.
  */
  const existing = existsSync(TARGET) ? JSON.parse(readFileSync(TARGET, "utf-8")) as any[] : [];
  const keep = existing.filter((e) => !imported.some((i) => i.id === e.id));
  const merged = [...keep, ...imported];
  writeFileSync(TARGET, JSON.stringify(merged, null, 2) + "\n", "utf-8");
  console.log(`\n  written to ${TARGET} — ${merged.length} entr(ies), ${imported.length} from this import`);
  console.log(`  Run \`npm run eval\` to score them.`);
} else {
  console.log(`\n  DRY RUN — nothing written. Re-run with --apply.`);
}
