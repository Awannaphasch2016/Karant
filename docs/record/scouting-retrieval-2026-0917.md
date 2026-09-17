# Scouting: search & retrieval for agents — five-talk cluster

2026-09-17. Source: five conference talks, transcripts on disk at
`/tmp/claude-1000/-workspaces-karant/transcripts/`. Quotes are approximate
(ASR transcripts) — paraphrase-grade even in quote marks. Tagged CLAIM
(vendor-asserted, unverified) vs OBSERVED (mechanism description, plausible
independent of vendor numbers).

## 1. Pinecone 2.0 / "Nexus" — Edo Liberty (`IN-rb-9WmiY.txt`)

- Targets "tribal knowledge" (company norms/priorities/deprecations), not
  general or document-specific knowledge, which the talk says RAG already
  solves. OBSERVED framing only.
- Core artifact is a **manifest**: agent declares what it cares about, Nexus
  decides what structures to build (SQL, vector, graph, markdown) and
  maintains them opaquely. CLAIM.
- Query API takes an explicit token/dollar budget per call, not a chat
  call. Answers are produced by a **runtime coding agent** that writes and
  executes code against the store (REPL-style) rather than using a static
  toolset — CLAIM: cut tool-definition prompting ~150k → <1k tokens.
- CLAIM (unmethodolgized, vendor-reported): 77–90% token reduction, 20–77%
  latency reduction, higher accuracy vs. agent-with-tools baseline.
- No content on non-English text, chunking, or scoring.

## 2. "Unreasonable effectiveness of BM25 for agentic search" — Jo Kristian Berge, Hornet Dev (`fZH97QHHYjY.txt`)

- Agentic search = search inside an agent loop; needs a capable model, a
  harness, and a retrieval engine.
- Central claim: BM25 works better now because **the querier changed** — an
  LLM types longer, entity/date/operator-rich queries vs. short human
  queries (compares to AOL logs). OBSERVED, vendor-independent.
- Cites **BROWSECOMP-Plus** (~830 riddle QA, ~105k docs): gold evidence
  stuffed into context → near-perfect accuracy ("reasoning is not the
  bottleneck"); the same model wired to a real retrieval tool drops sharply
  — **retrieval quality, not model capability, bottlenecks agentic QA**.
  Secondary source, UNVERIFIED here.
- Notes the benchmark's own BM25 baseline used bad hyperparameters for long
  documents — "which BM25 do you mean" — k1/b tuning matters a lot.
  CLAIM/contested.
- Cites a Waterloo paper: treat retrieved docs as a **virtual filesystem**,
  progressive disclosure (title+snippet, read-more on demand) via
  bash/ripgrep-style primitives, rather than flat top-k. OBSERVED.
- Classical single-query NDCG evaluation is "kind of dead" for agentic
  search — should measure end-task accuracy over a multi-query trajectory.
- BM25 stays attractive for agents: cheap (no GPU embedding), and
  **explainable** (literal matches let the model see why a hit matched,
  aiding reformulation). Recommends BM25 + grep as the strong pairing.

## 3. "The Search Engine for the Agentic Web" — Will Bryk, Exa (`59AA5kIoqjA.txt`)

- Framing/sales talk, thin on mechanism. Core claim: keyword-only search
  misses intent ("shirts without stripes" returns striped shirts);
  embeddings layered on keyword fix this. OBSERVED but generic.
- CLAIM: "5,000 search engines for 5,000 customers" — per-tenant
  configurable retrieval (speed/quality/domain filters/time windows).
- CLAIM: token-efficient extraction (~100 most-relevant tokens per doc, not
  full snippets) and structured-output extraction mode. No method
  disclosed — vendor feature, RENT-only candidate.
- Nothing on chunking, tokenization, hybrid weighting, or freshness.
  Lowest technical yield of the five.

## 4. "Connect AI to Billions of Legal Documents" — Jacob (Legora) + Simon Eskildsen, turbopuffer (`V-isu4eTHgw.txt`)

Highest-detail talk; most load-bearing for Karant's Postgres question.

- Legora's migration: single Elastic → regionally sharded Elastic (US/EU/
  APAC residency) → **Postgres + pgvector + tsvector** (explicitly NOT real
  BM25 — "we lost a little retrieval performance"), 4,000 partitions
  bucketed by project key → **turbopuffer** at ~400M docs.
- OBSERVED, measured (Legora's own production incident, most trustworthy
  single data point in the cluster): hot/cold projects landed in the same
  partitions; querying a cold one evicted a hot one from cache
  ("thrash the cache") — **P99 latency went 100ms → 20 seconds**.
- turbopuffer: writes go straight to object storage, no disk replication or
  consensus; per-namespace (= per-tenant) isolation, each independently
  encryptable with a customer-managed key. Hot namespaces cache in DRAM/
  NVMe, cold ones (their example: Danish law) sit on object storage and eat
  ~200ms per query when hit — why cost stays low even at "10B vectors."
- Vector index is a clustered tree, not an HNSW-style graph — graph
  traversal needs many sequential round trips, fatal against object storage
  rather than RAM. Stated as fundamental, not incidental.
- BM25 mechanics: postings-list hashmap per term → intersect lists →
  IDF-weighted scoring while intersecting. Claim: "text search at web scale
  is more computationally expensive than vector search" — stated flatly,
  not benchmarked on stage.
- CLAIM (own numbers, not audited): latency improved "an order of
  magnitude," median and P99, moving Postgres/pgvector → turbopuffer.

## 5. "Where RL Will Take Search" — Maximilian-David Rumpf, SID.ai (`iJVxxxHM_Oc.txt`)

- Narrative: hand-written rules (BM25/PageRank) → narrow trained models
  (vectors, rerankers) → **pure RL search agent** making all retrieval
  decisions itself, no hard-coded pipeline. Analogized to AlphaZero. CLAIM,
  no methodology beyond "we did RL."
- Names a real architectural point: "the reranker might know the results
  are insufficient... but can't take action, it can only return the results
  even when they're bad" — fixed pipelines accrue a long tail of unhandled
  edge cases. OBSERVED, sound independent of the RL pitch.
- CLAIM (own benchmark/model): agentic search costs 100–1000x more compute,
  takes minutes not ms; agents spend 30–50% of tokens searching. Their
  "SID-1" sub-agent claims ~20x faster (2min→5s), ~100x cheaper than a
  frontier model self-searching, beating vector+reranker on accuracy. No
  independent benchmark, no released weights — UNVERIFIED.
- Design pattern worth noting regardless of RL: **delegate search to a
  sub-agent so the main agent's context only ever sees filtered results**.
- Requires a "verifiable, grindable" reward (repeatable thousands/sec in
  training) — an RL-training precondition, not borrowable without building
  an RL loop; not actionable for Karant.

---

## Cluster synthesis

**Agreement (the signal):** Hybrid lexical+vector beats either alone —
nobody argues pure-vector suffices at scale (Berge and Bryk converge from
opposite starts). **Retrieval quality, not model reasoning, bottlenecks
agentic QA** — Berge's BROWSECOMP-Plus point and Rumpf's "reranker can't
act" point are the same observation from two directions. Agents are a
**different querier**: longer, more query-sophisticated, higher-volume —
reframes evaluation toward end-task trajectory success, not single-query
NDCG. Multi-tenant isolation is a real recurring cost independent of
retrieval algorithm (Legora's whole migration story).

**Contradiction (the interesting part):** Pipeline determinism (Berge/
Legora/turbopuffer: engineer good primitives, let the agent drive them) vs.
learned control (Rumpf: hand-design nothing, let RL discover strategy) —
genuinely incompatible philosophies, flagged not resolved. **BM25's
status**: Berge argues for it as a first-class agentic primitive; Legora
*dropped real BM25* on Postgres (tsvector) and only got it back by leaving
Postgres — a direct, checkable claim that Postgres FTS is a materially
worse BM25 implementation than a purpose-built engine. Index architecture:
turbopuffer explicitly rejects graph-based vector indexes for its storage
tier (round-trip cost vs. object storage), against the common assumption
that graphs are superior. **Chunking is undiscussed by all five** — a real
gap, not agreement. Reranking: Rumpf treats it as foldable into RL; nobody
else addresses removing it. Index freshness: only Liberty touches it, at a
narrative level, no mechanism.

**What "agentic" changes vs. classic RAG**, per this cluster: not the
retrieval primitives themselves, but (a) query volume/sophistication rises
an order of magnitude, (b) evaluation shifts to end-task trajectory success,
(c) retrieved content is increasingly explored as a filesystem
(progressive disclosure) rather than a flat top-k list, (d) a search
sub-agent pattern emerges to keep dead-ends out of the main context.

---

## Karant-specific section

- **Legora's BM25/tsvector quality gap is the single most relevant fact
  here, and it compounds our existing Thai constraint.** Legora measured
  Postgres `tsvector` giving materially worse BM25 relevance than a
  purpose-built engine, on *English* text with normal tokenization.
  CLAUDE.md already documents a second, Thai-specific failure of the same
  mechanism: no Thai text-search config means an unsegmented sentence
  becomes one lexeme and `ts_rank` silently returns 0. Two independent,
  compounding weaknesses in `search_chunks` (migrations 0002/0032). Our
  `Intl.Segmenter('th')` + `text_seg` fixes the tokenization failure but
  never touches the scoring-quality gap Legora measured — `search_chunks`'s
  ranking quality vs. real BM25 is UNVERIFIED even once segmentation is
  correct.
- **Berge's "which BM25 do you mean"** (k1/b tuning matters for long docs)
  applies directly: `ts_rank`/`ts_rank_cd` have no k1/b surface and
  different length normalization than textbook BM25 — a second, separate
  gap from segmentation. Silent failure mode: believing "we segmented Thai
  correctly, so ranking is fine" when ranking was never BM25-equivalent in
  either language.
- **pg_trgm-as-fuzzy-candidate-only is already the right call** per this
  cluster's hybrid consensus — `search_chunks` already does trgm-candidates
  feeding ranked results, never exact matching. ALREADY DONE; the cluster
  corroborates rather than adds.
- **BROWSECOMP-Plus validates the coverage-gate-before-retrieval design**
  directly: if retrieval quality dominates accuracy, refusing to
  search-first-and-rationalize-second (`src/lib/answer/answer.ts`) is the
  correct response to exactly the failure Berge's benchmark shows.
- **turbopuffer's namespace/memory-hierarchy design is RENT-shaped, not a
  technique to copy** at Karant's scale. Our isolation is RLS + org_id
  scoping (0001, 0032's single-client assertion) — a different mechanism
  for a much smaller corpus (per-org government documents, not "10B
  vectors, hundreds of tenants"). No evidence Karant is near the scale
  where Legora's cache-thrashing incident (20s P99) would bite. DELIBERATELY
  REJECT premature migration; name it as a scale-trigger to watch (§ Top 5).
- **Progressive disclosure via a virtual filesystem (Waterloo, cited by
  Berge)** assumes title+snippet previews. For Thai, a naive byte/char-count
  snippet risks cutting mid-grapheme-cluster or mid-tone-mark — must reuse
  the `Array.from()`-safe path CLAUDE.md already mandates for offsets. Not
  automatic; would touch `src/lib/answer/retrieve.ts` and any future
  snippet-preview UI.
- **Exa's "shirts without stripes" point is language-agnostic**, no new
  Thai-specific finding — already covered by vector search alongside
  lexical in `search_chunks`.
- **No talk discusses character- vs. token-based chunking** — provides no
  evidence for or against Karant's character-chunking rule; the existing
  #2-ranked chunk-size EXP (from AI21's numbers) is untouched by this scout.
- **Nexus's manifest + opaque self-managed store directly conflicts with
  doctrine** — "derived structures must be projections rebuildable from
  source, never a second source of truth." An agent-rewritten, unauditable
  store is incompatible with "every answer resolves to a page, clause or
  cell in a real file." DELIBERATELY REJECT.

---

## Verdicts

- **ALREADY DO**: hybrid lexical+vector with trgm as fuzzy-candidate-only
  (`search_chunks`, 0002/0032); coverage gate before retrieval
  (`src/lib/answer/answer.ts`) — validated by Berge's BROWSECOMP-Plus point.
- **WORTH STEALING**: (1) measure `search_chunks` scoring against real BM25
  independently of the Thai-segmentation fix; (2) search-sub-agent isolation
  pattern (Rumpf; Berge's workspace-expansion paper) for any future
  multi-query MCP retrieval tool.
- **DELIBERATELY REJECT**: Nexus's opaque self-managed store (doctrine:
  no second source of truth); turbopuffer/object-storage migration at
  current scale (no measured incident to justify it — revisit only on a
  named trigger, not preemptively); Rumpf's pure-RL search agent (needs an
  RL training loop Karant has no infrastructure or product reason to build;
  unverifiable per "Karant executes nothing").
- **RENT**: turbopuffer and Exa are the only named services, and neither
  states pricing/free-tier on stage — UNVERIFIED, not actionable without
  pulling pricing pages (not done here). Exa is also the wrong shape
  regardless (web/company search, not closed-corpus document search).

---

## Top 5, ranked by value-per-effort, each falsifiable

1. **Measure `search_chunks` ranking quality against textbook BM25**,
   independent of segmentation. Touches: migration 0002 (`search_chunks`,
   `ts_rank`/`ts_rank_cd`). EXP: N Thai + N English query/expected-chunk
   pairs from the live corpus; compare ranked order against reference BM25
   (k1=1.2, b=0.75) over the same `text_seg` tokens. **Loses if**: rank
   correlation (Kendall's tau) exceeds a pre-registered threshold (e.g. 0.7)
   on both languages — then Postgres FTS is "close enough" and this stops.
2. **Replace single-query accuracy with multi-query trajectory success** in
   `answer-checks`, per Berge's point. Touches: `src/lib/answer/answer.ts`.
   EXP: for known-Answered questions, count `search_chunks` calls before a
   grounded citation, Thai vs English. **Loses if**: counts are statistically
   indistinguishable — segmentation isn't costing extra retrieval rounds.
3. **Snippet-safety audit** before any progressive-disclosure/preview UI.
   Touches: `src/lib/answer/retrieve.ts`, `scripts/thai-checks.mjs`. EXP:
   generate snippets by naive byte/char slicing on 50 live Thai chunks vs.
   `Array.from()`-safe slicing. **Loses if**: naive slicing produces zero
   visibly broken glyphs on the sample.
4. **Pre-register a scale trigger** for revisiting Postgres-vs-dedicated
   search engine, instead of deciding now. Touches: `docs/spec/PHASE-1.md`
   or `docs/record/lessons.md`. Not a build EXP — a documented threshold
   (e.g. `search_chunks` P99 latency, or chunk count). **Loses if**: nobody
   can name a believable trigger number — then the "might need this later"
   worry is unfounded and should be dropped.
5. **Sub-agent search isolation for MCP**, only if `mcp/index.mjs` ever
   grows a multi-step/multi-query retrieval tool (today its tools are
   single-shot, read-only by design — no tool may open a gate). Record as a
   design note, not an action. **Loses if**: no such tool is ever proposed —
   drop from future scouting after one cycle.

---

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
