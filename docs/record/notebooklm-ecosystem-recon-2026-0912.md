# NotebookLM-equivalent ecosystem — recon

> **WHEN YOU NEED THIS — the capability, not the brand.** Reach for this file
> when work starts on **INGESTION of heterogeneous sources**: a **source
> adapter**, pulling a **YouTube transcript**, **web page extraction**, **audio
> or video** into text, **document extraction toolbox** choices, or any
> build-vs-rent call on *ingest → extract → make answerable*.
>
> **The verdict in one line:** the ecosystem's clones overlap Karant's heart
> and are weaker at the part that matters (Open Notebook's own matrix says its
> citations are *"basic references (will improve)"*). **The only real gap is
> the SOURCE ADAPTER layer** — rent that, scoped, and build nothing else.
>
> Filed under a vendor's name on 2026-09-12 and given this header the same
> night, because a record indexed under a word nobody will search is the same
> as no record.

**2026-09-12 (UTC; 2026-09-13 BKK).** Asked by Anak after a NotebookLM route was
attempted and refused the same evening. Scope: ingestion + extraction/processing
of information — the capability, not the brand.

**Method and its limit.** Fetched the linked sources and one search sweep;
figures below are as the pages reported them and are NOT independently verified.
Star counts in particular are quoted, not measured, and are the least
trustworthy numbers here.

---

## The three classes, which must not be conflated

### 1 · Unofficial NotebookLM clients — the brand, driven sideways

| repo | stars | lang | what it is |
|---|---|---|---|
| `teng-lin/notebooklm-py` | 19.3k | Python | the serious one — API + CLI + agent skill |
| `agmmnn/notebooklm-sdk` | 26 | TS | Node SDK: notebooks, chat, podcasts |
| `agmmnn/n8n-nodes-notebooklm-sdk` | 16 | TS | n8n community node |
| `studiogo/notebooklm-mcp` | 7 | Python | **MCP server, 27 tools**, bridges NotebookLM into Claude Code |
| `jakubs2623/notebooklm-skill` | 7 | Python | Claude skill over NotebookLM |
| `HenriqueCosta05/notebooklm-ts-api` | 5 | TS | Node alternative to notebooklm-py |
| `mlcyclops/notebooklmchrome` | 2 | JS | Chrome extension |
| `vkr1729/TubeLM` | 0 | Python | YouTube channel → NotebookLM summaries by email |

**There is no official NotebookLM API.** All of the above drive undocumented
Google endpoints. `notebooklm-py` authenticates three ways — interactive
Playwright login, imported browser cookies, or a master token for headless
servers — and every one of them is A PERSON'S GOOGLE IDENTITY, not a scoped
key. It pulls ~170 MB of Chromium on first login. Its own README: *"Unofficial
Library — Use at Your Own Risk… uses undocumented Google APIs that can change
without notice… Not affiliated with Google… APIs may break."* MIT.

Capabilities are broad: upload URLs, PDFs, YouTube, Drive files, audio, video,
images, pasted text; chat; retrieve source fulltext; generate audio overviews,
video, slides, quizzes, flashcards, reports, infographics, mind maps; export to
MP3/MP4/PDF/PPTX/PNG/CSV/JSON/MD.

**Verdict: fine for a person at a keyboard. Not rentable as product
infrastructure** — the rent is paid in an unscoped personal identity against an
interface with no lease, and the landlord has not agreed to be one.

### 2 · Open-source clones — the capability, rebuilt

| project | licence | stack | note |
|---|---|---|---|
| **Open Notebook** (`lfnovo/open-notebook`) | MIT | Python/FastAPI · SurrealDB · Next.js · 18+ providers incl. Ollama | 38.7k★, Docker self-host, PDFs/video/audio/web/Office |
| **InsightsLM** (`theaiautomators/insights-lm-public`) | MIT code, **n8n Sustainable Use Licence** | React/Vite · Supabase · n8n | **licence-poisoned for resale — see below** |
| AnythingLLM | OSS | local-first RAG | true offline via Ollama |
| AFFiNE | OSS | local-first | privacy-oriented, on-device |

**Open Notebook's own feature matrix says its citations are "basic references
(will improve)"** — the maintainer's words, not a reviewer's. The XDA write-up
praises provider flexibility, prompt customisation and source variety, and
never claims citation rigour; its complaints are setup time (~1 hour, Docker +
model downloads) and CPU-bound ingestion taking minutes per source.

**InsightsLM runs on n8n**, whose Sustainable Use Licence permits internal
business use and requires an enterprise licence for a commercial SaaS offering
or reselling access to multiple clients. That is the SECOND time n8n has been
ruled out for this exact clause (see infra-toolbox-recon-2026-0912). Record it
once more so nobody re-proposes it a third time.

### 3 · Source adapters — unmarketed, and the actual gap

Nobody sells these; they are the small pieces that turn a URL, a video or an
audio file into text. This is the layer Karant does not have, and the layer
every tool above quietly depends on.

---

## What this means for Karant, which is the point of the pull

**The overlap is large and it is the WRONG part.** Every tool here does
ingest → chunk → embed → answer. So does Karant. What Karant additionally has
is precisely what none of them have:

- the three-state answer contract — Answered · Silent · **Absent**, where
  reporting absence-of-clause as absence-of-obligation is named as the worst
  output the product can produce
- citation validation with five drop reasons; **an unresolvable citation is
  dropped, never rendered**
- `ocr_no_transcription` quarantined OUT of retrieval (0036)
- Karant's own generated output made un-citable by a STATEMENT trigger (0061)
- Thai: `Intl.Segmenter` + `text_seg`, NFC exactly once, NFKC forbidden,
  `Array.from` offsets, per-run-glyph quality flags
- per-org RLS as the boundary, not the UI

A tool whose own maintainer calls its references "basic" is not a substitute
for a product whose thesis is *every answer resolves to a page, clause or cell
in a real file — or names the file that is missing*. **These are not
competitors at the level that matters; they are competitors at the convenience
layer.**

What they have that Karant lacks is **source variety** (YouTube, audio, video,
arbitrary web) and **generation candy** (podcasts, decks, mind maps). The first
is a real gap. The second is not wanted.

---

## Recommendations

1. **Do not rent NotebookLM as a capability.** Twice refused now on independent
   grounds: the credential is an unscoped Google identity (2026-09-12 evening),
   and the ecosystem confirms every route is an unofficial client against
   undocumented endpoints with a stated breakage warning.
2. **Close the source-adapter gap instead.** That is the capability actually
   missing, it is small, and it needs no third-party identity. Rent it scoped
   (a browser-as-a-service key, already present in `scrape/dev`) rather than
   renting a notebook product.
3. **Read Open Notebook as a reference implementation, not a dependency.** MIT,
   broad provider support, and an honest admission of where the hard part is.
   Karant has already done that hard part; the interesting reading is its
   ingestion adapters.
4. **`notebooklm-mcp` is the shape of "agent asks vendor agent"** — worth
   knowing exists, 7 stars, unproven, and it still rides the same unscoped
   identity, so knowing the shape is the value, not adopting it.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

## Sources

- [github.com/topics/notebooklm-api](https://github.com/topics/notebooklm-api)
- [lfnovo/open-notebook](https://github.com/lfnovo/open-notebook)
- [teng-lin/notebooklm-py](https://github.com/teng-lin/notebooklm-py)
- [theaiautomators/insights-lm-public](https://github.com/theaiautomators/insights-lm-public)
- [XDA — switched from NotebookLM to Open Notebook](https://www.xda-developers.com/switched-from-notebooklm-to-open-source-tool-open-notebook/)
