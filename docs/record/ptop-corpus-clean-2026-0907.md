# P'Top Gemini DR log — cleaning and assessment, 2026-09-07

```
⚠ AI draft · cleaning ran locally · nothing ingested · not reviewed
```

Task P2b. Input (read-only, unmodified):
`/home/codespace/karant-drop/DR_from_gemini_text_file.txt` — 8,990,483 bytes,
60,884 lines (CRLF), one giant Gemini conversation exported print-to-PDF-to-text:
537 User prompt / Response pairs of Thai DR analysis across 625 rendered pages.

Cleaned output (LF-normalized):
`/tmp/claude-1000/-workspaces-karant/d797e007-2c5d-48e3-ad3b-b3c960a8ce7f/scratchpad/ptop-corpus/DR_from_gemini_CLEANED.txt`
Scripts beside it: `probe.mjs` (characterization), `clean.mjs` (cleaner, canaries
built in — refuses the full run on any canary failure), `analyze.mjs` (partition).
The scratchpad is session-scoped; copy the cleaned file and scripts somewhere
durable before the session ends if they are to survive.

## 1. The lesion, characterized before fixing

**Rule (one line): a Thai cluster — base consonant + ≥1 dependent mark — is
duplicated as `C C` with exactly one space between the copies, always within a
line; a spurious space frequently follows the pair before the word continues.**

Evidence (probe.mjs over the whole file):

- 287,909 duplicated pairs on 37,370 of 60,884 lines. Gap histogram between the
  two copies: `{1 space: 287909}` — never zero, never two.
- Cross-line pairs (line ends `C`, next begins `C`): **0**. The duplication is
  intra-line; line breaks fall *between* lesion sites, e.g. the title
  `วิ วิ\nเคราะ\nห์ ห์\nหุ้ หุ้\nน` = วิเคราะห์หุ้น.
- The unit is the **mark-bearing cluster**, not the character and not the word:
  `วิ วิเคราะห์` (line 8), `หน่ น่อย` (line 8), `ซึ่ ซึ่ง` (line 13),
  `ต่ำ ต่ำ มาก` (line 18). Markless consonants never duplicate — `X X` with
  markless X is a **real word boundary** (`…อำนาจ จะช่วย…` line 545,
  `…ราย ยังคงแนะนำ…` line 3755) and must not be collapsed.
- Trailing space after the pair, by the cluster's final mark: ำ-final pairs are
  followed by a space 12,474 : 1 (mechanical — sara-am splits the glyph run:
  `ทำ ทำ ไม` = ทำไม, `กำ กำ ไร` = กำไร); ้-final 27,361 : 20,214 and ั-final
  13,224 : 37,536 (mixed, but the spaced cohort is dominated by the most common
  words: `ให้ ห้ หน่ น่อย` = ให้หน่อย, `กั กั บ` = กับ, `แล้ ล้ ว` = แล้ว).
- Triples `C C C`: 339 lines, concentrated on descender consonants ป ผ ฝ ฟ with
  a below vowel — `ญี่ ญี่ปุ่ ปุ่ ปุ่ น` = ญี่ปุ่น (298 + variants). The one
  distinct family: `ไ|ด้ x3` (10 lines) — `ได้ ด้ ด้ วย` = ได้**ด้**วย, where the
  underlying text genuinely holds the cluster twice. No runs of 4+.
- Which copy is "the" duplicate is unanswerable and irrelevant: the copies are
  byte-identical; collapsing a run to one copy is the fix either way.

## 2. The fix

Per line: collapse `(C)( C)+` → one `C` — **two** copies when the run has ≥3
copies and is directly preceded by ไ/ใ (the ได้ด้วย case); a copy may not be a
prefix of a longer cluster (`ที ที ที่` is ที doubled then a *different* cluster
ที่ — enforced with a lookahead, found by a live counter-example, §7). After a
collapse, eat exactly one following space iff the next character is Thai (the
word continued). Then: drop the 1,251 page-footer lines (626 URL/page-number +
625 timestamp/title), join a Thai-ending line to a Thai-starting next line
(lesion line-wraps; ๆ and ฯ do not trigger a join), and `normalize('NFC')`
**exactly once** at the end. NFKC never runs; Thai numerals are untouched;
offsets counted via `Array.from`.

## 3. Canaries (the script refuses the full file until all pass)

True-positive direction — three passages hand-cleaned first, script must match
byte-for-byte (all PASS, diff empty):

| | input (verbatim from file) | hand-cleaned = script output |
|---|---|---|
| G1 | `วิ วิเคราะห์ ห์ DDOG ให้ ห้ หน่ น่อย ว่ ว่าทำ ทำ ไม PE สู สูงขนาดนี้ นี้` | `วิเคราะห์ DDOG ให้หน่อย ว่าทำไม PE สูงขนาดนี้` |
| G2 | `ซึ่ ซึ่งเป็ ป็ นหุ้ หุ้ นในกลุ่ ลุ่ม SaaS (Software as a Service) ระดั ดับหั หัวแถวที่ ที่มั มักจะมี มี Valuation` | `ซึ่งเป็นหุ้นในกลุ่ม SaaS (Software as a Service) ระดับหัวแถวที่มักจะมี Valuation` |
| G3 | `เกมจากญี่ ญี่ปุ่ ปุ่ ปุ่ นอย่ ย่าง Nintendo และเทคนิ นิคต่ ต่างๆ ได้ ด้ ด้ วยตั ตัวเองโดยไม่ ม่` | `เกมจากญี่ปุ่นอย่าง Nintendo และเทคนิคต่างๆ ได้ด้วยตัวเองโดยไม่` |

False-positive direction — legitimate repetition must survive untouched
(all PASS, output === input):

| | input | verdict |
|---|---|---|
| F1 | `ราคาดีขึ้นจริง ๆ ในเดือนนี้` | untouched (ๆ is not a cluster) |
| F2 | `สินค้าต่าง ๆ นานาจากหลายตลาด` | untouched |
| F3 | `วิ่งเร็ว เร็ว หน่อยนะ แถว แถวนี้อันตราย` | untouched (a repeated full word is never `C C` — the second copy starts with a pre-base vowel or is followed by differing text) |
| F4 | `การคานอำนาจ จะช่วยให้ตลาดสมดุล` | untouched (markless `จ จ` = real boundary) |

## 4. Stats (full run)

```
bytes   8,990,483 → 6,585,538   (-26.8%; includes CR removal and 1,251 footer lines)
lines   60,884    → 36,341      (footers removed, 23,292 lesion line-wraps joined)
Thai chars  2,157,977 → 1,518,656  (-29.6% — the removed duplicate clusters + footer titles)
collapses   285,696 pairs + 338 runs of 3   spurious spaces eaten: 58,996
source lines touched by dedupe: 36,745 / 60,884 = 60.4%
residual `C C` pairs in output: 0
Array.from-length consistency: PASS on all 5 sampled cleaned passages
  (Array.from length == spread length == NFC-restated length; no lone surrogates)
```

## 5. Partition (byte share of the cleaned file)

| part | bytes | share | lines |
|---|---|---|---|
| (a) P'Top's Thai prompts | 923,448 | 14.0% | 544 |
| (a) Thai analysis responses | 5,051,766 | 76.7% | 34,397 |
| (b) English pastes in prompts (Benzinga/MarketBeat news) | 567,867 | 8.6% | 120 |
| (b) English lines in responses (incl. the Google-Takeout how-to at the tail) | 30,052 | 0.5% | 205 |
| (c) structural markers kept (`User prompt:`/`Response:`/header) | 12,406 | 0.2% | — |
| (c) structural noise removed from original (page footers, CRLF CRs) | ~404,945 | — | 1,251 lines |

537 prompt/response pairs. The workflow is consistent: P'Top pastes an English
newswire item + a short Thai ask; the response is a long Thai investor-facing
analysis.

## 6. Ticker inventory

156 raw `SYMBOL##` matches; after dropping non-tickers (FY25–FY30, CY26, VN30,
bare `DR19`), the **top 15 by pairs mentioning them**:

MICRON19 (80) · NOW19 (73) · DELL19 (71) · DBS19 (65) · NVDA19 (58) ·
SUNNY19 (51) · ADVANT19 (49) · DDOG19 (47) · UOB19 (44) · SINOBIO19 (42) ·
TAIWAN19 (40) · MEITUAN19 (39) · MUFG19 (38) · VHM19 (36) · SIA19/CHHONGQ19/ABBV19 (33)

Long tail (≥10 pairs) includes SMFG19, SGX19, SEMB19, GOLDUS19, AAPL19,
JPMUS19, FPTVN19, JDHEAL19, VNM19, VCB19, PFIZER19, HANSOH19, HPG19, BABA19,
UNH19, HONDA19, THAIBEV19, MSN19, MWG19, ORCL19, TENCENT19, AIA19, XIAOMI19,
ISRG19, NINTENDO19, DISNEY19, CHMOBILE19 — ~75 tickers with ≥3 pairs. Full
counts are printed by `analyze.mjs`.

## 7. Tone samples (cleaned; for Anak's review of the register to preserve)

**Sample 1 — JPMUS19, position-management close:**

> 📈 แนวทางการบริหารหน้าตักสำหรับสัญญา JPMUS19
> สำหรับนักลงทุนที่มีสถานะอยู่แล้ว:
> "เน้นการถือครองสัญญานิ่งต่อเนื่องยาว ๆ (Strictly HOLD) เพื่อรันเทรนด์ All-Time High"
> ตัวเลขผลประกอบการวาณิชธนกิจที่ทำนิวไฮในรอบ 5 ปีพ่วงด้วยส่วนแบ่งการตลาดอันดับหนึ่งของโลก ยืนยันว่าหน้าตักนี้มีเนื้อเงินสดรองรับที่แข็งแกร่งและได้ประโยชน์สูงสุดจากวัฏจักรขาขึ้นรอบใหม่ของวอลล์สตรีท ไม่จำเป็นต้องรีบขายทำกำไรออกมาก่อนกำหนดครับ […]
> แนะนำให้ใช้กลยุทธ์ตั้งราคาอย่างใจเย็น วางตาข่ายดักเก็บสัญญาตามช่องแนวรับด้านล่างของสเปรด ผ่านรูปแบบคำสั่งระบุราคาล่วงหน้าเท่านั้น (Strictly Limit Order Only) เพื่อล็อกแต้มต่อของต้นทุนเฉลี่ยพอร์ตให้อยู่ในโซนที่ปลอดภัยที่สุดครับ!

**Sample 2 — ISRG19, event-driven opening:**

> 🚨 [🇺🇸 ISRG19 TECH RESET — BUY THE DIP OR HOLD?] ถอดรหัสราคาดิ่งทำ New Low -5.88% เมื่อคืนที่ผ่านมา ส่องเม็ดเงินหดตัวจากการเตือนของ HCA และแรงกดดัน P/E 49 เท่า ชี้ชะตาโอกาสเข้าสะสมหรือถอยหนีก่อนรายงานงบสำคัญคืนวันพฤหัสบดีนี้!
> สัญญากระดานไทย ISRG19 (Intuitive Surgical DR) เผชิญแรงเทขายอย่างหนักหน่วงเมื่อคืนนี้โดยปรับตัวลดลง -5.88% ลงไปทำจุดต่ำสุดใหม่ในรอบ 52 สัปดาห์ (New Low) ที่ระดับ $383.47 […] สรุปประเด็นขับเคลื่อนทางสถิติและแนวทางการบริหารหน้าตักได้ดังนี้ครับ

The register: energetic Thai retail-investor prose, English finance terms kept
inline, emoji section headers, explicit per-position guidance
(hold / accumulate / order-type discipline), closing particles (ครับ).

## 8. Known limitations (documented, not fixed)

1. **A real inter-word space directly after a duplicated word-final cluster is
   eaten.** `อี อีกที ที ที่ ที่ Update` (line 56010) — true text
   `อีกที ที่ Update` — comes out `อีกทีที่ Update`. Undecidable from the file;
   bounded by the small spaced cohort of the low-rate marks (~1,500–3,000
   sites); harmless to Karant retrieval, which segments with
   `Intl.Segmenter('th')`, not spaces.
2. **The Thai→Thai line join can merge a true paragraph boundary** when a
   paragraph ends in a Thai letter and the next begins with one (visible in
   Sample 1: `…ก่อนกำหนดครับสำหรับนักลงทุน…`). Most paragraph openers here start
   with emoji/quotes/Latin/digits, which never join.
3. An intentional standalone single-cluster word repetition (`สู้ สู้`) would
   collapse — indistinguishable from the lesion by form; none observed in
   sampling.
4. Pre-existing export damage is untouched: English words run together at PDF
   line wraps (`slidto`, `namesand`) — that was in the source before this lesion.

## NEXT — gated

**Nothing has been ingested.** Ingest of this corpus is **gated on Anak
reviewing this record** — the lesion rule, the eaten-space limitation (§8.1),
and the tone samples. If approved, the destination is a **REFERENCE corpus,
`citable = false`, never quotable** — this is AI output (Gemini's), not a
client document; the 0061 decision applies in spirit: Karant's answer surface
must never quote a model's prose as evidence. The cleaned file and scripts live
in session scratchpad and must be moved somewhere durable at approval time.

## Ingested (2026-09-07, Anak-approved)

Target verified by REF COMPARISON before any write: `DIRECT_URL` username ref
`exdhpltvkxgimdgvzagv` == karant-stage; the script refuses any other ref.
Org `yuanta` (`a1000000-0000-4000-8000-000000000003`), project "Intake"
(`c1000000-0000-4000-8000-000000000003`), acting user Anak (owner). Script:
`/home/codespace/karant-drop/ingest-reference.mjs` (durable copy, beside
`clean.mjs`/`probe.mjs`/`analyze.mjs` and the cleaned file). Run under doppler
ai-pilot/dev; pooler on 5432 reachable at run time.

- **Document**: `e24c5d18-20fe-4509-92ac-81ad4f2aa74c` — filename
  `ptop-gemini-dr-history-2026-0907.txt`, title "P'Top Gemini DR history
  (reference, 2026-09-07)", `doc_type = 'other'`,
  `tags = {reference, ai-generated, gemini}`, `origin = 'uploaded'` (P'Top's
  upload of Gemini output — `karant_generated` would be false), object stored
  in R2 at `a1000000-…03/096f272b…8a96` (sha256 of the cleaned file).
- **Chunks**: 3,526 written through `write_document_chunks()` (0014, the only
  door) in one call — `chunkText` on the whole NFC'd text (3,468,991
  codepoints; NFC is idempotent, cleaner had already applied it), offsets via
  `Array.from`, `text_seg` from `Intl.Segmenter('th')`, Thai numerals folded in
  `text_seg`/embedding input only, originals preserved in `text`.
- **citable = false on every chunk, verified by query-back**:
  `total=3526 · not_citable=3526 · citable=0 · vectored=3526 · en=973`.
  Provenance carried per chunk in `anchor`:
  `provenance: "ai_generated_reference", generator: "gemini", corpus:
  "ptop_dr_history_2026_0907"`; the 973 pure-English chunks (MarketBeat/
  Benzinga pastes + the Takeout tail) additionally carry
  `section: "english_newswire_paste"` and `lang = 'en'`. `quality_flag` stays
  `'clean'` — its CHECK vocabulary (0037) has no provenance value and widening
  a 0001–0038 constraint is exactly what CLAUDE.md says not to do; the anchor
  is the provenance channel. Structural page-footer noise was already removed
  by the cleaner; the `User prompt:`/`Response:` turn markers (0.2%) were kept
  as delimiters.
- **Embeddings**: 3,526/3,526 via the standard model and endpoint —
  `@cf/baai/bge-m3`, vector(1024), same request shape as
  `src/lib/embed/workers-ai.ts` (that module is server-only and unloadable from
  plain Node; the fetch was restated, `textForEmbedding` = fold∘nfc). One
  packed batch refused at 77,172 tokens vs the 60,000 padded-tensor ceiling —
  this corpus tokenizes denser than the 3.4 chars/token estimate — handled by
  halve-and-retry, not by touching the shared packer. Metered to
  `usage_ledger` via `record_usage`, idempotency `{doc}:embed.{firstOrdinal}`
  (the drain's scheme): ~1,001,282 tokens, **$0.00** (Workers AI free tier,
  ~1,077 Neurons of the 10,000/day budget). Document `status = 'embedded'`.
- **Live retrieval** (role impersonated to `authenticated` with Anak's claims,
  per the DIRECT_URL-runs-as-postgres lesson), query "วิเคราะห์ MICRON19"
  segmented+folded, hybrid with query embedding — top Thai hit, chunk 18419,
  `citable=false`, verbatim:
  > ไม่มีแผ่วและฉุดไม่อยู่แล้วจริงๆ ครับสำหรับ MICRON19 (Micron Technology DR)
  > หลังจากที่สร้างตำนานบวกโหดทำ All-Time High ทะลุ 19 บาทในกระดานไทย…
- **Citability proof, run not read**: the real `validateCitations()`
  (`src/lib/answer/cite.ts`) was fed a citation resolving to one of these
  chunks with an exact verbatim quote — result `valid: 0, dropped: 1, reason:
  not_citable`, detail "may inform an answer but may never be quoted". An
  unresolvable/uncitable citation is dropped, never rendered; `search_chunks`
  still returns the chunks (they inform), which is the intended split.

Re-runs are idempotent: same sha dedupes the document row and 0014 is
delete-then-insert. The original export and the cleaned file are untouched.
