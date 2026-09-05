# Document-extraction tooling landscape — August 2026

Research performed **2026-08-06** against primary sources (official docs, pricing
pages, GitHub repos, vendor announcements). Purpose: benchmark the field against
Karant's hand-rolled TypeScript extractors (DOCX/XLSX/PPTX OOXML walkers +
pdfjs-dist text layer) for a Thai-government-document corpus.

Every section separates **what official sources state** from **what is
inferred**. Claims that could not be traced to a primary source are marked
**[unverified]**.

⚠ AI draft · research compiled from web sources on 2026-08-06 · pricing and
feature claims should be re-verified before any purchase decision.

---

## The four decision axes

- **(a) Offsets** — can output be mapped back to exact character offsets in the
  original file? Karant's citation contract requires verbatim quotes at exact
  offsets in text it controls.
- **(b) Raw text** — does the tool emit source text untouched, or
  normalize/clean it? Raw is *better* for Karant: NFC is applied exactly once in
  Karant's ingest worker, and any tool-side Unicode normalization — NFKC above
  all (`ำ` U+0E33 has a compatibility decomposition) — silently breaks Thai
  offsets.
- **(c) Local/free** — can it run locally or free for a benchmark?
- **(d) Corpus cost** — full-corpus ingest: ~550 PDF pages + ~1,100 office
  files. Office page counts are unknown; estimates below assume **~5
  pages/file → ~5,500 office page-equivalents, ~6,050 total** and say so where
  used. That assumption is the largest error bar in every dollar figure.

**Headline finding for axis (a):** *no tool surveyed returns character offsets
into the original file.* The best any tool offers is (1) char offsets into
**its own** extracted full-text string (Azure DI `spans`, Google Doc AI
`textAnchor`), (2) char spans within an item's own text (Docling `charspan`,
LlamaParse granular-bbox "source-text spans"), or (3) page-level bounding boxes
(everyone else). Adopting any of them means either treating the tool's extracted
string as the canonical citation text — which Karant's own extractors already
provide, with controlled NFC — or re-aligning output against Karant's extraction
by substring matching. None replaces the offset contract; several could
complement it (chiefly OCR for the ~81 text-layer-absent PDF pages, where there
is no text layer to have offsets into anyway).

---

## Summary comparison

| Tool | (a) Offsets into original | (b) Raw text | (c) Local / free | (d) Corpus cost (~6,050 pages, assumption above) |
|---|---|---|---|---|
| **Karant extractors** (baseline) | Yes — by construction | Yes — NFC-once, self-applied | Yes | $0 + ~$0.78 gated OCR (measured) |
| **Unstructured OSS** | No — bbox (PDF/image only) + page no.; no char offsets | Element text; normalization undocumented — canary before trusting | Yes — pip, Apache-2.0 | $0 |
| **Unstructured API/Platform** | Same schema | Same | 14-day trial, 1k pages/day | ~$6 (fast) – ~$60 (hi-res); office counted by file-size/100KB, not pages |
| **LlamaParse (LlamaCloud)** | No — bbox in PDF points + spans into *parsed* text | No — markdown reconstruction; agentic tiers are LLM-generated | Free 10K credits/mo (≈ 10K Fast pages) | $0 (Fast, inside free tier) – ~$23 (Cost-effective) |
| **Reducto** | No — bbox-level citations | JSON blocks; normalization undocumented | Free first 15K credits (API only) | Likely $0 within free credits [credits/page unverified] |
| **Docling (IBM)** | Partial — per-item verbatim text + `charspan` *within item* + bbox (PDF only) | Close to raw; normalization undocumented — canary | Yes — pip, MIT, CPU, no Docker | $0 |
| **Marker + Surya (Datalab)** | No — bbox add-ons | No — markdown reconstruction | Yes with caveats — weights license; Surya 2 CPU path needs llama.cpp | $0 local; API ~$3–6/1k pages [base rate unverified] |
| **Azure AI Document Intelligence** | No — `spans` are offsets into *its* `content` string; polygons for PDF/image only (none for Office files) | "Extracts embedded text as is" for Office; Unicode normalization undocumented | F0 free tier (PDFs: first 2 pages only) | ~$9 (Read) – ~$61 (Layout) |
| **Google Document AI** | No — `textAnchor` offsets into *its* `document.text`; bboxes | OCR output; normalization undocumented | $300 GCP trial credit only | ~$1 (OCR, PDFs only) – ~$61 (Layout Parser incl. office) |
| **AWS Textract** | — | — | — | **Ruled out: no Thai** |
| **Mistral OCR (Document AI)** | No — page markdown + paragraph bboxes | No — markdown | No self-serve free tier confirmed | ~$6–24 ($1–4/1k pages; batch ≈ half) [OCR-4 rate unverified] |
| **Chunkr** | No — segment bboxes | HTML/MD reconstruction | Self-host needs Docker — **blocked here** | Cloud free tier exists [details unverified] |
| **Tensorlake** | No — page/fragment structure | Markdown/JSON | No self-host | ~$61 ($10/1k pages) [status uncertain — apparent pivot to agent sandboxes] |
| **Aryn DocParse** | No — labeled bboxes | JSON/MD | Free tier | **Caution: acquired by Glean; conflicting shutdown signals** |
| **LiteParse (run-llama)** | No — bboxes + positions; but runs **in Node/TS** | JSON/text close to raw [normalization unverified] | Yes — Apache-2.0, npm/WASM | $0 |

---

## 1. Unstructured.io

### What official sources say

- **Product line now:** two things — the open-source `unstructured` Python
  library, and the commercial **Unstructured API / Platform** (the "Serverless
  API" branding of 2024 has been folded into platform plans: "Let's Go" and
  "Pay-As-You-Go" individual plans, plus Business plans on shared SaaS,
  dedicated VPC, or in-your-VPC deployment). The API is positioned as having
  "significantly increased performance on document and table extraction" and
  newer vision-transformer models vs the OSS library.
  ([docs.unstructured.io/api-reference/overview](https://docs.unstructured.io/api-reference/overview))
- **OSS status:** latest release 0.24.0 (July 2026), actively developed,
  Apache-2.0, 64+ file types including DOCX/XLSX/PPTX natively (no PDF
  conversion for office formats).
  ([github.com/Unstructured-IO/unstructured](https://github.com/Unstructured-IO/unstructured))
- **Element schema:** typed elements (`NarrativeText`, `Title`, `Table`,
  `ListItem`, …) with metadata: `page_number` (paginated formats),
  `languages` (ordered by probability), `parent_id`/`category_depth`
  (hierarchy), and `element.metadata.coordinates` — bounding-box `points` +
  coordinate `system`. **No character-offset-into-source field exists in the
  documented schema.**
  ([docs.unstructured.io — document elements](https://docs.unstructured.io/open-source/concepts/document-elements))
- **Pricing:** page-based. A "page" is one page/slide/image for PDF, PPTX and
  TIFF; **for other formats (DOCX, XLSX, …) it is file size ÷ 100 KB.** Fast
  pipeline ~$1/1,000 pages, hi-res ~$10/1,000 pages; VLM strategy priced higher
  (not published). 14-day free trial capped at 1,000 pages/day.
  ([docs.unstructured.io/api-reference/overview](https://docs.unstructured.io/api-reference/overview),
  [unstructured.io blog — Serverless API](https://unstructured.io/blog/introducing-unstructured-serverless-api))
- **Compliance:** SOC 2 Type 1/2, HIPAA, GDPR, ISO 27001, FedRAMP, CMMC 2.0 L2
  claimed for the API.
  ([docs.unstructured.io/api-reference/overview](https://docs.unstructured.io/api-reference/overview))
- **Self-host:** OSS library via pip; a containerized `unstructured-api` repo
  exists (Docker) ([github.com/Unstructured-IO/unstructured-api](https://github.com/Unstructured-IO/unstructured-api));
  Business "in-VPC" deployment for the commercial platform.

### Inferred / caveats

- Coordinates exist only where a layout model ran (PDF `hi_res`, images). For
  DOCX/XLSX/PPTX partitioned from the XML there is no geometry — same structural
  position as Karant's walkers, minus the offsets.
- Thai: no Thai-specific claims found. OSS OCR path is Tesseract
  (`languages=["tha"]`); the docs' `languages` metadata implies langdetect-style
  detection. Quality on Thai is unmeasured by the vendor — must be benchmarked.
  **[unverified]**
- Text normalization: cleaning functions ("cleaning bricks",
  `clean_extra_whitespace` etc.) are opt-in, but whether `partition()` itself
  guarantees byte-identical text is **undocumented** — run Karant's U+0E33 /
  NFC canary before trusting.
- The 100 KB page rule punishes the corpus's font-stuffed DOCX files: the
  measured `Project_ DMCR MOU.docx` (300 KB, 428 chars of text) would bill as
  3 pages. CLAUDE.md's "never estimate cost from file size" cuts against this
  vendor's own billing unit.

### Decision axes

(a) **No.** (b) **Unknown — canary required.** (c) **Yes** — pip install, free.
(d) OSS $0; API roughly $6–$60 for the corpus, with office files billed by size
not pages.

**Sources:** https://docs.unstructured.io/api-reference/overview ·
https://docs.unstructured.io/open-source/concepts/document-elements ·
https://github.com/Unstructured-IO/unstructured ·
https://github.com/Unstructured-IO/unstructured-api ·
https://unstructured.io/blog/introducing-unstructured-serverless-api

---

## 2. LlamaIndex ecosystem (LlamaParse / LlamaCloud / LlamaIndex.TS / LiteParse)

### What official sources say

- **Pricing (v2 API, tier-based):** Fast 1 credit/page · Cost-effective 3 ·
  Agentic 10 · Agentic Plus 45. Layout extraction +3 credits/page; spreadsheets
  1 credit **per sheet**; 1,000 credits = **$1.25** (NA and EU regions, same
  price). Legacy v1 modes run 1–150 credits/page.
  ([developers.llamaindex.ai/llamaparse/general/pricing/](https://developers.llamaindex.ai/llamaparse/general/pricing/))
- **Free tier:** Free plan with **10K credits/month**; Starter $50/mo (40K
  credits), Pro $500/mo (400K). ([llamaindex.ai/pricing](https://www.llamaindex.ai/pricing))
- **Output formats:** markdown, text, and JSON. JSON pages carry `items` /
  `textItems` with position (x, y, width, height). Coordinates are **PDF points
  (1/72 in), origin top-left**. With `output_options.granular_bboxes`, Parse
  writes a grounded-items JSONL sidecar with **word/line/cell bounding boxes and
  source-text spans** for every item.
  ([developers.llamaindex.ai — Retrieving results](https://developers.llamaindex.ai/llamaparse/parse/guides/retrieving-results/),
  [llamaindex.ai blog — granular bounding boxes](https://www.llamaindex.ai/blog/announcing-granular-bounding-boxes-in-llamaparse),
  [API reference — Parsing](https://developers.llamaindex.ai/reference/resources/parsing/))
- **Retention:** parsed files cached **48 hours** then permanently deleted;
  `do_not_cache=True` disables caching. EU regional endpoint exists; enterprise
  can deploy in private VPCs.
  ([developers.llamaindex.ai — FAQ](https://developers.llamaindex.ai/python/cloud/llamaparse/faq/),
  [llamaindex.ai/pricing](https://www.llamaindex.ai/pricing))
- **LlamaIndex.TS custom retriever:** yes — extend `BaseRetriever` and
  implement `_retrieve(query) → Promise<NodeWithScore[]>`; a query engine
  accepts any retriever. Nothing requires a Postgres or vector-store
  connection — the retriever body can be any async call.
  ([developers.llamaindex.ai — TS retriever module](https://developers.llamaindex.ai/typescript/framework/modules/rag/retriever/))
- **LiteParse:** new open-source parser from run-llama, **Apache-2.0**, "fast
  and light", runs in **Python, Node.js/TypeScript, Rust and browser WASM**,
  outputs JSON/text/markdown **with precise text positioning**. Explicitly
  positioned as the local/simple-documents complement to LlamaParse.
  ([github.com/run-llama/liteparse](https://github.com/run-llama/liteparse))

### Inferred / caveats

- The granular-bbox "source-text spans" are spans into the **parsed** text
  stream, not byte offsets in the uploaded file — grounding is to page
  geometry, not to the DOCX XML.
- Agentic tiers pass pages through an LLM: output is *generated*, so verbatim
  fidelity of a Thai clause is exactly the thing Karant cannot assume. Fast
  tier is closer to raw extraction, but output is still markdown-reconstructed.
- Thai support is not documented anywhere found; LlamaParse historically took a
  `language` hint for OCR. **[unverified]**
- Office handling: pricing implies native sheet-awareness for spreadsheets;
  whether DOCX/PPTX are parsed natively or converted to PDF internally is not
  documented. **[unverified]**
- Answer to the integration question Karant asked: **LlamaIndex.TS retrieval
  can wrap Karant's existing PostgREST RPC** (`search_chunks` via
  supabase-js) inside a custom `BaseRetriever` — no direct `pg` connection, so
  the "PostgREST as the signed-in user" non-negotiable survives. Whether the
  framework earns its place on top of that RPC is a separate question.

### Decision axes

(a) **No** — bbox + spans into parsed text. (b) **No** — markdown; agentic
tiers LLM-generated. (c) **Yes for a benchmark** — 10K free credits/month
covers the whole corpus at Fast tier; cloud-only, 48 h retention unless
`do_not_cache`. (d) **$0 at Fast tier inside free credits**; ~6,050 pages ×3
credits ≈ 18,150 credits ≈ **$23** at Cost-effective; ~$76 Agentic.

**Sources:** https://developers.llamaindex.ai/llamaparse/general/pricing/ ·
https://www.llamaindex.ai/pricing ·
https://developers.llamaindex.ai/python/cloud/llamaparse/faq/ ·
https://developers.llamaindex.ai/llamaparse/parse/guides/retrieving-results/ ·
https://www.llamaindex.ai/blog/announcing-granular-bounding-boxes-in-llamaparse ·
https://developers.llamaindex.ai/typescript/framework/modules/rag/retriever/ ·
https://github.com/run-llama/liteparse

---

## 3. Reducto

### What official sources say

- Converts documents to "structured JSON with text, tables, and figures, with
  layout-aware chunking"; citations viewable "at the bounding-box level" in
  Studio. 30+ file types incl. spreadsheets and presentations. Deployment:
  SaaS, hybrid VPC, full VPC, or **air-gapped on-premises** (enterprise).
  ([docs.reducto.ai/overview](https://docs.reducto.ai/overview))
- **Pricing:** Standard plan — **free up to the first 15K credits**, then
  $0.015/credit. Credit consumption varies by operation, configuration and
  page count (not a flat per-page price). Growth adds **zero-data-retention
  agreements** and EU/AU data residency; Enterprise adds VPC/on-prem, SSO,
  RBAC. ([reducto.ai/pricing](https://reducto.ai/pricing))

### Inferred / caveats

- Credits-per-parsed-page was not published on the pages fetched (the
  credits detail page 404'd); if standard parse ≈ 1 credit/page, the corpus
  fits inside the free 15K credits. **[credits/page unverified]**
- Thai / Southeast-Asian language quality: no official claim found.
  **[unverified]**
- SOC 2 is claimed in marketing materials; not verified from a primary trust
  page in this pass. **[unverified]**
- No self-hosting below enterprise tier; nothing runs locally for free.

### Decision axes

(a) **No** — bbox-level. (b) Undocumented; JSON block text is presumably OCR/
extraction output, but normalization behavior unstated. (c) **Free credits,
API-only** — data leaves the machine. (d) Likely **$0** within free credits;
otherwise ~$0.015/page-equivalent ≈ $90 worst case if parse averaged 1
credit/page after free credits.

**Sources:** https://docs.reducto.ai/overview · https://reducto.ai/pricing

---

## 4. Docling (IBM / LF AI & Data)

### What official sources say

- Open source (MIT), Python. Parses **PDF, DOCX, PPTX, XLSX**, HTML, EPUB,
  AsciiDoc, LaTeX, CSV, images, audio — office formats natively, not via PDF.
  ([github.com/docling-project/docling](https://github.com/docling-project/docling),
  [docling-project.github.io/docling](https://docling-project.github.io/docling/))
- **Provenance:** every item in a `DoclingDocument` can carry `prov` entries —
  `ProvenanceItem(page_no, bbox, charspan)`. Per the API reference, `charspan`
  is the character span **within the item's own text**, not the original file.
  Bounding boxes exist "if available" — i.e., for layout-analyzed inputs
  (PDF/images). ([docling reference — DoclingDocument](https://docling-project.github.io/docling/reference/docling_document/))
- **OCR engines:** pluggable — EasyOCR (default), Tesseract, RapidOCR, others.
  EasyOCR's official language list includes **Thai (`th`)**.
  ([docling docs](https://docling-project.github.io/docling/),
  [jaided.ai/easyocr](https://www.jaided.ai/easyocr/))
- **Granite-Docling-258M** (Jan 2026, Apache-2.0): compact VLM that parses
  documents in one pass to DocTags. ([docling.org](https://docling.org/))

### Inferred / caveats

- For DOCX/XLSX/PPTX there are no pages, so items will have no bbox — DOCX
  provenance is structural (reading order + hierarchy), the same position
  Karant's walkers are in. **[inferred from "if available"]**
- Text fidelity: no documented Unicode normalization; DOCX text should come
  through near-verbatim from the XML, PDF text from its own parser
  (docling-parse). Canary with `ำ` before trusting offset arithmetic on its
  output.
- Thai layout/OCR quality unbenchmarked by the vendor; community comparisons
  recommend other tools for CJK, saying nothing about Thai. **[unverified]**
- Python-only. Usable from Node only as a subprocess — fine for scripts/, not
  for the Vercel path (which has no subprocess anyway).

### Decision axes

(a) **Partial** — best-in-class among surveyed OSS: verbatim per-item text +
`charspan` + bbox for PDFs gives enough to re-align against Karant's canonical
text. (b) **Close to raw, unverified** — canary. (c) **Yes** — pip install,
CPU, no Docker, free. (d) **$0**.

**Sources:** https://github.com/docling-project/docling ·
https://docling-project.github.io/docling/ ·
https://docling-project.github.io/docling/reference/docling_document/ ·
https://docling.org/ · https://www.jaided.ai/easyocr/

---

## 5. Marker + Surya (Datalab)

### What official sources say

- **Surya 2** (current): a single ~650M-param VLM handling layout, OCR and
  table recognition; claims **90+ languages**, scoring 87.2% across an internal
  91-language benchmark. Weights license: modified OpenRAIL-M — free for
  research, personal use, and companies **under $5M funding/revenue**;
  commercial license above that. Inference: NVIDIA GPU path requires **Docker +
  NVIDIA Container Toolkit**; CPU/Apple Silicon path uses a `llama-server`
  binary from llama.cpp. ([github.com/datalab-to/surya](https://github.com/datalab-to/surya))
- **Marker** converts PDF (and office formats via conversion) to
  markdown/HTML/JSON; active releases through 2026 (v1.9–v1.10: block-level
  OCR, LLM table looping, new layout model).
  ([github.com/datalab-to/marker](https://github.com/datalab-to/marker),
  [pypi.org/project/marker-pdf](https://pypi.org/project/marker-pdf/))
- **Datalab hosted API:** $5 free credits on signup; output formats markdown /
  HTML / **JSON (includes bounding boxes and block types)** plus a "chunks"
  format; add-ons (word bboxes, table-cell bboxes, list-item bboxes) each
  $0.30/1K pages; structured extraction $6/1K pages. Accepts PDFs, Word
  documents, spreadsheets, images; 200 MB / 7,000 pages per request.
  ([documentation.datalab.to — conversion API](https://documentation.datalab.to/docs/recipes/marker/conversion-api-overview))

### Inferred / caveats

- **Thai:** the current README does not enumerate the 91 languages; Thai was in
  earlier Surya language lists and plausibly in the 91, but this pass could not
  confirm it from a primary source. **[unverified]**
- Base per-page price for hosted conversion was not on the fetched pages.
  **[unverified]**
- Marker's markdown is a reconstruction — not offset-preserving by design.
- Local benchmark here (no Docker): either the CPU `llama-server` path for
  Surya 2, or pin an older pure-PyTorch `surya-ocr`/`marker-pdf` from pip.
  License permits a benchmark (research use).

### Decision axes

(a) **No.** (b) **No** — markdown. (c) **Yes with friction** — weights-license
gate at $5M revenue for production use; CPU inference slow. (d) $0 local; API:
$5 free credits then per-page [base rate unverified].

**Sources:** https://github.com/datalab-to/surya ·
https://github.com/datalab-to/marker ·
https://documentation.datalab.to/docs/recipes/marker/conversion-api-overview ·
https://pypi.org/project/marker-pdf/ · https://www.datalab.to/

---

## 6. Azure AI Document Intelligence

### What official sources say

- **Thai:** printed-text extraction **is supported** (`th`) in both **Read**
  and **Layout** models, v3.1 and v4.0 GA; **handwritten Thai** is supported in
  v4.0. Language code is optional — the universal model auto-detects, and
  Microsoft advises *against* forcing a code.
  ([learn.microsoft.com — OCR language support](https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/language-support/ocr))
- **Native office input:** Read and Layout accept **DOCX, XLSX, PPTX and HTML
  directly** (no PDF conversion by the caller). For office/HTML input the
  service "extracts all embedded text as is", but returns **no bounding
  polygons, no lines object, no page dimensions** for those formats. Page
  units for billing: PDF page = 1; **DOCX/HTML: 3,000 chars = 1 page unit;
  XLSX: 1 worksheet = 1; PPTX: 1 slide = 1**. Office string limit 8M chars.
  ([learn.microsoft.com — Read model](https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/prebuilt/read))
- **Provenance model:** `paragraphs`/`lines`/`words` each carry `content`,
  `polygon` (PDF/image), and `span`/`spans` — **character offset + length into
  the top-level `analyzeResult.content` string**. This is real char-offset
  provenance, but into Azure's concatenated output text, not the source file.
  ([learn.microsoft.com — Read model](https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/prebuilt/read))
- **Free tier:** F0 exists; 4 MB file limit and **only the first 2 pages of a
  PDF are processed** on F0. Searchable-PDF output is free with
  `prebuilt-read` (v4 GA). JavaScript SDK is official.
  ([learn.microsoft.com — Read model](https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/prebuilt/read))

### Inferred / caveats

- **Pricing:** Read ~$1.50/1K pages, Layout ~$10/1K pages — consistent across
  multiple 2026 pricing write-ups but **not verified from the Azure pricing
  page in this pass** (the calculator is JS-rendered). **[unverified — check
  the Azure pricing calculator]**
- Unicode normalization of `content` is undocumented; whether Thai OCR output
  round-trips byte-identically against a text-layer PDF must be measured.
- For Karant, the interesting slice is narrow: **Thai OCR for the ~81
  text-layer-absent pages**, where Azure's word-level polygons + spans compare
  directly with the current OCR vendor. Sub-processor posture: Microsoft, data
  processed in-region (SEA region available); standard Azure compliance
  portfolio.

### Decision axes

(a) **No** — offsets into Azure's own `content` string; no geometry at all for
office files. (b) "As is" claimed for office text; normalization undocumented.
(c) F0 free tier is nearly useless for PDFs (2 pages); paid is cheap. (d)
Read: ~6,050 page units ≈ **$9**; Layout ≈ **$61**. OCR-only for the 81 pages:
**~$0.12**.

**Sources:**
https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/language-support/ocr ·
https://learn.microsoft.com/en-us/azure/ai-services/document-intelligence/prebuilt/read

---

## 7. Google Document AI

### What official sources say

- **Thai:** Enterprise Document OCR supports Thai (`th`, Thai script) at
  **GA**, alongside Lao, Khmer and Vietnamese (all GA); 200+ languages total.
  ([docs.cloud.google.com/document-ai/docs/languages](https://docs.cloud.google.com/document-ai/docs/languages))
- **Layout Parser** accepts **PDF, DOCX, PPTX, XLSX, XLSM and HTML — GA** (OOXML
  support GA'd Nov 2025 per release notes).
  ([docs.cloud.google.com/document-ai/docs/file-types](https://docs.cloud.google.com/document-ai/docs/file-types),
  [release notes](https://docs.cloud.google.com/document-ai/docs/release-notes))
- **Pricing:** Enterprise Document OCR **$1.50/1,000 pages** (to 5M/mo, then
  $0.60); OCR add-ons $6/1,000; **Layout Parser $10/1,000 pages**.
  ([cloud.google.com/document-ai/pricing](https://cloud.google.com/document-ai/pricing))
- **Provenance model:** the `Document` proto returns `document.text` (full
  extracted text) plus pages with blocks/paragraphs/lines/tokens, each carrying
  `layout.boundingPoly` and `layout.textAnchor.textSegments` —
  **startIndex/endIndex character offsets into `document.text`**. Same shape as
  Azure: offsets into the tool's text, not the source file. *(Documented in the
  Document AI `Document` reference; structure inferred from long-standing API
  docs — re-verify field names before coding against them.)*

### Inferred / caveats

- OCR processors accept PDF/images only; office files go through Layout Parser,
  whose chunk-oriented output is aimed at RAG chunking, not verbatim-offset
  extraction.
- No self-hosting. Sub-processor: Google Cloud; data-use terms say customer
  data isn't used to train without permission — standard GCP DPA territory
  **[not separately verified this pass]**.
- Free usage: no standing free tier for Document AI; the $300 new-account GCP
  credit is the practical free path.

### Decision axes

(a) **No** — `textAnchor` offsets into `document.text`. (b) OCR output;
normalization undocumented. (c) Not free beyond trial credit. (d) PDFs through
Enterprise OCR: 550 pages ≈ **$0.83**; whole corpus through Layout Parser ≈
**$61** (with the 5-page office assumption).

**Sources:** https://docs.cloud.google.com/document-ai/docs/languages ·
https://docs.cloud.google.com/document-ai/docs/file-types ·
https://cloud.google.com/document-ai/pricing ·
https://docs.cloud.google.com/document-ai/docs/release-notes

---

## 8. AWS Textract

### What official sources say

- "Amazon Textract can extract printed text, forms and tables in **English,
  German, French, Spanish, Italian and Portuguese**." Handwriting, invoices,
  queries: English only. ([aws.amazon.com/textract/faqs](https://aws.amazon.com/textract/faqs/))

### Conclusion

**Thai is not supported. Textract is ruled out for this corpus** — no other
axis needs evaluating. AWS's own forum guidance points Thai users elsewhere.

**Sources:** https://aws.amazon.com/textract/faqs/ ·
https://repost.aws/questions/QU1qOYxOc5SOSvaJakOUnA7A/roadmap-for-languages-supported-by-amazon-textract

---

## 9. Mistral OCR (Document AI)

### What official sources say

- **Input:** PDFs, images (PNG/JPEG/AVIF), and **DOCX and PPTX** documents.
  **Output:** markdown per page with image bounding boxes and table info; with
  `include_blocks`, **paragraph-level bounding boxes and structural block
  labels**; optional page- or word-level confidence scores.
  ([docs.mistral.ai — Document AI / OCR](https://docs.mistral.ai/capabilities/document_ai/basic_ocr))
- **Launch pricing (mistral-ocr, Mar 2025):** 1,000 pages / $1, "approximately
  double the pages per dollar with batch inference". Self-hosting
  "selectively available" for organizations with highly sensitive/classified
  data. Multilingual claims: "thousands of scripts, fonts, and languages".
  ([mistral.ai/news/mistral-ocr](https://mistral.ai/news/mistral-ocr))

### Inferred / caveats

- **OCR 4** (reported June 2026): 170-language claims and **$4/1,000 pages
  ($2 batch)** appear only in secondary write-ups; the current pricing page
  does not display OCR per-page rates. **[unverified — confirm on
  console/pricing before budgeting]**
- **Thai:** listed benchmark languages don't include Thai; "40+ languages" in
  docs without an enumerated list. **[unverified]**
- Markdown output is a reconstruction — not raw, no char offsets.
- EU-headquartered processor — relevant if data-jurisdiction diversity
  matters; zero-retention posture not verified this pass.

### Decision axes

(a) **No.** (b) **No** — markdown. (c) No confirmed self-serve free tier; API
key required. (d) **$6–$24** for ~6,050 pages depending on which per-page rate
holds; batch ≈ half.

**Sources:** https://docs.mistral.ai/capabilities/document_ai/basic_ocr ·
https://mistral.ai/news/mistral-ocr · https://mistral.ai/pricing

---

## 10. Chunkr

### What official sources say

- Open-source document intelligence API (YC W24, Lumina AI): layout analysis,
  OCR + **bounding boxes**, semantic chunking; outputs structured HTML and
  markdown. **License: AGPL-3.0** with commercial licensing available.
  **Self-hosting requires Docker / Docker Compose** (GPU optional; CPU and Mac
  ARM supported). OSS handles **PDF, PPT, Word, images; Excel is Cloud-API
  only**. Actively maintained.
  ([github.com/lumina-ai-inc/chunkr](https://github.com/lumina-ai-inc/chunkr))

### Inferred / caveats

- Cloud pricing: free tier plus paid plans exist; a $249/mo high-volume figure
  circulates in third-party comparisons. **[details unverified]**
- Thai: multilingual OCR claimed; no Thai-specific evidence. **[unverified]**
- AGPL matters if Karant ever links it into a service; as an external
  preprocessing tool the copyleft doesn't propagate into Karant's codebase —
  but this environment has **no Docker**, so self-host benchmarking is blocked
  here regardless.

### Decision axes

(a) **No** — segment bboxes. (b) HTML/MD reconstruction. (c) **Blocked
locally (Docker)**; cloud free tier exists. (d) Unpriced here [unverified].

**Sources:** https://github.com/lumina-ai-inc/chunkr

---

## 11. Tensorlake

### What official sources say

- Document parsing at **$10/1,000 pages** appears in 2026 pricing round-ups
  citing tensorlake.ai/pricing; LangChain integration announced 2025.
  ([tensorlake.ai/pricing](https://www.tensorlake.ai/pricing),
  [tensorlake.ai blog](https://www.tensorlake.ai/blog/announcing-langchain-tensorlake-integration))

### Inferred / caveats

- **Status uncertainty:** as of this pass, docs.tensorlake.ai's front matter is
  about **agent sandboxes and MicroVM orchestration**; the old
  `document-ingestion/parsing` docs path no longer serves parsing content. The
  company appears to have pivoted or re-org'd its docs; whether Document
  Ingestion remains a first-class product could not be confirmed from primary
  sources. **[unverified — treat as at-risk]**
- No self-hosting. Thai support undocumented. **[unverified]**

### Decision axes

(a) No (page/fragment structure per earlier docs). (b) Markdown/JSON. (c) No.
(d) ~$61 at $10/1k pages — if the product is still sold.

**Sources:** https://www.tensorlake.ai/pricing ·
https://docs.tensorlake.ai/ ·
https://www.tensorlake.ai/blog/announcing-langchain-tensorlake-integration

---

## 12. Aryn DocParse

### What official sources say

- **Aryn has been acquired by Glean** (banner on aryn.ai); the site still
  offers DocParse with pricing, docs and sign-in, and docs.aryn.ai shows no
  deprecation notice. ([aryn.ai](https://www.aryn.ai/),
  [docs.aryn.ai](https://docs.aryn.ai/docparse/aryn_sdk))
- DocParse returns JSON or Markdown with **labeled bounding boxes** (titles,
  tables, table rows/columns, images, text), 30+ formats including Microsoft
  Office; built on the open-source Sycamore/ArynPartitioner model.
  ([aryn.ai/docparse](https://www.aryn.ai/docparse),
  [sycamore.readthedocs.io](https://sycamore.readthedocs.io/en/stable/sycamore/transforms/partition.html))

### Inferred / caveats

- **Conflicting signal:** an AWS Marketplace listing surfaced in search states
  "the Aryn service will be shutting down on Apr 15, 2026" — which contradicts
  the live site. Most plausible reading: the *Marketplace offering* wound down
  post-acquisition while the product migrates into Glean. **Do not build on
  this service without written confirmation of its future.** [conflict
  unresolved between primary sources]
- Thai support undocumented. **[unverified]**

### Decision axes

(a) No — bboxes. (b) JSON/MD reconstruction. (c) Free tier exists; open-source
Sycamore partitioner is pip-installable. (d) Moot given acquisition risk.

**Sources:** https://www.aryn.ai/ · https://docs.aryn.ai/docparse/aryn_sdk ·
https://www.aryn.ai/docparse ·
https://sycamore.readthedocs.io/en/stable/sycamore/transforms/partition.html

---

## 13. Other notable 2025–2026 entrants (lightly sourced)

Flagged for awareness; none verified to the same depth:

- **LiteParse** (run-llama, Apache-2.0) — covered in §2; the only new entrant
  that runs **natively in Node/TS** and could sit beside Karant's extractors in
  the same process. ([github.com/run-llama/liteparse](https://github.com/run-llama/liteparse))
- **Granite-Docling-258M** (IBM, Jan 2026, Apache-2.0) — one-pass VLM parsing
  to DocTags; runs under Docling's VLM pipeline. ([docling.org](https://docling.org/))
- **MinerU** (OpenDataLab) — open-source PDF extraction; community guidance
  positions it above Docling for CJK, with no Thai claims found.
  **[secondary sources only]**
- **PaddleOCR-VL / olmOCR (AI2)** — 2025-era open VLM-OCR models with broad
  language claims (PaddleOCR-VL advertises 100+ languages incl. Thai in its
  model card). Heavier to run; Python/GPU. **[not verified this pass]**

---

## Candidates for a local free benchmark (this machine: Python + Node, **no Docker**)

Runnable today over the local test corpus at zero or trivial cost:

| Candidate | Runtime needed | Cost | Why bother |
|---|---|---|---|
| **Docling** | `pip install docling` (Python ≥3.9), CPU OK, models auto-download from HF | $0 | The strongest OSS comparator: native DOCX/XLSX/PPTX + PDF, per-item verbatim text, `charspan`, bbox on PDFs. Run Karant's U+0E33/NFC canary on its output. |
| **Unstructured OSS** | `pip install "unstructured[docx,pptx,xlsx,pdf]"`; add `tesseract-ocr` + `tha` traineddata only if testing its OCR path | $0 | Same element-ization territory as Karant's walkers; good null-hypothesis check that hand-rolled extraction isn't missing element types. |
| **LiteParse** | `npm install` (Node/TS or WASM) | $0 | Only candidate in Karant's own runtime; bbox + positions; Apache-2.0. |
| **Marker/Surya (pinned pre-2.0 pip versions)** | `pip install marker-pdf surya-ocr` (older pure-PyTorch releases), CPU — slow | $0 (license OK for research; $5M-revenue gate for production) | Thai OCR quality probe on the 81 text-layer-absent pages. Surya 2's CPU path needs a llama.cpp `llama-server` binary — possible without Docker but more setup. |
| **LlamaParse Fast tier** | API key; free 10K credits/month ≈ the whole corpus at 1 credit/page | $0 | Cloud reference point; note documents leave the machine (48 h cache unless `do_not_cache=True`) — check client-data sensitivity before uploading real Thai-gov files; use the redacted test corpus. |
| **Reducto** | API key; first 15K credits free | ~$0 | Bbox-citation reference point; same data-egress caveat. |
| **Azure DI Read (paid S0, or F0 for office files only)** | Azure account + JS SDK | ~$0.12 for the 81 OCR pages; F0 caps PDFs at 2 pages | Verified printed-Thai support and word polygons + spans — the direct head-to-head for the current paid OCR gate ($0.78 measured). |

Blocked or not worth it locally: **Chunkr** (Docker required), **Google
Document AI** (no free tier beyond GCP trial credit), **Textract** (no Thai),
**Tensorlake** (product status uncertain), **Aryn** (acquisition risk),
**Mistral OCR** (cheap but no confirmed free tier; API-only).

Benchmark rule regardless of tool: feed each one the same fixture set —
including the `ำ` (U+0E33) canary, a `<w:br/>`-joined Thai run, and the
Thai-numeral cases — and diff output against Karant's extractors with
`Array.from()` lengths, not `String.length`.
