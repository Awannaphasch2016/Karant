# Context-layer recon — 2026-09-17

Primary-sourced scan of vendors that ingest a corpus (repo or docs) and maintain a
retrieval-optimized derived structure, evaluated against Karant's doctrine that a
derived structure must be an honest PROJECTION (rebuildable from source, no fact
born nowhere else). UNVERIFIED RECON, not a decision — nothing here was reviewed
or adopted.

---

## 1. Mixedbread (mixedbread.ai → mixedbread.com)

- **source-types**: PDFs, images, documents, code, video — the "Stores" product ingests files. [docs](https://www.mixedbread.com/docs)
- **derived structure**: hybrid (embedding index + reranker); index internals not published. UNVERIFIED — could not confirm from primary source whether pure vector or hybrid lexical+vector.
- **freshness**: files uploaded per Store (`POST /v1/stores/{id}/files`) — one-shot ingest per call; no evidence of watch/auto-resync from a git repo or folder. UNVERIFIED for auto re-index.
- **API shape**: `POST /v1/stores` (create), `POST /v1/stores/{id}/files` (add file); search/QA endpoints referenced but not itemized in the fetched page ("Search Chunks", "Question Answering", "List Store Chunks"). Base URL `https://api.mixedbread.com/`. [api-reference](https://www.mixedbread.com/api-reference)
- **self-hosted vs rented**: rented SaaS; Enterprise offers "BYOB and BYOC" per the pricing page — no open-source self-host escape hatch confirmed. [pricing](https://www.mixedbread.com/pricing)
- **price floor**: Starter (free) = $5 one-time credit, 10 stores, 100 req/min. Scale = $20/mo credit, 10,000 stores. Usage: semantic search $4/1K queries (+$1.50–3.50 reranking), grep search $0.10/1K queries, indexing $1.50–3/1M content tokens, storage $0.50/1M tokens/month. [pricing](https://www.mixedbread.com/pricing)
- **maturity**: GA product with public pricing and documented endpoints.
- **DOCTRINE CHECK**: RISK OF SECOND SOURCE OF TRUTH. A Store is Mixedbread's own persistent object holding uploaded content + derived chunks/embeddings; the fetched docs describe no declarative "resync from source" primitive — ingestion is push-based. If karant docs change, someone must remember to re-push; the Store does not define itself as rebuildable from a named source pointer. Verify any sync/connector feature before trusting it as a pure projection.

## 2. aider repo-map (PATTERN REFERENCE — not for rent)

- **source-types**: any git-tracked codebase.
- **derived structure**: dependency graph ("edges connect files which have dependencies") plus per-file symbol/signature outlines. Whether tree-sitter/AST underlies it was NOT confirmed on the docs page itself (defers to a blog post). UNVERIFIED for tree-sitter from the primary page. [aider.chat/docs/repomap.html](https://aider.chat/docs/repomap.html)
- **freshness**: regenerated per aider run against the live git tree — recomputed fresh, not a stored index. Exact caching UNVERIFIED.
- **API shape**: not a network API — local CLI feature; map assembled in-process and injected into the prompt, budget-capped by `--map-tokens` (default ~1k).
- **self-hosted vs rented**: fully open source, local, free.
- **maturity**: GA, shipped in aider, widely used.
- **DOCTRINE CHECK**: honest PROJECTION by construction — recomputed from the git tree each invocation, stores no independent fact. This is the pattern Karant's doctrine already describes; cited as reference model only.

## 3. Sourcegraph / Cody context APIs

- **source-types**: git repositories connected to a Sourcegraph instance.
- **derived structure / freshness / API shape**: docs (`sourcegraph.com/docs/cody/core-concepts/context`, `.../capabilities/agentic-context-fetching`) describe "Context Filters" (admin include/exclude repo patterns) and "agentic context fetching" (Cody pulls context via MCP/OpenCtx/terminal at query time), but no concrete method names surfaced. UNVERIFIED — could not confirm endpoint/method signatures from primary source; one direct fetch 403'd.
- **self-hosted vs rented**: both — self-hosted Sourcegraph Enterprise instance or cloud; Cody is a client feature over the instance.
- **price floor**: UNVERIFIED — not reached in this pass.
- **maturity**: GA, Enterprise-gated (Context Filters requires Cody Enterprise + instance ≥5.4.0 per fetched snippet). [context filters](https://sourcegraph.com/blog/cody-enterprise-june-2024)
- **DOCTRINE CHECK**: appears to be a query-time projection over Sourcegraph's own code-search index (not an accreting memory store) — inferred from marketing/blog framing, not a confirmed spec. Flagged UNVERIFIED rather than asserted.

## 4. Greptile (greptile.com)

- **source-types**: git repositories (GitHub etc.).
- **derived structure**: graph + embeddings — Greptile's own docs: `POST /repositories` "queues a repo... for processing into a graph and embeddings." [docs.greptile.com](https://docs.greptile.com/api-reference/introduction)
- **freshness**: explicit `POST /repositories` submit per repo; a `sha` field in the response marks indexed state — reads as index-per-call, not auto-watching resync. UNVERIFIED whether resubmission is required per commit or Greptile polls.
- **API shape**: `POST /repositories` (submit → index), `POST /query` (natural-language question, OpenAI chat-message format in; answer + relevant files/functions/classes out). [quickstart](https://docs.greptile.com/quickstart)
- **self-hosted vs rented**: rented SaaS; Enterprise offers "self-hosting capability." [pricing](https://greptile.com/pricing)
- **price floor**: Starter free — unlimited repos, 50 credits/month, 1 active developer. Pro $30/seat/month, 50 credits/developer, +$1/extra credit. Open-source (MIT/Apache) projects free. [pricing](https://greptile.com/pricing)
- **maturity**: GA, documented REST API with quickstart and reference.
- **DOCTRINE CHECK**: RISK OF SECOND SOURCE OF TRUTH if not resubmitted on every change — the index is keyed to a submitted `sha`; if the repo moves and nobody re-POSTs, Greptile answers from a stale projection with no drift signal (UNVERIFIED whether the API surfaces staleness). Architecturally rebuildable (delete + resubmit reproduces it), but needs an explicit re-sync trigger — unlike aider's map, which recomputes every run.

## 5. Linear's agent context layer

- **status**: real technical docs exist but are preview-grade: "Linear for Agents APIs are currently in active development and available as a Developer Preview" — an Agent Interaction API + SDK delivering session events by webhook over the existing GraphQL API, with a `promptContext` field for session context strings. [linear.app/docs/agents-in-linear](https://linear.app/docs/agents-in-linear), [linear.app/developers/agents](https://linear.app/developers/agents)
- **derived structure**: none described — context is read live off Linear's GraphQL object graph, not a separate embedding/graph store.
- **DOCTRINE CHECK**: query-time access to Linear's own system-of-record, not a derived structure, so the projection question mostly does not apply. Preview, not GA; a project-management context layer, not a document/code corpus layer. Noted for completeness; not pursued.

## 6. Zep / Graphiti

- **Graphiti** (open-source core, Apache-2.0): `add_episode()` ingests raw text/JSON "episodes"; entities/relationships extracted automatically. Search is hybrid — semantic embeddings, BM25 keyword, graph traversal, graph-distance reranking. Facts are temporal triplets with validity windows; superseded facts are invalidated (not deleted) and traced to their source episode. Self-hostable on Neo4j, FalkorDB, or Amazon Neptune (Kuzu deprecated). [github.com/getzep/graphiti](https://github.com/getzep/graphiti)
- **Zep** (managed layer over Graphiti): hosted-only commercial — "No infrastructure to run"; Cloud+BYOK and BYOC at Enterprise. [getzep.com/pricing](https://www.getzep.com/pricing)
- **price floor**: Free = 10,000 credits/month, 2 projects, 1 seat. Flex = $125/mo, 50,000 credits, 5 projects. Flex Plus = $375/mo, 200,000 credits. [pricing](https://www.getzep.com/pricing)
- **maturity**: Graphiti GA open source, active repo; Zep GA commercial.
- **DOCTRINE CHECK**: SECOND SOURCE OF TRUTH BY DESIGN, explicitly — an agent-memory product meant to accrete facts extracted from conversation/episodes over time, including facts never written back to any source document. Direct tension with "no fact born nowhere else"; safe only if every episode is itself a stored, re-ingestible source artifact and the graph is never allowed to hold a decision existing nowhere else.

## 7. LlamaIndex LlamaCloud (LlamaParse + index)

- **source-types**: documents (PDF, DOCX, etc.) via LlamaParse; indexed output queryable via LlamaCloud retrieval APIs.
- **derived structure**: parse → structured/markdown → index (vector); "Indexing (v2)" is a billed line-item (2 credits/exported page, 1 credit/query, 100 credits/chat turn), confirming a persistent index product distinct from one-shot parsing. [pricing](https://developers.llamaindex.ai/typescript/cloud/general/pricing/)
- **freshness**: credit-metered per parse call; UNVERIFIED whether an auto-watch/resync connector exists versus manual re-upload per change.
- **API shape**: parse tiers (Fast/Cost-effective/Agentic/Agentic Plus), extract, Split, Classification, Indexing — all credit-metered REST operations per the pricing doc; exact endpoint paths not captured this pass.
- **self-hosted vs rented**: rented; the LlamaIndex framework is open source, but LlamaCloud/LlamaParse are managed cloud only.
- **price floor**: $1.25 per 1,000 credits; new accounts start with 10,000 free credits/month per the signup page. [llamaindex.ai/pricing](https://www.llamaindex.ai/pricing), [signup](https://www.llamaindex.ai/signup)
- **maturity**: GA, detailed per-operation public pricing.
- **DOCTRINE CHECK**: closer to an honest PROJECTION than Zep — parse output and index derive from uploaded documents; re-parsing the same source should reproduce the structure (parse caching noted at 48h). The risk is operational, not architectural: nothing auto-detects a changed source `.md`, so staleness is a process-discipline problem unless a drift-detecting connector is confirmed.

## 8. Chroma Cloud (INFRASTRUCTURE — not corpus-managing)

- Vector store with full-text and metadata search; the user supplies embeddings and owns the pipeline entirely. Rented cloud OR self-hosted Chroma OSS.
- **price floor**: Starter $0/mo + usage, $5 free credit, 10 databases. Team $250/mo + usage. Usage: write $2.50/GiB, storage $0.33/GiB/mo, query $0.0075/TiB, egress $0.09/GiB. [trychroma.com/pricing](https://trychroma.com/pricing). GA.
- **DOCTRINE CHECK**: cleanest case — pure infrastructure; the projection question lands entirely on Karant's own pipeline, same as today's Postgres approach. Does not solve "stop hand-rolling" — ingest, chunking, and resync stay yours.

## 9. Turbopuffer (INFRASTRUCTURE — not corpus-managing)

- Hybrid vector + full-text index, ANN search, bring-your-own pipeline. Rented only; no self-host OSS core found.
- **price floor**: Launch minimum $16/month; Scale minimum $256/month; Enterprise ≥$4,096/month (+35% usage premium). No free tier found; per-unit rates behind an interactive calculator not captured. [turbopuffer.com/pricing](https://turbopuffer.com/pricing). GA.
- **DOCTRINE CHECK**: same as Chroma — pure infrastructure; does not address the "stop hand-rolling the pipeline" goal by itself.

## 10. Exa (exa.ai) — ADJACENT / DIFFERENT CATEGORY

- Neural search over the open web, not a corpus you own. Enterprise mentions "custom indexes" — UNVERIFIED whether that equals uploading a private repo/docs corpus.
- **API shape**: `/search`, `/contents`, `/answer`, `/monitors`, plus an async Agent API. **Price**: pay-as-you-go — Search $7/1K requests, Deep Search $12–15/1K, Contents $1/1K pages, Answer $5/1K, Monitors $15/1K; $20 free credit on signup. [exa.ai/pricing](https://exa.ai/pricing). GA.
- **DOCTRINE CHECK**: not applicable — it queries an external corpus Karant does not control, so it cannot serve as Karant's own document projection. Out of scope below except via the unverified Enterprise custom-index option.

## 11. claude-mem (self-host comparison row only)

Present locally in this environment as a self-hosted memory/observation tool. Not deep-researched per the brief — included only as the comparison point for full self-hosting: you own ingestion, storage, and resync end to end, which is exactly the hand-rolled cost the user wants to stop paying, and exactly the doctrine-compliance guarantee that renting trades away by degree.

---

## Recommendations (recon only — not a decision)

### (a) Code-context layer on the karant repo — top 3

1. **aider repo-map pattern, self-applied** (not rented). One-week probe: point aider (or a small tree-sitter+graph script modeled on its public description) at the karant repo and diff the symbol map against `git log` after a small real commit.
   - EXP claim: *a repo-map regenerated fresh after a real commit reflects 100% of the commit's added/removed top-level symbols with zero manual steps — staleness after a commit is measurably zero, unlike a hand-rolled index needing a remembered re-run.*
2. **Greptile** — documented `POST /repositories` / `POST /query`, genuine free tier (50 credits/month). One-week probe: submit the karant repo, ask 10 real engineer questions ("where is the agent cage enforced", "what does 0041 fix"), score against known answers.
   - EXP claim: *Greptile's `/query` answers to 10 held-out karant-repo questions (known-correct file answers from CLAUDE.md's own map) name the correct file ≥70% of the time, beating a plain `grep -r` baseline on the same 10 by a stated margin.*
3. **Sourcegraph Cody** (self-hosted or free-tier cloud) — retrieval mechanics UNVERIFIED this pass; confirm before spending real time.
   - EXP claim: *Cody's agentic context fetching on the same 10 held-out questions resolves a citable file+line at least as often as the Greptile probe — a head-to-head number, not a vibe check.*

### (b) Knowledge-base/docs context layer for karant's corpus — top 3

1. **Mixedbread Stores** — named by the user; free tier ($5 credit, 10 stores), documented endpoints. One-week probe: one Store, upload `docs/spec/` + `docs/record/`, run 15 real questions Karant's `/ask` already answers, compare citations to Karant's answer-contract output.
   - EXP claim: *Mixedbread semantic search over the uploaded Store returns the correct source file in top-3 for ≥80% of 15 held-out questions, measured against Karant's own `retrieve.ts` output as ground truth.*
2. **LlamaCloud (LlamaParse + index)** — GA, 10,000 free credits/month. One-week probe: parse+index a sample of the Thai-language corpus (the hardest case per CLAUDE.md's Thai rules) and check text integrity.
   - EXP claim: *LlamaParse output for a 10-page Thai document preserves `Array.from(text).length === char_length(text)` parity (Karant's existing NFC/offset integrity check) for ≥95% of paragraphs — a falsifiable data-integrity number, since Thai corruption is the named failure mode.*
3. **Zep/Graphiti** — HIGH DOCTRINE RISK above; probed specifically to test that risk empirically rather than ruling it out on paper.
   - EXP claim: *after ingesting 20 karant chunks as episodes and asking a question whose correct answer changed between two chunks, the graph cites the superseded fact as invalidated rather than silently returning it — it passes this "did the old fact really get marked stale" test, or demonstrably fails and the doctrine risk is confirmed.*

Chroma Cloud, Turbopuffer, and Exa are excluded from both lists: the first two are pure infrastructure (they do not stop the hand-rolling), and Exa queries the open web rather than a corpus Karant owns.

---

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
