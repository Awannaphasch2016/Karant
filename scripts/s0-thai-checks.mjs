#!/usr/bin/env node
/**
 * S0 · Measurement 3 — the Thai checks that need no database and no vendor.
 *
 * Every one of these fails SILENTLY in production. None throws, none logs, none
 * shows up in a stack trace. They return nothing, or they return the wrong
 * thing, and the system carries on looking healthy. That is why they are
 * measured on day one rather than discovered in week six.
 *
 *   node scripts/s0-thai-checks.mjs
 *
 * Zero dependencies — runs before `npm install`.
 */

for (const s of [process.stdout, process.stderr]) {
  try { s.setDefaultEncoding?.('utf8') } catch { /* older runtimes */ }
}

import { summary } from './lib/summary.mjs'

const results = []
const record = (id, name, pass, detail) => {
  results.push({ id, name, pass, detail })
  const mark = pass === true ? '\x1b[32mPASS\x1b[0m'
             : pass === false ? '\x1b[31mFAIL\x1b[0m'
             : '\x1b[33mINFO\x1b[0m'
  console.log(`  ${mark}  ${id}. ${name}`)
  if (detail) for (const line of String(detail).split('\n')) console.log(`         ${line}`)
}

// Real sentences from the corpus, not invented test strings. A synthetic string
// can be made to pass; a clause out of the actual TOR cannot.
const TOR_SENTENCE = 'ผู้รับจ้างต้องออกแบบและเสนอให้กรมทรัพยากรทางทะเลและชายฝั่งเห็นชอบก่อนดำเนินการ'
const DMCR_CLAUSE  = 'จัดทำระบบป้องกันการอ่านเนื้อหาโดยระบบจะต้องสามารถรองรับการเข้าสู่ระบบก่อนการเข้าชมเนื้อหา'
const COST_WORD    = 'ค่าใช้จ่าย'
const BUOY_CLAUSE  = 'ระบบต้องแจ้งเตือนเมื่อทุ่นลอยเลื่อนออกจากตำแหน่งเกิน ๕๐๐ เมตร'

// ---------------------------------------------------------------------------

function t1_icuPresent() {
  const hasSeg = typeof Intl.Segmenter === 'function'
  let thaiSupported = false
  if (hasSeg) {
    // A runtime built with small-icu silently falls back to the root locale,
    // which does NOT segment Thai — it returns the whole run as one word. That
    // is the failure this check exists to catch, because it looks like success.
    const resolved = new Intl.Segmenter('th', { granularity: 'word' }).resolvedOptions().locale
    thaiSupported = resolved.startsWith('th')
  }
  record(1, 'Intl.Segmenter exists and resolves the Thai locale',
    hasSeg && thaiSupported,
    `Node ${process.version} · Segmenter=${hasSeg} · resolvedLocale=` +
    (hasSeg ? new Intl.Segmenter('th', { granularity: 'word' }).resolvedOptions().locale : 'n/a') +
    (thaiSupported ? '' : '\nsmall-icu build: Thai segmentation would silently return one token'))
  return hasSeg && thaiSupported
}

function segment(text) {
  const seg = new Intl.Segmenter('th', { granularity: 'word' })
  return Array.from(seg.segment(text)).map(s => s.segment).filter(s => s.trim().length > 0)
}

function t2_segmentsRealThai() {
  const words = segment(TOR_SENTENCE)
  const ok = words.length > 5
  record(2, 'a real TOR sentence segments into words',
    ok,
    `${words.length} words: ${words.slice(0, 12).join(' | ')}${words.length > 12 ? ' | …' : ''}`)
  return ok
}

function t3_unsegmentedIsOneToken() {
  // The whole reason chunks.text_seg exists. Postgres has no Thai text-search
  // configuration; its default parser splits on whitespace and Thai has none,
  // so an unsegmented clause becomes ONE lexeme and ts_rank returns 0 with no
  // error. This proves the input side of that problem locally.
  const spaces = (DMCR_CLAUSE.match(/\s/g) || []).length
  const longestRun = DMCR_CLAUSE.split(/\s+/).reduce((m, r) => Math.max(m, r.length), 0)
  const segmented = segment(DMCR_CLAUSE)
  record(3, 'unsegmented Thai has no word boundaries for Postgres to find',
    spaces === 0 && segmented.length > 1,
    `clause is ${DMCR_CLAUSE.length} chars with ${spaces} spaces, longest unbroken run ${longestRun}\n` +
    `segmented it becomes ${segmented.length} tokens — that difference is ts_rank 0 vs a usable score`)
  return spaces === 0 && segmented.length > 1
}

function t4_nfcIsLengthStable() {
  // NFC is safe on Thai. NFKC is not: U+0E33 SARA AM has a compatibility
  // decomposition, so NFKC lengthens the string and shifts every character
  // offset after it. Citation highlights drift, and the drift grows with each ำ.
  const samples = [COST_WORD, TOR_SENTENCE, 'จำนวนเงินที่กำหนด', 'ดำเนินการนำส่ง']
  const bad = []
  for (const s of samples) {
    const raw = Array.from(s).length
    const nfc = Array.from(s.normalize('NFC')).length
    // guard-allow:no-nfkc — this is the S0 proof that NFKC shifts offsets. It is
    // a measurement, not an ingest path; deleting it would delete the evidence.
    const nfkc = Array.from(s.normalize('NFKC')).length
    if (nfc !== raw) bad.push(`NFC changed length: ${s.slice(0, 14)}… ${raw} -> ${nfc}`)
    if (nfkc !== raw) bad.push(`NFKC shifted offsets by ${nfkc - raw} on "${s.slice(0, 14)}…" (expected — this is why it is banned)`)
  }
  const nfcStable = !bad.some(b => b.startsWith('NFC changed'))
  const nfkcShifts = bad.some(b => b.startsWith('NFKC'))
  record(4, 'NFC is length-stable on Thai and NFKC demonstrably is not',
    nfcStable && nfkcShifts,
    bad.join('\n') || 'no NFKC shift observed — re-check the samples, ำ must be present')
  return nfcStable && nfkcShifts
}

function t5_thaiDigits() {
  // The buoy drift threshold is written ๕๐๐. Without folding on BOTH the
  // document side and the query side, "500 metres" returns nothing at all.
  const folded = BUOY_CLAUSE.replace(/[๐-๙]/g, d => String('๐๙'.charCodeAt(0) ? d.charCodeAt(0) - 0x0e50 : d))
  const ok = /500/.test(folded) && /[๐-๙]/.test(BUOY_CLAUSE)
  record(5, 'Thai numerals fold to Arabic',
    ok,
    `source:  ${BUOY_CLAUSE}\nfolded:  ${folded}`)
  return ok
}

function t6_offsetsAgree() {
  // JS String.length counts UTF-16 units; Postgres char_length counts
  // codepoints. Thai is entirely BMP so they agree — until one non-BMP
  // character appears, after which every offset drifts by one per occurrence.
  const samples = [COST_WORD, TOR_SENTENCE, BUOY_CLAUSE, DMCR_CLAUSE]
  const bad = []
  for (const s of samples) {
    if (Array.from(s).length !== s.length) {
      bad.push(`non-BMP present: utf16=${s.length} codepoints=${Array.from(s).length} in "${s.slice(0, 20)}…"`)
    }
  }
  const graphemes = Array.from(new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(COST_WORD)).length
  record(6, 'codepoint offsets are safe for this corpus',
    bad.length === 0,
    bad.join('\n') ||
    `"${COST_WORD}" — ${Array.from(COST_WORD).length} codepoints, ${graphemes} grapheme clusters.\n` +
    `Store offsets in CODEPOINTS via Array.from(); snap outward to grapheme boundaries before rendering.`)
  return bad.length === 0
}

// ---------------------------------------------------------------------------

console.log('\nS0 · Thai checks that need no database and no vendor\n')

/**
 * t7 — a ZIP filename written by Thai Windows survives being read back.
 *
 * SPRINTS.md S2: "Thai filenames survive archive expansion intact."
 *
 * A ZIP stores a filename as RAW BYTES plus one flag. Bit 11 (0x800) of the
 * general purpose bit flag means UTF-8. When Windows Explorer on a Thai-locale
 * machine writes an archive it does NOT set that flag, and the bytes are the
 * system ANSI codepage — CP874. The APPNOTE specification says an unflagged
 * name is CP437, and following that literally is what mojibakes every Thai
 * filename in the corpus.
 *
 * This asserts the three facts `src/lib/ingest/zip.ts` depends on. It does not
 * import that module — it is a browser module built on Blob and
 * DecompressionStream — so what is checked here is the PREMISE, and the premise
 * is where the damage happens.
 *
 * It also pins the specific mistake that was made and caught while writing it:
 * `TextDecoder` has NO cp437 label (checked — it throws), and the nearest
 * plausible substitute, `ibm866`, is CYRILLIC. Decoding with ibm866 while
 * calling the result CP437 yields confident box-drawing garbage.
 */
function t7_zipFilenameEncoding() {
  // guard-allow:no-thai-in-ui — corpus fixture, not a UI string.
  const EXPECTED = 'รายงาน'                    // "report"
  // The same word as CP874/TIS-620 bytes, which is what lands in the archive.
  const cp874 = Uint8Array.from([0xC3, 0xD2, 0xC2, 0xA7, 0xD2, 0xB9])

  const asThai = new TextDecoder('windows-874').decode(cp874)
  const asLatin = new TextDecoder('windows-1252').decode(cp874)

  // The heuristic zip.ts uses to spot a Thai name: every high byte in the
  // TIS-620 range. CP437 box-drawing names fall outside it.
  const allThaiRange = cp874.every((b) => b >= 0xA1 && b <= 0xFB)

  let cp437Available = true
  try { new TextDecoder('cp437') } catch { cp437Available = false }

  const pass =
    asThai === EXPECTED &&
    asThai.normalize('NFC') === asThai &&
    asLatin !== EXPECTED &&
    allThaiRange &&
    cp437Available === false

  record(7, 'a CP874 zip filename decodes back to Thai, and the wrong codepage is visibly wrong',
    pass,
    [
      `windows-874  -> ${asThai}   ${[...asThai].map(c => 'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')).join(' ')}`,
      `windows-1252 -> ${asLatin}   (mojibake, and unrecoverable — the mapping is lossy)`,
      `all high bytes within TIS-620 0xA1-0xFB: ${allThaiRange}`,
      `TextDecoder supports a 'cp437' label: ${cp437Available}  ← it does not, so the`,
      `  APPNOTE fallback is unreachable and zip.ts uses windows-1252, named honestly.`,
    ].join('\n'))
}

const checks = [t1_icuPresent, t2_segmentsRealThai, t3_unsegmentedIsOneToken,
                t4_nfcIsLengthStable, t5_thaiDigits, t6_offsetsAgree,
                t7_zipFilenameEncoding]
for (const c of checks) c()

const failed = results.filter(r => r.pass === false)
console.log('')

console.log('Still pending — these need a live Supabase project:')
console.log("  · SELECT show_trgm('ค่าใช้จ่าย')            do Thai combining marks survive pg_trgm?")
console.log("  · to_tsvector('simple', text_seg) > 1 lexeme, unsegmented = 1")
console.log('  Run scripts/s0-db-checks.mjs once DIRECT_URL is set.\n')

summary({ name: 'thai-checks', passed: results.length - failed.length, failed: failed.length })
