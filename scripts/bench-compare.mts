#!/usr/bin/env node
/**
 * Benchmark comparator — score every tool's dump against the ours-side dump.
 *
 *   node --no-warnings scripts/bench-compare.mts [--out bench-out/REPORT.md]
 *
 * Reads bench-out/<tool>/*.json (ours + any adapters that ran) and writes a
 * markdown report. Three axes per file × tool:
 *
 *  1. COVERAGE — char-trigram Dice similarity between the tool's text and the
 *     reference, plus Thai-character counts. The reference for PDFs is OUR
 *     text-layer extraction; a tool can legitimately exceed it only by OCR,
 *     which every adapter runs with OCR OFF. Similarity here is a proxy, not
 *     CER — real CER needs a hand-transcribed golden set (eval/README.md).
 *
 *  2. THAI CANARIES — properties that fail SILENTLY (CLAUDE.md "Thai will
 *     fail silently if you get these wrong"):
 *       nfcStable        text unchanged under NFC (NFKC damage shows here)
 *       saraAmDecomposed U+0E4D+U+0E32 present = ำ was decomposed
 *       thaiDigitRatio   ๐-๙ surviving vs the reference (folding = data loss
 *                        in a tool's output; WE fold only in text_seg)
 *       badChars         U+FFFD replacement / zero-width count
 *
 *  3. CITATION AXIS — of the tool's elements (Thai, ≥20 chars, up to 200
 *     sampled evenly), what fraction can be located VERBATIM (indexOf) in the
 *     reference text; then after collapsing whitespace; else unlocatable.
 *     This measures whether a quote from the tool's output could ever anchor
 *     to an exact offset in text we control. Ours is scored the same way via
 *     its chunks' declared char_start/char_end — a self-check that anchors
 *     actually point where they claim.
 *
 * The reference is our extraction, and that bias is stated in the report:
 * a tool that extracts text WE miss scores lower, not higher. The trigram
 * asymmetry column (containment of tool in ref vs ref in tool) makes that
 * visible instead of hidden.
 */
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join, basename } from "node:path";

const OUT_ROOT = "bench-out";
const args = process.argv.slice(2);
const outFlag = args.indexOf("--out");
const reportPath = outFlag >= 0 ? args[outFlag + 1] : join(OUT_ROOT, "REPORT.md");

type Element = { text: string; page?: number | null };
type Dump = {
  file: string;
  tool?: string;
  error?: string;
  note?: string | null;
  elapsedMs?: number;
  rawText?: string;
  nfcStable?: boolean;
  pages?: { pageIndex: number; hasTextLayer?: boolean; text: string }[];
  elements?: Element[];
  chunks?: { text: string; citable: boolean; anchor: Record<string, unknown>; quality_flag: string | null }[];
};

const nfc = (s: string) => s.normalize("NFC");
const THAI = /[฀-๿]/g;
const thaiCount = (s: string) => (s.match(THAI) ?? []).length;
const collapse = (s: string) => s.replace(/\s+/g, "");

function trigrams(s: string): Map<string, number> {
  const cps = Array.from(collapse(s));
  const m = new Map<string, number>();
  for (let i = 0; i + 2 < cps.length; i++) {
    const g = cps[i] + cps[i + 1] + cps[i + 2];
    m.set(g, (m.get(g) ?? 0) + 1);
  }
  return m;
}
function overlap(a: Map<string, number>, b: Map<string, number>) {
  let inter = 0, na = 0, nb = 0;
  for (const v of a.values()) na += v;
  for (const v of b.values()) nb += v;
  for (const [g, v] of a) inter += Math.min(v, b.get(g) ?? 0);
  return {
    dice: na + nb ? (2 * inter) / (na + nb) : 1,
    containInRef: na ? inter / na : 1, // how much of the tool's text the reference contains
    containOfRef: nb ? inter / nb : 1, // how much of the reference the tool reproduced
  };
}

/**
 * The reference text for a file: our pages joined (PDF), rawText, or — for
 * xlsx, which has no single pre-chunk text — the chunk texts joined. Chunks
 * overlap by 150 chars, which double-counts some trigrams on the REF side;
 * that skews dice slightly but leaves `tool⊂ref` containment honest, which is
 * the column that matters.
 */
function refTextOf(ours: Dump): string {
  if (ours.pages?.length) return ours.pages.filter((p) => p.hasTextLayer !== false).map((p) => p.text).join("\n");
  if (ours.rawText) return ours.rawText;
  return (ours.chunks ?? []).map((c) => c.text).join("\n");
}
function toolTextOf(d: Dump): string {
  if (d.pages?.length) return d.pages.map((p) => p.text).join("\n");
  return d.rawText ?? "";
}

function canaries(text: string, ref: string) {
  const digits = (text.match(/[๐-๙]/g) ?? []).length;
  const refDigits = (ref.match(/[๐-๙]/g) ?? []).length;
  // Documents themselves encode ำ either composed (U+0E33) or decomposed
  // (U+0E4D+U+0E32) — measured on this corpus: the BOI TOR is 100% decomposed.
  // NFC preserves both (compatibility decomposition, no canonical recompose),
  // so the defect is a tool CHANGING the balance, not the pair existing.
  const pairs = (text.match(/ํา/g) ?? []).length;
  const refPairs = (ref.match(/ํา/g) ?? []).length;
  return {
    nfcStable: nfc(text) === text,
    saraAmIntroduced: pairs > refPairs,
    thaiDigits: digits,
    thaiDigitRatio: refDigits ? digits / refDigits : null,
    badChars: (text.match(/[�​‌‍]/g) ?? []).length,
  };
}

function sampleEvenly<T>(arr: T[], n: number): T[] {
  if (arr.length <= n) return arr;
  const out: T[] = [];
  for (let i = 0; i < n; i++) out.push(arr[Math.floor((i * arr.length) / n)]);
  return out;
}

function citationAxis(elements: Element[], ref: string) {
  const refN = nfc(ref);
  const refCollapsed = collapse(refN);
  const candidates = elements.filter((e) => e.text && thaiCount(e.text) >= 5 && Array.from(e.text).length >= 20);
  const sample = sampleEvenly(candidates, 200);
  let exact = 0, whitespaceOnly = 0, lost = 0;
  for (const e of sample) {
    const t = nfc(e.text.trim());
    if (refN.includes(t)) exact++;
    else if (refCollapsed.includes(collapse(t))) whitespaceOnly++;
    else lost++;
  }
  return { sampled: sample.length, exact, whitespaceOnly, lost };
}

/** Ours scored on the same axis via declared anchors — a self-check. */
function anchorSelfCheck(ours: Dump): { sampled: number; exact: number } {
  const ref = ours.rawText;
  if (!ref || !ours.chunks?.length) return { sampled: 0, exact: 0 };
  const cps = Array.from(nfc(ref));
  let exact = 0, sampled = 0;
  for (const c of ours.chunks) {
    const a = c.anchor as { char_start?: number; char_end?: number };
    if (typeof a.char_start !== "number" || typeof a.char_end !== "number") continue;
    sampled++;
    if (cps.slice(a.char_start, a.char_end).join("") === c.text) exact++;
  }
  return { sampled, exact };
}

// ---------------------------------------------------------------------------

const tools = (await readdir(OUT_ROOT, { withFileTypes: true }))
  .filter((e) => e.isDirectory())
  .map((e) => e.name);
if (!tools.includes("ours")) {
  console.error(`no ${OUT_ROOT}/ours — run scripts/bench-extract-ours.mts first`);
  process.exit(1);
}

async function loadDir(tool: string): Promise<Map<string, Dump>> {
  const m = new Map<string, Dump>();
  for (const f of await readdir(join(OUT_ROOT, tool))) {
    if (!f.endsWith(".json")) continue;
    const d = JSON.parse(await readFile(join(OUT_ROOT, tool, f), "utf8")) as Dump;
    m.set(basename(d.file), d);
  }
  return m;
}

const byTool = new Map<string, Map<string, Dump>>();
for (const t of tools) byTool.set(t, await loadDir(t));
const ours = byTool.get("ours")!;
const otherTools = tools.filter((t) => t !== "ours").sort();

const lines: string[] = [];
lines.push("# Extraction benchmark — hand-rolled vs external tools");
lines.push("");
lines.push(`Generated by \`scripts/bench-compare.mts\` on ${new Date().toISOString().slice(0, 10)} from executed runs`);
lines.push(`over \`bench-corpus/\` (public Thai government documents — see its INVENTORY.md).`);
lines.push(`Tools compared: ours, ${otherTools.join(", ")}. All adapters ran with OCR OFF —`);
lines.push(`this is the free-extraction path only; scanned pages are DECLINED by design.`);
lines.push("");
lines.push("**Reference bias, stated:** the reference text is our extraction. A tool that");
lines.push("extracts real text we miss scores lower here, not higher — watch the");
lines.push("containment asymmetry column (`tool⊂ref / ref⊂tool`) for that case.");
lines.push("Similarity is char-trigram Dice, a proxy — real CER needs the golden set.");
lines.push("");

for (const tool of otherTools) {
  const dumps = byTool.get(tool)!;
  lines.push(`## ${tool}`);
  lines.push("");
  lines.push("| file | status | dice | tool⊂ref / ref⊂tool | thai chars (ref) | NFC | ำ introduced | ไทย digits | bad | cite exact/ws/lost (n) | ms (ours) |");
  lines.push("|---|---|---|---|---|---|---|---|---|---|---|");
  for (const [name, ref] of [...ours.entries()].sort()) {
    if (name === "INVENTORY.md") continue;
    const d = dumps.get(name);
    const refText = nfc(refTextOf(ref));
    const refThai = thaiCount(refText);
    
    if (!d) { lines.push(`| ${name} | not run | | | ${refThai} | | | | | | |`); continue; }
    if (d.error) {
      lines.push(`| ${name} | FAIL: ${d.error.slice(0, 60).replace(/\|/g, "/")} | | | ${refThai} | | | | | | ${d.elapsedMs ?? ""}ms |`);
      continue;
    }
    const toolText = nfc(toolTextOf(d));
    const o = overlap(trigrams(toolText), trigrams(refText));
    const c = canaries(toolTextOf(d), refText);
    const cite = citationAxis(d.elements ?? [], refText);
    const status = refThai === 0 && thaiCount(toolText) === 0 ? "both empty (scan)" : "ok";
    lines.push(
      `| ${name} | ${status} | ${o.dice.toFixed(3)} | ${o.containInRef.toFixed(2)} / ${o.containOfRef.toFixed(2)} ` +
        `| ${thaiCount(toolText)} (${refThai}) | ${c.nfcStable ? "✓" : "**✗**"} | ${c.saraAmIntroduced ? "**introduced**" : "no"} ` +
        `| ${c.thaiDigitRatio === null ? "—" : c.thaiDigitRatio.toFixed(2)} | ${c.badChars} ` +
        `| ${cite.exact}/${cite.whitespaceOnly}/${cite.lost} (${cite.sampled}) | ${d.elapsedMs}ms (${ref.elapsedMs}ms) |`,
    );
  }
  lines.push("");
}

lines.push("## ours — anchor self-check");
lines.push("");
lines.push("Chunks whose declared `char_start`/`char_end` reproduce `chunks.text` exactly");
lines.push("when sliced from the raw text with `Array.from` semantics (pdf pages excluded —");
lines.push("their anchors are per-page):");
lines.push("");
lines.push("| file | anchors exact | of |");
lines.push("|---|---|---|");
for (const [name, ref] of [...ours.entries()].sort()) {
  if (!ref.rawText || !ref.chunks?.length) continue;
  const sc = anchorSelfCheck(ref);
  if (sc.sampled) lines.push(`| ${name} | ${sc.exact} | ${sc.sampled} |`);
}
lines.push("");

await writeFile(reportPath, lines.join("\n"));
console.log(`report → ${reportPath}`);
