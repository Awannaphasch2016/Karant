# Karant Phase 1 — Sprint Plan

`PHASE-1.md` is the reference specification: what to build and why every decision
went the way it did. **This file is the execution order.** It says which slice to
build next, and what must be true before that slice counts as done.

Nothing here restates `PHASE-1.md`. Every sprint points into it by section.

---

## Checkpoint — 2026-08-04

**112 of 121 acceptance boxes.** Every number below came from a command, not
from a reading.

```
npm run verify        exit 0, zero FAIL lines
                      thai 7 · zip 2 · ingest 91 · guards 19/0/4
                      typecheck clean · build 2.8s, 11/11 pages · bundle 20/0/3
npm run db-checks     9/9          npm run plan-checks    50 · 0
npm run env-check     28 · 0 · 6   npm run answer-checks  38 · 0
npm run mcp-checks    10 · 0       npm run gate-checks    31 · 0
  (12 · 0 with --write)            npm run cite-checks    18 · 0
                                   npm run export-checks  15 · 0
corpus                56 documents · 3,123 chunks · 0 unembedded · 4 projects
```

**Corrected 2026-08-04, and the correction is the point.** Three of the numbers
above were copied forward rather than re-run: `guards` read **17/0/4** (it is
19), `bundle` read **18/0/3** (it is 20) and `answer-checks` read **37** (it is
38). S7 added two guards and a check on the same day this checkpoint was
written, and the block was not regenerated. Every figure here was re-run before
this edit.

They were all wrong in the safe direction — the suites hold *more* checks than
the checkpoint claimed — which is exactly why nothing caught them. **A count
that drifts downward is a suite quietly losing checks and looks identical on the
page.** Regenerate this block from a run; do not hand-edit it.

The same session found a fourth, and it is not safe in either direction:
`rls-test` is described throughout this repository as **16 invariants**, and the
file defines **23**. See `README.md` §"Running the isolation suite" and S1 below.

**Nine boxes remain, and not one is blocked on code that can be written and
verified today:**

| Blocked on | Boxes |
|---|---|
| An Azure Document Intelligence subscription | 5 — S0 ×1, S4 ×2, S5 ×1, plus wiring |
| Documents nobody uploaded | 1 — S5 cross-project DMCR |
| A production project that does not exist by choice | 1 — S1 `karant-prod` |
| Hand transcription | 1 — S0 golden set |
| About two minutes of clicking | 1 — S6 Inspector, 5 of 7 buttons |

**What the product still cannot do.** 81 of 551 measured pages have no text
layer. A vision model reads them and returns no coordinates, so those chunks are
stored `citable = false` — they inform an answer and may never be quoted. That is
the honest shape of the remaining 7%: not polish, one capability.

And it is not only a credentials problem. `src/lib/ai/azure-docintel.ts` is a
complete 248-line client — `submitAnalysis`, `pollAnalysis`, cost helpers,
`prebuilt-layout`, which returns the polygons the bbox box asks for — and **no
file in `src/` imports it.** When the budget arrives it needs credentials *and*
an integration, built against a live endpoint rather than blind.

---

## Honest sizing before you commit to a date

Seven sprints, **~12 weeks solo**. An earlier review priced the same scope at
16–20 weeks and the full original spec at 45–60 weeks; 12 is achievable only
because extraction is **bought** (Azure DI), rendering moved **client-side**
(pdf.js), and the checkpoint engine, Mode 2 intake, cross-client retrieval and
Stripe are all **cut** (`PHASE-1.md` §3).

Durations below are working estimates, not commitments. If a sprint overruns,
the correct response is to cut its stretch items — never to skip its acceptance
criteria.

| Sprint | Name | Est. | Ships |
|---|---|---|---|
| **S0** | The gate | 3 days | A go/no-go decision, not code |
| **S1** | Foundations | 1.5 wk | Signed-in user in an org, isolation proven |
| **S2** | Bytes land safely | 1.5 wk | 165 MB of real files in R2, rows in Postgres |
| **S3** | Free extraction | 2 wk | **The corpus becomes queryable, at ~$0** |
| **S4** | Paid extraction | 2 wk | Scanned pages and images join the index |
| **S5** | The answer contract | 2.5 wk | **The product** — cited answers, and refusals |
| **S6** | Surfaces and trust | 2 wk | MCP, spend, exports, pre-upload gates |

**Demoable after S3. Sellable after S5.** S6 is what makes it safe to put a real
client's corpus in.

---

## S0 — The gate
**3 days. Output is a decision, not code.**

Karant's value on this corpus rests on reading Thai out of scanned government
documents. Three days here is the cheapest way to find out if that works.

Spec: `PHASE-1.md` §1

### Do
1. Measure the text-layer split with `pypdf` over every PDF page. **Half a day,
   and worth more than the bake-off** — it decides whether OCR costs $0.78 or
   $5.51 per project. **✅ MEASURED 2026-07-30, both figures are now real:**
   81 of 551 pages are scan-only (14.7%), 78 after dedupe.
   See `artifacts/s0-text-layer.json`.
2. Hand-transcribe a 20-page Thai golden set from the hardest files, plus 20 Thai
   UI screenshots.
3. Score Azure DI `prebuilt-layout` (**S0 tier, never F0**) against Typhoon OCR
   1.5 for character error rate, including the seal-occluded regions.
4. Score `claude-haiku-4-5` against `gemini-2.5-flash-lite` on the screenshots.
5. Build and score the per-font-subset ToUnicode repair table. 15 of 28 PDF stems
   have a clean Office twin — free supervision.
6. Two five-minute checks: `show_trgm('ค่าใช้จ่าย')` and `Intl.Segmenter('th')`
   in Node on Windows.

### Done when
- [x] The text-layer count is measured and written down. **81 of 551 (14.7%)**,
      pypdf 6.14.2, `scripts/s0-text-layer.py` → `artifacts/s0-text-layer.json`.
      Corroborated by 76 pages carrying no font object at all. After dedupe:
      **78 pages, $0.78**. The prior estimate of 68 / $0.68 was wrong.
- [x] **The corpus inventory and dedupe are measured.** Not originally a box; it
      changed a headline number, so it is one now. `scripts/s0-inventory.py` →
      `artifacts/s0-inventory.json`: **61 files, 56 unique by SHA-256, 5
      byte-identical groups**, 334 MB. `.pdf 29 · .docx 22 · .xlsx 9 · .zip 1`,
      zero standalone images, zero `.md`. The redundancy count of 5 matches the
      figure in `0001_init.sql`'s dedupe comment; the denominators differ because
      that count was taken over a narrower slice.
- [x] **`Intl.Segmenter('th')` verified in Node on Windows.**
      `scripts/s0-thai-checks.mjs`, **6/6 pass**, zero dependencies, and it now
      runs in CI on every push. ICU Thai locale resolves; a real TOR sentence
      segments to 18 words; an unsegmented DMCR clause of 89 characters with 0
      spaces becomes 22 tokens; NFC is length-stable while NFKC shifts offsets by
      1–2; Thai numerals fold; `Array.from` offsets are safe where
      `String.length` is not (`ค่าใช้จ่าย` = 10 codepoints, 7 graphemes).
- [ ] Azure CER is recorded **separately for seal-occluded regions** — an average
      over clean pages hides the only case that matters.
      **Blocked, and only on credentials.** Needs `AZURE_DOCINTEL_*`.

      *This previously added "and the `ocr` component is deliberately held at
      readiness: not_ready". That is no longer true and was the more misleading
      half: step 7 is `ready` and has read 71 pages through OpenRouter since.
      What is held is the azure-prebuilt-layout MODEL, for want of an endpoint —
      nothing about seal-occluded CER is waiting on a decision anyone still has
      to make.*

      **THE OCCLUSION RISK WAS QUANTIFIED WHILE WAITING.** `npm run cer --
      --occlude` composites two synthetic ink seals over pages whose ground truth
      IS known — `multiply` blend, so the strokes darken the text beneath rather
      than replacing it, which is what a stamp does and is harder to read through
      than a solid patch.

      | Claude Haiku 4.5, same 4 pages | CER | overlap |
      |---|---:|---:|
      | baseline | 24.3% | 87.8% |
      | degraded (scan-like) | 26.2% | 88.8% |
      | occluded (two seals) | 28.0% | 86.4% |

      🔴 **NO CLIFF — AND THE SLOPE IS NOT ABOVE NOISE.** Haiku's clean-page CER
      across four separate runs under UNCHANGED conditions has been 28.5, 24.3,
      26.2 and 28.0. That is a ~4-point spread from run-to-run variance alone,
      the same size as the occlusion effect. So the honest statement is not
      "occlusion costs 3.7 points" — it is **no degradation was detectable above
      noise at n=4**.

      That variance figure bounds every CER number recorded in this sprint and
      should be quoted with them. It is the same thing the vision comparison
      found from the other direction: Haiku agrees with its own prior run at
      0.711.

      ⚠ **This does not close this box and cannot.** The box asks for AZURE's
      CER, and Azure is the only route that returns coordinates — which is the
      property the question is really about. Measuring the vision route's
      occlusion loss says what is being given up meanwhile; it does not answer
      whether the one vendor that can make a scanned clause quotable is good
      enough on the pages where it matters. Note the exit criterion's own escape
      hatch: it says *"Typhoon paired with a coordinate source"*, not "Azure or
      nothing". Any replacement must supply coordinates. No vision model does —
      checked: **0 of 180 image-capable models on OpenRouter.**
- [x] The ToUnicode repair verdict is recorded as go/no-go with a CER number. If
      no-go, the OCR budget rises to ~$3.46/project and that is written into the
      plan, not discovered in S4.
      **VERDICT: GO. The OCR budget does NOT rise.** `npm run cer` ·
      `eval/cer-measurement.json`.

      Measured against **real ground truth**: the PDF's own embedded text layer,
      extracted deterministically by `pdf.js` with no model involved. Render the
      page, transcribe the image, compare. No human transcription needed, and the
      416 text-layer pages in this corpus were sitting there the whole time.

      | page class | model | CER | character overlap |
      |---|---|---:|---:|
      | glyph_corrupt | claude-haiku-4.5 | 24.6% | **92.7%** |
      | glyph_corrupt | qwen3-vl-32b | 18.8% | **91.1%** |
      | clean | claude-haiku-4.5 | 28.5% | 88.0% |
      | clean | qwen3-vl-32b | 42.7% | 66.1% |

      **Why this is a GO.** If a ToUnicode CMap were broken across a page, the
      rendered glyphs would still be correct while the extracted text was
      garbage — so an independent visual transcription would disagree violently
      with the text layer. It does not. On 4 of the 6 `glyph_corrupt` chunks in
      the entire corpus, two different models agree with the extracted text at
      **91–93% of characters**. There is no wholesale corruption to repair.

      That is consistent with CLAUDE.md's own rule that **glyph corruption is per
      text RUN, not per file**: the residual 7–9% is the size a corrupt run
      should be. The existing handling already covers it — the run is flagged and
      stored `citable = false`, so it can inform an answer and can never be
      quoted. Six chunks corpus-wide does not justify a repair pipeline, and the
      OCR budget stays at $0.78/project rather than rising to $3.46.

      ⚠ **CORRECTION, 2026-08-03. "Six chunks corpus-wide" was wrong, and the
      detector is why.** `runLooksCorrupt` caught marks with no base
      (`marks > consonants`), PUA and U+FFFD. It could not see the OPPOSITE
      failure: a mark REPLACED by a digit, symbol or lone Latin letter —
      `หน้า` stored as `หน*า`, `ค่าใช้จ่าย` as `ค7าใช:จ7าย`,
      `คอมพิวเตอร์แม่ข่าย` as `คอมพิวเตอรNแมiขiาย`. That text has FEWER marks
      than well-formed Thai, so the ratio rule never fires.

      Re-measured with the substitution rule: **368 further chunks (18.2% of
      2,027) across 13 documents, 7,303 substitutions — every one of them stored
      `quality_flag = 'clean'` and `citable = true`.** So the real figure was
      374, not 6, and 368 of them were quotable.

      Found by clicking a citation on `/sources` and reading the page — not by
      any suite. Every static check was green throughout.

      **Two things this correction does NOT settle:**

      - **the GO verdict above is no longer supported by its own evidence.** It
        rested on there being nothing to repair. There is: 13 documents. The
        decision taken for now is to FLAG rather than repair
        (`npm run reflag-glyph --apply`, 368 chunks re-flagged, verified 0
        remaining both citable and corrupt), which costs nothing and quotes
        nothing wrong. Re-OCR to RECOVER the text is a live option at roughly a
        few dollars, deliberately not taken yet
      - **the CER table above is contaminated.** Its "clean" class was selected
        by the blind detector, so it contained corrupt pages. An OCR model
        transcribing what is genuinely on the page would disagree with corrupt
        extracted text and be scored as ERROR — which is the likeliest reason
        `clean` CER (28.5%) came out WORSE than `glyph_corrupt` CER (24.6%), an
        inversion that never made sense. **Those numbers need re-running before
        they are quoted again.**

      ⚠ **Read CER here as an UPPER BOUND, not an error rate.** The text layer is
      stored in the PDF's internal order, which is not always reading order, and
      carries headers and footers a transcriber places differently. That inflates
      edit distance without either side being wrong — which is exactly what the
      gap between 28% CER and 88% character overlap on clean pages is. The
      order-insensitive number is the one to trust for "did it read the page".

      ⚠ **And it understates difficulty.** These are digitally-born pages. They
      are cleaner than a stamped, signed, photocopied scan, and the scans are the
      population that actually reaches the paid route. A model scoring well here
      is not thereby proven on the 71 scan-only pages.
- [x] **`show_trgm` recorded. VERDICT: `decisions_question_trgm` stands as a
      FUZZY index. No PGroonga migration — but the limit is now on the record.**

      Measured 2026-07-31 against the live schema. There are **two** properties
      here and they have different answers:

      | | Test | Result | |
      |---|---|---|---|
      | **A. presence** | `similarity('ค่าใช้จ่าย', 'คาใชจาย')` | **0.2** | ✅ a mark changes the trigrams |
      | **B. identity** | `similarity('ค่า', 'ค้า')` | **1.0** | ❌ two tone marks **collide** |
      | control | `similarity('ค่า', 'คา')` | 0.167 | |

      pg_trgm packs a trigram into three bytes, so any multibyte trigram is
      **hashed** — `0x92fe68` — and mai ek (U+0E48) and mai tho (U+0E49) land in
      the same bucket. It is a hash collision, not stripping. It matters because
      Thai tone marks are lexical: **ค่า is "cost", ค้า is "trade"**, and pg_trgm
      scores them identical.

      **What that permits and forbids.** `decisions_question_trgm` is a fuzzy
      index over `decisions.question` — a candidate generator. Over-inclusion is
      survivable there. Nothing may use trigram similarity for *exact* Thai
      discrimination. The primary retrieval leg, `search_chunks()` over
      `text_seg`, does not use trigrams and is unaffected.

      **Two checks in this repo got this wrong, in opposite directions**, and
      both are fixed:
      - `s0-db-checks.mjs` originally compared only marks-present vs
        marks-absent, measured 0.2, and declared *"marks survive, no migration
        needed"* — true but incomplete, and it missed the collision entirely.
      - `rls-test.mjs` t7 scanned `show_trgm`'s output for literal U+0E48,
        never found it because of the hashing, and declared *"MARKS STRIPPED —
        pg_trgm is actively misleading, do not use it as a retrieval leg"* on
        every database, forever.

      Both now measure the behaviour, report **both** properties, and agree.
- [x] **The rest of `db-checks` — 6/6 against the live schema.** Extensions
      present (`vector`, `pg_trgm`); segmented Thai 17 lexemes vs unsegmented 1;
      `ts_rank` 0.268 vs 1e-20; **24 tables, all `relrowsecurity = true`, 22 also
      FORCE** (invariant 1, at runtime, not just in the DDL); all 9 functions the
      app calls exist.
- [ ] The golden set and its scoring script are **committed** — they become the
      **SCORING SCRIPT AND SCAFFOLD ARE DONE; THE TRANSCRIPTION IS NOT, AND NO
      TOOL DOES IT.** `npm run eval` · `npm run golden:draft`.

      `eval/golden-candidates.json` holds **120 machine-drafted candidates** —
      16 `typed` (answer computed from a typed table, checkable against SQL,
      question is one a software house actually asks) and 104 `clause` (real
      verbatim quote, drafted question that **must** be rewritten because it
      inherits the passage's vocabulary).

      **The safeguard is structural, not a convention.** Every draft carries
      `reviewed: false`; the harness DROPS anything not `reviewed: true` and
      prints the count every run. Canary-tested both ways: promoting one entry
      scored it, restoring it returned the set to EMPTY. A draft cannot become a
      measurement by being left alone.

      `eval/golden.json` ships one fully-worked exemplar, `reviewed: false`, so
      the shape is self-documenting and counts for nothing.

      ⚠ **The promotion canary produced a real finding.** Scoring one typed
      candidate gave recall@8 100%, MRR 16.7%, **citation validity 0%** — the
      right file came back at rank 6, but no chunk in the top 8 contained the
      supporting quote. That is the citation leg doing its job: an answer built
      on that retrieval would cite a chunk that does not support it. Candidate
      quotes are verbatim and present in the index; whether retrieval surfaces
      them for a given question is exactly what the golden set exists to
      measure, and on this sample it does not.
      permanent regression harness, and that harness is the real deliverable.
      Hand transcription; no tool substitutes for it.

      **`npm run golden:lint` — triage, added 2026-08-02.** It sets nothing to
      `reviewed: true` and never will; promotion stays a human act, which is the
      entire point of the flag. What it does is stop a person spending an
      afternoon on entries that could not have worked, and it says so on every
      run.

      | verdict | n |
      |---|---|
      | ready for review | **3** |
      | need work | **117** |
      | unusable | **0** |

      **Every one of the 120 quotes resolves against the live index.** That is
      the finding, and it took three wrong diagnoses to reach:

      - matching quotes with a literal SQL `LIKE` reported **76 unusable**. The
        spreadsheet chunks store cells newline-separated and the candidate quotes
        collapsed those to spaces — text that was in the index the whole time
      - 60 of those were then blamed on a **truncated filename**. There is no
        truncation; the candidate names are correct at 58 characters. The
        truncation was in the diagnostic's own console output, at `.slice(0, 52)`
      - comparing typed answers against `JSON.stringify(rows)` failed for a third
        reason: stringifying turns a newline into the two characters `\` and `n`

      Matching is now done in JavaScript with the **same `flatten` as
      `scripts/s3-eval.mjs`** — `nfc` then whitespace collapse — because a lint
      that disagrees with the harness about what resolves is worse than no lint.
      Not in SQL: `regexp_replace(k.text, '\s+', ' ', 'g')` is the obvious form
      and this repo has been bitten by the eaten backslash three times, leaving
      `'s+'`, which deletes every letter s and answers confidently.

      ⚠ **The recorded citation-validity 0% finding STANDS.** It was worth
      checking whether that was this same artifact; it is not. `s3-eval.mjs`
      already flattens both sides correctly, so the quote genuinely was not in
      the top 8.

      What the 117 actually need, which is now stated per candidate rather than
      guessed:

      - **104 `clause` candidates are not draft questions.** Every one has an
        empty answer, no `question_en`, and a "question" that is the first ~80
        characters of the passage. The only salvageable content is the
        `(filename, quote, anchor)` triple, so the honest framing is a PASSAGE
        POOL that a human writes questions against — not 104 drafts to edit
      - **13 `typed` candidates point `verifiable_by` at an aggregate.**
        `test_case_summary()`, `defect_summary()`, `risk_summary()` and
        `register_versus_reality()` each return one row of counts, while the
        candidate's answer is a row-level defect, risk or blocker description.
        Neither answer nor quote can appear in a row of totals. Detected by
        SHAPE — one row, every value a count — so a new summary function is
        caught without being listed
      - the remaining **3 typed candidates verify end to end** against
        `failed_test_cases()` and are the ones worth a reviewer's attention first

      The lint also had to authenticate: `verifiable_by` calls SECURITY DEFINER
      functions that refuse a null `auth.uid()`, and the first run reported that
      as a defect in all 16 typed candidates rather than in itself. It now sets
      `role authenticated` with real JWT claims and rolls back.

      **THE HARNESS NOW MEASURES VOCABULARY LEAK, and the first thing it caught
      was the number this repo has been quoting.**

      `s3-eval.mjs` reports, beside every score, what share of a question's
      character trigrams appear in its own supporting passage. A question written
      by reading the answer shares the answer's wording, so retrieval matches on
      terms a user would never type and recall comes out flattering.

      Measured on the machine-drafted set that produces the familiar 84% recall@8:

      | | |
      |---|---|
      | cases scored | 94 |
      | recall@8 | 84.0% |
      | **vocabulary leak** | **100.0%** |

      Every question in it is a verbatim slice of the passage it retrieves. The
      script has always SAID so — *"a set generated by the system under test
      cannot measure that system"* — and this is the first time it is a number
      rather than a sentence. **84% is index self-consistency. It is not
      retrieval quality and must never be quoted as though it were.**

      Canary-tested both ways, because a metric that has never fired is not a
      check. Promoting one clause candidate scored it at **100% leak, flagged**;
      promoting `failed-tc_calendar_8` — a real question, "why did TC_Calendar_8
      fail testing?" — scored BELOW the threshold and was not flagged. So it
      discriminates between a copied question and a written one, which is the
      only thing it is for. Both were restored; `golden.json` is empty again and
      `npm run eval` reports 0 triples.

      Reported, never subtracted. Adjusting a score to compensate for leak would
      hide the problem inside the number meant to expose it — the set needs
      fixing, not the arithmetic.

      Character trigrams rather than words, and the denominator is the QUESTION
      rather than the union: Postgres has no Thai tokeniser, so a space-splitting
      metric scores every Thai question as one token, and a Jaccard would dilute
      a short question fully contained in a long passage to near zero when the
      right answer is 100%.

      **THE WRITING LOOP IS NOW BUILT: `golden:worksheet` → fill it in →
      `golden:import`.**

      Reviewing 120 entries of raw JSON, each carrying a passage prefix
      masquerading as a question, is a job that invites rubber-stamping — and a
      rubber-stamped golden set is worse than an empty one, because `npm run
      eval` would then report a number nobody trusts as if it were the
      measurement. So the worksheet is one block per passage: the quote, its
      surrounding text in a collapsible, and three blank lines. Typed candidates
      come first — they already carry a real question and an answer a SQL query
      verifies, so they need approval rather than authorship.

      `golden:import` is **the only thing in this repo that sets `reviewed:
      true`**, and it does so on the strength of a human having typed a question.
      Its guards are the point:

      - an empty question is skipped
      - **a question identical to the machine draft is skipped** — leaving the
        drafted line in place is the absence of review, and it is exactly what an
        unattended import would otherwise promote wholesale
      - a question with no answer is skipped; without one the citation leg cannot
        score, and that is the leg that matters most
      - high vocabulary leak is reported loudly and imported anyway — the author
        may have a reason, and `npm run eval` will keep surfacing it
      - `--apply` is required; the default writes nothing

      Canary-tested: a written question (*"if a subcontractor we depend on goes
      offline mid-project, what did we tell the client we would do?"*) imported
      cleanly and triggered no leak warning, while the machine draft pasted back
      verbatim was refused — *"question is unchanged from the machine draft, that
      is not review"*. Worksheet regenerated afterwards; `golden.json` is
      untouched and `npm run eval` still reports 0 triples.

      **What remains is the writing, and only the writing.** 40 passages are in
      the worksheet (`--limit` raises it; 80 are omitted and it says so rather
      than truncating silently).

      **`npm run golden:repoint` — the 13 aggregates repaired.** Dry by default,
      `--apply` to write. **Ready for review went 3 → 12.**

      | | |
      |---|---|
      | re-pointed to a row-level query | 12 |
      | quote cleared (answer is a computed total) | 1 |
      | `reviewed` flags changed | **0** |

      Rows are located by the QUOTE, never by the candidate's id, because
      **`ref` is not a key.** Measured: `DEF-001` appears twice — the same
      register is filed as both a test report and a UAT report — and `risks.ref`
      is a PER-DOCUMENT ORDINAL, so ref `3` carries two different descriptions in
      two documents while ref `4` in one holds the same text as ref `3` in the
      other. Where a quote resolves to more than one ref the query becomes
      `ref in (...)` and the entry gains a note saying which document a reviewer
      must choose between. Picking the first match would have buried that.

      `how-many-tests-failed` was the opposite case and is left as an aggregate:
      its answer is COMPUTED, so it has no verbatim source and its passage quote
      was removed. A computed answer is now verified by requiring the NUMBERS it
      cites to appear in the aggregate row.

      ⚠ **Two lint rules were wrong and are fixed.** Both would have sent a
      reviewer to damage correct data:
      - it demanded the `answer` appear verbatim in the rows. Answers are written
        as a person would give them — `golden.json`'s own template says so — and
        `defect-def-001` answers `...ปฏิทินได้ (TC_Calendar_8)` where the row holds
        only the summary. That flagged 12 entries whose quotes had just verified
        against the exact row they came from. **The quote is the verifiable link;
        the answer is not**
      - it treated a missing quote as fatal for every family, which condemned the
        one candidate whose quote had correctly just been removed

      Remaining, and unchanged in nature: 104 `clause` candidates still need a
      human to write real questions, and 108 lack `question_en`. The box stays
      unticked — PHASE-1 asks for 100–150 hand-transcribed triples and there are
      still **0**. `npm run eval` continues to report that on every run.
- [x] The vision comparison is recorded. Phase 1 ships all-Claude unless this
      says otherwise.
      **RECORDED, AND IT SAYS OTHERWISE.** `npm run vision:compare` +
      `npm run cer`; `eval/vision-comparison.json`, `eval/cer-measurement.json`.

      **WINNER: Claude Haiku 4.5. Phase 1 keeps shipping Claude.**

      *An earlier version of this box named `qwen3-vl-235b` the winner, on
      undegraded pages, and that was premature — the degraded run had not been
      done. The correction is below, and it is the whole reason the run was
      worth doing.*

      Qwen3-VL-235B is genuinely more accurate on pages that are already clean,
      and cheaper by 5x. It is not the winner because the pages this route reads
      are not clean.

      Accuracy against **real ground truth**: the page's own embedded text layer,
      extracted deterministically by `pdf.js`. Four clean pages and four
      glyph-corrupt pages, every model on the identical rendered image.

      | model | clean CER | clean overlap | glyph CER | glyph overlap | cost |
      |---|---:|---:|---:|---:|---:|
      | claude-haiku-4.5 | 24.3% | 87.8% | 27.3% | 89.3% | $0.0309 |
      | qwen3-vl-32b | 41.2% | 67.2% | 19.0% | 91.1% | $0.0022 |
      | **qwen3-vl-235b** | **22.0%** | 86.8% | **17.3%** | **92.4%** | $0.0066 |

      **The averages are not what decided it — the outliers were.** THREE models
      were marked `ready` today on a good sample and walked back on a later one.
      That is a caution about the method as much as about the models: one sample
      is not a measurement, and an average hid the failure every time.
      - **8B looped**: a repeat over the same six pages produced 28,513
        characters at 72% Thai with **1,433 `[illegible]` markers**, against
        11,557 characters and 5 markers on the first pass
      - **32B returned a different document on 2 of 7 clean pages** — 83.5% CER /
        23.1% overlap, then 87.0% / 15.8% — while beating Haiku on the rest

      A silent failure that produces fluent text is worse than an expensive one:
      nothing downstream can tell it from a good page, and it goes into the index
      looking like evidence. **235B produced no outlier in 14 measured pages**
      across two independent runs, plus 6 real scan pages in the cost comparison.
      That, not its average, is why it wins.

      **THEN THE SAME PAGES WERE DEGRADED TO SCAN CONDITIONS, AND IT REVERSED.**
      `npm run cer -- --degrade` — greyscale, 0.4deg skew, 45% resolution, blur,
      JPEG q38. Ground truth is untouched, because the text layer is not part of
      the image.

      | model | clean CER | clean overlap | glyph CER | glyph overlap |
      |---|---:|---:|---:|---:|
      | **claude-haiku-4.5** | 26.2% | **88.8%** | 32.6% | 87.5% |
      | qwen3-vl-235b | 43.4% | **62.9%** | **16.9%** | **92.7%** |

      **235B collapsed on a degraded page**: 49.2% CER / 53.6% overlap, against
      22.5% / 81.4% on that identical page undegraded — while Haiku held at
      15.0% / 90.6% on the same degraded image. Held again, under the same rule
      its 8B and 32B siblings were held under.

      What makes that decisive rather than unlucky is the population. **Degraded
      pages ARE the paid OCR route.** A model that loses half a page there fails
      on exactly the input it would be selected to read, and fails silently —
      fluent text, and nothing downstream able to tell.

      Haiku is not the winner for being the most accurate. On undegraded pages it
      is not. It wins for **degrading gracefully**, which is the property this
      route needs and the one an average over clean pages never shows.

      Worth keeping: 235B beat Haiku on glyph-corrupt pages in BOTH runs
      (16.9–17.3% CER against 27.3–32.6%). If step 7 is ever pointed at
      text-layer pages rather than scans, that hold should be revisited on that
      evidence rather than carried over.

      ⚠ **The degradation is a floor, not a forecast.** A real scan also carries
      stamps, signatures, bleed-through from the reverse side and a photocopier's
      streaks, none of it simulated. Surviving this proves less than failing it
      disproves — which is exactly how it was used: to disqualify, not to
      certify.

      ⚠ **Two limits on every number above.** CER is an UPPER BOUND — the text
      layer sits in the PDF's internal order, not always reading order, which is
      why clean pages show ~24% CER against ~88% character overlap; the
      order-insensitive column is the one to trust for "did it read the page".
      And these are digitally-born pages, cleaner than the stamped, photocopied
      scans that reach OCR, so every score here flatters every model equally.

      ⚠ **Earlier framing corrected.** The first pass of this comparison reported
      ~0.70 agreement between Qwen and Haiku and implied a quality gap. Haiku
      agrees with its OWN prior run at **0.711** over the same pages, so that
      column measured run-to-run transcription variance and nothing else. It was
      only once the incumbent was bought on the same pages, and once a real
      ground truth existed, that any of this became decidable.

      Six dense Thai pages of `ขอบเขตงาน (TOR) - Dev.pdf`, every model bought in
      the same run so the cost column is comparable. Cost is the vendor's own
      `usage.cost`, not our price constant.

      | model | chars | thai% | illegible | vs baseline | cost |
      |---|---:|---:|---:|---:|---:|
      | claude-haiku-4.5 *(prior run, from storage)* | 12,503 | 89.2 | 2 | 1.000 | $0.000000 |
      | **claude-haiku-4.5 (bought now)** | 11,448 | 89.2 | 4 | **0.711** | **$0.057198** |
      | qwen3-vl-32b | 12,043 | 86.9 | 3 | 0.688 | **$0.003697** |
      | qwen3-vl-8b | 28,513 | 72.0 | **1,433** | 0.725 | $0.003682 |
      | qwen3-vl-235b | 11,512 | 89.0 | 2 | 0.728 | $0.013123 |

      🔴 **THE AGREEMENT COLUMN MEASURES NOTHING ABOUT QUALITY, AND THAT IS THE
      FINDING.** Haiku agrees with its OWN earlier run over the same pages at
      **0.711** — indistinguishable from the 0.688–0.728 the Qwen models score
      against it. The ~30% character disagreement is run-to-run variance in
      transcribing a scan, not a gap between models. Any conclusion drawn from
      that column, in either direction, would have been an artefact.

      This is why the box stays unticked. Without a hand-transcribed page there
      is **no ground truth**, so nothing here can say which transcription is
      closer to what the document says — the one question the comparison exists
      to answer. It measures cost, volume, and whether a model transcribes at all
      rather than summarising. All three are useful and none is accuracy.

      **What it does establish:**
      - **Qwen3-VL-32B is 15.5x cheaper than Haiku 4.5 on identical pages**
        ($0.0037 vs $0.0572) at comparable volume and Thai ratio. Measured, not
        modelled — the list-price ratio understated it, because transcription is
        output-heavy
      - **Qwen3-VL-235B matches Haiku's Thai ratio exactly (89.0 vs 89.2) and
        halves its illegible count**, at 4.4x less cost
      - ⚠ **Qwen3-VL-8B is unstable and was walked back.** It was marked `ready`
        on one good 6-page run; the next run over the SAME pages produced 28,513
        characters at 72% Thai with 1,433 `[illegible]` markers — a model looping
        rather than transcribing. One sample is not a measurement. It is
        `not_ready` again with that reason recorded, and the failure mode is the
        dangerous kind: a large, fluent-looking transcription that is mostly
        noise
      - **GLM-4.6V and Nemotron-Nano-VL return HTTP 200 with an empty content
        array** on `/v1/messages`, and GLM bills $0.000064 for it. Held with that
        measured reason rather than listed as though they worked

      **What would close this box:** one hand-transcribed Thai page. With ground
      truth, character error rate becomes computable and the 15.5x cost case can
      be accepted or rejected on evidence. That page is the same work S0's golden
      set is waiting on, so the two boxes close together or not at all.

      Phase 1 therefore continues to ship Claude. Not because the comparison
      favoured it — it did not measure quality — but because nothing here
      justifies moving off a model that has already transcribed 92 pages of this
      corpus.

### 🛑 Exit criterion
**If Azure's CER on seal-occluded pages is unusable and Typhoon cannot be paired
with a coordinate source — stop and report. The product does not work.** Do not
start S1 to feel productive.

> **S0 is NOT closed.** Two of six boxes are measured and two more are blocked on
> credentials. The exit criterion above is untested — nothing here has run Azure
> DI. S1 was started anyway because S1 touches no OCR path and is expensive to
> retrofit; that is a deliberate decision, not a claim that the gate passed.

---

## S1 — Foundations
**1.5 weeks. Everything that is expensive to retrofit.**

Spec: `PHASE-1.md` §4.1, §9, §12A, §12F

### Do
1. ~~Three Supabase Cloud projects: `karant-dev`, `karant-test`, `karant-prod`.~~
   **TWO: `karant-stage` and `karant-prod`**, region `ap-southeast-1`. Decided
   2026-08-01. The dedicated `karant-test` was cut on the judgement that the
   isolation suite only ever deletes its own fixed-uuid fixtures, and that its
   trigger disable sits inside a transaction that rolls back on a crash — both
   verified in `rls-test.mjs` before agreeing. The cost accepted is that the
   destructive suite runs against the same project development uses, which is
   why interlock 3 became an un-overridable production refusal rather than a
   name check. **No Docker, no local stack.**
2. `supabase db push` applies `0001` → `0038`. Seed `karant-stage` only.
3. Next.js on Vercel Pro with Fluid Compute, deployed day one.
4. Auth wiring: `@supabase/ssr`, middleware, `getUser()` never `getSession()`.
5. **Decide and implement the agent-token route** — user token plus a
   `karant.claims` GUC, or legacy HS256. Write down which and why.
6. Pages: `/login`, `/signup`, `/onboarding`, `/projects`. **Interface strings in
   English** — see `PHASE-1.md` §6.0 for the interface/corpus split, which is a
   decision with a CI guard, not a default.
7. Stand up CI. There is no `.github/` today, yet six criteria say "a CI grep
   enforces it".
8. `usage_ledger` writes with `idempotency_key`, even though nothing spends yet.

### Done when

Boxes are ticked only where something was **run** and its output read. Nothing
below is ticked from having read the code.

**Applied, 2026-07-31:**
- [x] `supabase db push` applies `0001`→`0006` cleanly against a **brand-new**
      hosted project, with zero manual SQL-editor steps.
      **It did not, the first time.** `0001` failed at statement 9:
      `is_org_member()` was defined in Section 1 with the other principal
      helpers, but reads `org_members`, which Section 2 creates 33 lines later.
      Postgres validates a `LANGUAGE sql` body at CREATE time
      (`check_function_bodies` on by default), so a forward reference is a hard
      error — and `0001`–`0006` had been reviewed but never *executed*.
      Fixed by moving the function, its `revoke` and its `grant` verbatim to
      immediately after `create table org_members`. Same body, same
      `SECURITY DEFINER`, same `search_path`; only the position changed.
      The failed push rolled back completely — 0 tables, 0 extensions, no
      partial state. A static sweep of all six migrations for `LANGUAGE sql`
      functions reading a later-created table found this one and no others.

**The twelve isolation invariants — all passing, 2026-07-31.**

Run repeatedly against `karant-stage` while it was empty, and again after real
data existed. The interlocks make that safe: interlock 4 asks whether the target
holds anything, not what it is called.

~~A dedicated `karant-test` project is still worth creating before the corpus
lands.~~ **Cut 2026-08-01 — the estate is `karant-stage` and `karant-prod`, and
that is the whole estate.** The reasoning is recorded under S1 item 1. The
interlocks were rewritten rather than renamed to carry the extra weight: the
production refusal now has no override, and the acknowledgement must match the
target's ref instead of merely being non-empty.

- [x] `npm run rls-test` — **12/12**, over the session pooler
- [x] The script refuses a port-6543 URL, refuses without
      `KARANT_ALLOW_DESTRUCTIVE_TEST=1`, refuses a non-test connection string,
      and refuses a database that holds data it was not told to wipe
- [x] Every table in `public` has `relrowsecurity = true` (invariant 1) —
      confirmed at runtime: **26 tables**, all true, 24 also `FORCE`
- [x] A junior cannot see a `cost_sheet` **document or its chunks** (invariant 8)
      — measured manager{docs:1,chunks:1} senior{0,0} junior{0,0}
- [x] A senior sees only assigned projects; a manager sees the whole org (9)
      — measured manager=2 senior=1
- [x] A `touches_auth` ask is answerable only by a manager (10)
      — measured manager=1 senior=0 junior=0
- [x] A manager **cannot** change a role or assign a project (11)
      — measured manager{role:0 assign:42501 list:0}
- [x] An admin cannot promote anyone to owner (12) — self=0 rows, other=42501.
      Deleting the last owner is rejected by `guard_last_owner`, which fired
      during teardown and had to be disabled by name to clean up
- [x] An agent principal is proven caged by invariant 3, and by invariant 4:
      it cannot write `usage_ledger` (42501) or another run (0 rows)

**Proven against the real hosted project (`karant-stage`), 2026-07-30:**
- [x] **The browser reaches Supabase and authenticates.** `POST
      /auth/v1/token?grant_type=password` returned **400
      `{"error_code":"invalid_credentials"}`** for a deliberately wrong
      password. That is the decisive distinction: a bad key returns 401
      `invalid_api_key`. The key is accepted, the auth path is live, and the
      app maps the failure to "Incorrect email or password."
- [x] **Both Supabase public-key formats are read.** Supabase is mid-migration;
      `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (`sb_publishable_…`) is preferred
      and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (legacy JWT) still works.
      `src/lib/supabase/public-env.ts` resolves both and throws naming the
      variable rather than letting `undefined` reach the client, which reports
      "Invalid API key" and names nothing

- [x] ~~**`supabase db push` has NOT been run against this project.**~~ It has,
      2026-07-31. That box was written on 2026-07-30 when `GET /rest/v1/orgs`
      returned `PGRST205 Could not find the table 'public.orgs'`; the schema now
      applies cleanly through `0011` and the same request returns `401`, refused
      at the grant level rather than filtered to empty.

**Generated types — DONE, 2026-07-31:**
- [x] `npm run db:types` wrote `src/lib/supabase/database.types.ts` from the live
      schema — 1,838 lines, 34 type blocks, all 24 tables plus every function's
      `Args` and `Returns`. **Committed on purpose**, not gitignored: it is the
      contract every query is checked against, and a fresh clone must typecheck
      without database credentials.
- [x] **The types demonstrably bite.** Canary-tested three ways, each caught:
      a misspelled column (`naem`), a non-existent table (`clientz`), and a wrong
      RPC argument (`p_projekt_id` — TypeScript even suggested `p_project_id`).
      "Zero errors" on its own would not have proved this; the first run of the
      real types produced **39 errors**, and the reason mattered.
- [x] **`@supabase/ssr` 0.5.2 → 0.12.4.** Those 39 errors were all
      `Property 'x' does not exist on type 'never'`, uniformly, across every
      table and RPC — the shape of a type that is not being applied at all
      rather than one being violated. Cause: 0.5.2 pins peer
      `@supabase/supabase-js ^2.43.4` and predates the `__InternalSupabase` /
      `PostgrestVersion` key the current generator emits, so `Database["public"]`
      failed its `GenericSchema` constraint and silently degraded to `never`.
      The generated types were correct the whole time. The **client** was two
      years behind the CLI that produced them.
- [x] `@supabase/supabase-js` floor raised `^2.45.0` → `^2.111.0`. The old floor
      resolved fine today but documented a version that cannot read these types,
      so a pinned or restored lockfile would reintroduce the silent `never`.
- [x] `supabase` CLI pinned as a devDependency (2.110.0) instead of floating
      through `npx`, so CI and local runs agree.

**How it got there — kept because the refusals are the useful part:**
- [x] `npm run db:types` (`scripts/gen-types.mjs`) prefers
      `SUPABASE_PROJECT_REF` + `SUPABASE_ACCESS_TOKEN` over the Management API,
      because `--db-url` starts a **Docker container** to run `pg_dump` and this
      project has no Docker. It also translates the two failures that cost real
      time: `error running container: exit 1` (Docker not running) and a 403
      *"necessary privileges"* — which is almost never a scope problem. On that
      403 it lists the projects the token **can** see, which is how an access
      token generated from the wrong Supabase account was identified in seconds
      rather than by reading the access-control docs.
      It **refuses to write an empty `Database`**, which is what generating
      against an unmigrated project would produce — every table would resolve to
      `never` and the build would fail far from the cause
- [x] `client.ts`, `server.ts` and `middleware.ts` already pass `<Database>`, so
      regenerating is the only remaining step — no call site changes
- [x] `database.types.ts` no longer holds the placeholder. Guard
      `db-generated-types` now reports **PASS** — ~34 type blocks, queries
      type-checked against the real schema.

**Provable without a database — done:**
- [x] No secret **value** reaches the client bundle.
      `node scripts/guards.mjs --bundle` decodes every inlined JWT and reads
      `role`. Proven in both directions: a synthetic `role=service_role` key
      behind a `NEXT_PUBLIC_` name → 3 hits, exit 1; `role=anon` → "50 files,
      3 inlined JWTs, all role='anon'", exit 0. It reports **SKIP**, not PASS,
      against a build made with an empty public key.
      **Extended 2026-07-30** for Supabase's non-JWT key format, which the
      decoder could not see at all: `sb_publishable_…` passes (browser-safe by
      design), `sb_secret_…` fails. Canary-tested — a secret key behind a
      `NEXT_PUBLIC_` name produced 2 hits and exit 1. The two differ by one word
      and sit next to each other in the dashboard.
      *(The original wording said grep for `eyJ`. That fails every correct
      build — see `PHASE-1.md` §A.)*
- [x] Service-role key imported nowhere under `src/` or `mcp/` — `no-service-role`,
      30 files
- [x] Hyperdrive appears nowhere — `no-hyperdrive`, 44 files
- [x] `getSession()` appears nowhere; `getUser()` throughout — `no-get-session`
- [x] No `normalize('NFK*')` call in any code path — `no-nfkc`. The single
      deliberate NFKC call in the S0 measurement carries a `guard-allow:no-nfkc`
      marker at the line, with the reason
- [x] `npm run build` — TypeScript strict, **zero errors**, 10 routes
- [x] CI runs and can actually fail the build — `.github/workflows/ci.yml`.
      Every guard exits non-zero on a violation; canary-tested.
      **IT NO LONGER RUNS ON EVERY PUSH.** Manual only (`workflow_dispatch`)
      since 2026-09-16 BKK: GitHub refuses every job before it starts over a
      failed payment / spending limit, and a refusal is reported as a FAILED
      check, which reads as a failing test. #167 holds the billing fix, what to
      re-run, and the restore (put `push` and `pull_request` back)
- [x] Pages `/login`, `/signup`, `/onboarding`, `/projects` exist, build, and
      render. Screenshotted at 1280×900 and 390×844
- [x] **The middleware never lets an unauthenticated request reach a protected
      page.** `npm run http-checks` — `/projects`, `/admin`, `/agents`,
      `/onboarding` and `/` all 307 to `/login?next=<path>`; `/login` and
      `/signup` return 200. Runs against a dev server with an unreachable
      Supabase URL, so it needs no credentials
- [x] **`?next=` is not an open redirect.** Five hostile forms (absolute URL,
      protocol-relative, single-slash scheme, `javascript:`, bare host) all
      resolve to `/projects`; same-site paths survive. Canary-tested: reverting
      `safeNext` to a pass-through turns 5 of 8 red and the script exits 1
- [x] The sign-in error path maps a dead Supabase to a sentence a user can act
      on, not "something went wrong" — verified in the browser
- [x] **The interface is English; the corpus is Thai** (`PHASE-1.md` §6.0).
      216 strings converted across 15 files — auth, projects, admin, agents,
      sidebar, and the 26 output strings the MCP server hands back to an AI
      client. `<html lang="en">`, `en-GB` dates and numbers, Sarabun's `thai`
      subset kept so quoted clauses still render. A new guard `no-thai-in-ui`
      fails the build on any Thai character under `src/`; canary-tested both
      ways. Found and fixed one real defect on the way: the AI cost column
      rendered a USD field as `฿0`

      **Superseded 2026-08-04 — see S7 below.** The interface now ships EN and
      TH. What survived intact is the reason this box existed: a language
      string typed into a component is wrong, and it is now wrong in two
      languages instead of one. `no-thai-in-ui` was aimed at `src/messages/`
      rather than switched off, and still fails on a Thai literal in a `.tsx`.

**The agent-token route and the ledger — DONE, 2026-07-31.**

- [x] **S1 item 5 — the agent-token route is decided, implemented and written
      down.** `0010_agent_claims.sql`; reasoning in `PHASE-1.md` §12A.
      **User token + a transaction-local `karant.claims` GUC**, and that was not
      a preference. Measured from the Management API: the project's HS256 key is
      `previously_used` and its ES256 key is `in_use`, and ES256 keeps its
      private half inside Supabase — so minting an agent JWT is not available.
      The legacy HS256 secret would work, which is the reason to refuse it: it
      is symmetric, so holding it means being able to mint `role=service_role`,
      and that carries `BYPASSRLS`. A secret that mints the banned key is worse
      than the banned key.
      *(The earlier note in this file that "the project uses HS256" was inferred
      from the anon key's header. That is a static API key, not a user token,
      and it was the wrong thing to read.)*
- [x] **The cage was unreachable in production until now, and that is the gap
      this closed.** Measured before `0010`: setting `karant.claims` left
      `is_agent()` false, because `karant_claims()` read only
      `request.jwt.claims`. Invariants 1–4 had been proving a cage nothing could
      switch on — forging `request.jwt.claims` needs a superuser connection.
- [x] **Four new isolation invariants, 16/16 passing.** 13 the GUC narrows to
      the run's project (3 chunks over 2 projects → 2 over 1); 14 you cannot cage
      yourself to a run you cannot already see (`karant_agent_begin` is SECURITY
      **INVOKER** on purpose, so the run lookup runs under the caller's own
      policy); 15 forged claims can only narrow — claims forged for org B took
      USER_A from 3 visible chunks to **0**; 16 the ledger.
      **Canary-tested.** Reverting `karant_claims()` to its pre-`0010` body turns
      13, 14 and 15 red. Invariant 15 gained an `is_agent()` assertion because
      without it the test passed vacuously against a completely dead mechanism.

      ⚠ **This 16/16 is the last recorded run of the suite, and it is no longer
      the whole suite.** Seven more invariants were added afterwards without a
      recorded run — 17–19 the chunk writer (idempotent · refuses bad input ·
      respects tenancy), 20–21 the coverage gate (four states · respects
      tenancy), 22–23 classification as a security operation. `main()` awaits
      `t1` … `t23`, so a clean run now prints **23/23**; nothing in this
      repository has ever printed it. Found 2026-08-04; the count was corrected
      in `README.md`, `CLAUDE.md` and `PHASE-1.md` in the same change, and this
      line is left at 16/16 because that is what was measured on the date shown.
- [x] **S1 item 8 — `usage_ledger` writes with `idempotency_key`.**
      `record_usage()` in `0010`, `src/lib/usage/ledger.ts` app side.
      `usage_ledger` has no INSERT policy for anyone, so the writer is SECURITY
      DEFINER — and `postgres` carries `rolbypassrls`, so **RLS does not apply
      inside it**. Every constraint the policies would have imposed is restated
      in the body: org membership, the cage's org and run, and that a named run
      or project actually belongs to the org being billed.
      The key shape is enforced (`is_stable_idempotency_key`): at least two
      colon-separated segments, and a 10–13 digit leading segment is rejected as
      a clock. That failure is otherwise silent — every `Date.now()` key is
      unique, so `unique (idempotency_key)` never fires, every retry inserts a
      fresh row, and the first symptom is an invoice.
      Measured: first call `charged=true`, run spend `+0.0015`; replay
      `charged=false`, same ledger row, spend `+0`. Canary-tested by making the
      spend update unconditional and stubbing the key check to `true` — 16 goes
      red on both.
- [x] `agent-uses-caged-rpc` — a new static guard. Anything under
      `src/lib/agent/` that calls `.from(` or an RPC outside the caged
      allow-list fails the build. It exists because the failure it prevents is
      silent: an uncaged query does not error, it returns the signed-in user's
      full org-wide visibility and looks normal. Canary-tested.

**Least privilege — three migrations, found while doing the above:**
- [x] `0008` — `anon` held `DELETE INSERT REFERENCES SELECT TRIGGER TRUNCATE
      UPDATE` on all 27 objects in `public`, from Supabase's bootstrap
      `ALTER DEFAULT PRIVILEGES`. 189 grants → **0**; `authenticated`
      TRUNCATE/REFERENCES/TRIGGER 78 → **0**. `GET /rest/v1/orgs` as anon:
      `200 []` → **401**. Not exploitable at the time (RLS enabled and FORCED,
      every policy `to authenticated`); the exposure was that TRUNCATE is not
      filtered by RLS and that the next table shipped without a policy would be
      wide open. Its own assertion rejected the first attempt, which used
      `relkind = 'r'` and missed the `project_coverage` view.
- [x] `0009` — the same default on **routines**: all 179 functions in `public`
      were executable by `anon`, 18 of them SECURITY DEFINER. Each of the 18 was
      re-read; all are keyed on `auth.uid()` and all pin `search_path`, so
      nothing was exposed. Owner-scoped, because `public` also holds ~140
      pgvector routines owned by `supabase_admin` and Postgres only *warns* when
      you revoke a privilege you cannot revoke — the schema-wide form reported
      success while leaving 149 grants standing.
- [x] `0011` — **`0009` was wrong about the future.** `ALTER DEFAULT PRIVILEGES
      … REVOKE EXECUTE ON ROUTINES FROM PUBLIC` does not stop a new function
      from carrying the built-in PUBLIC EXECUTE grant here: measured, the stored
      default ACL lists no PUBLIC and a freshly created function still comes out
      `{=X/postgres,…}`. So `0010`'s four functions shipped callable by anon —
      `POST /rpc/is_stable_idempotency_key` returned `200 false` with nothing but
      the publishable key. `0011` adds `karant_lock_down_routines()`, which every
      migration creating a routine must call last, and `npm run db-checks`
      check 7 fails if one forgets. Canary-tested with a deliberately
      unlocked-down function.

**Still not started — both need decisions or accounts that are yours:**
- [x] **`karant-stage` is in `ap-southeast-1`.** Done 2026-08-01. Supabase cannot
      move a project between regions, so this was a create-and-migrate: the old
      project sat in `us-west-2`, and the whole migration was
      1 user / 1 org / 1 client / 1 project with **0 documents and 0 chunks**.
      Free at that moment, and it stops being free the day a corpus lands.
      Verified against the new project, ref `exdhpltvkxgimdgvzagv`:
      `db-checks` **8/8** (26 tables, RLS on all, 24 also FORCE; all 9 functions
      present; anon and PUBLIC reach nothing we own) · `rls-test` **16/16** ·
      `db:types` regenerated from the live schema and the app renders
      `/projects` and `/admin/members` with zero console errors.
- [ ] **`karant-prod` in `ap-southeast-1`.** Not created. Nothing is live, so it
      is not blocking — but two things wait on it: the un-overridable production
      refusal in `rls-test` stays **inactive** until `KARANT_PROD_PROJECT_REF`
      names a real ref, and `npm run env-check` reports that as a SKIP on every
      run rather than implying a protection it is not giving.
- [x] **Deployed — https://karant-ai.vercel.app, 2026-08-01.**
      Not ticked from seeing a URL load. `npm run http-checks` was pointed at the
      deployment (`KARANT_BASE_URL=https://karant-ai.vercel.app`) and **all 15
      checks pass in production**: `/projects`, `/admin`, `/agents`,
      `/onboarding` and `/` each 307 to `/login?next=<path>`; `/login` and
      `/signup` return 200; and all five hostile `?next=` forms — absolute URL,
      protocol-relative, single-slash scheme, `javascript:`, bare host — are
      neutralised to `/projects` while same-site paths survive.
      The Turnstile widget renders with the right site key and
      `data-action="turnstile-spin-v2"`. *(2026-09-05: Turnstile has since been
      removed end-to-end — this box records what was true when ticked.)*
      **The deploy jobs were REMOVED from `.github/workflows/ci.yml` on
      2026-08-01, at the product owner's request** — everything to do with
      deployment lives in Vercel, and no `VERCEL_*` secrets go into GitHub.
      The property those jobs existed to provide ("CI gates CD") was not
      dropped; it moved somewhere stronger. Vercel's **Build Command is
      `npm run verify`** — thai-checks → guards → typecheck → build → bundle
      secret scan — so a guard failure fails the *deployment itself* rather than
      a parallel workflow the deployment ignores. It cannot be raced and cannot
      be bypassed, because no Vercel deployment skips its own build command.
      What could not move stays in CI: `rls-test` (destructive — it must never
      run against the database a deployment is about to serve) and `db-checks`
      (needs `DIRECT_URL`; a deploy should not hang on a database being
      reachable). Remaining work here is the Vercel project itself and the
      environment variables — see README for the add/never-add list.

### Cut first if late
The `/projects` coverage summary. A plain list is enough to prove auth works.

---

## S2 — Bytes land safely
**1.5 weeks. The upload path, and nothing downstream of it.**

Spec: `PHASE-1.md` §7 steps 1–4, §12C

### Do
1. Streaming SHA-256 in the browser via `hash-wasm` — **not** `SubtleCrypto`,
   which has no streaming digest and OOMs the tab on a 2 GB file.
2. `POST /api/uploads/init` — dedupe check before anything is paid for.
3. Presigned direct-to-R2. Single PUT below 16 MiB, multipart above. **All parts
   except the last must be identical in size** — R2 is stricter than S3. Expose
   `ETag` in bucket CORS.
4. Archive expansion, hashing the **inner entries**. UTF-8 flag bit (0x800) aware
   — shelling out to `unzip` on Windows mojibakes every Thai filename.
5. Manual text entry: subject, body, tags.
6. Per-file progress UI.

### Done when
- [x] **A 25.5 MB file uploads and no file byte passes through a Vercel
      function.** Driven through the real UI, 2026-08-01.
      26,738,732 bytes (25.50 MB), stored in **27.9 seconds**, branching to
      multipart at the 16 MiB threshold. Verified three ways rather than by
      watching a spinner:
      ```
      Resource Timing, by host, for the whole page life:
        <account>.r2.cloudflarestorage.com   2 requests   <- the 2 part PUTs
        localhost:3000                      17 requests   <- dev chunks + small JSON

      R2 listing:      26738732 bytes
      documents row:   26738732 bytes        MATCH
      ```
      Two requests to R2 for a two-part upload, and the object is byte-exact
      against the row — which only happens if `CompleteMultipartUpload`
      assembled every part in order. The function saw a hash, a size and a
      filename.
- [x] **A 165 MB zip expands; inner entries hashed individually; the duplicate
      tree is skipped, not re-ingested.** Measured 2026-08-01 against the real
      modules, with a purpose-built archive holding two byte-identical trees:
      ```
      built            165.0 MB
      expanded          6 entries in 1 ms   <- central directory only; nothing
                                               is decompressed to LIST entries
      1_TOR/ตัวอย่าง-1.pdf    28835840 B  windows-874   0ccdb9baf7bb…  new
      1_TOR/ตัวอย่าง-2.docx   28835840 B  windows-874   36660c7ccbea…  new
      1_TOR/report-3.xlsx     28835840 B  windows-1252  bc6801188905…  new
      2_Copy/ตัวอย่าง-1.pdf   28835840 B  windows-874   0ccdb9baf7bb…  DUPLICATE
      2_Copy/ตัวอย่าง-2.docx  28835840 B  windows-874   36660c7ccbea…  DUPLICATE
      2_Copy/report-3.xlsx    28835840 B  windows-1252  bc6801188905…  DUPLICATE

      6 entries · 3 unique by content · 3 duplicates
      ```
      Thai paths intact through the folder structure, and the duplicate tree
      hashes identically — so each of its entries gets `deduped: true` and no
      presigned URL. Note `report-3.xlsx` decoded as windows-1252, correctly:
      it is pure ASCII, the Thai heuristic did not fire, and ASCII decodes
      identically either way. The heuristic is not over-reaching.
      Run with `openAsBlob()` so the archive was never resident in memory —
      the same reason expansion happens in the browser and not in a function.
      The property (not the scale) is now in `npm run zip-checks`, at a size
      that keeps CI fast.
      **RAISED, not done quietly:** the archive container is NOT recorded as a
      `documents` row, which diverges from what `0001` anticipated —
      `parent_archive_id` and `source_type = 'archive_entry'` only make sense if
      it is one. It cannot be, because `check_coverage()` counts every document
      that is not `skipped_duplicate` in `docs_total` and only `embedded` ones
      in `docs_embedded`. A zip can never reach `embedded`, so every project
      containing one would report incomplete coverage **permanently** — and the
      coverage gate decides whether the product answers at all. The fix is a
      status meaning "container, nothing to extract", and the status list is a
      CHECK constraint in `0001`. Entries are ordinary `source_type = 'file'`
      documents meanwhile, with the FULL archive-relative path in `filename` so
      the folder structure and its Thai are not lost.
- [x] **Thai filenames survive archive expansion intact.** Proven twice,
      2026-08-01.
      `src/lib/ingest/zip.ts` parses the central directory by hand rather than
      using a zip library, because every library decodes the filename before the
      caller gets a say. A ZIP stores the name as raw bytes plus bit 11 (0x800)
      of the general purpose flag; Thai Windows does NOT set that flag and
      writes CP874, while the APPNOTE says an unflagged name is CP437. Following
      the specification literally is what mojibakes the corpus.
      1. `npm run zip-checks` builds an archive with a CP874 name and the flag
         unset, reads it back through the real module, and asserts
         `รายงาน.pdf` — codepoints U+0E23 U+0E32 U+0E22 U+0E07 U+0E32 U+0E19.
         Canary-tested: swapping the decoder to windows-1252 exits 1.
      2. The same archive fed through the actual upload UI produced a row
         reading `รายงาน.pdf` with "name decoded as windows-874 (the archive did
         not say)" — the inference is surfaced, not hidden.
      **A defect found and fixed on the way:** `TextDecoder` has NO `cp437`
      label (it throws), and the nearest substitute `ibm866` is CYRILLIC. The
      first draft decoded with ibm866 while typing the result `"cp437"`, which
      would have shipped confident box-drawing garbage. Now windows-1252, named
      honestly, with the limitation recorded.
- [x] **Re-uploading a byte-identical file returns `deduped: true` and uploads
      nothing.** Measured end to end, 2026-08-01:
      ```
      1st pass  init -> mode "single"  ·  PUT 200  ·  recorded, documentId issued
      2nd pass  SAME bytes, DIFFERENT filename ("renamed-copy.txt")
                -> deduped: true, duplicateOf: "S2-proof.txt", NO url issued
      ```
      No presigned URL is handed back on the dedupe path, so nothing can be
      uploaded — the saving is structural, not a convention.
      *The "56 files collapse to 51" figure is from the S0 corpus inventory and
      has NOT been re-measured through this path; no real corpus has been
      uploaded yet.*
- [x] **Per-file progress distinguishes every state the UPLOAD path can
      produce, and is wired for the two that classification produces.**
      *Criterion reworded 2026-08-01.* It previously listed five states as if
      S2 could reach them all. It cannot: `blank template` and `fragment` are
      `classifyDocument()` decisions, and a document with no extracted text
      cannot be known to be either. Requiring them here made the box
      permanently unachievable inside its own sprint. **Setting them is now an
      S3 criterion**; the UI work is done and needs no change when S3 lands.
      Driven through the real UI, 2026-08-01:
      ```
      processing        "Hashing" -> "Uploading" -> "Recording", with a bar
      deduped           "second-copy.txt  duplicate of first-copy.txt
                         — nothing was uploaded"      -> Skipped, duplicate
      failed-retryable  "broken.zip  Not a ZIP archive — no end-of-central-
                         directory record found. — retrying will not change
                         this."                        -> Failed
      ```
      The retryable distinction is real, not decorative: 4xx means the server
      considered the request and said no, so a retry button there would be a
      lie; 5xx, 408, 429 and a thrown fetch are "try again".
      `blank_template` and `fragment` are declared, labelled and rendered, and
      `Record<FileState, string>` makes TypeScript refuse a state without a
      label — so S3 only has to set a value, never touch this component.
      **Two defects found by driving the real UI, neither visible to the type
      checker:**
      1. The archive row read "Stored". The container is deliberately NOT
         stored — only its entries are. Now "Expanded — entries below".
      2. **Row ids collided across separate drops.** The counter lived inside
         `uploadFiles()` and reset to 0 per call, and the UI replaces rows by
         id — so a second drop silently overwrote the first drop's rows one for
         one, and a successful upload vanished from the list. That is exactly
         the "users believe files were lost" failure this criterion exists to
         prevent, arriving through the progress list instead of the dedupe path.
         Counter moved to module scope; verified two drops now yield 2 then 3
         rows with all three names present.
- [x] **"skipped, duplicate of X" is shown by name.** `/api/uploads/init`
      returns `duplicateOf`, and the progress row renders
      "duplicate of <name> — nothing was uploaded" with the name in a `lang="th"`
      span so a Thai filename reaches Sarabun's thai subset.
      One case deliberately withholds the name: the `/init` pre-check runs under
      RLS and cannot see a duplicate held in a project the caller has no access
      to, so that collision surfaces from the `documents_sha_unique` constraint
      at `/complete` and reports "already held by your organisation" **without**
      the filename. Naming a file from a project they cannot open would leak it.
- [x] **Manual entry creates a `documents` row, persists the body, skips
      extraction, and is searchable.** `create_manual_document()` in `0013`,
      `POST /api/uploads/manual`, measured 2026-08-01 with a real Thai clause:
      ```
      query "เกิน ๕๐๐ เมตร"   -> folds to "เกิน 500 เมตร" -> HIT
      query "เกิน 500 เมตร"   -> folds to "เกิน 500 เมตร" -> HIT
      query "ผู้รับจ้าง ออกแบบ" -> segments to 3 words     -> HIT
      stored chunk: text_seg = 13 lexemes, raw text = 4
      char_length: Postgres 54 == Array.from() 54
      ```
      Thai numerals fold on **both** sides, which is S3's criterion proven early.
      **It is an RPC, not two inserts**, and `chunks` stays SELECT-only: a chunk
      is what an answer CITES, so a user-writable `chunks` would let someone
      fabricate a passage and attribute it to a government document with every
      citation check passing. Two inserts would also not be atomic.
      `status = 'chunked'`, not `'embedded'` — nothing is left to extract, but
      there is no embedding either, and claiming one would make
      `check_coverage()` report a readiness the corpus does not have.
- [x] **The bucket exists, its location is measured and recorded, and the
      consequence is accepted. PARTIAL: it is `ENAM`, not `apac`.**
      *Criterion reworded 2026-08-01.* It read "location hint is `apac`, set at
      creation", which turned out not to be something the project controls — a
      criterion nobody could satisfy is not a bar, it is a permanently red line
      people learn to skip past. What IS in our control, and is now the bar:
      know where the bucket is, record it, and know what it costs.
      **OUTSTANDING, and cheap only while the bucket is empty:** recreate
      `karant-documents` with the APAC location and repeat until Cloudflare
      honours it. `KeyCount = 0` today. Once the corpus lands this becomes
      re-uploading every object and rewriting every `documents.storage_key`.
      Measured 2026-08-01, `GET /karant-documents?location=` over the S3 API:
      `<LocationConstraint>ENAM</LocationConstraint>` — Eastern North America.
      The bucket was then deleted and recreated **with the APAC hint supplied**,
      and came back **ENAM again**.
      The hint is advisory. Cloudflare places a bucket near where it expects
      first access and is free to ignore it, so this is a documented outcome
      rather than a mis-step, and there is no way to move a bucket afterwards.
      Accepted by the product owner on 2026-08-01 rather than spend a third
      attempt now — **to be retried before the corpus lands**, not abandoned.
      **Consequence, and why it is survivable:** object reads happen in the
      ingest worker, not in a user-facing request. Answers are served from
      `chunks` in Postgres (`ap-southeast-1`). The Pacific crossing therefore
      lands on background extraction, not on the path a user waits for.
      **If this is ever revisited it must happen while the bucket is empty.**
      It held `KeyCount = 0` at the time of this decision; after the corpus
      lands, changing it means re-uploading every object and rewriting every
      `documents.storage_key`.
      `npm run env-check` prints the live location on every run so this is never
      assumed again.

### Cut first if late
Resume-after-refresh on multipart. Losing a 165 MB upload is annoying, not fatal.

---

## S3 — Free extraction
**2 weeks. The sprint where the product starts working — at roughly zero cost.**

470 of 551 measured pages have a text layer. This sprint indexes all of them and
spends nothing.

Spec: `PHASE-1.md` §6.1, §7 steps 5–6 and 11–16, §12D

### Do
1. `classifyDocument()` — pure code, no model. mime, page count, font objects,
   Thai corruption ratio, Office twin, blank template, fragment.
2. **The page router**: per page, ≥40 characters of extractable text goes
   in-process. Twin presence is *not* the OCR trigger.
3. In-process parsers: DOCX, XLSX (merge-aware), PPTX, text-layer PDF, code,
   email. **Never** the regex `/<w:t[^>]*>(.*?)<\/w:t>/`.
4. Normalise: **NFC once**, Thai numerals, Buddhist era, Excel serials,
   catchwords.
5. Chunk: 900 Thai characters, clause regex first, `Intl.Segmenter` word
   boundaries, grapheme floor.
6. Noise suppression: headers/footers on >20% of pages, MinHash above 0.8,
   2-per-document cap in `search_chunks()`.
7. Embed via **Cloudflare Workers AI free tier**.
8. The queue: claim-and-commit, **drain loop** (§4.2), reaper, idempotency on a
   natural key.
9. Coverage tracker.

### Done when

*Verified 2026-08-01 against the real corpus — 56 documents, 142 MB, 416 PDF
pages, 1,830 chunks, all embedded. Commands and outputs below each box.*

- [x] **`classifyDocument()` sets `blank_template` and `fragment`, and the
      upload progress list shows them.** *Moved here from S2 on 2026-08-01.*
      S2 declared and labelled both states but nothing set them, and — found
      while closing this box — **nothing called the drain at all**. `uploadFiles()`
      now fires it and maps each outcome back to the row on screen, adding
      `extracting`, `indexed` and `needs_ocr` alongside them. `indexed` is a
      separate state from `done` on purpose: a stored-but-unindexed document
      answers no questions while looking present.
- [x] A 56-file project reaches **queryable from text-layer content** — publish
      the real number, per-file and per-project, not the aspirational ~90 s.
      **Measured: 104 s of drain across 14 bounded passes** for 55 documents
      (~1.9 s/document), plus 68 s to hash and upload 142 MB. 26 PDFs / 20 DOCX
      / 9 XLSX → 1,829 chunks, 1,672 then 1,829 embedded. 3 documents are
      scan-only and produce 0 chunks until S4 OCR.
- [x] A single clean text-layer file completes in **one invocation**, not nine
      cron ticks, and the first drain fires synchronously from upload.
      Verified in the browser: a fixture went from drop to
      **"Indexed — searchable"** in one pass, no cron, no manual step.
- [x] Killing the worker mid-run loses nothing and **re-pays no extraction cost**.
      Verified by simulating a death mid-claim: `reaped: 1`, chunks intact at 1,
      `usage_ledger` unchanged at 1 row / 98 units. 59 ledger rows across the
      corpus, **59 distinct idempotency keys**.
- [x] `to_tsvector('simple', text_seg)` on a real Thai clause yields **more than
      one lexeme**; the unsegmented form yields exactly one. Both asserted in CI.
      **CORRECTED 2026-08-01 — the second half of this was wrong as written.**
      An unsegmented 200–600 character *chunk* gives THREE lexemes, not one:
      real Thai documents use spaces at clause boundaries and `to_tsvector`
      splits on whitespace. "Exactly one" holds only for an unbroken run, and
      that is now what is asserted — a **142-character unbroken Thai run → 1
      lexeme**, taken from the corpus. The invariant that actually guards the
      failure is the ratio: **1.73× mean**, alarm below 1.4×.
- [x] **Thai numerals are folded on BOTH the document side and the query side,
      and the buoy drift clause is reachable in Thai and in English.**
      *Redrafted 2026-08-01. The original wording is preserved below, with the
      reason it changed — this is a narrowed criterion, and it should be read as
      one.*

      Asserted in `npm run corpus-checks`, four ways:
      - `๐-๙` appear in display text and **never** in `text_seg` — 1 chunk holds
        Thai numerals, 0 leaked into the index
      - a query asked in **Thai numerals** reaches a chunk indexed in Arabic
        ones — `๕๐๐` → `500` → 6 results, target among them
      - **the canary, in the assertion itself:** the same query *unfolded*
        returns **0 results**, so the fold is provably load-bearing
      - four query forms return the clause at **rank 1** — `เกิน ๕๐๐ เมตร`,
        `ทุ่นเคลื่อนที่ได้ไม่เกินกี่เมตร`, `buoy 500 metres drift limit`, and the
        English `how far can the buoy drift`, which is cross-lingual against
        Thai text

      **WAS:** *"Searching `เกิน ๕๐๐ เมตร` **and** `500 metres` both return the
      buoy drift clause — Thai numerals folded on **both** sides."*

      **WHY IT CHANGED.** The bare `500 metres` is absent from the top 100 on
      **both** retrieval legs, for two unrelated reasons.
      *Lexical:* `websearch_to_tsquery('simple', '500 metres')` builds
      `'500' & 'metres'`. The chunk holds `500` and `เมตร`; one missing term
      excludes the row outright, so it is not ranked low — it is filtered out.
      *Dense:* BGE-M3 puts a two-word query with no subject outside the top 100
      of 1,830 chunks.

      Closing it literally meant relaxing the AND in `0002_search.sql` — a file
      on the do-not-rebuild list — so that any query term could match. That
      admits every chunk containing `500`, and the cost sheets are almost
      entirely numbers. **Degrading retrieval corpus-wide to pass one two-word
      query is the wrong trade**, and the criterion now tests the mechanism it
      existed to protect rather than one phrasing of it. Raised and decided with
      the product owner, 2026-08-01.

      **WHAT IS STILL NOT PROVEN, AND IT IS NOT SMALL.** The real ทุ่นทะเล TOR is
      one of the three scan-only PDFs — 10 pages, no text layer, 0 chunks. Every
      number above was measured against `eval/fixtures/buoy-drift-fixture.md`, a
      **hand-written stand-in**, which is also the only source of Thai numerals
      in the index. **S4 must re-run this box against the real document.** A
      redrafted criterion passing on a fixture is not the same claim as the
      original passing on the corpus, and nothing here should be read as if it
      were.
- [x] No code path **calls** NFKC. Grep the call form, not the bare string.
      `guards.mjs` rule `no-nfkc`, pattern `/normalize\s*\(\s*['"`]NFK/` over
      `src/ mcp/ scripts/ tools/` — catches NFKD too. 14 passed · 0 failed.
- [x] `Array.from(text).length === char_length(text)` asserted at ingest; the job
      fails loudly otherwise. Asserted corpus-wide: **1,829 chunks, 0
      mismatched**. Canary-tested — corrupting one stored length turns it red.
- [x] The 141-page manual contributes **section-level chunks only** and does not
      crowd the top 8 for a query containing `ข้อมูล`.
      **141 pages → 145 chunks (1.03/page, mean 526 characters)**, and **0 of 8**
      results for `ข้อมูล` came from it.
- [x] A glyph-corrupted chunk is retrievable, `citable = false`, and cannot be
      quoted verbatim. **6 chunks across 6 documents**, every one embedded and
      retrievable, every one carrying a `quality_flag` saying why.
- [x] `check_coverage()` returns the right reason for all four states — closed
      via `coverage_gate()`, which exists because `check_coverage()` returns
      `ready = TRUE` when `critical_total = 0` and the MCP server rendered that
      as `✅ READY`. A project with no contract read as cleared to answer
      contractual questions. Now asserted: **a verdict is never reached from an
      empty denominator**, and a blocked verdict **names** what is missing —
      live, `allowed=false`, critical 9/12, 3 files named.
- [x] **The eval harness runs on every merge** — recall@8, MRR, citation validity
      as a delta. `npm run eval`, wired into `ci.yml` **before** `rls-test`,
      which deletes orgs and would otherwise leave the harness measuring an
      empty index and exiting 0. `--require-corpus` makes an empty index a
      failure there. Baseline on the real corpus: **recall@8 83.0%, MRR 55.4%,
      citation validity 75.5%** over 94 machine-derived cases.
      **`eval/golden.json` is still empty and remains an open S0 box** — the
      machine-derived set measures index self-consistency, not answer quality,
      and the harness says so on every run.

### Cut first if late
PPTX. Zero `.pptx` files exist in the real corpus.

---

## S4 — Paid extraction
**2 weeks. The 81 pages and the 1,658 images. Every call is metered and capped.**

Spec: `PHASE-1.md` §7 steps 7–10, §11

### Do
1. Azure DI on text-layer-absent pages only. **Submit then poll — there is no
   webhook.** Store the operation id in the same transaction that marks submit
   done.
2. **Persist raw extractor output to R2 before parsing it**, keyed on
   `(sha256, extractor_version)`.
3. Reaper covering **both** `extracting` and `captioning`.
4. The free CPU filter cascade: SHA-256, size, aspect, entropy, dHash, pHash logo
   detection. Record the reduction **per stage**.
5. Vision captioning on survivors — `claude-haiku-4-5`, downsampled to 1280px.
   Cached on `(sha256, page_index, image_index)`.
6. Typed-table extraction into the eight tables from `0005`. Every row carries
   `document_id` and `anchor`.
7. Per-project spend caps, surfaced before the spend happens.

### Done when
- [ ] Only text-layer-absent pages reach Azure. **Reconcile the page count
      against the actual bill** — expect ~81 of 551, not ~500.
      **CLIENT WRITTEN, NEVER RUN — credentials deliberately left blank.**
      `src/lib/ai/azure-docintel.ts`: submit-then-poll (there is no webhook),
      `output=figures`, and the `Operation-Location` header returned so the
      caller can persist it in the same transaction that records the submit.

      The cost gate is a **required argument**, not a caller's good intention:
      Azure's `pages` parameter defaults to ALL, so a caller who simply forgets
      it gets a correct result and a bill seven times larger
      (**$5.51 against $0.78**, measured) with nothing anywhere reporting it.
      `submitAnalysis` throws on an empty page list rather than defaulting.

      Every request shape here comes from the API documentation, not from a
      response anyone has seen. **Treat the first real call as a test, not a
      deployment.**

      **THE FIRST HALF IS NOW SETTLED AGAINST REAL ROWS.** `npm run
      page-gate-checks` — **7 passed · 1 failed**, read-only, and the failure is
      a real finding rather than a broken check.

      Two claims wear this one sentence and only one of them needed Azure. That
      *only text-layer-absent pages reach the paid OCR route* is an invariant of
      this system, and the vision route has billed enough to test it:

      | measured | |
      |---|---|
      | corpus | 56 documents · 487 paginated pages |
      | with a text layer | 416 |
      | scan-only | 71, across 3 documents |
      | pages billed | **71** — every one on a scan-only document, 0 violations |
      | ledger records | **$0.2176** |
      | Azure ungated / gated | $4.87 / $0.71 → **6.9x**, near CLAUDE.md's ~7x |

      Guarded against reading green off an empty table: the ledger is asserted
      non-empty BEFORE the invariant, and the complement of the same join is
      asserted to match rows — otherwise "no billed page belongs to a text-layer
      document" is simply true of a database where OCR never ran. The chunks are
      checked as a SECOND, independent witness, because a runner that failed to
      write ledger rows would leave a ledger perfectly consistent with itself.

      ⚠ **487 is a partial denominator.** 30 documents carry no `page_count`, so
      they are outside it. The error runs in the safe direction — the true total
      is higher, so 14.0% sent is an upper bound and 7.2x is a lower bound — but
      it is not PHASE-1's 551 and should not be quoted as though it were.

      ⚠ **The bill half stays open.** The Azure figures above are arithmetic on
      $0.01/page, not an invoice, and the suite says so in its own output.

      ⚠ **A "half-missing document" was reported here and it was WRONG.** The
      claim was that `4.WP-PS-SOW-01_SOW_GIT Omni Channel.pdf` had 21 of 42
      pages transcribed. The PDF has **21 pages**. It was complete all along.

      The false alarm came from a data bug this runner caused. `s4-ocr-run.mts`
      wrote `documents.page_count` from `pages.length` — the **image** array.
      A scanned page can carry more than one image XObject, and this one carries
      two, so a 21-page PDF was recorded as 42 pages. The other two scan-only
      documents carry exactly one image per page, so their counts happened to be
      right and the bug stayed invisible until a coverage check divided by it.

      | document | real pages | images | `page_count` was |
      |---|---|---|---|
      | 1.WP-PS-SOW | 40 | 40 | 40 — correct by coincidence |
      | 4.WP-PS-SOW | **21** | **42** | **42 — wrong** |
      | ขอบเขตงาน TOR | 10 | 10 | 10 — correct by coincidence |

      **Cost of the mistake: $0.0851**, spent re-transcribing a document that
      needed nothing. Verified by reading `numPages` off the page tree, which is
      the check that should have come before the spend, not after it.

      Fixed rather than papered over:
      - `harvestPdf` now returns `pageCount` from `doc.numPages`, and its type
        carries why the two numbers are not interchangeable
      - the runner writes that instead of the image count
      - the corrupted row was repaired (42 → 21)
      - `page-gate-checks` gained the invariant that catches the same bug from
        the dangerous side: **no chunk may point past the last page of its
        document**, which is a citation aimed at a page that does not exist
      - `--only=<substring>` was added to the runner, so a targeted repair no
        longer means re-processing every scan-only document

      **Two things the wasted run did establish, and neither was free to get
      any other way:**

      1. `scripts/r2-store.mts` **works.** Its AWS v4 signature had never made a
         network call; 42 artifacts were written and read back with no errors.
         GET signs `UNSIGNED-PAYLOAD`, PUT signs the body hash, and a mismatch
         would have returned 403 with no clue which half was wrong
      2. the invisible-spend failure was **observed live, not argued for**. The
         run spent **$0.0851** and `usage_ledger` recorded **$0.00** of it —
         every one of the 21 idempotency keys already existed, so `on conflict
         do nothing` dropped all of them silently. The artifact cache built
         earlier in this sprint is what prevents it, and this run is now cached,
         so repeating it costs nothing

      After the repair, `npm run page-gate-checks` — **9 passed · 0 failed**,
      all three scan-only documents complete at 71 of 71 eligible pages.
      Corpus denominator corrects to 487 paginated pages and the gate to 6.9x.

      **THE CACHE THEN PROVED ITSELF ON THE SAME COMMAND, AGAINST REAL R2.**
      Re-running that document a third time:

      ```
      transcribed 0/42, 42 reused free, 31 chunk(s), $0.0000
      ```

      The identical operation that cost **$0.0851** an hour earlier cost
      **$0.0000**, and `usage_ledger` stayed at 71 rows / $0.2176. That is the
      whole argument for the cache, measured rather than reasoned: R2 GET
      signing, `find_extraction_artifact` against real Postgres, and the
      spend actually avoided — none of which the in-memory suite could show.

      `page_count` also read back as **21** afterwards, so the fix survives the
      exact re-run that corrupted it before rather than merely having been
      repaired by hand once.

      ⚠ One trap closed on the way past: the script's RPC shim returned
      `[{ record_extraction_artifact: true }]` where PostgREST returns `true`,
      so `created` always read false through this path. Nothing depends on it
      today — which is why it would have been found late — but `0027` ties that
      value to whether a `usage_ledger` line may be written, so the first caller
      to honour that contract here would have recorded nothing. The shim now
      unwraps a single-column scalar named after the function, and leaves
      multi-column returns alone.

      The box stays UNTICKED: the invoice half is still unmet.

- [x] **The provider is an admin choice, and choosing a third party requires a
      recorded acknowledgement.** *Added 2026-08-02 at the product owner's
      request: demo on OpenRouter, switch to Anthropic once customers are
      happy.* `0023_provider_acknowledgement.sql`, `src/lib/ai/client.ts`,
      `src/lib/ai/provider-notice.ts`; `npm run provider-checks` —
      **23 passed · 0 failed**.

      One Messages-shaped call, two transports. Catalogue now carries
      Claude Haiku 4.5 / Sonnet 5 / **Opus 5** via OpenRouter, plus Gemini 2.5
      Flash Lite held at `not_ready`.

      - **The acknowledgement is in the same transaction as the setting.** A
        modal is a speed bump: it is bypassed by any other caller, and nothing
        in the schema said it was required. `set_ai_model_acknowledged()`
        writes both or neither, so there is no code path in which they are two
        operations
      - **Append-only.** No INSERT, UPDATE or DELETE policy exists for anyone,
        including an owner — asserted, and refused at the GRANT level before
        RLS is even consulted
      - **Every enable writes a row**, carrying `notice_version`, `acknowledged_by`
        and `acknowledged_at`. "Has anyone ever agreed" is the wrong question;
        "who turned this on, when, and what were they told" is the one an audit
        asks, and it must survive the notice text being rewritten
      - **The Embedder has no OpenRouter option at all** — verified in the
        browser. Two providers serving "the same" embedding model return subtly
        different vectors and every cosine distance silently degrades; a swap
        there is a full re-index, not a setting
      - **`no-chat-completions` static guard**, canary-tested. A PDF posted to
        that endpoint without naming an engine runs `mistral-ocr` on
        OpenRouter's own key regardless of BYOK
      - A key with the wrong prefix is named at the call site rather than
        surfacing as a 401 — measured on this project, `ANTHROPIC_API_KEY` held
        an `sk-or-` key

      ⚠ **THE DEMO CORPUS IS REAL CLIENT DATA.** `Project_ GIT Conference`,
      `Project_ DMCR MOU` and `Project_ ทุ่นทะเล` are real Thai government
      engagement documents. "It is only a demo" does not defer the
      sub-processor question — those are the exact documents it is about, and
      turning the toggle off later regenerates captions for ~$0.08 but does not
      un-send anything. **The customer agreement named in the notice has not
      been obtained, and `OPENROUTER_API_KEY` is blank until it is.**
- [x] A document stuck in `extracting` **or** `captioning` past its timeout is
      failed by the reaper with a distinct reason. `0021_caption_reaper.sql`;
      `npm run reaper-checks` — **12 passed · 0 failed**, canary-tested by
      restoring `0015`'s reaper and watching 6 go red.

      `captioning` has been a legal status since `0001` and **nothing had ever
      released one** — the same shape as the `chunked` strand `0019` fixed,
      caught before it could bite rather than after. Three things differ from
      the extraction case, and each is asserted:
      - a reaped `captioning` row returns to **`extracted`, not `pending`** —
        `pending` re-parses from R2 and re-pays Azure for pages already
        analysed
      - the lease is **30 minutes** against extraction's 10, because captioning
        is N model calls, not one parse. A 20-minute-old captioning run is
        proven *not* reaped — reaping a live worker makes two workers caption
        the same images and both bill
      - the reason **names the stage**, so a document that parsed perfectly and
        died captioning does not send its reader to the wrong half of the
        pipeline
- [x] Re-chunking re-pays **neither** extraction **nor** captioning.
      **The cache is built and proven; nothing paid has been stored in it yet.**
      `0027_artifact_persistence.sql`; `npm run artifact-checks` —
      **15 passed · 0 failed**, canary-tested by making the lookup ignore
      `extractor_version` (the stale-output case went red).

      - `record_extraction_artifact()` is **idempotent** and reports whether it
        created the row. That return value is what separates "I paid and stored
        it" from "someone already had it" — only the first should write a
        `usage_ledger` line
      - `extractor_version` is half the key, so a parser change **misses** the
        cache instead of being served stale output. Both versions coexist for
        the same bytes, asserted
      - a member of one org **cannot read or write** another's artifacts —
        the scenario `0024` was written for, now exercised end to end
      - `authenticated` still holds **SELECT only**; every write goes through
        the definer function

      **Why "before parsing it" is the whole point:** call Azure, parse, store
      chunks — and a parser that throws loses the response, so the page is
      re-analysed at $0.01 to try again, on every parser fix during development.
      Storing the raw response first makes the parser replayable against exactly
      the bytes that were paid for.

      **THE CALLER IS NOW WIRED.** `npm run cache-checks` — **30 passed · 0
      failed**, both halves, each with its own canary.

      *The note here previously said "there is no paid extractor output to store
      until Azure is configured". That was wrong from the moment the vision route
      ran.* Transcription and captioning are paid vendor calls; between them they
      had already spent $0.4392 on this corpus while every re-run bought the same
      pages again. Azure was never what this box was waiting for.

      What re-running actually cost, before today:

      1. `spend_gate` allows the page — there is headroom, nothing looks wrong
      2. the vendor is called and **real money is spent**
      3. `record_usage` gets the same `{document_id}:ocr.{page}` key, hits
         `on conflict (idempotency_key) do nothing`, and returns
         `created = false` — **no error, and no ledger line**

      So the ledger drifts BELOW the invoice, `spend_to_date` under-reports by
      exactly what was just spent, and every later gate computes headroom that
      does not exist. The idempotency key stops a double COUNT; only the cache
      stops a double SPEND. `0020`'s header names this failure — it had simply
      never been connected to this box.

      - `src/lib/ingest/artifacts.ts` — `findArtifact` / `saveArtifact`, keyed on
        the sha256 of the **page image** or the **image bytes**, not the document,
        so a page repeated across files is bought once
      - the lookup sits **above** the spend gate. A cache hit spends nothing, and
        asking permission to spend nothing would refuse re-chunking for any
        project sitting near its cap, for pages it had already paid for
      - the **raw response is stored before the chunks are written**. Waiting for
        chunking to succeed would miss the one case the cache exists for — a
        parser that throws
      - every failure mode degrades to a **re-buy**, never to a silent gap: a
        dangling row, a 5xx, a truncated payload. Wrong direction costs money;
        right direction drops pages from the index
      - `CAPTION_VERSION` added, so a caption prompt change misses the cache
        instead of serving a sentence this code would not have written

      Canaried both ways. Disabling the lookup turns three checks red
      (`re-run makes ZERO vendor calls` → 3 calls) and restores to 30/30. And the
      suite's own canary asserts the FAILURE appears without a store: 3 vendor
      calls, 3 ledger replays, **0 new ledger lines** — the invisible spend,
      demonstrated rather than described.

      ⚠ **`scripts/r2-store.mts` has never made a real network call.** The suite
      runs against an in-memory store, which proves the runner wiring and proves
      nothing about the v4 signature — GET signs `UNSIGNED-PAYLOAD` and PUT signs
      the body hash, and a mismatch returns 403 without saying which half was
      wrong. Treat the first real run as a test, not a deployment. `makeR2Store`
      returns null when R2 is unconfigured and the runner says so loudly, rather
      than silently caching nothing.

      *Was:* the cache key was fixed in `0024`; the persistence path was built in
      `0027`. `0024_artifacts_per_tenant.sql` — raised and decided 2026-08-02.

      `0001` gave `extraction_artifacts` two rules that disagreed: a GLOBAL
      primary key `(sha256, extractor_version)` and a PER-TENANT read policy
      `is_org_member(org_id)`. The way that failed cost money silently — a
      second org uploading a byte-identical file (published government TORs are
      reused across bids) could not see the first org's row, correctly paid
      Azure, then hit a **primary key violation on a row it could not see**.
      Left with no record of having paid, it would re-pay on every re-ingest,
      forever.

      Now `(org_id, sha256, extractor_version)`. Proven in a rolled-back
      transaction: two orgs each hold their own artifact for identical bytes,
      and a duplicate **within** one org is still refused.

      A shared cache was the cheaper option and was **rejected on purpose** —
      it serves one client's paid extraction to another, and "is any of our
      data shared with your other customers" is an expensive question on Thai
      government procurement documents. It also matches `documents`, which
      dedupes on `unique (org_id, sha256)`, per org, deliberately.
- [x] The filter cascade's real reduction is recorded per stage on the 56-file
      corpus. Only 36.3% exact-repeat is measured; 78% end-to-end is a model.
      **MEASURED, 2026-08-02** — `npm run cascade:measure`, recorded to
      `eval/cascade-measurement.json`. No vendor called; this spends nothing.

      ```
      Harvested  276 image(s) from 38 document(s)
                 +1378 XObject(s) pdf.js had not parsed — counted, not read

        exact_duplicate      84   30.4%
        too_small             5    1.8%
        aspect_extreme        2    0.7%
        low_entropy          61   22.1%
        near_duplicate        4    1.4%
        repeated_logo         2    0.7%
        survived            118   42.8%

      Reduction  276 -> 118  (57.2%)
      ```

      **PHASE-1's 1,658 total is CONFIRMED**: 276 read + 1,378 unparsed = 1,654.
      **Its −78% is NOT.** On the images that could actually be read the cascade
      removes **57.2%**, and exact duplicates account for **30.4%** against the
      36.3% PHASE-1 measured — the same order, a different population.

      ⚠ **The gap is honest and is reported on every run.** 1,378 image
      XObjects are ones pdf.js had not parsed; they were counted and skipped,
      never waited on, and they are **not filtered images** — they never entered
      the cascade. They are concentrated in the scanned PDFs and the 141-page
      manual, which is exactly the population most likely to be near-duplicate
      page furniture. So −78% is neither confirmed nor refuted; it is untested
      on two thirds of the corpus, and Azure `output=figures` is what would
      close that.

      Images harvested from OOXML `media/` entries and PDF XObjects **for
      measurement only**. PHASE-1 §7 step 9's prohibition is on anchoring a
      CITATION to an XObject position — its stated reason is bboxes — and this
      produces no anchors, captions or chunks. Production figures still come
      from Azure.

      **Two performance bugs found by measuring rather than reasoning:**
      `objs.get(name, cb)` never fires its callback for an object pdf.js has not
      parsed, so a 10-second timeout each ran to **three hours on one
      document** — `objs.has()` answers immediately. And re-encoding raw pixels
      to PNG purely so `sharp` could decode them again was pure loss;
      `factsFromRaw` computes the histogram and both downsamples from the buffer
      already in hand.
      **THE CASCADE IS BUILT AND TESTED; THE MEASUREMENT IS NOT POSSIBLE YET,
      SO THE BOX STAYS OPEN.** `src/lib/ingest/images/cascade.ts`;
      `npm run cascade-checks` — **19 passed · 0 failed**, no credentials, no
      network, no database. Canary-tested by disabling the entropy, aspect and
      logo gates: three tests went red, one per stage.

      Six stages, each with a fixture only *it* rejects — a cascade whose stages
      cannot be told apart reports six numbers that are really one. The report
      gives every stage its share of the ORIGINAL population, and asserts
      `dropped + kept = input` so no stage can lose images quietly.

      **A design flaw the tests found:** near-duplicate clustering was global,
      which made the logo stage *unreachable* — a logo repeated across three
      files is by construction a near-duplicate of itself, so the dHash pass
      collapsed it first and `repeated_logo` would have read 0% on every corpus
      forever, looking like "this corpus has no letterheads". Stage 5 is now
      scoped **within one document** (a header on 141 pages) and stage 6 across
      **≥3 documents** (corporate furniture), as §7 step 10 describes them.

      **What is NOT proven, and the check script says so on every run:** no real
      image has ever entered this cascade. Figures come from Azure DI
      `output=figures` — `AZURE_DOCINTEL_*` is blank — and PHASE-1 §7 step 9
      forbids the obvious substitute: lifting the one-image-per-page XObject
      gives a bbox wrong by more than half a page on the ทุ่นทะเล TOR. The −78%
      remains a model.
- [x] **The three scan-only documents are transcribed and searchable.**
      *Vision transcription as a stopgap for Azure DI — decided with the product
      owner 2026-08-02, on Haiku rather than Opus after measurement.*
      `src/lib/ingest/ocr/`, `npm run ocr:run`; `npm run ocr-checks` —
      **16 passed · 0 failed**, gate and ledger real.

      ```
      92 page(s) transcribed · 83 chunk(s) written · 47 illegible marker(s)
      spent $0.2585  (estimated $1.619; Azure would be ~$0.92)
      ```

      Three documents that produced **0 chunks and were invisible to every
      search** now carry 30, 31 and 22 chunks. The marine TOR alone contributes
      10 passages mentioning ทะเล and 3 mentioning ชายฝั่ง where it previously
      contributed nothing.

      **Opus was asked for and Haiku was measured to be right.** The OCR suite
      billed **$0.577 for 4 pages** at Opus pricing — $0.144/page against
      Azure's $0.01, roughly **14x**. Haiku came in at **$0.0028/page measured**,
      a third of Azure. Transcription is reading characters, not reasoning about
      them.

      ⚠ **EVERY CHUNK IS `citable = false`, AND THE CORPUS PROVES WHY.** The
      first transcribed line reads `วิทยากรทางทะเบลและขายยึง` where the page
      says `ทรัพยากรทางทะเลและชายฝั่ง` — **วิทยากร** is *lecturer*,
      **ทรัพยากร** is *resources*. Fluent, confident, wrong. Azure DI returns
      what it read with spans; a vision model returns prose. So these chunks are
      retrievable, carry `quality_flag = 'low_ocr_confidence'` and
      `anchor.has_bbox = false`, and may never be quoted. The flag is set in
      `ocr-run.ts` on every row, not left to a caller.

      47 `[illegible]` markers are the model declining to guess — the honest
      output, counted in the anchor rather than smoothed away.

- [x] **Vision captioning has run on the real corpus.** *(Was: "written and
      unit-tested; no image has been sent".)* `npm run caption:run`;
      `0029_caption_writer.sql`.

      ```
      215 embedded image(s) -> 126 survivor(s) -> 117 caption(s)
      across 20 documents · $0.1807 · 0 malformed
      ```

      **OOXML only, and that is what makes it possible without Azure.**
      PHASE-1 §7 step 9 forbids the one-image-per-page PDF XObject *because its
      bbox is wrong by half a page*. `.docx`/`.xlsx` store images as discrete
      zip entries — whole images, no clip path — so the anchor is
      `media_path: word/media/image53.png`: exact and resolvable. PDF figures
      still need Azure `output=figures`.

      **Every caption is `citable = false`.** A caption is the model's
      description of a picture, not words the document contains. Forced in
      `0029` rather than trusted from the caller.

      Three bugs, all found by running:
      - `NO_CONTENT` was matched with EQUALITY, and the model answers
        `NO_CONTENT` then describes the image anyway. One stored caption began
        "NO_CONTENT" and continued "The image shows a stylized blue molecular
        diagram…". Now `startsWith` — **0 malformed** of 117
      - the script read the CATALOGUE default and ignored `ai_settings`, so it
        called Anthropic directly and failed on every image while the org had
        selected OpenRouter through the admin UI and acknowledged the disclosure
        to do it
      - `jsonb_to_recordset(...) WITH ORDINALITY as t(cols…)` is rejected by
        Postgres outright, at run time, because plpgsql only checks a body when
        it executes

      The run is **resumable**: a document that already has captions is skipped,
      because the idempotency key stops the ledger double-counting and does not
      stop the vendor being paid twice. Learned when the run was killed halfway
      and the obvious retry would have re-bought 15 documents.
      `src/lib/ingest/images/caption.ts`; `npm run caption-checks` —
      **18 passed · 0 failed**, transport stubbed, no credentials.

      **Image SIZE, not image count, is the bill.** Measured, not assumed: a
      full-page scan at 1646x2331 is **5,116 tokens**; the same page at 1280 on
      the long edge is 904x1280, or **1,543 tokens — 30%**. Across ~363
      surviving images that is the difference between the $0.94/project the
      budget assumes and roughly three times it, for captions of the same
      picture. So a failed downsample **refuses** rather than falling back to
      the original — asserted, including that nothing reaches the model.

      The prompt is asserted rather than merely written. Two instructions are
      load-bearing on a Thai corpus and would be lost silently by a rewrite:
      **transcribe Thai, never translate it** (a translated button label makes
      the screenshot unfindable by the words on it), and **describe, never
      conclude** — an inferred "the project is behind schedule" would enter the
      index as though a document said it.

      The ledger key is cross-checked against `is_stable_idempotency_key()` in
      the database rather than a regex copied from it — a key that fails there
      fails AFTER the vendor has been paid.

- [x] **Typed extraction covers `risks` as well as `test_cases`.** S4 names
      `defects`, `test_cases`, `risks` and `corrections` as carrying the demo
      answers; two of the four are done. `0025_risk_writer.sql`,
      `src/lib/ingest/typed/risks.ts`; `npm run risk-checks` —
      **15 passed · 0 failed**, canary-tested by disabling the header skip
      (6 went red, including `Risk Identify` extracted as a risk).

      Live: **60 risks across 2 registers**, every one carrying an owner, a
      mitigation and a numeric likelihood x impact. Highest exposure in this
      corpus is **8**; nothing reaches 9, which is reported rather than
      asserted — an assertion there would test one client's register, not the
      code.

      **This matches on HEADERS while `test-cases.ts` matches on VALUES, and
      that is the documents differing rather than inconsistency.** The test
      sheets bury their headers under a metadata block, so only the cells are
      reliable — a column of `Pass`/`Fail` is the result column under any
      heading. The risk registers are the reverse: headers are explicit and
      stable, while the values are bare integers. A likelihood of `1` and an
      impact of `4` are indistinguishable by value; only the heading says which
      is which.

      Confirmed by the corpus: one register was **re-extracted twice in a single
      drain** (0019 resuming a document with unembedded chunks) and holds
      **30 rows, not 60** — delete-then-insert working, asserted.

      `materialised` stays false. 0005 wants it set when a logged risk matches a
      correction that actually happened; that is a join against `corrections`,
      and deriving it from the register's own `Done` column would answer "did we
      mark this closed" while appearing to answer "did this happen".

- [x] **Typed extraction covers `corrections`, and the register-versus-reality
      diff exists.** Three of the four demo tables are done — `test_cases`,
      `risks`, `corrections`; `defects` remains. `0026_correction_writer.sql`,
      `src/lib/ingest/typed/corrections.ts`;
      `npm run correction-checks` — **15 passed · 0 failed**, canary-tested two
      ways (header skip disabled, and `caused_by` inferred from free text —
      5 went red).

      Live: **60 corrections**, all closed, **median 3 days** raised to closed.
      One workbook holds three registers and the extractor separates them —
      57 QA findings on `Issue Case`, **3 formal blockers** on
      `Correction Register`, and the empty `Issue Customer` placeholder
      correctly yields nothing.

      The three blockers match `0005`'s description exactly:
      `.AVI` unsupported by browser (Medium, 1 day) · **cannot reach Production
      Server** (High, 1 day) · **cannot install Analytics GA4** (Low, 15 days).

      ⚠ **`caused_by` CANNOT BE EXTRACTED, AND THAT CORRECTS `0005`.**
      `0005` calls it *"the most valuable column in the whole migration"* and
      says the fact *"is only recoverable if this is recorded at extraction
      time"*. Measured: the premise holds — the register really does hold 30
      items, the blockers really are 3, and two really are client dependencies —
      but **no column anywhere in the workbook states cause.** It is inferable
      by a human reading Thai free text and by nothing else.

      So extraction writes `'unknown'` for all 60 and stops. Asserted, including
      that a fix method reading *"ขอข้อมูลการเข้าใช้งานจากลูกค้า"* (requested
      access from the client) still yields `unknown`. A software house may use
      this table in a dispute with its client about exactly this question, and
      an inference rendered as a record is the worst thing to hand them.
      Filling it needs a human pass or the LLM path with the sentence stored —
      neither built.

      `register_versus_reality()` returns **counts only**, for the same reason.
      Matching a risk to a correction is a judgement about meaning, in Thai,
      across two documents written months apart. A function returning
      "risk 14 predicted correction 2" would be inventing the most consequential
      claim in the product.

- [x] **Typed extraction covers `defects` — all four demo tables are done.**
      `0028_defect_writer.sql`, `src/lib/ingest/typed/defects.ts`;
      `npm run defect-checks` — **10 passed · 0 failed**, canary-tested by
      disabling the scaffold discriminator (two template rows became "defects").

      ⚠ **THIS WAS NEARLY NOT BUILT, ON A CLAIM NOBODY CHECKED.** It was
      recommended against on the grounds that "the corpus has no defect register
      distinct from `Issue Case`". Wrong. There are FOUR `GIT Defect Report
      (STAGING)` sheets and they are not the same:

      | file | defects | refused |
      |---|---|---|
      | `20.…_Template` | 0 | 25 |
      | `26.…_UAT` | 0 | 25 |
      | `24.…_Test Report_Result` | **3** | 24 |
      | `27.…_UAT Report` | **3** | 24 |

      **Filled and unfilled rows sit in the SAME sheet** — the software house
      pastes its test-case list into the scaffold and completes only the rows
      that failed. So the extractor separates them row by row, and the
      discriminator is a definition rather than a heuristic: **a defect whose
      expected result equals its actual result is not a defect.** On the
      scaffold every column right of `Description` holds one merge-propagated
      string, so the two agree and all 98 such rows are refused with a reason
      recorded — "24 rows refused as scaffold" and "this file has no defect
      report" are different facts that a bare zero cannot distinguish.

      **Two independently built extractors agree.** `test-cases.ts` found three
      distinct failures by scanning a result column for Pass/Fail vocabulary;
      `defects.ts` found three defects by comparing expected against actual in a
      different sheet of a different file. They name the same three:
      **DEF-001 → TC_Calendar_8, DEF-002 → TC_GIT Channel_4,
      DEF-003 → TC_Service fee_11.** Neither module knows the other exists, and
      the agreement is asserted.

      **A gap in `0005`, raised not worked around:** `defects` has no column
      linking a defect to the test case that found it, though `Test Case ID` is
      the second column of the software house's own form. Carried in
      `anchor.related_test_case` for now; a first-class column is a change to
      `0005` and therefore a decision to raise.

      Separately, `0005`'s "159 rows but only 137 unique ids" claim about
      `test_cases` **reproduces exactly**: 159 rows extracted from
      `11.WP-SE-Correction-01`, 124 distinct refs + 13 with none = 137.

- [x] Vision spend is capped per project and the cap is enforced, not logged.
      **THE CALLER NOW EXISTS AND IS EXERCISED AGAINST THE REAL GATE.**
      `src/lib/ingest/images/caption-run.ts`; `npm run caption-run-checks` —
      **13 passed · 0 failed**, model stubbed, **spend gate and ledger real**,
      every case inside a rolled-back transaction.

      Proven, not asserted in prose:
      - the cap **binds mid-run at the boundary** — 4 of 6 images captioned
        against a 2.5-image cap, then `would_exceed_cap`. The gate is consulted
        **per image**, because one call for a whole document either refuses the
        document or approves it and overspends
      - **the model is not called for refused images** — 4 calls for 4 captions
      - the duplicate is removed by the cascade **before** any vendor call
      - re-running the same document **adds no ledger rows**; the key is
        `{document_id}:caption.{image id}`
      - **an unreachable gate STOPS the run** rather than failing open —
        0 captions, 0 model calls, `gate_unavailable`
      - `NO_CONTENT` is not stored as a caption, **but is still billed**,
        because the call still happened

      Still fed nothing: figures come from Azure DI `output=figures`, and
      `AZURE_DOCINTEL_*` is blank. The drain calls the stage with an empty list
      so the missing piece is in one named place. *(Was open on "nothing calls
      it yet".)* There is no vision spend to cap until the captioning path
      exists, and ticking this from a passing unit suite would claim a
      guarantee the running product does not make.

      `0020_spend_caps.sql`; `npm run spend-checks` — **15 passed · 0 failed**,
      canary-tested by installing a gate that compares the estimate against the
      cap instead of the headroom, which turned 2 red.
      - `spend_gate()` runs **before** the vendor call and refuses.
        `record_usage()` runs after and **never** refuses — by then the money is
        spent, and a refusal would destroy the only record of it, leaving every
        later gate computing false headroom
      - headroom comes from `usage_ledger`, not from what callers claim they are
        about to spend, so an under-estimate cannot defeat the cap
      - an estimate that fits the **cap** but not the **headroom** is refused —
        the bug that spends a budget several times over, one individually
        under-cap call at a time
      - project cap overrides org default; a cap on a misspelled `kind` is
        rejected rather than silently never firing
      - a new `can_manage_spend()` predicate, following `0003`'s own argument
        that "may you read this" / "may you grant access" / **"may you commit
        the company's money"** are three questions that clients will eventually
        want to disagree
- [x] Every paid call writes `usage_ledger` with
      **VERIFIED ON 267 REAL LEDGER ROWS**, not on a unit test:

      ```
      ledger rows        267
      distinct keys      267   (no duplicates)
      {job_id}:{step}    267 of 267
      fail the validator   0
      clock-derived        0
      ```

      197 of those are genuinely paid calls — 71 `ocr_page`, 126
      `vision_image` — plus 70 metered-but-free embeddings. Every key is
      `{document_id}:{step}.{n}`, derived from persisted state, and every one
      passes `is_stable_idempotency_key()` in the database rather than a regex
      copied from it.

      *Was open on "no paid calls exist". They exist now.*
      `idempotency_key = {job_id}:{step_name}`
- [x] "How many test cases failed?" is answered by **SQL over `test_cases`**,
      returns the true count, and reports **both** total and distinct-ref counts.
      `0022_typed_writer.sql` + `src/lib/ingest/typed/test-cases.ts`;
      `npm run typed-checks` — **16 passed · 0 failed**.

      Live answer, via `test_case_summary()`:
      **6 recorded failures across 3 distinct test cases** —
      `TC_Calendar_8`, `TC_GIT Channel_4`, `TC_Service fee_11`, each filed twice
      because the same suite exists as both a test report and a UAT report.
      883 rows · 124 distinct refs · 65 unreferenced · 5 documents.
      Neither number alone is the answer: 6 overstates how much is broken,
      3 understates how often it was observed.

      Three things this cost, each measured rather than assumed:
      - **Typed rows must come from the GRID, never the chunks.** Counting from
        chunk text gives **1,688 entries for 71 refs** — the deliberate
        150-character overlap counts each record ~24 times, and the error runs
        in the direction that makes a project look far better tested than it is
      - **Columns are detected by VALUE, not by header.** Every GIT test sheet
        puts a metadata block above the table, so `findHeaderRow()` locks onto
        `Created by` and the real headings are never seen
      - **A reference column is required**, and it is what separates a test
        sheet from a register. Without it the real risk assessment produced
        **30 test cases from a document containing none**, on a treatment-status
        column of `Done`

      ⚠ **One rule bent, flagged for a decision.** `RESULT_WORDS` puts Thai
      literals in `src/`, which CLAUDE.md says is *"never content"*. This is a
      Thai **matcher** that is never rendered, and it has to run in the
      extraction path. Four lines carry `guard-allow:no-thai-in-ui`; guards pass
      14/0/4. If that exception is unwanted, the alternative is `\uXXXX` escapes
      in the most dangerous classification in the codebase.
- [ ] Measured cost per project is recorded. Target ~$1.92; the number that
      matters is the one on the invoice.
      **PARTIAL, AND AZURE IS RECORDED AT $0 BECAUSE IT HAS NEVER RUN.**
      *Product owner's instruction, 2026-08-02: carry Azure at $0 rather than
      block on an invoice.*

      **`npm run cost-report` IS THE RECORD. The table below is a snapshot.**

      This box asks that the measured cost be recorded, and it was — by hand,
      here — and by 2026-08-02 two of its four lines disagreed with the ledger.
      Neither was a typo. A number copied out of a terminal is correct exactly
      once, and every run afterwards moves the truth without moving the
      document. So the cost is now read from `usage_ledger` by a command, and
      this table is dated evidence rather than the source.

      The command derives its own vocabulary too: the billable kinds come from
      `0001`'s CHECK constraint, not from a list in the script, so a kind added
      to the schema appears as "never executed" instead of not appearing. It
      prints zero-event kinds rather than skipping them, because "absent from
      the table" and "cost nothing" look identical in a report that omits
      empties and are opposite facts.

      Snapshot, 2026-08-02 — the two corrected lines are marked:

      | line | measured | notes |
      |---|---|---|
      | Azure OCR | **$0.00** | never called — credentials blank |
      | Vision transcription | **$0.2176** | **71** ledger rows, Haiku via OpenRouter |
      | Vision captioning | **$0.1807** | **126** ledger rows — this line read $0.00 |
      | Embeddings | $0.0000 | Workers AI free tier, 70 rows metered |
      | **total to date** | **$0.3983** | against a ~$1.92 target |

      What changed, and why it is not a rounding difference:

      - **captioning was recorded as $0.00 with the note "no figures to caption
        without Azure".** It had already captioned 126 embedded images. OOXML
        media needs no Azure at all; only PDF figures do. The note described a
        blocker that applied to half the input and was written as though it
        applied to all of it
      - **transcription was recorded as $0.2585 across 92 pages.** The ledger
        holds 71 rows totalling $0.2176. The ledger is authoritative for what was
        RECORDED, and 92 was never true — `page-gate-checks` finds one document
        at 21 of 42 pages

      ⚠ The $0.0409 gap between the two transcription figures is **consistent
      with money spent that the ledger never received**, which is precisely what
      an un-cached re-run produced before today: the vendor is paid, and
      `record_usage` answers the repeated idempotency key with `created = false`.
      The runner's own `usdSpent` counts those; the ledger cannot. That is the
      likely provenance of $0.2585 and it is not proven — the earlier figure's
      origin was not recorded. Stated as a hypothesis, because the alternative
      is quietly replacing one unexplained number with another.

      **This is not the target number and must not be read as one.** Azure has
      never run, and one scan-only document is half transcribed — so the total is
      low partly because work is outstanding, not only because the gate is
      efficient. When Azure lands, OCR on the text-layer-absent pages is modelled
      at $0.78 and PDF-figure captioning at $0.94; neither is measured.
      `usage_ledger` is the record, and a constant in a source file is not — nor
      is a figure typed into this table by hand, which is how two of them came to
      disagree with it.

      Every figure above comes from `usage_ledger`, not from an estimate — and
      `generation` and `rerank` have never executed at all, so this is not a
      project's full cost even before Azure. The invoice is still what settles
      it, and it can exceed the ledger: a vendor call whose ledger write is
      refused as a duplicate key spends money nothing here can see. That was
      measured on 2026-08-02 — a re-run spent $0.0851 and recorded $0.00.

- [x] **Step 7 offers a model that actually runs.** *Product owner's
      instruction, 2026-08-02: use OpenRouter on OCR Reader rather than block on
      Azure.*

      `ocr` and `vision_ocr` (step 7b) were two components. Only Azure returns
      polygons and a polygon is what makes a scanned citation quotable, so
      keeping a vision model out of `ocr` was the right instinct. What it missed
      is what the two rows looked like: the step named "OCR Reader" read
      `not ready` with nothing to choose, while the thing that had already
      transcribed all 92 scan-only pages sat in a row below it. That reads as
      "scanned pages do not work", and was reported as exactly that, twice.

      They are now one step. `ocr` accepts capability `ocr` OR `vision`, defaults
      to `openrouter-claude-haiku-4-5`, and lists Haiku 4.5, Sonnet 5 and Opus 5
      through OpenRouter beside Azure, which stays listed and stays held.

      The guarantee moved to the MODEL, where it belonged — it is the model that
      does or does not return coordinates. Selecting a vision model here does not
      make its output citable: `ocr-run.ts` forces `citable = false` on every
      chunk it writes and `ocr-checks` asserts it. The flag is not reachable from
      the catalogue.

      Two holds were being misreported and are now precise:
      - `Model.holdReason` — a READY component offering a HELD model printed the
        COMPONENT's reason, so choosing Gemini reported that Azure's credentials
        were blank and sent the operator to fix an unrelated variable
      - `AiComponent.heldModels` — Sonnet 5 via OpenRouter was globally
        `not_ready` over `char_location` fidelity through a proxy. That is an
        ANSWERS-path concern and says nothing about transcription, which produces
        no offsets to marshal. It is ready everywhere now and held on `answer`
        alone, with the reason bound to that pairing rather than to the model

      ⚠ **`s4-ocr-run.mts` read the catalogue default, never `ai_settings`.** The
      admin dropdown for this step moved and changed nothing about what ran. It
      now resolves per org from `ai_settings` and REFUSES rather than
      substituting: a held selection is skipped with its own reason, and an Azure
      selection is skipped outright, because quietly running a vision model
      instead would write `citable = false` chunks while the screen said Azure.

      Verified by probe rather than by reading: step 7 resolves `ready` on all
      six Claude entries, `HELD` on Azure and Gemini each with its own reason,
      `answer` + Sonnet-5-via-OpenRouter still resolves `not_ready`, and `bge-m3`
      is still unreachable from `answer` — the widened filter did not leak.
      `npx tsc --noEmit` clean · `npm run guards` 15 passed · 0 failed · 4
      skipped.
- [x] **A project opens.** `/projects/[id]` did not exist: the list linked
      nowhere, and "Commercial documents still processing" was a dead end with no
      detail and no progress.

      The page lists every document with state, chunk counts, size and the
      coverage gate's own verdict — paginated 30 to a page with a stable `#` per
      row (ordered oldest-first, so a row number means the same thing between
      visits), a per-state note saying what "still processing" is waiting on, and
      an `ⓘ` on the Chunks column explaining what `unquotable` means and — the
      question a figure like "22 unquotable" actually provokes — whether it needs
      fixing. Captions never will; scans will, when Azure lands.

      `supabase/migrations/0030_document_chunk_counts.sql` exists because
      counting chunks through PostgREST truncated silently at 1,000 rows: the
      page reported "20 produced no text" about healthy documents. Counting in
      SQL is not an optimisation here — it is the difference between a true and a
      false statement on screen.

      Layout: the sidebar is `sticky` with `md:self-start`, which is
      load-bearing. A flex row stretches its children to the container height and
      a stretched element has no room to move inside its own box, so `sticky`
      alone did nothing at all. Page content is centred and fills the width.

      ⚠ Two rules bit during this, both correctly. `no-thai-in-ui` refused a Thai
      word pair used to ILLUSTRATE a mis-transcription in the popover; the
      illustration is now described in English, since real Thai reaches the
      screen from the database and never from a source file. And the popover
      inherited `white-space: nowrap` from the `<th>` it sits in, so every
      paragraph laid out as one unbroken line shooting past a correctly-sized
      box. Fixed on the component rather than the cell, because heading cells are
      exactly where `nowrap` lives.

- [x] **The "File types on hold" table stopped being true, and was replaced
      rather than emptied.** It said *"pending a decision on the OCR vendor"*
      for scanned PDFs, images with text, and images without — after the
      decision was made, after all 92 scan pages and 117 captions had run, and
      after `usage_ledger` had recorded $0.2585 and $0.1807 against them. A
      screen claiming a vendor question is open while the invoice for it is
      already paid is the product's own failure mode pointed backwards.

      All three are `ready`. What replaced the hold is a **caveat**, which is a
      different claim and deliberately a separate field:

      | field | answers |
      |---|---|
      | `holdReason` | has this run? |
      | `caveat` | it ran and it was billed — what may I do with the result? |

      Collapsing the second into the first is how a lifted hold quietly takes a
      real limitation away with it. Here the limitation is `citable = false`:
      searchable, may inform an answer, never quoted.

      ⚠ **Quotability is not a property of the file type.** It is a property of
      the model step 7 is set to, so the admin table resolves it live rather
      than reprinting a constant: `Model.returnsCoordinates` is true for Azure
      alone, and the row flips to `quotable` when Azure is both selected and
      configured. Hard-coding "not quotable" would have started lying on the day
      Azure landed, in the same way the hold text did.

      For captions the caveat is permanent and says so — a caption is an
      inference, and no vendor choice makes it something the document said.

      Canaried, because a flag that cannot flip is not a flag: quotable reads
      false for every vision model and false for Azure-while-held (it produces
      nothing to quote), and **true** as soon as Azure's readiness is flipped.
      `HELD_TYPES` is now empty, so that heading renders conditionally instead of
      sitting above nothing. `npx tsc --noEmit` clean · `npm run guards` 15/0/4.

### Cut first if late
Typed-table extraction for `traceability` and `sla_terms`. `defects`,
`test_cases`, `risks` and `corrections` carry the three demo answers.

---

## S5 — The answer contract
**2.5 weeks. This sprint is the product. Do not compress it.**

Spec: `PHASE-1.md` §8, §12E

### Do
1. **Coverage gate first**, before retrieval. Four reasons, not two.
2. Question router: counting → SQL, semantic → retrieval.
   **Built as `src/lib/answer/router.ts` + `question_triggers` (0034).** The
   part that decides WHICH DOCUMENT TYPE a question rests on is done and
   measured; the counting-vs-semantic split is not.
3. Query preparation: same segmenter as ingest, static bilingual glossary.
4. Hybrid retrieval: dense + lexical, RRF, 2-per-document cap.
5. Answer generation with Anthropic **native citations**.
6. **Citation validator** — every `document_index` checked against the chunks
   actually retrieved; unresolvable ones dropped, not rendered.
7. `/sources/[documentId]` — client-side pdf.js with an SVG overlay. Pin
   `pdfjs-dist >= 5.4.624` and **wire `wasmUrl` as a build step**.
8. `/ask` — one question box, scope picker, shortcut chips. **No form.**
9. **Answer and refusal prose in English; quoted clauses and named files verbatim
   Thai** (`PHASE-1.md` §6.0, §8). A translated filename is useless — the user
   has to match it against what is on their own disk. Accept a question in
   either language.

### Done when
- [x] Asking about **penalty terms** on the ทุ่นทะเล project **refuses** and names
      `สัญญาจ้างทำของ` as missing — refusal sentence in English, filename verbatim

      ```
      npm run answer-live -- --project-id=8f5dcbb5-…         --q="What are the penalty terms for late delivery?"

        project : ทุ่นทะเล
        STATE: absent
        I cannot answer this from the documents in this project, and the reason
        is not that they are silent on it. Answering it would need Contract
        (สัญญาจ้างทำของ), which has not been uploaded.
      ```

      The corpus was split 52/2/1/1 and the project now holds one TOR and no
      contract. **The first run of this box still answered wrongly**, and the
      reason is worth keeping:

      ```
      STATE: silent
      "...Nothing is missing — they are silent on it."
      ```

      Every component was already correct. `coverage_gate` reported
      `absent_doc_types = {contract, cost_sheet, sow}` in that very call, and
      `gate.ts` already overrides `ok` when a required type is absent. But
      `answerQuestion` took `requiredDocTypes` as a PARAMETER and **nothing in
      the system computed one**, so every caller got the empty default and every
      commercial question was treated as non-commercial.

      Four correct components and no wire between two of them produced the
      sentence this product exists to prevent: *reporting absence of a clause as
      absence of an obligation*. A component test could not have caught it —
      each piece passes on its own. Only the live end-to-end run does.

      Fixed by the question router (0034 + `router.ts`), which is now DERIVED by
      default rather than supplied: omitting `requiredDocTypes` asks the answer
      path to decide, and only an explicit `[]` means "decided: none".
- [x] A topic the documents genuinely do not cover returns **"silent"**, distinct
      from "absent"

      ```
      npm run answer-live -- --project="GIT Conf" --q="ค่าไฟฟ้าต่อเดือนของศูนย์ข้อมูลเท่าไหร่"
        STATE: silent
        The documents in scope are indexed and do not address this.
        Nothing is missing — they are silent on it.
      ```

      **`silent` used to fire only on an EMPTY retrieval**, which is the easy
      case and not the common one. That same question first came back
      `state = "answered"` with **zero citations** — retrieval matched eight
      chunks on a shared word, so the empty-result branch was never reached, and
      the model wrote a reasonable "the documents do not contain information
      about electricity costs" which the system returned as an ANSWER.

      An answer with no surviving citation cannot resolve to a page, clause or
      cell in a real file — it fails the product's one promise by construction.
      The check moved to after validation, and now distinguishes two cases that
      mean opposite things: the model quoted nothing (the passages really are
      silent) versus the model quoted and every span failed validation (it
      asserted what the passages do not contain).
- [x] **`ready` ALONE IS NOT THE GATE.** `ready` is
      `critical_total = 0 or critical_embedded = critical_total`, so it is
      **TRUE whenever no commercial document exists at all** — including on a
      brand-new empty project. Measured 2026-07-31 on a real project with zero
      documents: `ready = true, reason = 'no_documents'`.

      | reason | ready | must the answer path refuse? |
      |---|---|---|
      | `ok` | true | no |
      | `no_documents` | **true** | **YES** |
      | `no_commercial_documents_uploaded` | **true** | **YES** |
      | `commercial_documents_not_ready` | false | yes |

      Two of the four refusing states return `ready = true`. An answer path that
      branches on `ready` answers commercial questions about a project holding
      nothing — which is exactly *"reporting absence of a clause as absence of
      an obligation"*. **Branch on `reason === 'ok'`.**

      `/projects` already does: `CoverageCell` tests
      `cov.ready && cov.reason === "ok"` and renders "No documents yet" rather
      than "Ready".

      **THE GATE MODULE IS BUILT AND TESTED.** `src/lib/answer/gate.ts` ·
      `npm run gate-checks` — **14 passed · 0 failed**.

      `classify()` is pure and exhaustive over `reason`, so the trap is settled
      in code rather than in a convention:

      | reason | ~~allowed~~ `ready` | verdict |
      |---|---|---|
      | `ok` | true | **proceed** |
      | `no_documents` | **true** | absent — refuse, name the file |
      | `no_commercial_documents_uploaded` | **true** | absent — refuse, name the file |
      | `commercial_documents_not_ready` | false | pending — refuse, nothing is missing |
      | anything unrecognised | — | **refuse** |

      **CORRECTED 2026-09-15 — the column was `ready`, not `allowed`, and one
      row was wrong.** `coverage_gate()` (0017) has never returned `allowed =
      true` for `no_documents`; it returns `allowed = not p_needs_commercial`
      for `no_commercial_documents_uploaded`. Reading `ready` as `allowed` made
      `classify()` refuse EVERY question on a project holding no commercial
      document — issue #18, a notes-only project answering nothing — while 0017
      and the MCP server answered the ones that need none. Raised twice
      (2026-08-06, 2026-08-31) and ruled on the third: 0017 is intended. Today:

      | reason | commercial question | any other question |
      |---|---|---|
      | `ok` | proceed | proceed |
      | `no_documents` | absent | absent |
      | `no_commercial_documents_uploaded` | absent — names the types | **proceed**; a Silent says no commercial document is held |
      | `commercial_documents_not_ready` | pending | **pending** |

      That is `GATE_POLICY` in `gate.ts`, and `gate-checks` now reads 0017's
      `allowed` statically and live with both values of `p_needs_commercial` —
      the live probe below only ever passed `true`, the half where the layers
      agreed. The "Canaried" paragraph below describes the suite as it was.

      Three deliberate choices worth naming:

      - **`absent` and `pending` are different refusals.** "The contract was
        never uploaded" and "the contract is here and still indexing" call for
        opposite actions from the user. Collapsing them sends someone hunting
        for a file they already gave us, so the pending sentence says *"nothing
        is missing"* outright
      - **an unrecognised reason FAILS CLOSED.** A reason added to the SQL later
        is a reason nobody has decided about, and the safe default for "we do not
        know whether we hold the answer" is to say so
      - **a gate that cannot be reached refuses.** Failing open there means
        answering a commercial question with no idea whether the contract is in
        the corpus

      Refusal prose is English; the filename inside it stays verbatim Thai and is
      asserted to. A translated filename is useless — the user has to match it
      against what is on their own disk.

      **Canaried.** Changing one line to branch on `allowed` — the exact mistake
      this box exists to prevent — turns **7 of 14 checks red**, and the canary
      itself drops to *"0 of 3 refusing states a boolean branch would have
      answered"*, which is the vacuity condition it was written to detect.
      Restored: 14/14. A live contract test asserts the real `coverage_gate` still
      returns the shape the pure code expects, so the tests cannot pass while the
      SQL drifts underneath them.

      **`/ask` NOW EXISTS AND CONSULTS IT.** `src/app/(app)/ask/` — the page
      chooses a scope and renders three outcomes; every decision stays behind
      `answerQuestion`, so the gate runs before retrieval exactly as it does for
      the probe. `ask-action.ts` handles every non-answering state explicitly
      (`failed` was missed on the first pass and TypeScript caught it — an
      unhandled state would have fallen through and rendered an answer that does
      not exist).

      ⚠ Typechecked and guarded; **NOT yet opened in a browser.**
- [x] Every factual sentence carries a citation marker
      **Option B, chosen by the user 2026-08-03** from four: leave unmarked,
      MARK, strip, or refuse the whole answer. Marking won because the other
      three each lie in their own way — unmarked lets a reader assume everything
      is sourced, stripping leaves a fluent answer with an invisible hole, and
      refusing discards a good answer because one framing sentence carried no
      quotation.

      So an unsupported sentence is SHOWN, visibly marked, beside an `i` that
      explains the three reasons it can happen: it is framing rather than a
      claim; it paraphrases instead of quoting; or its quotation was refused
      (not present in the retrieved passages, or from a scanned page, which may
      inform an answer and may never be quoted). The panel says plainly that a
      marked sentence is not necessarily false — it is one this system cannot
      prove.

      A second `i` beside the citations explains how precise they are, and says
      it differently depending on `citationSource`, so the interface never
      implies character offsets it does not have.

      *Superseded note:* reported per answer as `uncited`, not yet enforced. Two known limits:
      it counts markdown headings and framing lines ("Here are the test
      cases:") as uncited, which over-reports; and it matched a 24-character
      PREFIX until 2026-08-03, which under-reported — two Thai clauses
      differing only in a trailing number cleared each other, so the sentence
      with the wrong number was the one being marked supported. Now matches the
      full quoted span.
- [x] Clicking a citation on a **text-layer PDF** highlights the exact span
      **Verified in a browser, 2026-08-03, by loading the page and looking at
      it.** `src/app/(app)/sources/[documentId]/` + `src/lib/answer/anchor.ts` ·
      `npm run anchor-checks` — 19 passed · 0 failed.

      Two observations, in this order, because the second means nothing without
      the first:

      1. `/sources/561ab43b…?chunk=1527` — the page RENDERED. That cleared the
         genuine risk: pdf.js starting its worker from `/pdfjs/`, fetching wasm
         over HTTP, and painting a page. None of it is exercised by `tsc`, and
         `npm run render-canary` only proves rendering in NODE, where wasm comes
         off the filesystem
      2. `/sources/afad77da…?chunk=1563&q=Project%20Name%20:%20…` — **one line
         highlighted**, not the page

      The first URL highlighted the WHOLE Table of Contents, which is correct and
      worth recording so nobody reads it as a bug: with no `q=`, the whole cited
      passage is highlighted, and on a contents page the chunk is the page.
      Chunk-level and span-level highlighting are different claims and the page
      makes both, deliberately.

      The offsets underneath this are ours, not the API's — recovered as
      `char_start + index within the chunk`, because OpenRouter returns no
      citation offsets. See `docs/adr/0000-anthropic-direct-key.md`.

      The decision note assumed this was out of reach without Anthropic-direct
      character offsets. It is not, and the reason is measured: `pdf_text` chunks
      store `char_start` as an offset into the PAGE's extracted text, the model
      quotes verbatim, and the validator has already refused any span not present
      in the chunk. So a span's position is `char_start + its index within the
      chunk` — `locateSpan()`.

      That rests on one assumption, now tested against the real corpus rather
      than asserted: page text rebuilt with pdf.js exactly as ingest builds it
      (NFC per run, newline on `hasEOL`), sliced by the stored offsets, must
      equal the stored chunk. **24 of 24 exact.**
- [ ] Clicking one on a **scanned page** draws a bbox on the rendered image with
      OCR confidence
      ⚠ **BLOCKED BY DATA, NOT CODE.** All 82 `pdf_ocr` chunks carry
      `has_bbox: false` — measured, not assumed. No OpenRouter vision model
      returns coordinates (`returnsCoordinates: false` across the catalogue), and
      Azure Document Intelligence is not configured. `resolveAnchor()` therefore
      reports `hasCoordinates: false` and `highlightCapability()` returns `page`,
      so a viewer is told it may name the page and nothing more. Drawing a box
      here would be the confident-highlight-in-the-wrong-place failure.
- [x] Clicking one on an **`.xlsx`** shows a resolved record — requirement id,
      module, header path, result — not a cell reference

      **Fixed 2026-08-04.** `19.WP-SE-Traceabilities-01`, sheet
      `INSEE Traceability`, as the extractor now reads it:

      ```
      record     : PJ : INSEE-001
      provenance : INSEE Traceability!B11:H34
      fields     : System Implementation Process > Design Specification (Module Name) -> Payment Gateway
                   System Implementation Process > Coding Ref./Rev. (Module/Program)  -> pmg
                   Customer Requirement (Refer to TOR/SOW) -> 5.2.1.11 ออกแบบและพัฒนาระบบ…
      ```

      Requirement id, module and header path — the box, as written.

      Corpus-wide, 9 workbooks · 47 sheets: **bare column-letter fields 743 → 122
      (−84%)**, records mostly labelled by letters **21 → 4 (0.9% → 0.2%)**, and
      **1,567 records gained a section** (the module heading) they had none of.

      **THREE DEFECTS, EACH FOUND BY READING THE REAL WORKBOOK.**

      1. **A two-row header was read as one.** `findHeaderRow` scores WIDTH and
         breaks ties toward the earlier row; the group row and the column row are
         both eight columns wide, so it chose the group row. The column row then
         became a DATA RECORD whose every value is a column name, and five
         grouped columns all took the label `System Implementation Process` — so
         a record read `System Implementation Process: Payment Gateway` and
         `System Implementation Process: pmg`, two different columns under one
         name, with the module label the citation is FOR simply gone.

      2. **A three-row header exists in this corpus.** The first fix extended the
         band by one row and I wrote, in the comment, that three-level headers
         "exist in principle and not in this corpus". `11.WP-SE-Correction-01`,
         sheet `GIT  Test Case`, falsified it the same afternoon. The signal that
         works on both is the KEY COLUMN MERGED DOWN THE BAND: a column header
         spanning group rows is one vertically merged cell, so Excel propagates
         the identical value down every header row and it changes at the first
         data row. That sheet now resolves `WWP > Test result for attemp 1 on
         date 26/11/24 > Test Status -> Pass`.

      3. **Merged bands are carried, not dropped.** A row whose every cell holds
         the same value looked like a title to discard. Diffing the corpus before
         and after showed that deleted 120 records including
         `- Vote & Poll`, `กระดานข้อคิดเห็น` and
         `ระบบการขอใช้สิทธิเจ้าของข้อมูลส่วนบุคคล` — MODULE HEADINGS, each naming
         the subsystem its test cases belong to, and nothing else in the sheet
         carries the name. No shape distinguishes a module heading from a project
         title, so neither is dropped: the band becomes the SECTION of the records
         beneath it.

      **AND THE FIX ITSELF LOST CONTENT, TWICE, BEFORE THE DIFF CAUGHT IT.**
      Comparing every distinct value before and after: 15 strings vanished
      entirely — `October`, `week 1`, `Remarks` (headers of columns no record
      fills, which existed only because the header row used to be a record) and
      `ระดับชั้นความลับ : ภายใน`, **a confidentiality marking**. A section band
      with nothing under it also disappeared: `การจัดระดับความเสี่ยง (Risk Level)`
      went 50 occurrences → 0.

      Both are repaired — an unused section is emitted as its own record, and the
      swallowed header rows come back as one `Column headings` preamble — and the
      rule is the one already written in this file: *losing content is worse than
      labelling it awkwardly.* Re-measured: **0 values lost**.

      `npm run ingest-checks` — **91/91**, seven of them new, four canaries:
      the column-header row must not become a record · two grouped columns must
      not share one label · a band must not be emitted as a record · a header
      whose column holds no data must still appear in the text.

      **NOT YET IN THE DATABASE.** This is extraction; the 1,263 stored xlsx
      chunks were written by the old code and still carry the old labels.
      Re-extracting `.xlsx` costs **nothing** — no OCR, no vision, no model — and
      `scripts/s5-reextract-xlsx.mts` exists for it. Raised rather than run,
      because re-ingesting is the owner's decision, not mine.

      The old note, kept because it was the starting point:
      ⚠ **THE RESOLUTION WORKED AND THE LABELS WERE WRONG.** Verified on
      `19.WP-SE-Traceabilities-01`, sheet `INSEE Traceability`, as the page
      renders it:

      ```
      sheet      : INSEE Traceability
      record     : PJ : INSEE-001
      headerPath : Project Name
      provenance : INSEE Traceability!B11:H34   (small, not the headline)
      fields     : Signed  -> UC-EEC001-207
                   E       -> นำเข้าและสั่งปล่อย
                   C       -> 5.2.6.2 สามารถแสดงผลข้อมูลการบูรณาการ…
      ```

      The VALUES are exactly what the box asks for — requirement id, module,
      requirement text. The LABELS are not: `Signed`, `E`, `C` are a wrong header
      row and bare column letters. A reader sees "Signed: UC-EEC001-207", which
      is false, and a citation that mislabels a field is a citation that
      misinforms.

      So the box stays unticked. The defect is in header-row detection for this
      sheet shape (the record spans `B11:H34`, so the true header is not the row
      above it), which lives in the xlsx record extractor and needs a re-ingest
      of the 1,263 xlsx chunks to correct. Raised rather than patched, because
      re-ingesting is a decision.

      `resolveAnchor()` returns
      sheet, header path, record label and LABELLED FIELDS, with the cell range
      kept as provenance rather than as the headline.

      Two behaviours came from the real workbooks: a merged title cell repeats
      the project name across a row, producing eleven identical `X: X` lines in
      one chunk, which are dropped along with duplicate pairs; and only the FIRST
      colon splits a field, because values in this corpus contain colons (times,
      ratios, quoted headings).
- [x] A fabricated `document_index` is **dropped**, not rendered
      `npm run cite-checks` — 18 passed · 0 failed ·
      `npm run answer-checks` — 26 passed · 0 failed.
      Five drop reasons, each with a test: `out_of_range`, `unretrieved`,
      `not_citable`, `ambiguous`, `quote_not_found`. Live, on the real corpus,
      a fabricated span is dropped and its sentence reported as unsupported.
- [ ] Cross-project, same client: "what does DMCR always require of us?" surfaces
      ThaID SSO, the departmental PDPA form and the NCSA standard from **both**
      DMCR projects

      **THE CAPABILITY IS PROVEN. THE BOX CANNOT BE, BECAUSE THOSE DOCUMENTS ARE
      NOT IN THE CORPUS.** No ThaID SSO specification, departmental PDPA form or
      NCSA standard was ever uploaded — which is exactly the thing this product
      is built to say out loud rather than paper over.

      What was demonstrated, live, across the two projects of client `Gov`
      (`DMCR MOU` + `ทุ่นทะเล`), asking about content-management requirements:

      ```
      evidence by project:
          DMCR MOU       2 chunk(s), 2 quotable
          ทุ่นทะเล        2 chunk(s), 0 quotable
      projects contributing: 2 of 2
      ```

      Both projects reached, through `karant_search`, so the single-client
      assertion in 0032 was satisfied on the same call. The answer cited five
      spans from `SOW-DMCR-MOU.docx` and DROPPED two from
      `ขอบเขตงาน (TOR) - Dev.pdf` as `not_citable` — that project's content is
      OCR, so it may inform an answer and never be quoted. The model visibly used
      it ("**From TOR - Dev.pdf:**") and was refused the quotation. The
      `citable = false` primitive, working end to end in a real answer.

      The probe itself had the failure this box is most vulnerable to: it passed
      only the FIRST project id to `karant_search`, so every "cross-project" run
      was quietly single-project and would have looked green. It now reports
      **evidence by project** and how many of the requested projects contributed.
- [x] Cross-**client** retrieval is blocked server-side — `karant_search` asserts
      all `project_ids` in one call resolve to a single `client_id`, with a test
      `0032_karant_search.sql`, `SECURITY INVOKER`, asserting both that the
      resolved projects share one `client_id` AND that the resolved COUNT equals
      the requested count — otherwise an id the caller cannot see is silently
      dropped and the call succeeds on a narrower scope than it asked for.
      `npm run search-isolation-checks` — 12 passed · 0 failed.
- [x] The CI canary renders page 1 of each JBIG2 SOW headlessly and asserts
      non-blank pixel variance. **A confident highlight over a blank white page
      is the worst bug this product can ship**

      `npm run render-canary` — **5 passed · 0 failed**

      ```
      rendered  1.WP-PS-SOW-01_SOW_GIT Omni Channel.pdf   1132×1600  ink 1.49%  sd 16.4
      rendered  30.WP-PD-PR-01_เอกสารส่งมอบงานงวดที่ 2      1132×1600  ink 0.76%  sd  5.5
      ```

      Two statistics, not one: INK FRACTION and LUMINANCE SD. Either alone has a
      blind spot — a page of flat grey has ink and no variance, a page with one
      speck has variance and no ink. Both canaried: a white canvas is detected as
      blank, and a single 6×6 speck is still blank.

      JBIG2 files are found by scanning the BYTES for `/JBIG2Decode`, not by
      filename and not from a stored flag, so a rename cannot quietly drop a file
      out of coverage. A vacuity guard fails the suite if no JBIG2 document is
      found at all — otherwise a broken fetch would look identical to a clean
      corpus. Two of 26 PDFs match; the corpus folder holds three, and the third
      is a byte-identical duplicate deduplicated at ingest by `sha256`.
- [x] The CropBox fixture passes — **but not as written, and the difference is
      the finding.** `npm run cropbox-checks` — **7 passed · 0 failed**,
      487 pages across 26 PDFs.

      **MediaBox is not reachable from `pdfjs-dist`.** Measured by dumping every
      own property of a `PDFPageProxy`: the API exposes `page.view` and nothing
      else, and `page.view` is ALREADY the CropBox intersected with the MediaBox
      — the two are resolved inside the worker and only the result crosses the
      transport. Storing "both" would mean parsing raw bytes for `/MediaBox`,
      which fails on any file using cross-reference or object streams, i.e. most
      of this corpus. **The original wording named a mechanism that does not
      exist**; it is recorded here rather than quietly reworded.

      So the fixture tests what that mechanism was protecting against — a page
      whose geometry the stored coordinates do not account for:

      | condition | corpus | consequence if unnoticed |
      |---|---|---|
      | `view` origin ≠ [0,0] | **0 pages** | every highlight displaced by the crop offset |
      | page rotated | **64 pages** | overlay lands nowhere near the text |
      | `userUnit` ≠ 1 | 0 pages | points are not points |
      | stored size ≠ pdf.js viewport | **0 of 407** | layout scales wrongly |

      **All 64 rotated pages are 270°, and all belong to `1.WP-PS-SOW-01_SOW`** —
      the scan-only JBIG2 SOW the acceptance criteria quote from. It has **zero**
      `pdf_text` chunks: its content came through OCR, which carries no
      coordinates, so nothing is displaced today. The hazard is real but latent,
      and the two are tracked separately on purpose — failing the suite over a
      condition that harms nothing teaches people to ignore it, and ignoring it
      means the first rotated page WITH a text layer breaks silently.

      The live invariant asserted is therefore *"no page carrying stored text
      geometry is rotated"*. Canaried both ways: a synthetic cropped view is
      flagged, and a disagreeing stored size is caught.

### What landed, and what it cost to learn

| | |
|---|---|
| `gate.ts` | three states, exhaustive over `reason`, unknown reason fails closed |
| `retrieve.ts` | hybrid, RRF k=60, per-document cap |
| `router.ts` + `0034` | which document type a question rests on — bilingual, in the database |
| `cite.ts` | one validator, five drop reasons, both transports |
| `quote-fallback.ts` | citations recovered from prose where the transport strips them |
| `answer.ts` | gate → retrieve → generate → validate, in that order |
| `0032` | `karant_search` — single-client assertion, server-side |
| `0033` | `search_chunks` lexical leg ORs its terms |
| `0035` | the grant `0034` forgot |
| `anchor.ts` | what a citation resolves to, and what a viewer may draw |
| `render-canary` | page 1 of every JBIG2 file renders non-blank |
| `cropbox-checks` | page geometry cannot silently displace an overlay |
| `/sources/[documentId]` | where a citation lands — page, record or page-number |
| `api/documents/[id]/url` | RLS decides, then a 5-minute presigned GET |
| `pdfjs:assets` | worker + **jbig2.wasm** + cmaps into `public/`, run by `prebuild` |
| `reflag-glyph` | the 368 corrupt-but-quotable chunks, made unquotable |
| `transcription-guard.ts` | OCR output that is the model describing a page it could not read |
| `0036` | `search_chunks` excludes quarantined chunks |
| `0037` | a fourth `quality_flag` — widens a CHECK from 0001, raised first |
| `quarantine-ocr` | the 55 non-transcriptions, removed from retrieval |

Five findings worth not re-learning:

- **`search_chunks` ANDed its terms.** `websearch_to_tsquery` ANDs, so a
  ten-token segmented Thai question needed all ten lexemes in ONE chunk.
  Measured: individual tokens matched 2–7 chunks each, the full query matched
  **0**, ORed it matched **14 of 21**. The eval set could not see this — it has
  **100% vocabulary leak**, so its 84% recall was measuring index
  self-consistency. `0033` redefines the function (raised, and approved, because
  `0002` is frozen).
- **`document` blocks do not survive OpenRouter.** Not merely the citation
  metadata: the text arrives as ordinary message content, so with eight real
  extracts attached the model replied *"it is part of your question, not part of
  my source material"* and refused. Route-aware evidence attachment fixed it.
  Re-probed in isolation and reproduced: `HTTP 200`, `citations=0`, model
  answered from the document. See `docs/adr/0000-anthropic-direct-key.md`.
- **The ambiguity rule was wrong twice**, and the corpus is why. Refusing a span
  found in more than one PASSAGE dropped 4 of 6 — the test-case workbooks repeat
  expected results down many rows. Refusing one found in more than one DOCUMENT
  dropped all of them — this corpus files the same suite twice, as a test report
  and a UAT report. The rule is distinctiveness: a substantial span cites every
  document containing it.
- **A missing GRANT is invisible to every static check.** `0034` shipped a
  correct RLS policy and no `grant select`, and nothing but the live run could
  see it. It failed safely — the answer path refused rather than assuming the
  question was non-commercial — but `guards`, `tsc` and every stubbed test were
  green.
- **`doc_type_labels.commercial` disagreed with `karant_commercial_doc_types()`**
  (`sla` in one, not the other), and `0031`'s comment claimed a `db-checks`
  check would catch that drift. No such check existed — check 7 tests grants.
  Corrected in `0034`, and `router-checks` now actually compares the two sets.

**THE OCR ON BOTH SOW FILES IS WORTHLESS, AND WAS INDEXED AS CONTENT.**
Found on 2026-08-03 by opening `/sources/6ec1ec2d…?chunk=8882` and READING THE
SCREEN. The page displayed, as the content of a Statement of Work:

> "I can see this image contains a logo or watermark in the lower right portion
> of the page, but the rest of the page appears to be blank…"
>
> "Without being able to read the Thai text clearly, I cannot provide an accurate
> transcription as requested. If you could provide a higher resolution or clear…"

That is the OCR model describing its own difficulty, stored as document text,
embedded and retrievable. Measured across the corpus:

| | |
|---|---:|
| `pdf_ocr` chunks | 82 |
| reading as model commentary | 57 |
| containing **no Thai at all** | 56 |
| **both**, across 2 documents | **55** |

| document | Thai characters recovered | pages |
|---|---:|---:|
| `4.WP-PS-SOW-01_SOW` | **16** | 28 |
| `1.WP-PS-SOW-01_SOW` | **97** | 27 |
| `ขอบเขตงาน (TOR) - Dev.pdf` | 16,255 | — |

The TOR transcribed properly. Both SOWs — the JBIG2 scans — produced nothing,
and we paid for it.

**`citable = false` was already set and was not enough.** That forbids QUOTING;
it explicitly permits INFORMING an answer. This text must not inform anything —
it is one model's guesswork about a page it could not read, and an answer shaped
by it would attribute that guesswork to the client's SOW.

Quarantined: `quality_flag = 'ocr_no_transcription'` (0037), excluded by
`search_chunks` (0036). Verified through the retrieval function itself rather
than by re-reading the column just written — **0 quarantined chunks returned**,
with **27 genuine OCR chunks still retrievable** so the fix cannot have swept
everything. The predicate lives in `transcription-guard.ts` and is now consulted
by the OCR writer, so a future run flags at write time; the backfill IMPORTS it
rather than restating it, because two copies of a rule are two rules.

**Not deleted, deliberately.** The rows are the record that OCR ran, was paid
for, and failed on those pages — which is the fact that should drive any decision
to re-run it.

**⚠ THE RENDER CANARY DID NOT AND COULD NOT CATCH THIS.** `render-canary`
measures `page.render()` onto a canvas. The OCR pipeline never renders: it
harvests embedded image XObjects via `harvestPdf` and sends those. Two different
code paths, and the canary guards the one the pipeline does not use. Measured:
the harvested images come back **mean luminance 252 — near-white**, with correct
3-channel buffers, so the model was describing blank paper accurately.

**ANSWERED 2026-08-03, and fixed.** Each SOW page paints **two** image
XObjects: a pale JPEG background and a JBIG2 layer carrying the text. pdf.js
could not initialise its JBIG2 decoder, so the second never resolved —
`harvestPdf` counted **40 of 80 as "unresolved"** and returned backgrounds only.
pdf.js had been saying so all along, and `verbosity: 0` was hiding it:

```
#instantiateWasm: Ensure that the `wasmUrl` API parameter is provided.
#getJsModule: Cannot find package 'nulljbig2_nowasm_fallback.js'
Unable to decode image "img_p5_2": "Jbig2Error: JBig2 failed to initialize"
```

Note `null` concatenated with the filename: with no `wasmUrl`, the wasm AND its
JavaScript fallback are both unreachable. **`wasmUrl` alone was not enough** —
pdf.js loads the binary with `fetch()`, and Node's fetch refuses the `file:`
scheme. Both together fix it. `src/lib/ingest/pdfjs-runtime.ts` now owns that,
and `harvestPdf` goes through it.

Measured after the fix, same document: **80 painted, 80 returned, 0
unresolved** (was 40/40), and page 1 renders at **6.32% ink against 1.49%
before** — a TOR page that never had the problem sits at 5.98%.

**The rendering fix does not by itself make the SOWs OCR-able.** The recovered
JBIG2 layer is RGBA with the text in the ALPHA channel and RGB black
throughout; encoded to JPEG on its own it is a solid black page — which is
verbatim what the other SOW's OCR reported ("almost entirely black or not
properly scanned"). The layers must be COMPOSITED, which `page.render()` does
and `harvestPdf` cannot.

**Done 2026-08-03.** `s4-ocr-run.mts` now renders each page onto a canvas
(1600px long edge, white-filled first — a transparent canvas encodes to BLACK in
JPEG, which has no alpha) instead of harvesting XObjects. Verified with
`--dry --force`:

```
page 1: 1132x1600  ink 6.32%  sd 41.1
page 2: 1132x1600  ink 5.13%  sd 38.0
page 3: 1132x1600  ink 8.00%  sd 48.5
page 4: 1132x1600  ink 6.61%  sd 44.5
```

against 0.5–1.0% for the harvested backgrounds, and 5.98% for a TOR page that
never had the problem. Both SOWs render the same way.

Two refusals were added with it, because the fix alone would not have prevented
the original spend:

- **a page with a decode failure is not sent.** Paying a model to describe what
  survived of an incomplete page is exactly how 55 chunks of "the image appears
  to be mostly blank" entered the index
- **a page that renders blank is not sent**, on the same two signals
  `render-canary` uses. This is the one that would have stopped the original
  spend even without the decode check

Both name what they skipped rather than dropping it silently, and `--dry` now
prints ink per page — the single number that separates a correct render from the
bug, since 0.50% and 6.32% both pass a blank guard and only one of them is a
document.

⚠ **THE OCR COST BASELINE IS NOW SUSPECT.** Rendering costs about **$0.0175 a
page** measured here, against the **$0.0096** implied by the corpus figure of
"81 pages ≈ $0.78" that PHASE-1 and the cost gates quote. That is not a price
change — it is that a page with text on it costs roughly twice a blank one, and
part of the original measurement was taken on pages that came out blank. **Re-run
`npm run cost-report` before quoting $0.78 or the ~$1.92 target again.**

**The 55 pages have NOT been re-transcribed.** That is a paid step — about 61
pages across the two SOWs, roughly **$1.07** at the rate above — and the artifact
cache cannot help: it is keyed on the sha256 of the page image, and every image
is now different, correctly.

**⚠ THE CANARY PASSED ON THIS FOR ITS ENTIRE LIFE, AND NOW CANNOT.**
`render-canary` measured page 1 at 1.49% ink and called it non-blank. It was
not blank — it was the logo in the background layer, on a page whose text layer
had failed to decode. A pixel threshold cannot tell "sparse page" from "a layer
is missing". The suite now asserts the thing that matters — *did anything fail
to decode* — and proves that assertion can fail by re-creating the bug **in a
child process**, which took two wrong attempts worth recording:

- run the negative case AFTER a good render and it reports nothing wrong, because
  pdf.js caches its decoder module process-wide once initialised
- run it BEFORE, in the same process, and it poisons the cache the other way:
  every later render silently loses its text layer too, and the suite's own ink
  figures fall back to the broken 1.49%

The cache is global and sticky in both directions, so only a fresh process can
honestly answer "would this be caught". `npm run render-canary` — **7 passed ·
0 failed**, the last of them being *"without wasmUrl the SAME file DOES report a
decode failure — 2 raised on purpose"*.

**Two downstream consequences, neither settled:**

- **every rendered-page measurement taken before this is suspect.** `npm run cer`
  renders pages to compare OCR against the text layer, and on these files it was
  rendering an incomplete page
- the 55 quarantined chunks stay quarantined until a re-OCR runs on correctly
  composited images

**Superseded note:** WHY they are near-white.
Both SOWs carry `DCTDecode` **and** `JBIG2Decode`, which is the mixed-raster
pattern — a pale JPEG background plus a JBIG2 mask carrying the text. If harvest
takes only the background, this is exactly the result. Unproven: the comparison
probe died with `DataCloneError` rendering pages past page 1, which is itself a
signal that JBIG2 pages do not render in Node beyond the first — and another
reason a page-1-only canary was never going to see this.

Suites: `gate-checks` 31 · `cite-checks` 18 · `answer-checks` 26 ·
`router-checks` 12 · `anchor-checks` 19 · `search-isolation-checks` 12 ·
`drain-resume-checks` 13 · `ingest-checks` 81 · `ocr-checks` 20 ·
`render-canary` 5 · `cropbox-checks` 7 — **all green**. `npm run guards` 15 · 0 · 4 skipped. `tsc` clean.
`npm run build` NOT run in this session: the dev server holds `.next` and
`check-build-env.mjs` refuses rather than breaking it.

### The viewer, and what has NOT been proved about it

`/sources/[documentId]` is written and typechecks. **No browser has opened it.**
`npm run build` could not run either — the dev server holds `.next` and
`check-build-env.mjs` refuses rather than breaking it. So the following are
claims, not measurements:

- that pdf.js starts its worker from `/pdfjs/pdf.worker.min.mjs` under Turbopack
- that `wasmUrl` resolves and a JBIG2 page renders **in the browser**.
  `npm run render-canary` proves those pages render in NODE, through the legacy
  build, which loads its wasm from the filesystem. The browser fetches the same
  file over HTTP from a path this repo now provides — that is the whole reason
  `pdfjs:assets` exists, and it is exactly the step that has not been exercised
- that the overlay lands on the right glyphs. The arithmetic is tested; the
  mapping from `item.transform` to a CSS box is not

Three design choices are deliberate and worth keeping if the page is reworked:

- **every failure degrades to no highlight plus a sentence saying why.** A
  missing highlight is a nuisance; a confident highlight over the wrong text, or
  over a page that failed to decode, is the worst bug this product can ship
- **the page states what precision the SOURCE supports** — span, record, or page
  number — rather than rendering all citations as though they were equal
- **a `citable = false` passage says so on screen.** It may inform an answer and
  may never be quoted, and a reader would otherwise assume the text is verbatim

### Cut first if late
Shortcut chips on `/ask`. The box works without them.

---

## S6 — Surfaces and trust
**2 weeks. What makes it safe to put a real client's corpus in.**

Spec: `PHASE-1.md` §10, §11, §12G, §12H

### Do
1. MCP polish. Phase 1 stays **stdio**; remote + OAuth when a customer pays.
2. `/asks/[id]` — answer an escalation, with options, trade-offs, provenance and
   a default.
3. `/usage` — spend per project by kind, manager and above.
4. Contradiction surfacing as a first-class UI state.
5. **Pre-upload** gates: cross-client contamination, infrastructure-secret scan.
6. Export with a non-removable provenance appendix.
7. The correlation-id spine: `{ingest_id, file_id, step, attempt}` on every log
   line, external ids persisted onto the job row.

### Done when
- [ ] All 7 MCP tools respond correctly through the Inspector
      **The substance is proven; the literal box is not.** All seven answer
      correctly over stdio JSON-RPC - `npm run mcp-checks`, 12 passed, 0 failed.
      Two were invoked BY HAND in the Inspector and returned real data:
      `karant_whoami` (674 ms) and `karant_list_projects` (908 ms).

      Five buttons were never clicked - `check_coverage`, `search`,
      `get_decisions`, `get_document`, `add_note` - because the browser tooling
      lost host access to `localhost:6274` mid-run. That is about two minutes of
      clicking, not an engineering task, and it stays unticked until someone does
      it. A tick nobody earned stops anyone looking again.
- [x] The server works in Claude Code **and** one non-Anthropic client
      **CLOSED 2026-08-04, both halves, two vendors.**
      `claude mcp list` -> `karant: node --env-file=D:/github/karant/.env.local
      D:/github/karant/mcp/index.mjs - OK Connected`. And **Cline** (VS Code, open
      source, not Anthropic) shows `karant` green with 7 tools, configured from
      `cline_mcp_settings.json`.

      What this proves is the thing the box is for: two clients that have never
      seen this codebase read `tools/list` and present the surface correctly, so
      the server is not relying on one vendor's behaviour.

      ⚠ **THESE WERE NOT BLOCKED ON A HUMAN. NOTHING HAD EVER RUN.** Recorded for
      several sessions as "needs your machine". Measured 2026-08-04, both causes
      are configuration and both are fixed or named:

      1. **The MCP SDK was never installed.** `mcp/` had no `node_modules` and
         nothing was hoisted to the root, so `node mcp/index.mjs` died with
         `Cannot find package '@modelcontextprotocol/sdk'`. The server could not
         start, which means neither the Inspector nor any client had ever reached
         it. `cd mcp && npm install` — 102 packages — and it now prints
         `karant mcp server ready (stdio)`.

      2. **`SUPABASE_ACCESS_TOKEN` is overloaded, and the two meanings conflict.**
         The Supabase CLI uses that name for a MANAGEMENT API token (`sbp_…`) —
         which is what `db:types` and `db:push` need and what `.env.local` holds.
         `mcp/README.md` §3 requires the same variable to be a signed-in USER's
         `access_token`, because that is what makes RLS apply to this server.
         One file cannot satisfy both. Every tool therefore fails identically:
         `Expected 3 parts in JWT; got 1` — PostgREST rejecting a token that is
         not a JWT.

      `npm run mcp-checks` (new) drives the server over the wire with a
      hand-rolled JSON-RPC client — deliberately NOT the MCP SDK, because a
      client built from the same library as the server only proves the two halves
      of one library agree. Current state, with the management token in place:

      ```
      PASS  the server completes an MCP handshake with a client that is not the SDK
      PASS  tools/list returns exactly the seven tools
      PASS  every tool S6 names is present, by name
      PASS  all six read-only tools were REACHED over the wire
      FAIL  x6  … answers without reporting an error  —  Expected 3 parts in JWT
      4 passed · 6 failed
      ```

      **The transport and the tool surface are proven. The tools have never once
      answered as a real user.** This does not tick either box — a hand-rolled
      client is not "a non-Anthropic client" in the sense a buyer means, and it is
      certainly not the Inspector — but it removes every reason those runs would
      fail, so what is left is a person pressing buttons.

      The check itself was wrong first: it graded `karant_whoami` on one standard
      and four other tools on a weaker one, so the same JWT failure showed as four
      passes. Now `REACHED` and `CORRECT` are separate, named, and counted apart.

      **RESOLVED LATER THE SAME DAY — the server works end to end.**
      `npm run mcp-checks` **10 passed · 0 failed** read-only, **12 · 0** with
      `--write`. All seven tools answer as a real signed-in user:
      `karant_whoami` returns *Organisation: Test org · Role: owner (clearance
      50) · Projects you can reach: 4*, and `karant_search` returns Thai corpus
      text.

      Getting there took three more corrections, each worth keeping:

      1. **`KARANT_MCP_ACCESS_TOKEN` replaces the collided name.** No fallback —
         if it is unset the server refuses to start, and if `SUPABASE_ACCESS_TOKEN`
         is set it says why that is a different variable. A token of the wrong
         SHAPE is now refused at startup with the reason, rather than by six
         identical PostgREST 401s.

      2. **A JWT can be wrong without looking wrong.** A well-formed user token
         still failed with `No suitable key or wrong key type` — it had been
         issued by a DIFFERENT Supabase project (`localhost:3000` carried four
         `sb-<ref>-auth-token` cookies from other projects) and was four days
         expired. Both are now decided from the token's own claims before the
         server is spawned.

      3. **`karant_add_note` had NEVER worked.** It did
         `from('chunks').insert(...)`, and `0008_least_privilege` leaves
         `authenticated` with SELECT and nothing else on that table — Postgres
         refuses at the GRANT, before any policy. One of the seven advertised
         tools was broken from the day it was written, and only a check that
         actually called it could find that.

         Now routed through `write_document_chunks`, the SECURITY DEFINER routine
         ingest and Re-Calibrate already use. That brings two guarantees the
         hand-rolled insert skipped: a chunk whose declared `char_length`
         disagrees with Postgres is REJECTED, and Thai text whose `text_seg`
         carries no word boundaries is REJECTED — the failure that otherwise
         yields one lexeme and `ts_rank` 0 forever.

      **The write is opt-in and self-cleaning.** `--write` on the command line,
      not an env var, for the reason `rls-test` uses a flag: a decision per
      invocation rather than an ambient setting. The note it writes is deleted
      again and the deletion is its own check — a failure to clean up is a FAIL
      with the id and the SQL, never silent litter. The first version wrote on
      every run and left a note behind in Disney Cruise.

      **DEMONSTRATED 2026-08-04, in two third-party clients.**

      **MCP Inspector** (v2.0.0) connected over STDIO, protocol `MCP 2025-11-25`,
      handshake 311 ms, launched as `node --env-file=../.env.local index.mjs`.
      `tools/list` returned all seven with their titles. Two were invoked by hand
      and returned real data: `karant_whoami` (674 ms — *Test org · owner
      (clearance 50) · 4 projects*) and `karant_list_projects` (908 ms — four
      projects with ids, clients and a Thai name rendering correctly). The
      remaining five were not clicked: the browser tooling lost host access to
      `localhost:6274` mid-run. They are covered by `mcp-checks`, over the same
      stdio JSON-RPC, at 12 passed · 0 failed.

      **Cline** (VS Code, open source, not Anthropic) connected from
      `cline_mcp_settings.json` and shows `karant` **green with 7 tools**. That is
      the half of the box that matters most: a client which has never seen this
      codebase reads `tools/list` and presents the surface correctly.

      **STILL OPEN, and smaller than it was:**

      - the box says "Claude Code **and** one non-Anthropic client". Cline is the
        second half. **Claude Code itself has never had this server configured** —
        one `claude mcp add` away.
      - five of the seven Inspector buttons remain unclicked. Low value: the same
        seven tools pass through `mcp-checks` on the same protocol.
      - a MODEL choosing to call a tool from a natural-language request is not yet
        observed. Cline can do it, but needs its own OpenRouter key and spends on
        every turn — a cost decision, not an engineering one.
- [ ] A junior's token returns strictly fewer results than a manager's for an
      identical `karant_search` call — **with no change to server code**
- [x] `karant_search` attaches a coverage warning on **any** reason other than
      `ok`, not only when `ready` is false
      Already implemented in `mcp/index.mjs`, with the reasoning written out:
      `check_coverage()` returns `ready = TRUE` when `critical_total = 0`, so
      testing `!ready` alone sails past the exact case the gate exists for.

      **Checking it found a different hole.** The MCP tool called
      `search_chunks` DIRECTLY, not `karant_search` — so it skipped 0032's
      assertion that every project id in one call resolves to a single client
      AND that the resolved count equals the requested count. RLS still scoped
      results, so nothing leaked; but a token seeing two clients could search
      across them, and an id it could not see was silently DROPPED rather than
      refused, returning a narrower answer with no way to know. The web app went
      through `karant_search` from the day it was written; this server did not —
      which is what a second code path costs. Now routed through it, verified:
      the cross-client call is refused.
- [x] No generated artifact or UI string claims a build, a test run, or
      production readiness
      `npm run guards` — rule `no-overclaim`, over `src/` and `mcp/` (112 files).
      Scoped there deliberately: the same words are legitimate in `scripts/`,
      where a suite really does run.

      **Canaried.** A file containing "All tests pass and the build succeeded.
      Ready for production." turns it red and names the line. The first canary
      attempt did NOT fail — the file was named `.canary-overclaim.ts` and
      `walk()` skips dotfiles, so nothing was scanned. The guard was fine; the
      test was wrong, which is its own reminder that a canary needs checking.
- [x] Every completed run card and every generated `.md` carries the AI-draft
      header — **the same English string as `CLAUDE.md`, verbatim.** The agents
      dashboard used to carry a Thai paraphrase, so the banner on screen and the
      banner in the spec were two different texts; they are now one

      WARNING — **THEY WERE STILL TWO.** The dashboard carried the right WORDS
      joined by an em dash where `CLAUDE.md` uses a line break, so a comparison
      against the spec would have failed, and nothing compared them. Now one
      constant, `src/lib/ai/draft-banner.ts`, rendered with
      `whitespace-pre-line`, plus a guard (`ai-draft-banner-verbatim`) that
      compares it to the fenced block in `CLAUDE.md` character for character,
      refuses a second retyped copy in `src/` or `mcp/`, and fails if nothing
      renders it. Canaried: changing "not reviewed" to "not reviewed yet" turns
      it red and prints both strings.

      **Both halves now hold.** The run card carries it, and the export built
      for the provenance box above is the generated `.md` this box was waiting
      for — it imports the same constant and `export-checks` asserts the banner
      is present, with a canary proving a file missing it fails verification.
- [x] Exports embed the provenance appendix and it cannot be removed
      `src/lib/answer/export.ts` · `npm run export-checks` — **15 passed · 0
      failed**, five of them canaries.

      **What "cannot be removed" can honestly mean.** Nothing stops someone
      opening a downloaded file and deleting a paragraph, and claiming otherwise
      would be the exact overclaim this sprint's other boxes exist to prevent.
      Two things are achievable and together they are the requirement:

      - **the product cannot produce an export without it** — no flag, no
        option, no code path renders the answer alone, and a test asserts the
        renderer exposes no such toggle, so adding one has to break it on purpose
      - **removing it is detectable** — the appendix carries a sha256 over the
        answer body AND over its own claims, so deleting the appendix, deleting
        the banner, deleting the digest, editing the answer, or rewriting which
        file a quotation came from all stop it verifying. One canary each.

      The digest is computed in a server action rather than the browser: a
      checksum anyone can recompute over edited content is decoration.

      The appendix names the model and its exact API name, every quotation and
      its source, which passages were discarded and why, and states citation
      precision honestly — "no character offsets" on this transport.
- [x] A document whose internal client name disagrees with its project is
      **flagged as a conflict**, never silently resolved
      `src/lib/ingest/contamination.ts` + `0038_document_findings.sql`. Flagged
      in red on the project page under the filename, with the reason spelled
      out. Nothing is resolved for the user — being wrong toward a false flag
      costs ten seconds; being wrong the other way sends one client's
      requirements to another.
- [~] Infrastructure secrets are detected **before** upload — production IPs,
      DB host:port, credential paths, live share links
      `src/lib/ingest/secrets.ts`, run by the drain at EXTRACTION — after the
      bytes are stored, before anything is indexed. **Not literally before
      upload**, and the reason is the corpus itself: the leak this sprint names
      is inside an `.xlsx`, whose text is zipped XML. A browser can hash that
      file before upload (the panel already does) and cannot read it without
      shipping a spreadsheet parser to every browser. So the guarantee on offer
      is *nothing reaches the searchable corpus unflagged* — not that the bytes
      never land.

      **The obvious rule was the worst one.** A standard IPv4 regex returned 122
      distinct "addresses", the most frequent being `6.3.3.2`, `6.3.3.1`,
      `6.3.3.7` — SECTION NUMBERS in Thai requirement documents. A check firing
      122 times, almost all wrongly, teaches people to click through. The rule
      now requires two octets >= 10, and a canary proves a plain regex DOES flag
      those clause numbers.

      Found in the real corpus: `49.0.69.109` and `203.188.34.188` (public
      production addresses in a project plan), `10.10.1.58`, `10.10.1.254`, and
      **90 OneDrive links carrying live access tokens**. Findings truncate at 38
      characters — a share link IS the secret.
- [x] The INSEE/EEC sheet inside GIT's own workbook is caught by the
      cross-client check. **Bulk-uploading that project is a confidentiality
      event on day one if it is not**
      `npm run contamination-checks` — **19 passed · 0 failed**, and the case
      itself: `EEC:21` inside `19.WP-SE-Traceabilities-01_GIT Ommi Channel.xlsx`,
      **1 of 56 documents flagged**.

      A check against the `clients` table could never have caught it: neither
      INSEE nor EEC is a client on file — they are someone else's customers, and
      that is the whole risk. The discriminator is the project's own filenames:
      `MEET`, `COST`, `PLAN` appear in them (document codes); `EEC` and `INSEE`
      appear only in content. Canaried — without the filename filter, 6
      documents flag instead of 1.
- [x] `/usage` shows real numbers from `usage_ledger`
      Live: **$0.3984 across 272 entries**, by step, project and vendor·model.

      WARNING — **the page says, beside the total, that it is not your total
      spend.** Answer generation is not metered: `usageKey()` REFUSES a key built
      from a timestamp or random value, because such a key bills twice on a
      retry, so a metered step needs a persisted row to key on — and a question
      typed into a box has none. Metering it properly means persisting asks,
      which is the `/asks` work this sprint lists as first to cut. A spend page
      that quietly under-reports is worse than none; someone budgets from it.

- [x] **The build plan is a document, not a summary** — `docs/diagrams/karant-flow.html`
      is the standard it is measured against, and it now shares the design
      system: masthead, numbered sections, staged rails, callouts that carry
      meaning, dark mode, and **diagrams that render**.

      Measured on GIT Conf: **17 requirements traced to a quoted clause · 8 open
      decisions · 7 unverifiable quotes discarded · 45 passages read**, and the
      saved file is **3,599,093 bytes** against `karant-flow.html`'s 3,638,409 —
      the mermaid renderer travels with it, so a file opened from `file://` on
      another machine draws its diagrams instead of showing source. Verified in a
      browser: **3 mermaid blocks → 3 rendered SVGs**.

      Every model-written sentence — the orientation paragraph, a phase's exit
      condition, a suggested default — is rendered in a visually distinct block
      that says it is model-written. Prose that reads like the rest of the
      document but rests on nothing is how a suggestion becomes a requirement
      between one meeting and the next.

- [x] **`Re-calibrate`, per project and per document.** The drain reported
      success it had not earned: five documents at `chunked`, every chunk
      unembedded, `attempts 0`, no error, while `claim_next_document` returned
      them on demand and the embedder answered HTTP 200. Four presses of the
      project button embedded **1,825 chunks the drain had called done**, and the
      corpus went to **3,217 chunks · 0 unembedded**.

      Two reporting bugs were found by using it and are fixed:
      it printed `600 chunk(s) embedded` with no "press again" while 1,225 were
      still waiting, because `left` was `needed - embedded` and `needed` is
      capped at the batch size — a bounded read reported as a total, which is the
      silent truncation the button exists to replace. It now COUNTS the backlog
      after the writes. And a single-document run that scanned nothing (no
      extracted text) said "re-scanned"; it now says which.

      The per-row button exists because the project-wide one is bounded and works
      in id order: the file someone just re-uploaded can sit behind hundreds of
      chunks they never touched.

- [x] **Demo Mode**, available only when `NEXT_PUBLIC_APP_ENV != 'prod'` — and
      the **server** decides from its own environment, so the toggle cannot grant
      it. It relaxes exactly two refusals (the coverage gate, and zero surviving
      citations) and nothing else: retrieval still runs, quotations are still
      checked, an invented quote is still discarded. Answers produced this way
      are marked in red. Canaried: `CANARY: without demo mode the same question
      is still refused — absent`.

### Retrieval was returning one passage, and nothing said so

Found while asking why a build plan came back with **zero** requirements.

`search_chunks` and `karant_search` both name their first output column
`chunk_id`. `retrieve.ts` handed the rows back as `as RetrievedChunk[]`, and that
type declares `id: string`. **A cast is a promise, not a check** — so `id` was
`undefined` on every row ever retrieved, and neither TypeScript, nor a test, nor
an error ever said so.

Two things were broken by it:

- the build plan de-duplicated four retrieval probes with `String(c.id)`, so all
  four collapsed onto the key `"undefined"` and the model was handed **one**
  passage out of a 3,190-chunk project
- `cite.ts` rejects a citation whose chunk was not among the retrieved evidence
  with `retrievedIds.has(chunk.id)`. Every id being `undefined`, the set was
  `{undefined}` and **the test could never fail** — the exact thing CLAUDE.md
  calls worse than no check at all

The unit suites could not have caught either: their fixtures build chunks by hand
with a real `id`, so the code under test saw a shape production never produced.
`retrieve.ts` now declares the DB shape as its own type and maps `chunk_id → id`
explicitly, and **`npm run db-checks` check 8** compares the deployed functions'
`proargnames` against what the file reads. Canaried both ways: a bogus expected
column turns it red, removing it turns it green. **9/9 passing.**

After the fix, the same plan on the same corpus: **0 → 19 requirements traced**.

`retrieve()` also used to report an RPC failure through `embedError`, which means
"we searched with one leg" — the opposite of "nothing was searched". Now
`searchError`, and the build plan refuses rather than blaming the corpus for an
empty result.

- [x] **The sprint plan, as a second generated document** — `karant-sprints.html`
      is its standard, and it shares the design system with the build plan
      through one `doc-style.ts` rather than a copied stylesheet.

      Measured on GIT Conf: **6 sprints over 19 traced requirements · 0 covered
      by no sprint · 5 of 35 criteria quote a clause · 8 unverifiable quotes
      discarded**. Rendered and checked in a browser: gantt drew **6 tasks**, 6
      sprint cards, **32 `proposed` chips against 5 quoted criteria**, 3,604,235
      bytes self-contained.

      **The second model call cannot see the corpus.** Call one extracts and
      validates requirements — the same extraction the build plan uses, so the
      two documents cannot disagree about what the client asked for. Call two is
      given only the surviving refs and titles, so it has no passages, therefore
      cannot quote, therefore cannot introduce an obligation no document states.
      The worst it can do is sequence real requirements badly, which a person can
      see. A criterion that attaches a quote anyway is re-validated and stripped
      to `proposed` if the quote is not there, and the attempt is counted where a
      reader can see it.

      The gantt is BUILT from the sprint order and estimates, not asked for: a
      model emitting gantt source gets the date arithmetic wrong often enough
      that the chart would disagree with the table beside it, and mermaid fails a
      malformed gantt by drawing nothing — which reads as "no schedule" rather
      than "broken syntax".

      **A sprint plan over zero traced requirements is refused, not rendered.** It
      would be a schedule for work nobody asked for: the most confident-looking
      wrong document this product could produce.

- [x] **The two documents close the loop: an open decision now names the sprint
      it blocks.** The build plan already listed what the documents never settle
      — stack, hosting, auth, retention. Left there it is a page read once. The
      thing that actually costs a delivery is starting a sprint that cannot
      finish because one of those is still open: the work looks like progress
      right up to the point where it has to be redone.

      Measured on GIT Conf: **6 sprints over 22 traced requirements · 18 of 25
      criteria quote a clause · 0 uncovered · 2 of 6 sprints blocked by 7 open
      decisions · 7 unverifiable quotes discarded**, 3,614,542 bytes.

      The finding it produced is a real one. `S2 — Security Foundation & User
      Management` is marked **Cannot start cleanly** because *"Which
      authentication mechanism will be used for user login?"* is answered by no
      document in the corpus: the SRS requires strong password policy and
      role-based access with Admin and User levels, and never says how a login
      authenticates. A plan that scheduled that sprint as ready would have been
      wrong in the direction that costs money.

      **Two of six, not six of six.** The prompt says so explicitly — "do not
      link every decision to sprint 0; marking everything blocked is the same as
      marking nothing" — and a decision no sprint waits on renders as `no sprint
      waits on this` rather than being hidden. Both indices are validated against
      arrays that exist and an unresolvable link is dropped: a plan reporting a
      phantom blocker teaches people to ignore the real ones.

      Each sprint also lists **the files it must read**, derived from the
      filenames its covered requirements were quoted from — the model has no say
      in it, so the list cannot drift from the coverage table.

- [x] **`npm run plan-checks` — 50 passed · 0 failed.** Both documents had been
      verified only by generating one and reading it in a browser, which proves a
      happy path and nothing else: a good run never produces an uncovered
      requirement, an unverifiable quote, or a missing renderer, so none of those
      claims was tested. Every promise the documents make to a client is now
      asserted against a fixture built to violate it.

      Canaried, and the suite was canaried too: renaming the `proposed — no
      clause states this` marker turns it red (**49 · 1**) and restoring it green
      (**50 · 0**).

      It found a real defect on its first extension. The renderer emitted
      `class="sp bad"` for a blocked sprint and the stylesheet defined `.sp` and
      `.sp.gate` and **nothing else** — so a blocked card kept the ordinary accent
      edge. The chip and the red note still showed, but the card read as ready at
      a glance, which is the reading that matters when somebody is scanning six of
      them. `.sp.bad` added; measured after the fix, the card's computed
      `border-left-color` is `rgb(158, 54, 43)`. A class the stylesheet does not
      define is a marker nobody sees.

      Among the checks: an invented clause is dropped rather than rendered · a
      truncated model reply returns null so the caller says *cut off* instead of
      *malformed* — **and the greedy regex it replaced is run on the same input to
      prove the bug existed** · a requirement no sprint covers turns red · a
      criterion with no quote is marked proposed · a colon in a sprint name is
      stripped from the gantt label, which mermaid would otherwise truncate ·
      changing an open decision or an estimate changes the digest payload, while
      an unchanged plan produces an identical one (no clock leaks in) · both
      documents render from one stylesheet.

      **`plan-validate.ts` was split out of `plan-core.ts` to make this possible.**
      The sweep is rightly `server-only`; quote validation and JSON extraction
      are not, and `server-only` throws the moment a plain `node` script imports
      the module. The rule the split encodes: *a function that decides whether a
      client sees a quotation must be runnable by a test.*

### A Thai finding, from writing the tests

The first fixture asserted that "a quote differing only in whitespace still
matches" by inserting a space into the middle of a Thai clause. **It failed, and
the code was right.**

`flattenQuote` collapses whitespace runs so a clause the source wrapped across
lines still matches the model's one-line copy. It does not make whitespace free —
and in Thai the distinction is sharper than in English, because **Thai does not
separate words with spaces**. A space inserted where the document has none
produces a string the document does not contain, and refusing it is correct: a
quotation the reader cannot find in their own file is exactly what these
documents must never print.

Both cases are now checks: the wrapped-source case passes, the inserted-space
case is a canary.

`CLAUDE.md` said `db-checks` ran **6** checks. It runs **9** — counted, not
read. Corrected there.

- [x] **Attachments on a question** — reference material, explicitly not corpus.

      A file attached to a question is read by the same extractors the ingest
      worker uses, joins the evidence, and may be quoted. It is **not** an upload:
      nothing is written to `documents`, `chunks` or storage, no colleague can see
      it, and **it does not satisfy the coverage gate** — attaching a contract to
      one question does not put that contract in the project, so the next person
      to ask would still be told it is missing.

      Verified live. Asked a question only the attachment could answer, against
      GIT Conf: **9 passages (8 corpus + 1 attachment)**, and the answer said, in
      its own words, that the project's documents do not contain CR-4471, that
      the claim rests on the attached file, that *"this attachment is not part of
      the project's own documents, and your colleagues cannot see it"*, and that
      it could not verify the claim against the indexed files. Citations from an
      attachment render with an `attached by you` chip and **no link**, because
      there is no indexed document to open.

- [x] **Output language** — English (default), Thai, or the question's language.
      Changes the PROSE only. A quotation and a filename are reproduced verbatim
      in the document's own language in every branch, and the rule is restated in
      each rather than shared: a translated quote would destroy the reader's
      ability to match it against their own disk, and `cite.ts` would drop the
      citation anyway because a translation is not present in the passage it
      claims to come from.

- [x] The `i` popover **flips**. It always opened downward, which was invisible
      until `/ask` pinned its composer to the bottom of the viewport — then the
      model picker's explanation opened straight off the screen with no scrollbar
      to reach it. Placement is decided from the BUTTON's rectangle at click
      time, not the panel's after render, because measuring the panel means
      opening it wrong and moving it.

### Cut first if late
`/asks/[id]`. Nothing raises an ask until Phase 2 — but build the read-only view
so the escalation path is not a surprise later.

---

## S7 — Two interface languages

**Requested 2026-08-04.** An EN/TH switch for the whole interface — text,
headings, buttons, explanations. Not the corpus, and not the answers: those are
already governed by the answer-language picker S5 built, and a quoted clause is
never translated in any of it.

### Why this is not "just add a dictionary"

`CLAUDE.md` said, as a non-negotiable, that **every user-facing string in `src/`
is English**, enforced by a guard that fails on any Thai character under `src/`.
Shipping Thai in the interface means Thai in the tree, which the guard refuses —
correctly, for the reason it was written: a Thai literal in a component is a
hard-coded label that slipped in, not content.

The rule was **aimed rather than relaxed.** `no-thai-in-ui` now excludes
`src/messages/` and nothing else, so a Thai string in a `.tsx` still fails.
Canaried both ways on 2026-08-04: Thai added to a component turns it red, Thai in
`th.json` does not. `CLAUDE.md` §"The interface has two languages" records the
amendment out loud rather than leaving the old sentence to be discovered as
false.

### Exit criteria

- [x] **`src/lib/i18n/`** — `config.ts` (locales, cookie, `asLocale`),
      `dictionary.ts` (`server-only`; `getT`, `translateWith`, `messagesFor`),
      `provider.tsx` (client; `I18nProvider`, `useT`, `useLocale`). Both JSON
      files are **statically imported**, so a missing or malformed translation is
      a BUILD error rather than a blank on somebody's screen. Fallback is
      per-KEY, not per-file — a part-translated screen reads awkwardly, a screen
      printing `nav.spend` is broken
- [x] **A cookie, not a URL segment.** `karant-locale`, 1 year, not `httpOnly`
      because it carries no authority and `asLocale()` narrows anything else to
      `en`. A `/[locale]/…` segment would mean rewriting middleware, which
      already decides auth on `pathname`, holds `PUBLIC_PATHS`, preserves
      `?next=` and rescues the recovery `code` — four things that must not move
      to add a language menu
- [x] **`LanguageSwitcher`** — two buttons, not a `<select>`: at two options a
      select costs a click to discover what the choice is. Each is labelled with
      the language's OWN name (`English`, `ไทย`), never translated — a reader
      stranded in a language they cannot read needs to recognise their own.
      `aria-pressed`, because this is a toggle over a set, not navigation
- [x] **Rendered in both places the sidebar exists.** The desktop footer, and a
      second copy inside the mobile strip — the `hidden md:block` footer is not
      rendered below `md`, which left a phone user no way to change language at
      all. One control twice beats a reader who cannot reach the thing that
      fixes what they cannot read
- [x] **Every user-facing string migrated** — 26 components and pages, 10 server
      actions, 1 API route, and the shared password policy. ~640 keys. Server
      components take `await getT()`; client components `useT()`; server actions
      call `getT()` in the request scope
- [x] **Data values are not labels.** `status`, `doc_type`, `asks.reason`,
      `FileState`, the role ladder — each carries a `labelKey` beside the value
      Postgres stores. An unknown value prints RAW: an unlisted status is a
      schema change, and inventing wording for it would hide that
- [x] **The shared password policy returns keys, not sentences.**
      `PasswordProblem = { key, vars }`. That module runs on both sides and
      neither may hold the wording — the server has `getT()`, the browser has
      `useT()`, and they are different functions. Same for
      `stale-deployment.ts`, which is imported by client components
- [x] **`npm run messages-checks` — 8 passed · 0 failed.** Key parity in BOTH
      directions, no empty Thai value, every `{placeholder}` surviving
      translation, and the config sanity checks. The reverse direction is the
      dangerous one: a typo'd Thai key falls back to English silently, forever,
      and reads as a pending translation rather than a bug
- [x] **Two new guards, canaried.** `no-hardcoded-ui-string` (a sentence in JSX)
      and `no-hardcoded-ui-attribute` (a literal `placeholder` / `title` /
      `aria-label` / `label`). Both deliberately narrow — a rule wide enough to
      catch every string would fail on `className`, `href`, a Postgres error
      code and a model id, get muted, and then catch nothing. Broken on purpose
      2026-08-04, watched go red, restored. `npm run guards`: **19 passed · 0
      failed · 4 skipped**
- [x] **Verified live, both directions.** `curl` with and without
      `Cookie: karant-locale=th` on `/login`, `/signup`, `/forgot-password` and
      `/reset-password`: `<html lang>` follows the cookie and the rendered `<h1>`
      changes (`Sign in` → `เข้าสู่ระบบ`, `Reset your password` → `ตั้งรหัสผ่านใหม่`,
      `This link cannot be used` → `ลิงก์นี้ใช้ไม่ได้`). That covers both halves
      of the mechanism — the server path and the client provider.

      **An earlier grep for this was misleading and is recorded so nobody
      repeats it:** searching the response for Thai matched the serialized RSC
      dictionary payload, which is present in EVERY response regardless of
      locale. Match the rendered `<h1>`, not the page source
- [x] `npm run verify` — thai · zip · ingest · guards · typecheck · build ·
      bundle, all green. `gate` 31 · `cite` 18 · `answer` 37 · `plan` 50 ·
      `export` 15 · `messages` 8, all 0 failed

### Fixed on the way

- **The document pager dropped the filename filter.** `?page=2` carried no `q`,
  so paging through a filtered list silently widened it back to every document —
  the second page answered a different question from the first. Now
  `pageHref()`, which keeps `q`
- **`/usage` still said "Ask the corpus"**, renamed to "Ask KarantAI" a day
  earlier. Corrected in both dictionaries
- **`admin.roles.{junior,senior,manager,admin}` duplicated `roles.*`** — two
  keys for one word drift the moment somebody edits only one. Dropped
- **`s1-http-checks.mjs` went 8-for-8 red on CI, against a guard that was
  working.** Worth reading in full, because the check hid its own defect for
  months and the interface dictionary only exposed it.

  `resolvedNext()` tried a double-escaped regex first and fell back to
  `html.indexOf("signin")` — the bare WORD — plus a 400-character window.

  Both halves were wrong. The flight payload is escaped ONCE, not twice: zero
  double-escaped `mode` markers exist, in either locale, so the "primary" regex
  had **never matched in the life of this check**. Every green run had come from
  the fallback. Then the dictionary moved into the payload carrying
  `auth.signUp.alreadyRegistered` = *"Try sign**ing** in instead."* — six
  letters that land ~11,000 characters before the real prop. The window scanned
  the wrong region, returned null, and eight cases went red.

  **The open-redirect guard was never broken.** Verified by hand first: every
  hostile input still resolved to `/projects`. A disproof run in Thai was
  supposed to clear the collision and did not — which is how the second fact
  surfaced, that `I18nProvider` ships the English dictionary as the per-key
  `fallback` in EVERY locale, not only English.

  Now anchored on `\"mode\":\"signin\"` — a prop-shaped marker that cannot occur
  inside a translated sentence. Re-canaried: `safeNext` reverted to a
  pass-through still turns 5 of 8 red, and the failure now names the leaked
  value (`https://evil.example/steal`) instead of "could not read". A check that
  can only report its own confusion is worth less than one that reports the
  breach.

### Not done — each a decision, not an oversight

Every one of these was found by a scanner that was itself canaried. The first
version of that scanner reported **0 remaining** and was wrong: its character
class was `[^"\\]` written in a non-raw Python string, so the `\]` escaped the
bracket and the class never closed. It matched nothing, including a sentence
planted on purpose. **A scan that finds nothing has not proved the tree is
clean until you plant something and watch it find that.**

- **The MCP server's 26 output strings stay English.** They are read by an AI
  client, not by a person, and the locale cookie does not exist over stdio
- **Model prompts stay English** — `plan-core.ts`, `sprint-action.ts`,
  `answer.ts`, `images/caption.ts`, `ocr/vision-ocr.ts`. They instruct a model,
  not a reader, and two of them instruct it specifically about how to handle
  Thai. Translating a prompt changes behaviour, not presentation
- **`AI_DRAFT_BANNER` stays English and verbatim.** `CLAUDE.md` is its
  authority and `guards.mjs` compares the two byte for byte
- **`provider-notice.ts` stays English.** The acknowledgement is recorded
  against `PROVIDER_NOTICE_VERSION`; two texts under one version would mean the
  audit row cannot say which one the administrator actually read
- **49 prose fields in `catalogue.ts` and `file-types.ts` stay English** —
  `note`, `holdReason`, `purpose`, `costNote`, `caveat`. ~9,200 characters of
  measurement records ("22.0% CER / 86.8% overlap on clean pages", "$0.2585
  through OpenRouter") and data-processor statements ("OpenRouter receives the
  document text and routes it to the model provider — that is TWO processors
  for one call"). A loose Thai rendering of either is a compliance or
  procurement error rather than a wording one, and they render on `/admin`,
  which is admin and owner only. **Mechanically this is one pass** — the
  extraction script generated the keys and the English side already; only
  faithful Thai is missing. Raised rather than rushed
- **Strings STORED in the database are unchanged, and this one needs a
  decision.** `document_findings.advice`, the sniff `note`, the cascade
  `reason` — these are written at ingest and read back later. Translating them
  at write time bakes in whichever locale the person who uploaded the file
  happened to have, which is worse than English: the reader cannot change it.
  The fix is to store a KEY and translate at render, which rewrites rows that
  already exist. `CLAUDE.md`: *if a task appears to require changing existing
  data, stop and raise it.*

---

## S8 — Getting people and machines in, without a DBA

**APPLIED AND VERIFIED 2026-08-06** against `karant-stage`, via
`npm run db:push && npm run db:types`. `npm run connect-checks` — 19 checks —
passes, `db-checks` still 9/9, `verify` green. The section below was written
while it was unapplied; the boxes are ticked only because a command was run.

### Why both halves of this sprint exist

Two dead ends found the same week, both with the same shape: the database
already allowed the thing, and no interface reached it.

- **`KARANT_MCP_ACCESS_TOKEN` was a Supabase access token pasted by hand.** It
  expires in about an hour. Measured 2026-08-06: the one in the repo had been
  dead for 2,485 minutes and `mcp-checks` failed six of ten. The failure mode is
  the dangerous part — a stale token does not error, it returns EMPTY, so an AI
  client reports "this project has no documents" about a fully indexed corpus.
- **`/admin/members` could not add a member.** 0004 gave `org_members` an INSERT
  policy in 2026-07 and nothing ever called it. The page's own empty state said
  "add them to this org and set their role here", and *here* had no such
  control. The only working path was SQL typed as `postgres`, which carries
  BYPASSRLS — the credential this schema exists to avoid needing.

### 0039 — self-service MCP credentials

- [x] `mcp_connections`, RLS enabled AND forced, agent barred by a RESTRICTIVE
      policy, `refresh_token` unreadable — `has_column_privilege('authenticated',
      …,'refresh_token','SELECT')` returns **false**, with a canary proving
      `label` still returns true so a whole-table revoke cannot masquerade as a
      pass
- [x] `mcp_heartbeat()` / `mcp_revoke()` — `authenticated` only, zero anon
      EXECUTE surviving `karant_lock_down_routines()`, both SECURITY DEFINER
      with `search_path` pinned
- [x] heartbeat behaviour proven against forged claims in a rolled-back
      transaction: a live connection reports not-revoked and persists the
      ROTATED token; an unknown id and a revoked row both report revoked; and
      the two canaries that matter — **another user's heartbeat is reported
      revoked rather than honoured, and it cannot overwrite the stored token**
- [x] `/mcp` page, panel, actions, nav entry, 72 keys in both dictionaries
- [x] `mcp/index.mjs` accepts `krnt_v1.…`, refreshes on a 2-minute margin,
      heartbeats after every refresh and exits on `revoked`. Verified: a
      malformed token is refused by reason, a missing one names the new
      variable, and the legacy path still handshakes and lists all seven tools

**The exchange-endpoint design was written and abandoned on a measurement.** A
`krnt_…` token posted to an endpoint needs a lookup function callable by `anon`,
and `db-checks` check 7 asserts ZERO anon EXECUTE grants on anything we own —
a door 0008, 0009 and 0011 were spent closing. Reopening it for convenience was
not on the table, so the exchange moved to where a session already exists: the
MCP server refreshes against Supabase directly and CHECKS IN as the signed-in
user. The constraint made revocation stronger — a client that cannot reach
Karant cannot refresh, so it fails closed rather than running unsupervised. The
cost is that a revoke bites within the hour rather than instantly.

Re-authentication is required to issue one, for a reason beyond step-up:
Supabase rotates refresh tokens within a session family, so handing the MCP
server the BROWSER's token would have the two rotating against each other, and
the symptom is the person being signed out of the web app an hour after pairing
a laptop.

### 0040 — adding a member from the UI

- [x] `org_add_member_by_email()`, restating 0004's predicate because SECURITY
      DEFINER runs as the owner and the policy would not otherwise apply
- [x] `AddMemberForm` on `/admin/members`, role list filtered to what the caller
      may actually grant
- [x] `members.onlyNote` corrected — it described a control that did not exist

**There is no picker, and that is the feature.** 0007 restricts `profiles` to
people who already share an org with you, because a profile carries an email
address and one Supabase project holds every client of this product. A dropdown
of addable users would be a directory of other software houses' staff.
`not_available` therefore covers no-such-account, unconfirmed-invite AND
belongs-to-another-org as one answer; separating them would leak "does this
person have a Karant account, and where do they work" one guess at a time.

### 0041 — the bug 0039 shipped, and the check that found it

0039 called `revoke select (refresh_token)` "the load-bearing line of this file"
and was right about the stakes and wrong about the mechanism. It ran

```sql
grant select, insert, update, delete on mcp_connections to authenticated;
revoke select (refresh_token) on mcp_connections from authenticated;
```

A table-level `GRANT SELECT` covers every column. A column-level `REVOKE` only
narrows COLUMN grants — it cannot punch a hole in a table-level one. Postgres
accepted both statements, `db push` reported success, and **a live refresh token
was readable by `authenticated` through PostgREST**. Any XSS on any page would
have been a permanent account takeover rather than a session-length one — the
exact outcome 0039's comment said it prevented.

Found within minutes, and only because the first thing written after the push
was a check that asks the database rather than the migration:

```
has_column_privilege('authenticated','mcp_connections','refresh_token','SELECT')
  -> true    before 0041
  -> false   after
```

0041 revokes the table-level grants and enumerates the readable columns instead,
so the secret is excluded by never being included. UPDATE is narrowed the same
way to `label` and `revoked_at`, so a client cannot clobber its own credential.

**This is "reviewed is not runs" with one more turn of the screw: a migration
that RUNS is still not a migration that DID WHAT IT SAID.** The only evidence
that counted came from asking the database afterwards.

- [x] `npm run connect-checks` — 19 checks, two of them canaries whose failure
      would mean the revoke hit the whole table

### 0042 / 0043 — join requests

**APPLIED AND VERIFIED 2026-08-06.** `npm run connect-checks` — 32 checks, all
passing, thirteen of them for this feature and five of those canaries.

A newcomer signs in and picks one of two doors instead of being handed the one
that makes an empty second tenant.

- [x] `org_join_requests` — RLS enabled and forced, agent barred, SELECT
      column-enumerated (0041's habit, cheaper than the incident), and a PARTIAL
      unique index so a denial does not block a second attempt. The commonest
      reason for a denial is that the admin did not recognise the name yet
- [x] **No INSERT or UPDATE policy for the request itself.** An INSERT policy
      would need the requester to supply `org_id`, and knowing an `org_id` means
      first resolving a slug — the exact lookup this design withholds. Writes go
      through two functions; only `withdrawn` is reachable by policy
- [x] `org_request_join()` answers **`sent` whether or not the slug exists**.
      Proven: a real slug returns `sent` and creates a pending row; a
      nonexistent one returns `sent` and creates nothing. Facts about YOURSELF
      are still distinguished — `already_member` leaks nobody
- [x] `org_pending_join_requests()` — a function, not a view, because 0007
      restricts `profiles` to people who already share an org and a pending
      requester by definition does not. Gated on the same predicate as
      approving, so seeing the queue and acting on it are one permission
- [x] `org_decide_join()` — **admin and owner only.** Restates 0004's two rules
      because SECURITY DEFINER runs as the owner and the INSERT policy on
      `org_members` does not apply. Managers were proposed as approvers and
      declined; 0004 stands unamended
- [x] Onboarding offers create-or-join and shows a waiting state instead of the
      form once a request is in flight; `/admin/members` carries the queue with
      a role picker filtered to what the approver may actually grant

### The bug 0042 shipped, and why calling a function is the only real check

0042 used `set search_path = ''` — every reference schema-qualified, which is
the strict and apparently correct posture. It failed on the first call:

```
ERROR 42883: function karant_claims() does not exist
  SQL function "is_agent" during inlining
```

Postgres INLINES a simple `LANGUAGE sql` function, and **an inlined body is
parsed in the CALLER's search_path**. `is_agent()` is one line that calls
`karant_claims()` unqualified — correct everywhere except inside a function with
no search_path. Writing `public.is_agent()` does not help: the qualification
resolves the call, and it is the body that then fails.

Measured across the helpers this schema uses:

```
can_manage_permissions  sql  search_path=public, pg_temp  -> not inlined, fine
karant_clearance        sql  search_path=public, pg_temp  -> not inlined, fine
is_org_member           sql  search_path=public, pg_temp  -> not inlined, fine
role_rank               sql  (none)  -> inlined, but its body calls nothing
is_agent                sql  (none)  -> inlined, body calls karant_claims()   <-
```

**A `search_path = ''` function may not call a SQL helper that has no SET clause
of its own.** 0043 moves `org_request_join` to `public, pg_temp`, which is what
0001 and 0004 already use for definer functions that lean on helpers.

### Why the pairing round-trip cannot be tested headlessly — measured

Every layer below the UI is verified: schema, column grants, SECURITY DEFINER
predicates, RLS policies, enumeration-resistance, cross-tenant isolation. The one
untested link is the chain itself — a real session, packed into `krnt_v1.…`,
unpacked by `mcp/index.mjs`, refreshed, heartbeated, and answering a tool call.

That was attempted rather than assumed. A throwaway org, user (bcrypt password
via `pgcrypto`) and membership were created, and sign-in refused:

```
POST /auth/v1/token?grant_type=password
  400 captcha_failed — "captcha protection: request disallowed (no captcha_token found)"
```

**Supabase captcha protection covers sign-IN, not only sign-up.** No Turnstile
token can be produced outside a browser, and the only ways around it are both
refused here: the admin API needs the service-role key, and disabling captcha
means weakening a live project's auth posture to make a test pass.

Worth knowing for later: `grant_type=refresh_token` is NOT captcha-gated —
measured separately, it answers `400 Refresh token is not valid` rather than
`captcha_failed`. So the refresh-and-heartbeat half is reachable from a script
the moment ONE valid refresh token exists; only minting the first session needs
a browser.

If this ever needs to run in CI, the route is Turnstile's always-pass test keys
(`1x00000000000000000000AA`) on a separate Supabase project — not on this one.

> 2026-09-05: Turnstile removed by driver ruling (racing-Nordize seat);
> signup/login/forgot ship without captcha. Supersedes the 2026-08-28
> login-only bypass and the #101 restore tripwire.

**The fixture cleaned itself up, and that was checked rather than trusted:** 0
rows left behind, and `org_members` still carries its 6 enabled triggers, which
the teardown disables and re-enables. A leaked auth user would be worse than a
failed test.

### Invariants 17–23 have now been run — 23/23

`rls-test.mjs` defined 23 and the last recorded run was **16/16 on 2026-07-31**.
Seventeen through twenty-three were written after that run and had never been
executed once — defined, invoked from `main()`, and unexercised. A written test
nobody has run is a claim, not evidence, and this repository says so about
everything else.

Run 2026-08-06 with both interlocks supplied per-command, never from
`.env.local`: **23/23 passed.** Nothing needed fixing, which is the outcome
worth recording precisely because it was not knowable beforehand.

What 17–23 cover, and why they are not redundant with `connect-checks`:

| | |
|---|---|
| 17–19 | `write_document_chunks` — converges on re-run and drops surplus ordinals; refuses a `char_length` mismatch and unsegmented Thai (`22023`); an agent write and a cross-org write both `42501` |
| 20 | the coverage gate answers all four states **and closes the `ready=TRUE` trap** — a project with no commercial documents where `check_coverage().ready` is `true` while a commercial question is still refused |
| 21 | the gate refuses a project the caller cannot see — a gate that answered would leak the project's shape |
| 22–23 | classification sets sensitivity, **never overwrites a human label**, and cannot be run across a tenant boundary |

**The blast radius was measured, not assumed.** The suite deletes by fixed UUID —
two test orgs (`0a000000-…`, `0b000000-…`) and six test users — and truncates
nothing. A census of everything it should not touch was taken before and after:
2 orgs · 5 projects · 57 documents · 3,124 chunks · 272 ledger rows · 6 enabled
triggers on `org_members`, **all unchanged**. The trigger count is in there
because the script disables three triggers during teardown, and a crash between
disable and enable would leave the schema quietly weakened.

### Cross-tenant isolation, for the doors 0039–0045 added

A stranger who belongs to no organisation is the easy case — they hold no
permission anywhere, so almost any policy refuses them. The case this product is
SOLD on is an ADMIN OF ANOTHER SOFTWARE HOUSE, who legitimately holds
`can_manage_permissions` in their own tenant and must hold nothing in yours.

`connect-checks` now builds a whole second tenant inside a rolled-back
transaction — its own org, its own owner — and attempts every door from inside
it. The first assertion is that the fixture is NOT INERT: the rival really does
hold `can_manage_permissions` in their own org. Without that, every refusal
below could be passing because the fixture holds no power at all, and the suite
would read as proof of isolation while proving nothing.

- [x] cannot see our `mcp_connections`
- [x] cannot read our join queue, by table OR through
      `org_pending_join_requests()`
- [x] **cannot approve someone into our organisation** — `not_admin`, and no
      membership row appears afterwards
- [x] **cannot add themselves to our organisation** via
      `org_add_member_by_email()` — the other door into a tenant, and the one
      that would be easiest to forget
- [x] the whole rival tenant rolls back, leaving nothing behind

### The tests were weaker than their own labels — corrected

`connect-checks` connects through `DIRECT_URL`, which authenticates as
`postgres`. That role carries **BYPASSRLS**. Setting `request.jwt.claims`
impersonates a user for `auth.uid()` and leaves every policy switched off.

So everything asserted about the SECURITY DEFINER functions was honest — they
enforce with an explicit predicate and would pass with RLS disabled — and
**nothing had ever exercised the RLS policies on the two new tables**, while
labels like "a stranger reads nothing" implied otherwise.

Measured before fixing, on a real `mcp_connections` row:

```
stranger, claims only  -> 1 row   RLS not applied
stranger, role assumed -> 0 rows  RLS applied, correctly hidden
```

The policies were right. The test was not testing them.

- [x] `asUser` now does `set_config('role','authenticated',true)` as well as the
      claims, and puts the role back afterwards so setup statements keep theirs
- [x] seven policy-level checks added, with savepoints because two of them
      EXPECT a permission error and an aborted transaction would poison the rest
- [x] the two that matter most prove 0041 at the layer a real request hits:
      **not even the owner can `select refresh_token`**, and cannot `update` it
      either — both `permission denied for table mcp_connections`

**The general rule, now in CLAUDE.md:** a check that reaches Postgres as
`postgres` and sets only the claims is testing functions, not policies. It is
the same failure as a green check on a dead code path — it cannot fail for the
reason its name gives.

### 0045 — the enumeration hole 0042's own test could not see

0042 makes `org_request_join()` answer `sent` for a slug that exists and one
that does not, and `connect-checks` proved exactly that. The check was correct
and it measured the wrong moment.

A correct slug also created a pending row, and `join_req_sel_own` lets the
requester read their own rows. So the RESPONSE was identical and the resulting
STATE was not:

```
guess a slug -> revisit /onboarding
  "Waiting for approval"   -> that organisation exists
  the join form again      -> it does not
```

Withdraw, repeat, and one account walks the namespace of a product whose
customer list is the thing being protected.

- [x] a row is written for EVERY request, `org_id` NULL when nothing matched.
      The waiting screen is identical either way
- [x] an unresolved row is invisible to every approver —
      `org_pending_join_requests()` filters on `org_id = p_org_id` and NULL
      matches no organisation. Canaried
- [x] one pending request PER PERSON, not per organisation. The old partial
      index was `(org_id, user_id)`, and NULL never equals NULL in a unique
      index, so unresolved rows would not have deduplicated at all
- [x] the waiting screen names the SLUG THE PERSON TYPED, never the
      organisation. An earlier version tried to name the org and could not:
      `orgs` is member-only (0001) and the embedded join returned NULL every
      time — measured. Fetching it with a definer function would have worked and
      would have re-opened this hole
- [x] `connect-checks` now asserts the resulting STATE, not the return value.
      That is the check that would have caught this

**The lesson is narrower than "test more".** The property was "these two cases
are indistinguishable", and the test asserted it about the one surface that was
easy to assert about. Ask where else the difference could show up — a row, a
screen, a timing, a second request — before believing a response-level check
proved a system-level property.

### 0044 — `is_agent()` gets its own SET clause

Raised in 0043, decided 2026-08-06, done here. It edits a function 0001 defines
and 66 call sites across 25 migrations depend on, so it is its own migration and
0001 stays the record of what originally shipped. `create or replace` keeps the
OID; every policy references the same function afterwards.

**The cost was measured, not assumed** — 0003 says of a neighbouring function
"PERFORMANCE NOTE — measure this, do not assume it", and losing inlining touches
every query because `is_agent()` sits in a RESTRICTIVE policy on nearly every
table. 12 runs each, as an authenticated user, median:

```
                  inlinable    with SET
count chunks       417.9 ms    440.5 ms   +22.6  +5.4%
count documents    254.4 ms    261.6 ms   + 7.2  +2.8%
list projects      252.9 ms    258.0 ms   + 5.1  +2.0%
```

Reproducible — the minimums track the medians within 3 ms. About 250 ms of each
figure is the round trip to a remote pooled database, so the server-side share
is smaller than it looks, and it is still a real cost on every RLS-filtered read.

- [x] the cage still answers correctly: `false` for a plain user, `true` for a
      principal carrying a `run_id`. Both canaried — a version that always
      returned false would switch the cage off while every policy stayed present
      and looked correct
- [x] a `search_path = ''` function can now call `is_agent()`, proved with a
      throwaway `pg_temp` probe rather than by reasoning about it

**This is the second time in two days that a migration applied cleanly and did
not do what it said** — 0039's column revoke was the first. Both were caught by
checks that ASK THE DATABASE rather than read the DDL, and 0042's was caught
only because `connect-checks` calls each new function instead of asserting it
exists. Asserting existence would have passed.

---

---

## S9 — The Software Factory, and the runner that does not exist yet

**APPLIED AND VERIFIED 2026-08-06/07** against `karant-stage` via
`npm run db:push && npm run db:types`. Migrations `0046`–`0051`. Six new check
suites — `org-checks` 15, `factory-checks` 27, `gate-engine-checks` 40,
`zip-checks` 15, `requirements-checks` 17, `bundle-checks` 28, `runner-checks`
20 — plus `db-checks` 9/9, `plan-checks` 50, `messages-checks` 8, `guards` 19,
typecheck clean. Every box below was ticked from a command, and several were
ticked only after the check that would have caught the bug was written.

`docs/spec/FACTORY.md` is the reference for this sprint. `docs/spec/RUNNER.md` is the
design for the half that is NOT built. Read those; this section is the record of
what happened.

### Why this sprint exists

**Two thirds of it was already in the schema and nobody had written it down.**
`runs.workflow_row` holds six values — the production lines — and
`runs.current_function` holds eleven, wired to a dot ribbon on `/agents`.
Grepped 2026-08-06: **zero hits in `PHASE-1.md` and zero in this file.** A
concept designed, encoded in a `CHECK` constraint, wired to a UI, and never
described. `FACTORY.md` is where it now lives.

**And the database had been multi-org since `0001` while the app had never
believed it.** `org_members` has primary key `(org_id, user_id)` and
`karant_whoami()` returns one row per membership with no `LIMIT`. Twelve call
sites took `whoami?.[0]` from a function with no `ORDER BY`, so "row zero" was
whatever Postgres returned. The worst wrote `ai_settings` for an arbitrary org
while `0006`'s append-only audit recorded it as deliberate.

### 0046 — multi-org prerequisites

- [x] `run_events.type` gains `gate.opened`; constraint name read from
      `pg_constraint`, not guessed
- [x] `visible_project_ids(uuid)` as an **overload** — the zero-argument version
      is referenced by policies and was left untouched
- [x] `karant_whoami()` ordered on `(o.name, o.id)` — name alone is not enough,
      two orgs may share one — and calling the overload so each row reports its
      OWN project count instead of the union repeated N times
- [x] no `SET search_path` added to `karant_whoami()`: it is not SECURITY
      DEFINER, so `0044`'s hazard does not apply, and adding one defeats
      inlining at a cost `0044` measured rather than assumed
- [x] `karant-org` cookie and `getCurrentOrg()`, modelled on `getLocale()`.
      **The cookie carries no authority** — `pickOrg` narrows it against
      `karant_whoami()`'s rows exactly as `asLocale()` narrows to `en`
- [x] all **twelve** row-zero sites converted, and the four union counts
      (`asks` badge, projects, clients, connections)
- [x] the three API routes take their org from the **project or document row**,
      not the cookie. A request naming a project is a request about that
      project's org: that is a fact, the cookie is a preference, and they can
      disagree

**"Six call sites" was wrong; there are twelve.** The grep behind that number
ended in `| head`, which truncated at ten lines. The four it hid were the four
that mattered: two write `org_id` into a row and two choose an R2 key prefix.
**A truncated search reads exactly like an exhaustive one.**

### 0047 — the factory's own objects

- [x] `run_gates` — the eight human gates. **The only table in this schema whose
      agent cage has NO escape clause**, and that difference is the entire
      reason it is not a column on `runs`
- [x] `runs.stage` deliberately does not exist. `0008` grants table-level UPDATE
      on `runs` and its cage lets an agent write its own run, so the column
      would have been model-writable — `current_function` with fewer values,
      and decoration
- [x] `workflow_artifacts` with **column-level UPDATE** on `(validation,
      validated_ok)` only: a table grant would leave the policy as the only
      thing between a caller and rewriting `sha256` on a released artifact
- [x] `factory_switch` + audit. **Not in `ai_settings`**, whose `CHECK` requires
      `model_id ~ '^[a-z0-9][a-z0-9._-]{1,63}$'` — storing `'off'` there is a
      lie the shape check happens to permit
- [x] `factory_is_open()` read by `run_gates`' INSERT **policy**, so maintenance
      refuses in the database. A band that only recolours lets a stale tab start
      work
- [x] `user_preferences.guidance`, **not** `profiles.guidance`: `0007` revokes
      write on that table on purpose
- [x] behavioural: a senior CAN open a gate; an agent cannot even on its own
      run; a junior cannot; nobody opens one in another person's name; none can
      while the factory is closed — each with a canary, in a rolled-back
      transaction

### 0048 — traced requirements and generated tests

- [x] `run_requirements` + `run_tests`, `result` defaulting to `'not_run'`
- [x] **not** `test_cases`/`traceability`, which `RUNNER.md` first specified.
      Those hold what the CORPUS says; a generated row there is `FACTORY.md` §9
      through a different door. `write_test_cases()` also opens with a delete on
      `document_id`, so generating into it would have destroyed extracted rows
- [x] `run_tests.result` shares `test_cases.result`'s five values, verified
      against `pg_constraint`
- [x] `expected` is not updatable after a verdict; only `result`, `ran_at`,
      `ran_by`, `output_excerpt` are grantable
- [x] gate 3 traces from the corpus and writes one test per requirement.
      Uncovered requirements are **returned, not swallowed**; `UNTESTABLE`
      counts apart from covered, because that is a finding about the client's
      document

### 0049 — runners

- [x] `runners`, `runner_jobs`, `is_runner()`, `runner_claim_job`,
      `runner_post_result`, `reap_stale_runner_jobs`
- [x] **the ceiling** — a runner's member is `junior` with no project
      assignments, so `visible_project_ids()` returns `{}` and the corpus is
      unreachable EVEN IF THE CAGE IS NEVER ENGAGED
- [x] **the cage** — a forged `runner_id` claim makes an owner who could see a
      job see nothing. It only ever subtracts
- [x] a person cannot write a job result by hand. `14 tests passed` must name
      the machine that reported it
- [x] the queue copied from `0015`: `for update skip locked`, oldest first,
      `karant_max_attempts()`, a reaper

### 0050 / 0051 — attachments, going back, and three silent writes

- [x] `run_attachments` — never chunked, never embedded, never retrieved, never
      quotable. Text via `extractDocument`, and a file yielding none says so
- [x] going back deletes everything at or after the target gate and says so
      before it is pressed; `gate.reopened` marks which visits were a change of
      mind
- [x] `run_events` gains an INSERT policy and grant. **It had neither from
      `0001` until `0051`, and the table held ZERO ROWS across the database** —
      every `gate.opened` since `0046` was discarded, and an audit trail was
      `0046`'s entire justification
- [x] `workflow_artifacts` gains DELETE. Without it, going back destroyed
      nothing while the interface reported that it had
- [x] the checks **count `rowCount`**, canaried by revoking both grants and
      watching them go red

### What using it found that no check did

Nine defects, all mine, none caught by 246 passing checks:

| found | why no check saw it |
|---|---|
| Downloads did nothing — R2 serves `application/xml` with no Content-Type, and `<a download>` is ignored cross-origin | a browser behaviour, not a code path |
| `greeting .html` accepted | a space is a legal filename character |
| "Download folder" returned `README.md` | the button keyed on the STAGE, not the artifact's TYPE |
| Repacking threw a crash page | a derived name inherited a legacy filename the new rule refused |
| `.maybeSingle()` — twice | errors on multiple rows; an application writes three |
| **Gate 4 invented SOW clauses** while 17 traced requirements sat in the database, and Validate passed it with seven green ticks | every check asked what the file CONTAINS, none asked whether it was grounded |
| `run_events` / `workflow_artifacts` writes | **PostgREST reports a write RLS refused as a success affecting zero rows** |
| The attachment PUT signed `bytes.toString("binary")` and sent the buffer | the one that DID surface, because it was not a database write |

The fabricated document is the one to remember. **It is the failure this product
exists to prevent, produced by this product, and rendered as a pass.** Gate 4
now builds FROM the traced requirements and gate 5 asserts each clause appears
verbatim — 17 checks that would have caught it.

### Proved by running it

- [x] `GIT Conf`, a real Thai government SOW: **17 requirements traced, 17 tests
      written**, every citation resolving to a real chunk and every quote found
      verbatim in it, 3 flagged untestable. Eight gates, `$0.0788`
- [x] a calculator: three files from one brief, **7 × 8 = 56** in a browser,
      `$0.0181`, no runner involved
- [x] an attachment carrying three requirements absent from the brief —
      `Nordize Calculator`, `√`, `%` — all three in the build
- [x] the archive opens in the ingest reader, in Python's `zipfile` with every
      CRC valid, and in a browser that downloaded it

### Deliberately NOT built

- **`RUNNER.md` steps 3–6** — the daemon, the sandbox transport, the honesty
  amendment, gate 5 going asynchronous. Until these land every verdict reads
  `not_run` and the banner stays as it is. **The sandbox transport is a column
  value and nothing else**
- **`.docx` / `.pdf` output.** The ZIP writer exists, so `.docx` is mostly OOXML
  scaffolding — but `FACTORY.md` §9 is unsolved. A generated `.docx` ingested
  back into a project is an AI draft `cite.ts` would quote as a client's
  evidence. **Do not start it first**
- **A cost estimate before gate 3.** 5¢ on GIT Conf; not 5¢ on a bigger corpus
- **A join between `test_cases` and `run_tests`.** They share a vocabulary on
  purpose and nothing uses it yet

---

## S10 — Factory V2, and a runner that finally executes something

**APPLIED AND VERIFIED 2026-08-08/09** against `karant-stage` via
`npm run db:push && npm run db:types`. Migrations `0055`–`0060`. Three new check
suites — `repo-checks` 29, `buildability-checks` 46, `v2-requirements-checks`
19 — plus `runner-checks` 31, `gate-engine-checks` 66, `bundle-checks` 33,
`guards` 25, `messages-checks` 8, `db-checks` 10, typecheck and build clean.

**Read `docs/spec/FACTORY.md` §15 and `docs/spec/RUNNER.md` first.** This is the
record of what happened, and §6 of RUNNER.md was AMENDED by this sprint — see
"The runner executes, and Karant still does not" below.

### Why this sprint exists

The customer brought a model of their own: the **Grand Unified Human Work
Model**, which claims every workflow is a SUBSET and a SEQUENCE of eleven
universal cognitive functions, and that the places a person must decide are a
separate axis from the functions themselves. Ten production lines, twenty-nine
decision points.

Karant already had eleven `current_function` values from `0001` and six
`workflow_row` values. The model is the same eleven, and ten lines rather than
six. So this sprint is mostly Karant discovering it had been building the
customer's model without having been told what it was.

**And it is the sprint where the product stopped only drafting.** Not because
Karant executes anything — it does not and this sprint did not change that —
but because a runner on somebody else's hardware now can, and Karant records
what that machine reported and names it.

### 0055 — ten production lines

- [x] `runs.workflow_row`'s CHECK widened from six values to ten
- [x] canaried live: all four new lines accepted, `not_a_line` refused by
      `runs_workflow_row_check`

### 0056 — a stalled loop raises its own ask

`authenticated` has SELECT and UPDATE on `asks` and **no INSERT**, by design:
`0001` says every field on an ask is computed by orchestrator code from an
observable property of the run, never asserted by whoever is asking. A browser
session inserting one would be the fabrication route that grant was withheld to
prevent.

- [x] `karant_raise_loop_ask(p_run_id)`, SECURITY DEFINER — org, client,
      project, reason and headline all DERIVED from the run
- [x] refuses a run that has not stalled: `no_progress_iterations >= 2` is read
      from the row, not claimed by the caller
- [x] idempotent — a run already `blocked_ask` returns the ask it has
- [x] canaried live, **each case in its own transaction**: a shared one aborts
      on the first refusal and every later statement reports "transaction is
      aborted" instead of the refusal under test

### 0057 · 0058 — what a person chose, on the run

- [x] `runs.wants_claude_md` — produce a `CLAUDE.md` at the repository root.
      Offered only for Claude models, and the predicate is DERIVED from the
      catalogue (`provider === "anthropic" || apiName.startsWith("anthropic/")`),
      never a list of ids that would be silently wrong the day a model is added
- [x] no column grant was needed, and that was **measured** rather than
      assumed — `pg_attribute.attacl` is null for every column of `runs` and
      `relacl` reads `authenticated=arwm`, so the grant is table-level. 0041 is
      the standing warning that these do not compose the way they look
- [x] `runs.output_name` — the folder the repository comes out under, with a
      CHECK matching `isSafeFolderName`. VALIDATED, not repaired: somebody is at
      a keyboard and can be told which character is wrong
- [x] canaried live: `my-app` · `csv_totals.v2` · NULL accepted; `my app` ·
      `../etc` · `.hidden` · `-leading` · `a..b` · 61 chars · empty refused

### 0059 — the runner may not name the object Karant reads back

`0049`'s `runner_post_result` wrote `log_key = p_log_key` **verbatim**, and that
key is later signed and rendered to a person. A runner could have posted
`workflow-output/<another org>/<their run>/secret.txt` and had Karant serve it
inside the interface, labelled as this job's log.

- [x] `runner_job_log()` DERIVES the key from the job's own org and run and
      reserves it in the statement that returns it, under 0052's guard
- [x] `runner_post_result` no longer writes `log_key` at all; the parameter is
      kept for existing callers and its comment says it is ignored
- [x] `runner-checks` 31

### 0060 — the decision-point vocabulary, written down

`FACTORY.md` had flagged this since it was written: `asks.decision_point`,
described in `0001` as "the closed 17-value vocabulary from the
workflow/decision-point table", with no CHECK and no such table anywhere.

- [x] **It is not seventeen. It is twenty-nine** — counted from the source model
      and independently from `v2-model.ts`, which agree value for value
- [x] stored as `<line>.<decision>`, which `seed.sql` has always written and
      which `find_precedent` needs: an approval on a code review is not the same
      question as an approval anywhere else
- [x] CHECK on both `asks` and `decisions`; NULL stays legal and means "no
      decision point applies"
- [x] canaried live with REAL INSERTS. The first canary used an UPDATE against
      a table with **zero rows**, so it affected nothing and reported every
      value as accepted — a check that could not fail, caught only because all
      six cases "passed"
- [x] `guards` compares the CHECK against `v2-model.ts` as SETS, canaried by
      renaming one decision in TypeScript alone

### The eleven stations, walkable and paid for

- [x] Ten lines, eleven stations, the decisions each line carries
- [x] The run advances ITSELF and stops only where a person decides — Feature
      Development stops three times out of eleven, which is the model's claim
      demonstrated rather than described. A workflow that pauses everywhere is
      indistinguishable from one that pauses nowhere
- [x] A station that calls a model holds the run while it does
- [x] Model chosen per run from the same catalogue `/admin` uses
- [x] Every station's note stored to R2 — `run_events.payload` is capped at 8 KB
      by `0001` and Execute alone produced 8,303 characters
- [x] `/factory/[orgSlug]/v2/[runId]` resumes a live run from the database and
      R2, never from a browser. One run was found stuck at station 8 with money
      spent against it and no way to reach it. **Moved 2026-08-20** — it was
      `/factory-v2/[runId]`, which carried no org, so the same page under two
      org names was indistinguishable. CHAINS.md §14; the old address still
      resolves by redirect
- [x] a FINISHED run renders a transcript instead, with nothing to press.
      Disabling the Resume button would not have been enough: the effects drive
      the run and key off `paused`, which a person can clear

### Execute loops, and stopping is the dangerous part

- [x] `open_items` and `no_progress_iterations` — columns `0001` created for
      this and nothing had ever used
- [x] the model is shown items by ID and can CLOSE one; there is no field
      through which it could reword or delete one, so the invariant holds by
      shape rather than by a check somebody has to remember
- [x] two passes closing nothing → the run stops and asks a person
- [x] the ceiling is a NORMAL ENDING, not an error — it put a red banner over
      work that had completed perfectly well, and the counter read "Pass 6 of 5"
- [x] `v2-loop-checks` 15, driven through the stall and the ceiling without
      paying a vendor to reach them

### What can be known about generated code WITHOUT running it

Run `7450ad44` produced a Next.js project that did not build: `@/` imports and a
tsconfig with no `paths`. Three lines fixed it. **A loop could not have found
that** — every pass is handed the same prompt, and a model asked "is anything
left?" answers from what it INTENDED.

- [x] `buildability.ts` reads the FILES: unresolved relative and aliased
      imports, undeclared dependencies, Next.js entry and `"use client"`,
      Tailwind config, PostCSS and whether the stylesheet is imported at all
- [x] blocking findings become open items, so Execute fixes its own defects
- [x] **it says what it did NOT read.** Every rule is for JavaScript,
      TypeScript, Next.js or Tailwind; a Python project produced an empty
      finding list indistinguishable from a clean bill. That is this product's
      cardinal error committed inside the module written to prevent it. Three
      states on the completion card now, where there were two
- [x] `buildability-checks` 46, canaried in BOTH directions — against the real
      repository from `7450ad44` broken and fixed, and by making coverage claim
      it understood everything

**A FALSE BLOCKING FINDING COSTS MONEY, and one shipped.** The stylesheet rule
followed only relative imports, so a layout saying `import "@/globals.css"` was
reported as importing nothing and Execute spent four passes and $0.11 rewriting
a correct file. One resolver now handles both, and the exact shape is a
regression check.

### Verify and Confirm can both send it back

- [x] **Verify was never called on any line.** `modelStations()` returned the
      decision stations plus Execute, so station 9 was walked past in about a
      second: the ribbon lit it, `run_events` recorded it, and nothing happened
      there. A station that verifies nothing is worse than one that is absent
- [x] Verify reads what is in STORAGE, not Execute's account of it
- [x] blocking findings route the run back to Execute, bounded at two laps
- [x] **Confirm can refuse**, which is the other half of what the model calls
      station 10. The reason is MANDATORY and becomes an open item — "do it
      again" with no new information is what the ceiling exists to stop
- [x] `gate.reopened` existed in `run_events`' type CHECK and nothing had ever
      written one. This is what it was for
- [x] verified end to end: step 10 → step 8, "Rework 1 of 2", the reason in the
      event payload, and the walk afterwards reads 8 → 9 → 10 so the person is
      asked again

### The repository a run hands over

- [x] deliverables at the ROOT, `docs/` beside them, everything inside one
      folder the person names. `output/package.json` is not a Node project
- [x] README.md and .gitignore are COMPOSED — at the root they can now collide
      with what the model wrote, and both sides are kept
- [x] "How to run" is DERIVED from that project's own `package.json` scripts. A
      project with `start` and no `dev` is told `start`; one with no scripts is
      told there is no command rather than handed an invented one
- [x] `repo-checks` 29, canaried by re-introducing the `output/` prefix, an
      overwriting collision and a dropped model README

### Request → obligation → test → verdict

- [x] Plan writes acceptance tests, so `runner_post_result` has something to
      attach a `TC-nn` verdict to. `0048` built this chain for the Factory in
      August and V2 was never wired into it
- [x] the obligation is quoted VERBATIM from the request and dropped if it is
      not there. A model asked for obligations will produce "the system must be
      secure" from a request that says nothing of the kind, and a test derived
      from an invented obligation passes while certifying something nobody
      asked for
- [x] `citations` and `tor_clauses` empty and visibly so — there is no document
      behind a typed request, and a fabricated citation would be the worst thing
      this path could write
- [x] the matrix renders WITHOUT `lang="th"`: the Factory's is right to assert
      it, a typed request is whatever language the person used
- [x] `v2-requirements-checks` 19, canaried by disabling containment — the
      invented obligation, an added clause and an inserted negation all went red

### The runner executes, and Karant still does not

`RUNNER.md` steps 3 and 5. **§6 is amended by this sprint** and the amendment is
recorded there, in the same change, as that document required.

- [x] the reference daemon claims, downloads, executes, uploads its log, reports
- [x] **TWO containers.** §6 said no network egress and §12 listed the
      consequence as undecided — `--network=none` with `npm install --offline`
      and no cache cannot resolve `next`, so every job failed at step one for a
      reason that had nothing to do with the code. Install has network and
      `--ignore-scripts`; build and test have `--network=none`. What §6
      protected is intact: **model-written code never executes with network
      access**
- [x] the log is uploaded BEFORE the result is posted — posting first leaves a
      window on every crash where a job reports `failed` with no reason
- [x] a terminal panel on the run page, and `queued` reads as `queued`: if
      nobody runs a daemon it stays there and says so rather than spinning
- [x] **the honesty amendment shipped in the same change**, never after.
      `no-overclaim` gained the runner-era vocabulary, and
      `runner-result-names-who` catches the opposite failure no word list can —
      copy that is technically neutral and attributes the result to nobody
- [x] both phases verified against the real repository from `7450ad44`: 106
      packages installed, then `next build` to exit 0 under `--network=none
      --read-only`. The phase-2 command was run through `spawn` as the daemon
      ASSEMBLES it, because the quoting is the part that breaks
- [x] two defects found only by running it: `--read-only` denies npm a writable
      home, and scraping `npm run`'s listing to detect a script matched nothing
      — so a project with a working `build` script was reported as having none
      and **the job passed by doing nothing**

### NOT DONE, and it is the item that decides the rest

- [ ] **A runner has never claimed a job.** Registering one needs an ordinary
      account for the machine, added to the org as a `junior` with no projects —
      that narrowness is the ceiling, and it is what makes the whole design safe
      whether or not the cage ever engages. Nobody has created that account, so
      every job sits `queued` and the panel says exactly that.

      Until it happens, "ready to run" is unproven PER RUN. The two container
      phases are proven; the claim path is not.
- [ ] The checker knows Node, Next.js and Tailwind only. It now SAYS so, which
      is the difference between a gap and a lie, but a Python or Go repository
      gets no checking at all.
- [ ] Sonnet for Execute. Haiku produced malformed JSON on a calculator brief at
      16k tokens — a real ceiling on how large a project V2 can emit. Held
      deliberately: the project is in development and Haiku is the cheap loop.

### What this sprint proved, in one line

A brief walked eleven stations, three human gates, a checker that reads files, a
rework lap, and a repository that **built to exit 0 in a container with no
network**. Karant executed none of it. Docker did, on this machine, and every
sentence in the interface says so.

---

## S11 — Correcting a station, and the library a CLI writes

Two things a person could not do, and one class of defect the checker could not
see. Both found by USING the product, neither by a suite.

### The station a person can correct

Confirm could already refuse the whole run. There was nothing between that and
accepting: a reader who saw Interpret misread the request had to throw away
eleven stations because the third was wrong.

- [x] `correctStation(runId, station, text)` — the edited text **replaces** the
      station's output, stored over its note by delete-then-insert. It is not
      advice handed to a model. Offered on every station that produces prose,
      never on Execute (its output is a file set with its own loop) and never on
      the last one (nothing downstream to rebuild)
- [x] the run rewinds ONE station and walks forward THROUGH the corrected one
      without calling a model — a station that already has output does not
      re-run — so the correction costs nothing and everything after it is
      re-derived from what the person actually meant
- [x] `gate.reopened` with `corrected: true`, the same event a refusal writes,
      because it is the same act at a finer grain. Anybody counting approvals
      must not find it among them
- [x] verified end to end on run `2a1dc109`, Haiku, $0.0135. The database shows
      ONE `segment.done` per corrected station and no second model call; the
      delivered archive carries the human text verbatim in `docs/03-interpret.md`
      and `docs/06-decide.md`; and Execute **obeyed** the corrected decision —
      "one file, no framework, no package.json" produced exactly `index.html`
- [x] Confirm's "Send it back" is red, and it goes to **station 8, Execute** —
      not station 1. Same path Verify takes on a defect, same rework ceiling

### shadcn/ui, or: a green build that is still wrong

Run `764fce10` asked for "NextJS (TypeScript) and shadcn ui" and got a
`components/ui/button.tsx` styled with `bg-primary`, `border-input`, `ring-ring`
and `ring-offset-background`, a `tailwind.config.ts` reading
`theme: { extend: {} }`, a `globals.css` with no `:root`, and no
`components.json`. **`npm install && npm run build` exited 0 and printed
`Compiled successfully`** — an undefined Tailwind colour is not an error, it
emits nothing — so every button rendered bare.

It is not a model failing. **shadcn/ui is a CLI, not a package**: `npx shadcn
init` GENERATES the token map, the CSS variables and the registry file. Execute
runs no command, so a model writes the half it has read a thousand times and
omits the half that gives those class names any meaning. A checkbox would not
have helped — the intent was already unmistakable.

- [x] four rules in `buildability.ts`, all gated on TWO signals (a component
      under `components/ui/` **and** a token utility in use), because either
      alone is innocent:
      `shadcn-tokens-undefined` · `shadcn-css-variables-undefined` ·
      `shadcn-no-components-json` · `aschild-without-slot`
- [x] the rules **stand down** where they cannot see the answer: a config
      loading daisyUI may legitimately declare nothing itself, and reading a
      plugin's palette is out of reach
- [x] `V2_BUNDLE_SYSTEM` gained the general rule — a library whose setup is a
      generator has no generator here — with shadcn's four required pieces named
- [x] **a false positive found by the canary, not by review.** The first matcher
      refused to count `hsl(var(--primary-foreground))` as declaring
      `primary-foreground`, because the character before it is a dash — the form
      shadcn actually ships. A correctly fixed repository still earned four
      blocking findings. Three declaration forms now: key, CSS variable, and
      head-plus-tail for `primary: { DEFAULT: "#111", foreground: "#fff" }`,
      which declares `primary-foreground` while containing no such string
- [x] **`tailwind-no-config` was failing every Tailwind 4 project**, found while
      writing the above. v4 moved configuration into CSS and needs no config
      file, so that blocking finding would have spent a paid pass adding a file
      v4 does not read. No v4 project had reached the checker yet, which is the
      only reason it had not already cost anything
- [x] **"problem(s) that would stop a build" was false and is corrected** to
      "must be fixed", in `describeReport` and in both dictionaries.
      `tailwind-sheet-not-imported` and every shadcn rule compile perfectly and
      deliver an unstyled page — a reader who saw the build go green would have
      concluded the findings were spurious
- [x] `buildability-checks` **73**, up from 46, canaried against run `764fce10`
      in both states: fires as shipped, silent on the same repository with the
      generated half restored
- [x] **verified on a real run of the same brief.** Run `14cf1399`, Haiku,
      $0.1295, three Execute passes driven by the checker. The delivered project
      has `components.json`, all nineteen colour tokens mapped, `:root` **and**
      `.dark` variable blocks, and `next build` **exited 0** — this time with the
      classes actually resolving

### Not done

- [ ] The checker still knows Node, Next.js, Tailwind and now shadcn. A Python
      or Go repository gets no checking at all, and says so.
- [ ] It still cannot say "this builds". Every message is a defect found; an
      empty list is the absence of a check, never a verdict.
- [ ] Sonnet for Execute. Held deliberately — the project is in development and
      Haiku is the cheap loop.

### What this sprint proved, in one line

A person can now correct a station instead of rejecting a run, and the checker
catches a defect that **compiles cleanly and ships broken** — which is the only
kind a compiler can never report.

---

## S12 — Saying true things about a product that changed

Prompted by one question — *does Factory V2 align with the concept of a
Software Factory?* — and the answer was partly, in ways nobody had written
down. Three findings, all verified against shipped archives rather than
reasoned about.

### The banner was false, and the guard could not see it

- [x] The archive of run `14cf1399` carried **`build.log` at its root** —
      `npm install`, `next build`, `Compiled successfully`, `[karant] build
      exited 0` — beside a README reading *"Nothing here was installed, built,
      started or exercised, by Karant or by anybody else"* and *"It cannot
      execute code"*. The evidence and the denial in one folder
- [x] **`ai-draft-banner-verbatim` passed throughout.** It compares `CLAUDE.md`
      against the constant, and the two agreed — they were consistently wrong,
      because `local-build.ts` had changed what the product does. A verbatim
      check cannot reach this class of failure
- [x] `AI_DRAFT_BANNER_BUILT`, chosen per run by whether a build was ATTEMPTED
      (a failed build still means Karant executed something). It asserts **no
      outcome**: a run can build several times before packaging and can be
      packed at the rework ceiling with a failing build
- [x] read out of `build.log` rather than a `run_events` row — the first
      attempt used an event **Factory V2 has never written**, so it would have
      reported "no build" on every run while the log sat in the archive. The
      log also lets a run packed before today describe itself correctly
- [x] `## What was NOT checked` is now three different truths — no build, built,
      built and failed — each naming what a green build does not prove
- [x] **every `docs/*.md` carries a header**, which none of them did: eight
      AI-written analyses used to leave the building as unlabelled prose. And a
      station a PERSON rewrote says so instead, because stamping "AI draft" on
      their words is the same misattribution pointing the other way
- [x] `repo-checks` **51**, up from 29; the guard now pins BOTH blocks and was
      canaried by breaking one character and watching it go red
- [x] proved end to end on run `704994d6`: built banner in the README, the
      corrected station note attributed to a person and dated, model notes
      carrying the built banner, and **no file anywhere in the archive denying
      the build beside it**

### FACTORY.md did not know Factory V2 existed

- [x] Grepped: zero hits for `Factory V2`, `factory-v2` or `local-build` in 772
      lines that own the word "factory". The same failure that file was written
      to fix one level up
- [x] **§17** — the two machines, side by side. The Factory is a document line
      with human **authority** (`run_gates`, agent cage, `opened_by =
      auth.uid()`); V2 is a software line with human **stops** (`run_events`).
      By §2's own definition a V2 run passes through no gates at all
- [x] so the interface may say a person decided, and may not say a gate was
      opened. The delivered README said *"a person decided at every gate"* and
      now says decision point
- [x] §1's "Karant cannot qualify and never will" and §8's "validate can never
      mean compiling anything" both **amended in place** — they were true of
      the environment and have been read as being about the product
- [x] whether V2's stops should become real gates is now in §15, *what this
      document does not decide*: `run_gates.stage` is 1–8 and V2 has 11
      stations, so it is a schema decision, not a copy change

### §9 was unsolved, and V2 ships more of what §9 is about

- [x] **`0061`.** Karant's own output, downloaded and re-uploaded, was
      retrievable AND quotable — `cite.ts` would have rendered an AI-drafted
      sentence as evidence with a resolvable anchor, which §9 calls the
      product's worst failure mode arriving through a new door
- [x] the signal is **the banner in the text**, not §9's proposed R2 key prefix:
      nobody ingests by key, and `composeRepo` prepends the banner so the hash
      no longer matches the stored artifact. The hash rule is kept for the
      narrower case, scoped by `org_id`
- [x] an AFTER INSERT **statement** trigger with a transition table, so the
      decision does not depend on chunk 0 being inserted first — that is a
      property of a loop, not of the schema. Existing rows reclassified in the
      same migration
- [x] `provenance-checks` **16**, behavioural and rolled back, **canaried by
      disabling the trigger** and watching the same document come back quotable
      — so every other PASS is the trigger and not a column default

### What this sprint proved, in one line

Three statements the product was making about itself were false, and **not one
of them was caught by a check** — they were caught by asking whether the thing
still matched the idea.

---

## Standing rules for every sprint

**Never mark a criterion done without running it.** A checkbox ticked from
reading the code is worse than an unticked box, because it stops anyone looking
again.

**When a sprint's exit criteria cannot be met, say so and stop.** Do not carry a
silent failure into the next sprint. In this codebase a silent workaround becomes
a silent wrong answer in front of a client.

**Cut stretch items, never criteria.** Each sprint names what to cut first. If
that is not enough, the sprint gets longer — the bar does not get lower.

**The eval harness is not a sprint item.** It starts in S3 and runs on every
merge from then on. `PHASE-1.md` §14: without it, every quality decision for six
months is made on vibes.

**Do not modify `0001`–`0005` without saying why.** Those policies encode
decisions that took a full review. If a sprint appears to require changing one,
stop and raise it.
