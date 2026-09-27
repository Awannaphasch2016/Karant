# Recon: code-graph / codebase-mapping tooling for coding agents — 2026-0921

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

**Raised by** Anak, repeatedly ("code mapping"), never scouted. `grep -ril` over
`docs/` returned nothing before this file. **Primary source he supplied:**
`https://youtu.be/Xr2MjfirjqA` — "Graphify vs CodeGraph: I Tested Both With
Claude Code", The Gray Cat.

**Nothing was installed and nothing was run.** No `pip`, no `npm`, no
`codegraph init`. Every number below is quoted from a source, never measured
here. The only commands run were `curl` against the transcript API and
`git ls-files` against this repo.

## Question, and what was out of scope

Asked: what Graphify and CodeGraph are, what the reviewer measured, the wider
landscape from first-party sources, and **whether a code graph would fix the
failure class this repo actually suffers** — sessions grepping where they
expect rather than where a thing is.

Out of scope: IDE-only tooling with no agent surface; anything requiring a
hosted service (the Sourcegraph product, as distinct from the SCIP protocol);
benchmarking any of it on this repo.

## Transcript: pulled, full, verbatim

`TRANSCRIPT_API` at Doppler `ai-pilot/dev`, Bearer auth, endpoint
`https://transcriptapi.com/api/v1/youtube/transcript?video_id=Xr2MjfirjqA`.
412 segments, 8,386 characters. **This is transcript depth, not description
depth.**

Corrections to `docs/record/transcript-api-screen-2026-0915.md`, which the
previous unit already began: the keys are at `ai-pilot/dev`, not `ops/dev`;
`SUPADATA_API` is exhausted; and the host is `transcriptapi.com` — **there is
no `api.transcriptapi.com`** (DNS does not resolve; my first probe returned
HTTP 000 for that reason and not for an auth one). The path is
`/api/v1/youtube/transcript`; `/v1/...` returns the marketing SPA with HTTP
200, which is the failure mode that looks like success.

---

## 1. What each tool is

### CodeGraph — `@colbymchenry/codegraph`

| | |
|---|---|
| author | colbymchenry (`github.com/colbymchenry/codegraph`) |
| licence | **MIT** (npm registry `license` field; README footer) |
| version tested in the video | **1.6.0** — npm `dist-tags.latest` is 1.6.0, published 2026-08-26. The reviewer's version is the current one |
| language | "Rust kernel (parsing engine) with Node.js wrapper"; npm summary: *"Local-first code intelligence for AI agents (MCP). Self-contained — bundles its own runtime."* |
| how it indexes | tree-sitter grammars compiled into the native kernel. **No model tokens.** *"Every language shipped only after its graphs proved byte-for-byte identical to the reference engine on real repositories."* |
| store | one local SQLite file, `.codegraph/codegraph.db`, with FTS5 |
| agent surface | **MCP server.** Primary tool `codegraph_explore` (returns verbatim source, call paths, blast radius). Secondary, unlisted by default: `codegraph_node`, `_search`, `_callers`, `_callees`, `_impact`, `_files`, `_status`. CLI: `init sync status query explore node callers callees impact affected files` |
| instruction files | the installer writes marker-fenced sections into `CLAUDE.md`, `AGENTS.md`, `GEMINI.md` |
| freshness | native OS file-watch (FSEvents/inotify/ReadDirectoryChangesW) with debounced auto-sync. *"The index is never stale, and there is nothing to re-run."* |
| languages | 30+. **`.ts` and `.tsx` are full support.** |

### Graphify — PyPI `graphifyy`

| | |
|---|---|
| author | Graphify-Labs (`github.com/safishamsi/graphify` → `Graphify-Labs/graphify`) |
| licence | **Apache-2.0 and MIT** (dual, per the repo and the PyPI classifiers) |
| version | PyPI `graphifyy` **0.9.65** at time of writing; the reviewer installed an earlier build. The package is `graphifyy` — two Ys — while the `graphify` name is reclaimed; the CLI is `graphify` |
| language | Python, `>=3.10` |
| how it indexes | **two halves.** Code: *"local deterministic AST parsing"* via tree-sitter, 37 grammars, no key needed, no embeddings, no vector store — *"a real graph you traverse."* Docs, PDFs, images, video: **an LLM turns their contents into concepts and connections**, and that half needs a key (Anthropic, Google, OpenAI, DeepSeek, Kimi, Bedrock, or local Ollama) |
| store | `graphify-out/` — `graph.json` (the queryable graph), `graph.html` (the visual map), `GRAPH_REPORT.md` |
| agent surface | MCP server (stdio or HTTP), a `/graphify` **skill** for 15+ assistants, **PreToolUse hooks**, and instruction files. CLI: `query`, `path`, `explain` |
| own benchmark | LOCOMO (n=300): recall@10 **0.497** vs mem0 0.048, supermemory 0.149; QA accuracy **45.3%**. That is a *memory* benchmark, not a code-navigation one |

The design difference that matters: **CodeGraph indexes code only; Graphify
also ingests prose, and pays a model to do it.**

## 2. What the reviewer measured, and his verdict — quoted

Method, in his words: *"Every run started from one frozen commit and received
the same feature prompt. I used Claude Opus 5 at medium effort in plan mode."*
One real feature (word-by-word SRT export in his own Swift/server app, 219
files), three arms: plain Claude, Graphify, CodeGraph.

**Time.** *"Plain Claude took nine minutes and 42 seconds. Graphify finished at
9:15. CodeGraph came first at eight minutes and 45 seconds."* And the honest
adjustment: *"Graphify looks close until I include its first index build. The
index pushed that total to 12 minutes and 44 seconds. CodeGraph's index added
less than two seconds, so its total stayed around 8:47."*

**Navigation calls.** *"Plain Claude and Graphify both needed 28 navigation
calls during planning. CodeGraph needed 17."*

**Tokens and cost.** *"Plain Claude used 6.55 million, while Graphify reduced
that to 5.34 million. CodeGraph used 4.23 million, which was 35% below the
baseline. Graphify dropped the API-equivalent cost from $5.16 to $4.29.
CodeGraph went lower again at $3.71."* He adds: *"I ran these through my
subscription, so I did not pay those amounts directly."*

**Index cost.** Graphify: *"Gemini used around 230,000 tokens, worth about 14
cents at standard paid rates... Claude used another $2.15 while driving the
workflow. Together, the first Graphify index came to about $2.30 before the
feature work."* CodeGraph: *"The actual index write finished in under two
seconds. That was almost suspiciously fast... Building its index used no model
tokens."*

**Correctness — measured by a third party, not asserted.** *"After finishing
all three runs, I had Codex audit every exporter with an extreme timeline of
100 one-frame clips. Graphify ended one frame early, which is 33 milliseconds
at 30 frames per second... the error kept growing with every clip. A separate
bug could drop a valid word near a cut. Plain Claude had a smaller rounding
error of one millisecond. CodeGraph passed both timing checks."*

**Verdict.** *"So in this run, CodeGraph wins. It used fewer tokens and
finished faster. It was also the only implementation that passed both added
timing checks."* And: *"From this run, I would try CodeGraph first."*

**Where he was measuring vs guessing.** He measures time, token counts, tool
calls, index duration, and — via an independent Codex audit — output
correctness. He states his own limit plainly: *"One run per setup cannot prove
a general winner. More runs would make the result more reliable... Claude Code
and the models keep changing. The graph tools move just as fast, so a larger
benchmark can still become outdated within weeks."* **n=1 per arm. Treat the
direction as evidence and the magnitudes as anecdote.**

**Two setup facts that are findings, not noise.** Graphify's document scan
failed on a missing Python dependency for its Gemini integration; and *"I
stopped the run because Graphify did not appear to be active. Turns out I had
missed a separate `graphify claude install` command."* Graphify's reported
in-run performance was poor — *"Claude queried Graphify three times and said it
barely helped. One query returned mostly unrelated data. Another found no SRT
node at all"* — and *"Thirteen non-code files still produced no graph
entries."* CodeGraph also had a gap: *"I tried `codegraph ui` too, but
CodeGraph 1.6.0 did not include that command."*

## 3. The wider landscape, from first-party sources

Licence recorded as a fact per candidate, never used as a discovery filter.

| project | owner | licence | language | what it is | index? | agent surface |
|---|---|---|---|---|---|---|
| **CodeGraph** | colbymchenry | MIT | Rust + Node | tree-sitter symbol graph | SQLite in-repo, watcher-synced | MCP, CLI, instruction files |
| **Graphify** | Graphify-Labs | Apache-2.0 / MIT | Python | tree-sitter graph + LLM-extracted doc/image concepts | `graphify-out/` JSON, rebuilt on demand | MCP, skill, PreToolUse hook |
| **SCIP** | Sourcegraph | Apache-2.0 | protobuf schema + Go/Rust/TS/Haskell bindings | *"a language-agnostic protocol for indexing source code"* — a **format**, not a tool. Indexers: scip-typescript, scip-java, scip-python, scip-clang, rust-analyzer, scip-ruby, scip-dotnet, scip-dart, scip-php | yes, an emitted protobuf artefact | **none out of the box.** You would write the MCP server |
| **Glean** | facebookincubator | BSD | Haskell + C++ | *"a system for working with facts about source code"* — symbol locations, cross-refs, call and type hierarchies; consumes SCIP/LSIF | yes, a server-backed store | Angle query language, no MCP |
| **ast-grep** | ast-grep | MIT | Rust | *"an abstract syntax tree based tool to search code by pattern code"* — structural search/lint/rewrite | **no persistent index**; runtime search | none documented |
| **Serena** | oraios | GPL-3.0 (app) / MIT (`src/solidlsp`) | Python | MCP toolkit giving an agent **LSP** symbol operations | **no persistent index — queries live** through language servers | MCP: find symbol, find referencing symbols, type hierarchy, symbolic edit, rename/move/inline |
| **GitNexus** | abhigyanpatwari | (not established — see below) | TypeScript/WASM | browser + CLI tree-sitter knowledge graph with a Graph-RAG agent; 8 languages deep | yes | MCP via `npx gitnexus@latest serve` |
| **Graft** | — | — | — | named by the reviewer as a future fourth tool; **I could not identify the project with confidence** | — | — |

The landscape splits cleanly in two, and the split is the whole decision:

- **Materialised graph** (CodeGraph, Graphify, GitNexus, Glean, SCIP): a second
  artefact derived from the source, fast to query, capable of disagreeing with
  the source.
- **Live derivation** (Serena via LSP, ast-grep via on-the-fly AST): no second
  artefact; the compiler or the parser *is* the index, answering from the files
  as they are on disk right now.

## 4. The Karant question

**The repo, measured here:** 1,151 tracked files; **363 `.ts`/`.tsx`, 69,633
lines**; **341 `.md`, ~64,792 lines**; **86 `.sql`**. That ratio is the finding.
Karant is roughly **half prose by line count**, and the prose is not commentary —
it is where the decisions live.

### What the failure class actually is

Anak's complaint, and the two failures tonight, are not "the agent could not
find a symbol." They are: *the agent went looking for a decision where it
expected the decision to be, found nothing, and re-derived it.* The things a
session fails to find here are:

- the one-door module for an operation (ADR-0006) — **code, findable by graph**
- the reason a `CHECK` constraint holds a number — **a migration header
  comment, in `.sql`**
- a rule already written in `CLAUDE.md`, `PHASE-1.md`, `SPRINTS.md`,
  `lessons.md` — **prose, in `.md`**

**CodeGraph indexes neither `.md` nor `.sql`.** Its documented extension list
covers `.ts`, `.tsx`, `.js`, `.py`, `.go`, `.rs`, `.java`, `.cs`, `.php`,
`.rb`, `.c`, `.cpp`, `.swift`, `.kt`, `.scala`, `.dart`, `.svelte`, `.vue`,
`.astro`, `.liquid`, `.pas`, `.lua`, `.R`, `.luau`, `.m`/`.mm`. Markdown and
SQL are absent from it. So the best-performing tool in the review **covers the
minority of this repo's failure surface** — the one-door lookup, and nothing
else. Graphify is the one whose design reaches the prose, and Graphify is the
one that underperformed, cost $2.30 an index, and shipped the frame-drift bug.

### The case for

1. The one-door rule is exactly a graph query. *"Which module does this route
   import?"*, *"who calls `actionCtx`?"*, *"what is the blast radius of
   changing `write_document_chunks`'s caller?"* — `codegraph_impact` and
   `codegraph_callers` answer those from structure rather than from a guess
   about filenames.
2. The measured shape of the win matches our symptom. CodeGraph's own
   benchmark: *"88% fewer tool calls · 53% faster · 62% fewer tokens · 44%
   cheaper · file reads cut to zero on all seven repos"*, 7 repos, median of 4
   runs per arm, Claude Opus 4.8 headless, *"a harness that blocks the
   `codegraph` CLI in **both** arms."* Their nearest analogue to us, VS Code
   (TypeScript, ~11k files): **2 tool calls vs 28, 58s vs 2m 10s, 0 file reads
   vs 12, 77% fewer tokens.** They also disclose that earlier published figures
   lacked the CLI block and that *"the WITHOUT agent [found] the CLI on `PATH`
   … in 26 of 28 runs"* — a control that was not a control, corrected in
   public. That is the behaviour of a source worth quoting.
3. Cost of freshness is near zero and local: *"saving a file updates the graph
   in well under a second… ~0.3s of work on a 4,400-file project"*, no model
   tokens.
4. **It reports absence rather than guessing.** *"During the brief debounce
   window, MCP tool responses that would reference a still-pending file prepend
   a `⚠️` banner naming it and telling the agent to `Read` it directly."* That
   is our answer contract's third state — Absent, name the file — implemented
   by someone else, for the same reason.

### The case against

1. **It is a second store, and this architecture forbids stores that can
   disagree with the first.** `.codegraph/codegraph.db` is a derived copy of
   what the files say. The rule this repo already carries — *"only a file can
   say what a file contains"* — exists because `buildability.ts` was made to
   read the files rather than ask a model. A graph is a cache of file contents,
   and a session that trusts the cache has stopped reading the file. CodeGraph
   makes that instruction explicitly: *"Trust the results — don't re-verify with
   grep."* That sentence is the one we cannot adopt unexamined.
2. **The coverage is measured and it is not 100%.** Their own honest table:
   TypeScript/JavaScript fair coverage **95.8%** (on their own repo), Python
   100%, Go 96.6%. The residual is *"runtime dynamic dispatch, reflection / DI
   containers, framework-convention entry points."* Next.js App Router is
   framework-convention routing; our 31 bearer routes under `src/app/api/v1/`
   are reached by file position, not by an import edge. **An unmeasured share
   of our route surface is precisely the residual class.** A graph that is
   silently 96% complete on the exact thing we look up is a station that
   verifies nothing.
3. **Context cost runs the wrong way for long sessions.** From their own
   README, and they raise it themselves: *"on that axis CodeGraph costs more,
   not less. Across the same seven repos in multi-turn sessions, CodeGraph's
   responses leave about 80% more retrieval context resident at the end of a
   session than a file-reading agent's do — on VS Code, 67k tokens against
   18k."* Karant sessions are long and multi-turn. Throughput tokens fall;
   resident context rises.
4. **It would not have prevented tonight's two failures**, because the things
   not found were in `.md` and in migration headers, and CodeGraph does not
   read either.

### Verdict

**A code graph is a second store, and this repo's own rule applies to it. But
the objection is answerable, and CodeGraph has already answered it in the one
way that counts: it never lets a person choose when to refresh.** The store
that goes stale is the one a human re-runs. A file-watcher-synced derivation
that *names the files it has not yet caught up on* is closer to a live
derivation than to a second source of truth — and it fails loud, in the
direction we require.

So the verdict is conditional, and split by failure class:

- **For the one-door / call-graph / blast-radius failure — worth a trial.**
  CodeGraph, not Graphify: MIT, no model tokens at index time, sub-second
  re-sync, `.ts`/`.tsx` full support, and a staleness banner that fits our
  answer contract. The trial must include: (a) `.codegraph/` in `.gitignore`,
  never committed — a committed index is a second store that *can* diverge,
  and the watcher is what stops it; (b) a measurement of whether
  `codegraph_explore` finds our `src/app/api/v1/` routes at all, since
  framework-convention routing is their named residual; (c) our own
  instruction, replacing theirs — **trust the graph to tell you WHERE, never
  to tell you WHAT.** The file is still the authority; the graph is an index
  into it, which is exactly what `src/lib/answer/cite.ts` already does with
  chunks.
- **For the failure that actually bit tonight — no. It does not reach it.**
  The decisions that get re-derived here live in prose and in SQL headers, and
  the only surveyed tool that ingests prose does it by paying a model to
  paraphrase — a paraphrase of a decision is a new decision, which is the same
  objection as a paraphrased banner. **What this repo is missing is not a code
  graph. It is an index over its own written decisions**, and the existing
  `npm run facts` projection is nearer to that than any tool above. Raise it
  as its own item rather than expecting CodeGraph to cover it.

**Graphify is not recommended for this repo.** Apache-2.0/MIT and a genuinely
broader ingest, but: a per-index model spend, a non-deterministic prose half,
a regeneration model rather than a watcher, thirteen non-code files that
produced no entries in the one public test, and the only arm that shipped a
compounding numerical bug.

## 5. Cost

| | CodeGraph | Graphify |
|---|---|---|
| first index, reviewer's 219-file project | *"under two seconds"* (write); *"no model tokens"* | *"around three minutes"*; **~$2.30** (Gemini ~230k tokens ≈ $0.14 + $2.15 of Claude driving the workflow) |
| first index, vendor's own figures | Swift compiler 27k files **~100s**; Linux kernel 70k files **<12 min on a 2-core/6GB VPS** | UNKNOWN |
| re-index on change | *"~0.3s of work on a 4,400-file project, ~0.4s on the 27,000-file Swift compiler repo"*, watcher-driven, 300ms debounce, no model tokens | *"you still run an update from time to time… Changed documents and images may use Gemini again"* — **no published figure** |
| tokens for one feature, n=1 | 4.23M (−35% vs 6.55M baseline) | 5.34M (−18%) |
| API-equivalent cost, n=1 | $3.71 | $4.29 + $2.30 index (baseline $5.16) |
| vendor benchmark, 7 repos, median of 4 | 88% fewer tool calls · 53% faster · 62% fewer tokens · 44% cheaper | LOCOMO memory benchmark only — **not comparable** |
| resident context after a multi-turn session | **~80% MORE** than file-reading (67k vs 18k on VS Code) | UNKNOWN |
| **cost per query vs plain grep** | **UNKNOWN.** No source gives a per-query token figure for either against grep; everything above is per-task | UNKNOWN |
| **cost on THIS repo** | **UNKNOWN — nothing was installed or run** | UNKNOWN |

## What I could NOT establish

- **Graft.** The reviewer names it as a fourth tool for a future comparison. I
  could not identify the project — the word is too common for a search to
  resolve, and I will not name a repo I have not opened.
- **GitNexus's licence.** Several forks exist (`abhigyanpatwari/GitNexus`,
  `acme-architecture/gitnexus`, `adambak033/GitNexus`); I did not open the
  upstream LICENSE file, so it is recorded as unestablished rather than
  guessed.
- **Whether CodeGraph indexes `.md` or `.sql`.** Their language table does not
  list either, and their docs say *"language support is automatic from the file
  extension."* I am reading absence from a list; I did not find a first-party
  sentence saying "markdown is not indexed." Treat as **strongly implied, not
  confirmed.** They do document a "custom file extensions" facility, which I
  did not read — it may or may not change this.
- **CodeGraph's coverage on Next.js App Router file-convention routing.** Their
  95.8% TypeScript figure is measured on *their own repo*, which is not a
  Next.js app. Nothing establishes what it finds in `src/app/api/v1/`. This is
  the single most decision-relevant unknown and only a trial answers it.
- **Whether any surveyed tool would have prevented tonight's two failures.** I
  reasoned from what the tools index; I did not reconstruct the two sessions.
- **SCIP's relationship to LSIF.** SCIP's README, as fetched, does not mention
  LSIF. Glean's does, listing both as accepted formats. I did not establish the
  succession relationship between them and have not asserted one.
- **Every per-run figure in §2 is n=1**, self-reported by one reviewer on his
  own closed-source project, on a Swift/server codebase that is not ours. Every
  figure in the vendor benchmark is self-reported by the vendor, with a
  disclosed methodology and a disclosed earlier error — better than most, and
  still the vendor.
