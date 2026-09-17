# Video corpus Q&A — screen-level recon (2026-09-07)

Goal: ingest a SET of videos (mostly YouTube, e.g. Nate Herk-style AI-automation
channel content), ask questions across the whole set, with a context-management
strategy for corpora larger than one context window. This is the SCREEN of a
screen→probe→trial cascade. Everything below is read from public sources on
2026-09-07 and none of it has been exercised by us yet.

---

## 1. NotebookLM (as of Sept 2026)

**What a YouTube source actually is: the transcript, nothing else.** NotebookLM
imports only the video's caption/transcript text — not visuals, not the audio
track. A video with no captions cannot be added ("Transcript not available"),
and anything shown purely on screen (code on screen, n8n canvases — exactly the
AI-automation-channel failure mode) is invisible to it.
[MakeUseOf](https://www.makeuseof.com/notebooklm-youtube-videos-as-sources/) ·
[lilys.ai fix guide, 2026](https://lilys.ai/blog/en/how-to-fix-this-video-cannot-be-imported-transcript-not-available-in-notebooklm-2026-guide/) ·
[PeekaTube](https://www.peekatube.com/en/blog/notebooklm-youtube-summaries)

**Limits (per third-party trackers, dated Aug 2026 — verify in-product at the
probe stage; several sites also report a rebrand toward "Gemini Notebook"):**
- Sources per notebook: **50 free / 100 Plus / 300 Pro**, with higher Ultra
  tiers reported (500–600).
  [notebooklm-guide.com](https://notebooklm-guide.com/notebooklm-system-limits-benchmarks/) ·
  [elephas.app](https://elephas.app/blog/notebooklm-source-limits)
- Per-source cap: **500,000 words or 200 MB**; YouTube must be **public with
  captions**; long videos (~3 h+) can time out on transcript extraction.
  [superlore.ai](https://superlore.ai/blog/notebooklm-limits-workarounds)
- Sharing: notebooks are shareable (viewer/editor), free tier ~100 notebooks,
  3 Audio Overviews/day. [atlasworkspace.ai](https://www.atlasworkspace.ai/blog/notebooklm-limitations)

**API reality — the critical question:**
- **Consumer NotebookLM: still NO official API.** No key in settings, no
  supported scripting path.
  [AutoContent API status page, 2026](https://autocontentapi.com/blog/does-notebooklm-have-an-api)
- **Enterprise: a real API now exists.** NotebookLM Enterprise (via Gemini
  Enterprise, the platform formerly Agentspace) exposes REST endpoints to
  create/list/share/delete notebooks and **manage sources — including adding a
  YouTube video by URL** — with VPC-SC/CMEK controls. Reported gap: **no
  first-class chat/query endpoint**, so full RAG orchestration is still not
  offered even there.
  [Communeify on the Enterprise API](https://www.communeify.com/en/blog/notebooklm-enterprise-api-programmatic-notes-workflow/)
- **Unofficial paths people actually use:**
  - [`notebooklm-py`](https://github.com/teng-lin/notebooklm-py) ([PyPI](https://pypi.org/project/notebooklm-py/)) —
    Python/CLI over NotebookLM's **undocumented RPC** endpoints: create
    notebooks, add URL/file/Drive sources, chat queries, generate overviews.
    Ships an "agentic skill" for Claude Code. A REST wrapper exists
    ([gnh1201/notebooklm-rest-api](https://github.com/gnh1201/notebooklm-rest-api)).
  - Playwright browser-automation servers:
    [israelbls/notebooklm-podcast-automator](https://github.com/israelbls/notebooklm-podcast-automator),
    [osen77/NotebookLM-API](https://github.com/osen77/NotebookLM-API).
  - Fragility: undocumented RPC and DOM selectors both break silently on any
    Google UI/protocol change, need a real signed-in Google session (cookie
    export), and sit outside Google's ToS-supported surface — fine for a
    personal probe, not a foundation to build product on.

## 2. Gemini API — the "build it ourselves" path

Primary doc: [Video understanding](https://ai.google.dev/gemini-api/docs/video-understanding) (fetched 2026-09-07).

- **Inputs:** File API upload OR **public YouTube URL passed directly as
  `file_uri`**. Free tier: max **8 hours of YouTube video/day**; paid tier: no
  length-based limit. Public videos only (no unlisted/private). Gemini 2.5+
  models accept up to **10 videos per request**.
- **Token cost:** static mode ≈ **100 tokens/sec of video** at default/low
  media resolution (66 tokens/frame at 1 FPS + audio), ≈ **300 tokens/sec** at
  high resolution. So a 20-min video ≈ 120k tokens low-res; a 1M-context model
  holds **up to ~3 h at low res / ~1 h at high res** in one call.
- **Agentic video understanding (launched 2026-09-01):** Gemini Flash models
  (3.5 Flash-Lite / 3.6 / 3.7 / 3.8 Flash per the doc) navigate the video
  instead of ingesting every frame — Google claims up to **88% fewer tokens,
  66% lower cost, +7% accuracy**, works with uploads AND YouTube URLs, billed
  at standard token pricing.
  [Google blog](https://blog.google/innovation-and-ai/models-and-research/gemini-models/introducing-agentic-video-in-gemini/) ·
  [MarkTechPost 2026-09-04](https://www.marktechpost.com/2026/09/04/google-agentic-video-understanding-gemini-flash-models/)
- **File API:** 2 GB/file free, 20 GB paid; files are temporary storage
  (per-file retention, so a corpus needs re-upload or Cloud Storage).
- **This path sees visuals** — unlike NotebookLM's transcript-only ingestion —
  and it is fully programmatic. What it does NOT give for free: cross-corpus
  retrieval. One call = one context window; a channel-scale corpus needs the
  §5 strategies on top.

## 3. Open-source pipeline (yt-dlp → transcript → chunk → embed → RAG)

- **Acquisition:** `yt-dlp` for audio/video + `--write-auto-subs` for YouTube
  captions. Captions are free and instant but auto-generated ones lack
  punctuation/speaker labels; Whisper/`faster-whisper` locally gives better
  text at GPU-time cost. ([Whisper background](https://en.wikipedia.org/wiki/Whisper_(speech_recognition_system)))
- **Transcript-RAG projects (video-specific, current):**
  - [XynaxDev/youtube-rag-system](https://github.com/XynaxDev/youtube-rag-system) —
    timestamp-preserving chunks, intent routing (summary vs detailed Q&A),
    **multi-video comparison**; LangChain + ChromaDB + Gemini/Ollama. Closest
    OSS shape to our use case.
  - [balmasi/youtube-rag](https://github.com/balmasi/youtube-rag) — RAG over
    **an entire channel's videos** (Pinecone + LangChain); older but proves the
    channel-corpus pattern.
  - [Haystack "talk to YouTube videos"](https://haystack.deepset.ai/blog/talk-to-youtube-videos-with-haystack-pipelines) —
    maintained-framework recipe rather than a project.
- **Visual-aware OSS:**
  - [Leon1207/Video-RAG-master](https://github.com/Leon1207/Video-RAG-master)
    (NeurIPS 2025) — "visually-aligned RAG for long-video comprehension",
    training-free, augments an LVLM with OCR/ASR/object cues; research-grade.
  - [di37/video-rag-bot](https://github.com/di37/video-rag-bot) — CLIP frame
    embeddings + vector DB for multimodal search.
  - Multimodal embedding models (e.g. voyage-multimodal-3-class, frames+text
    into one vector) are the 2025-era upgrade over CLIP-only.
    [KX/Medium survey](https://medium.com/kx-systems/how-to-actually-search-video-in-2025-because-your-old-rag-pipeline-is-obsolete-f6c2fa000229)
- Honest read: transcript-RAG on YouTube is commodity plumbing (a weekend
  build on our existing chunk/embed machinery); **visual** OSS video-RAG is
  still research-grade glue, not a product-quality dependency.

## 4. Other managed contenders

| Vendor | What it is | Numbers (2026) |
|---|---|---|
| [Twelve Labs](https://www.twelvelabs.io/pricing) | Purpose-built video understanding API (Marengo search + Pegasus generate); the strongest "video-native index" candidate | Index $0.042/min (one-time), Pegasus input $0.021/min, output $0.0075/1k tok; **600 free minutes** to trial |
| [Google Video Intelligence / Vertex](https://mixpeek.com/comparisons/twelve-labs-vs-google-video-intelligence) | Label/shot/OCR detection, not conversational Q&A; Vertex hosts the same Gemini video path as §2 with enterprise controls | — |
| [AssemblyAI](https://www.assemblyai.com/blog/speech-to-text-api-pricing) | Transcript-level only (best-in-class STT + speaker labels) | batch **$0.15/hr** |
| [Deepgram](https://brasstranscripts.com/blog/deepgram-pricing-per-minute-2025-real-time-vs-batch) | Same tier; Nova-3 | batch ≈ $0.26/hr |
| [Mixpeek](https://mixpeek.com/comparisons/mixpeek-vs-twelvelabs) | Multimodal-pipeline platform positioning itself against Twelve Labs — emerged 2025-2026 | — |

STT vendors solve only the transcript leg; they slot into §3, they are not a
Q&A product. Nothing else genuinely new at NotebookLM's level surfaced in the
screen.

## 5. Context management for a growing corpus

- **NotebookLM sharding:** one notebook per topic/playlist (≤50 sources free,
  ≤300 Pro); community workaround for scale is **merging sources** (many
  transcripts concatenated into one doc, under the 500k-word cap) and a
  hand-kept index notebook. No cross-notebook query exists — sharding costs
  cross-shard questions. [superlore.ai](https://superlore.ai/blog/notebooklm-limits-workarounds)
- **Hierarchical summarization** (per-video summary → corpus index → drill
  down) is the standing pattern — RAPTOR-style recursive summary trees;
  route a question via summaries, answer from full transcripts of the 2-3
  videos that matter. [FutureAGI RAG-summarization survey](https://futureagi.com/blog/rag-summarization/) ·
  [LlamaIndex long-context RAG](https://www.llamaindex.ai/blog/towards-long-context-rag)
- **RAG vs long-context stuffing, rough math:** retrieval ≈ **$0.00008/query
  vs ≈ $0.10/query** for full-context stuffing (~1,250× cheaper, ~45×
  faster) per Redis's 2026 comparison; long-context wins under ~50 docs and
  for whole-corpus synthesis questions.
  [Redis](https://redis.io/blog/rag-vs-large-context-window-ai-apps/) ·
  [arXiv 2501.01880](https://arxiv.org/html/2501.01880v1)
- Video-specific anchor: a 20-min video ≈ 120k Gemini tokens raw but only
  ~3-5k tokens as transcript text — **transcript-RAG is ~30× cheaper per
  retained minute than video-token stuffing**; keep raw-video calls (§2) for
  the visual questions retrieval can't answer.
  [Rethinking RAG in Long Videos, arXiv](https://arxiv.org/pdf/2606.13141)
- Consensus 2026 pattern is hybrid: **retrieve to narrow, then long-context
  to reason** across what survived.
  [usewire.io](https://usewire.io/blog/long-context-vs-rag-what-the-data-shows/)

## 6. Recommendation table (for the cascade)

| Need | Winner | Evidence line |
|---|---|---|
| (a) Zero-build immediate use | **NotebookLM** (user has credentials) | 50-300 YouTube sources/notebook, paste-a-URL ingestion, shareable — but transcript-only and caption-required (§1) |
| (b) Programmatic / agent-driven | **Gemini API** (primary) · `notebooklm-py` (probe-only) | Official API takes public YouTube URLs directly, 10 videos/call, agentic mode cut tokens ~88% on 2026-09-01 (§2); NotebookLM's only official API is Enterprise-tier and lacks a query endpoint (§1) |
| (c) Visual-content questions | **Gemini API**; Twelve Labs if a persistent video index is needed | NotebookLM never sees frames (§1); Gemini ingests actual video incl. visuals (§2); Twelve Labs indexes at $0.042/min with 600 free trial minutes (§4) |
| Corpus larger than one window | **Transcript-RAG index + per-video summaries, video calls on demand** | ~1,250× per-query cost gap favours retrieval; hybrid retrieve-then-reason is the 2026 consensus (§5) |

**Suggested probe order:** (1) NotebookLM by hand on ~10 Nate Herk videos —
answers "is transcript-only good enough?" for free; (2) Gemini API with a
YouTube URL + agentic mode on one visual-heavy video; (3) only if both
disappoint, cost a Twelve Labs index against the 600 free minutes.

---

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
