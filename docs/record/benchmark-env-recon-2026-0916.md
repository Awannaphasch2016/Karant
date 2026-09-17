# Recon: Agent behavior eval harnesses — 2026-09-16

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

## Summary

Karant's internal multi-agent engineering harness (Claude Code + subagents) needs to evaluate AGENT OPERATOR BEHAVIOR: tool selection, refusals when appropriate, evidence trails for claims. Current evals are SQL over Postgres `usage_ledger`, transcript scans, and Playwright UI probes. Research covers nine candidate tools across sandboxing, scorer types, eval-set workflows, CI integration, self-host story, and maintenance signals.

## Comparison table: Core dimensions

| Tool | Scorer types | Environment control | Eval-set workflow | CI story | Self-host | Maintenance status |
|---|---|---|---|---|---|---|
| **Inspect AI** | Model-graded, regex, custom | Docker/K8s/Modal sandbox (ext API) | Cases as folders, 200+ pre-built | Programmatic via `inspect eval` CLI | Yes (Python) | Active (Aug 2026 release, v0.1.x) |
| **promptfoo** | Red team + security focus | None (agent-based) | YAML config + prompts | GitHub/GitLab/Jenkins CI | SaaS primarily | Active (2026 updates noted) |
| **OpenAI Evals** | LLM-graded, custom code | None explicit | JSON registry | Documented but unclear | GitHub repo only | Maintenance mode (last push 2026-04-14, 219 open issues) |
| **Braintrust** | LLM + code + human | Cloud-hosted | Prod trace → dataset (1-click), versioned | SaaS dashboard UI | No (cloud-only) | Active (marketing-driven) |
| **DeepEval** | 50+ specialized, LLM-as-judge | None (process-level) | pytest assert | pytest native, GitHub Actions | Yes (Python open-source) | Active, with Confident AI tier |
| **W&B Weave** | Code + LLM-as-judge + similarity | Cloud-hosted | Multi-turn traces | Leaderboard comparison UI | No (Weave is SaaS) | Active (2026 Claude integration noted) |
| **Arize Phoenix** | 6+ built-in, custom, multi-criteria | None (process-level) | Traces via SDK, datasets | Dashboard UI | Yes (pip/Docker, fully open-source) | Active (agent-focused improvements) |
| **SWE-bench / Terminal-bench** | Deterministic test pass/fail | Docker pinned deps + hidden suite | Instance → patch → test orbit | Leaderboard | GitHub (reference impl only) | SWE-Bench active; Terminal-Bench v2.0 |

## Tool profiles

### 1. Inspect AI (UK AI Safety Institute)
**Source:** https://inspect.aisi.org.uk, https://github.com/UKGovernmentBEIS/inspect_ai

- **Scorers:** Model-graded (e.g. `model_graded_qa()`), string matching (`includes()`), custom classes. Combine multiple per case.
- **Environment:** Runs untrusted agent code in Docker, Kubernetes, Modal, Proxmox, Vagrant via extension API; pinned isolation.
- **Eval authoring:** Python-first; dataset + agent + scorer composition. 200+ pre-built eval templates included.
- **CI:** `inspect eval` CLI + Python `eval()` API; no explicit GitHub Actions binding documented (UNVERIFIED).
- **Self-host:** Yes, Python package; extensible runner registry.
- **Maintenance:** Recent release 2026-08-21, open issues (May–June 2026), added Claude Opus 5 support. Actively maintained.
- **Cost model:** UNVERIFIED (not documented in fetched page).

### 2. promptfoo
**Source:** https://www.promptfoo.dev

- **Scorers:** Security/attack-focused (prompt injection, jailbreaks, data leaks, tool misuse, toxicity). Vectorized red-team graders.
- **Environment:** Agent-based (no sandboxing mentioned).
- **Eval authoring:** YAML config + attack scenario library.
- **CI:** GitHub/GitLab/Jenkins integration; on-premise or cloud deploy.
- **Self-host:** Possible on-premise; primary offering is SaaS.
- **Maintenance:** Active 2026 updates noted.
- **Cost model:** UNVERIFIED.
- **Fit note:** Strong for LLM safety testing; weaker for agent operator behavior (tool routing, step sequencing).

### 3. OpenAI Evals
**Source:** https://github.com/openai/evals

- **Scorers:** Custom code + LLM-graded (custom implementations). Registry-based.
- **Environment:** None; runs as Python script.
- **Eval authoring:** JSON registry of benchmarks; custom scorer code in Python.
- **CI:** Documented but stale; appears unsupported for modern workflows.
- **Self-host:** GitHub repo; no package manager release recent.
- **Maintenance:** Last push 2026-04-14; 219 open issues (many unresolved 2025 onward). Appears in maintenance-only mode.
- **Maturity signal:** UNVERIFIED if actively used by OpenAI for new model releases.
- **Fit note:** Pioneer framework but now dated relative to alternatives.

### 4. Braintrust
**Source:** https://www.braintrust.dev

- **Scorers:** LLM + code + human votes.
- **Environment:** Cloud-hosted; no local execution option documented.
- **Eval authoring:** Production traces → dataset (1-click conversion); versioned datasets for iteration.
- **CI:** SaaS dashboard UI; unclear programmatic CI binding.
- **Self-host:** Not offered. Cloud-only.
- **Pricing:** Flexible plans noted; details on pricing page (not fetched).
- **Maintenance:** Active; leverages production telemetry heavily.
- **Fit note:** Strong for prod-failure recovery workflows; weak for dev-time isolated evals.

### 5. DeepEval
**Source:** https://deepeval.com

- **Scorers:** 50+ specialized metrics (hallucination, answer relevancy, task-oriented, trajectory metrics for agents). LLM-as-judge. Custom scorers.
- **Environment:** None (process-level execution); pytest integrates.
- **Eval authoring:** pytest assert syntax (`assert_test()`); `deepeval test run` command.
- **CI:** pytest native; requires custom GitHub Actions workflow (no plug-and-play action provided).
- **Self-host:** Yes, open-source Python; enterprise self-hosted via Confident AI commercial tier.
- **Maintenance:** Active; trajectory metrics for agents added recently.
- **Cost model:** LLM judge calls metered; custom scorers free.
- **Fit note:** Excellent for test-driven agent eval; pytest familiarity needed; no JSON structured output mentioned (UNVERIFIED).

### 6. W&B Weave
**Source:** https://qaskills.sh/blog/weave-llm-evaluation-tracing-guide-2026/, https://arize.com/resources/llm-and-agent-evaluation-platforms/

- **Scorers:** Code (deterministic), LLM-as-judge, embedding similarity. Custom Python functions.
- **Environment:** Cloud-hosted SaaS; tracing via SDK integration.
- **Eval authoring:** Traces auto-captured; datasets extracted from runs; experiment comparison UI.
- **CI:** Leaderboard UI; no CLI gating pattern documented.
- **Self-host:** No; pure SaaS.
- **Maintenance:** Active 2026; Claude multi-turn chat support added.
- **Fit note:** Experiment-comparison paradigm (compare prompt A vs B over same dataset) is weaker for gate-on-behavior evals.

### 7. Arize Phoenix
**Source:** https://arize.com/llm-evaluation-platforms-top-frameworks/, https://thegeocommunity.com/blogs/generative-engine-optimization/arize-phoenix-llm-observability/

- **Scorers:** 6+ built-in templates (hallucination, relevance, toxicity, QA correctness), multi-criteria scoring. Custom evaluators via plugins.
- **Environment:** None (process-level). Fully local or self-hosted.
- **Eval authoring:** Traces via Python SDK; datasets created from traces or manual YAML.
- **CI:** Dashboard UI; no documented CLI-based gating.
- **Self-host:** Yes, pip install or Docker; fully open-source.
- **Maintenance:** Active 2026; agent-specific trace capture improvements noted.
- **Cost model:** Free (open-source); no third-party vendor calls required.
- **Fit note:** Best open-source, self-hosted fit; weak on CLI-gated CI (dashboard-driven only).

### 8. SWE-bench / Terminal-bench (patterns, not direct adoption)
**Source:** https://arxiv.org/pdf/2605.13139 (SWE-Cycle), https://arxiv.org/pdf/2602.11210 (SWE-MiniSandbox)

- **Methodology:** Deterministic test pass/fail (hidden suite); pinned Docker environment with dependencies frozen.
- **Reproducibility:** Containerized; runs identical across machines; 500-instance Verified subset (SWE-Bench v3).
- **Scoring:** Binary (all tests pass → success), measured per commit or patch.
- **CI:** Leaderboard submission; no self-run CI model documented.
- **Self-host:** Reference implementation on GitHub; not a package to import.
- **Fit note:** PATTERN ONLY: trust in deterministic scoring comes from isolation + fixture pinning + hidden held-out suite. Karant could adopt: (a) containerized runs for generated code, (b) held-out test suite stored separately, (c) runner pinning via image digest.

### 9. claude plugin eval (Claude Code native)
**Source:** https://code.claude.com/docs/en/plugin-evals

- **Graders (6 types):** `regex` (pattern match), `tool_used` (tool invocation + input regex), `tool_order` (precedence checks), `file_exists` (created files), `llm` (model-graded rubric, 2-of-3 vote), `baseline` (vs reference transcript).
- **Environment:** Isolated session per run; fresh home dir, Claude config, only target plugin loaded; no personal MCP/settings; Artifact tool off. OS-level sandbox on Bash (requires `bubblewrap`/`socat` on Linux).
- **Eval authoring:** Interactive `claude plugin eval init` + Markdown (`prompt.md` + `graders/*.md`) or manual YAML. 3 runs/case default; with/without plugin arms by default.
- **CI:** Exit codes: 0 (pass), 1 (fail/load error), 2 (partial: cost/auth), 130 (interrupt), 143 (terminate). `--json` for CI parsing; `--threshold` for gating; `--max-cost-usd` cost ceiling.
- **Output:** HTML report (auto-published to claude.ai artifacts if subscribed), JSON schema v1 with camelCase fields (schemaVersion, aggregates, cases[].arms.{with,without}[].graders[]).
- **Self-host:** Yes; runs on your machine as you; secrets via `ANTHROPIC_API_KEY` or Claude Code auth.
- **Maintenance:** v2.1.269+ (Sept 2026); under active development in Claude Code; new model support added regularly.
- **Cost model:** Every run and judge call metered to your Claude plan. `--max-cost-usd` enforced before each run start; cost estimate printed post-run.
- **Strengths:** Native to Karant's harness; JSON CI output; agent-operator-focused (tool_used, tool_order graders); no-plugin baseline for delta measurement; cost-gated.
- **Weaknesses:** Can only test plugins/skills; not a general agent eval framework; costs scale with runs × judge calls.

## Compatibility with Karant's current practice

Karant's existing evals: SQL over `usage_ledger`, transcript scanning, Playwright UI probes (fresh context).

- **SQL-based receipt audits** (current) → Persistent, queryable, scales to thousands of runs. Any tool above can feed results into Postgres for long-term trending via a lightweight script.
- **Transcript scanning** (current) → Tools 1, 3, 5, 7, 9 support JSON/YAML transcript inspection. Regex graders (Inspect, claude plugin eval) are closest to current scan pattern.
- **Playwright UI probes** (current) → Orthogonal to agent-eval harnesses; remains unchanged.

## Top 3 fits for Karant

### 1. claude plugin eval (Anthropic-native, CRITICAL evaluation framework)
**Rationale:** Native to Claude Code harness Karant already uses for agent orchestration. JSON CI output (schemaVersion v1) hooks directly into Postgres ledger storage. Tool-use graders (tool_used, tool_order) directly measure operator behavior (routing, sequencing). No-plugin baseline arm measures delta. Cost-gated (--max-cost-usd, per-run estimate).

**One-week trial shape:**
- Day 1-2: Write 3-5 test cases (prompt.md + graders/*.md) for a real plugin already in use (e.g., a Karant internal skill).
- Day 3: Run `claude plugin eval . --json results.json --runs 3` locally; inspect HTML report + JSON fields (cases[].arms.with[].graders[], aggregates.meanDelta).
- Day 4-5: Add CI gating: GitHub Actions → claude plugin eval . --json results.json --threshold 0.8 --max-cost-usd 20 --trust-plugin; parse exit code + aggregates.casesPassed.
- Day 6-7: Migrate one Postgres receipt audit to ingest eval JSON; backfill schema (schemaVersion, caseNames, grader types).

**Acceptance criterion:** JSON output parsed into new eval_runs table; one test case shows delta > 0.1 (plugin helps); CI gate blocks PR on exit 1.

**Expected cost:** $0.20-$1.50/trial (3 cases × 3 runs + baseline + judge calls; haiku/sonnet judge model).

### 2. Arize Phoenix (open-source, self-hosted, agent-native)
**Rationale:** Fully open-source + self-hosted (no SaaS dependency). Multi-criteria evals align with Karant's multi-turn agent decision trees. Traces capture agent step sequence (router → executor → validator). Can run in same Node infrastructure as Karant. Python SDK acceptable per brief (notes "Python acceptable only if tool truly requires it" — trace capture is core, not peripheral).

**One-week trial shape:**
- Day 1-2: Spin up Phoenix via Docker (docker run arize/phoenix-server); instrument one Karant subagent with Phoenix Python SDK to capture traces (tool calls, outputs, latency).
- Day 3-4: Write 2 custom evaluators in Python: (a) "tool sequence is correct order", (b) "no disallowed tools called". Add to Phoenix dashboard.
- Day 5: Run one agent 10 times; visualize traces + grader verdicts in Phoenix UI.
- Day 6-7: Export eval results (API or SDK); parse into Postgres ledger to compare with SQL-audited runs.

**Acceptance criterion:** 10 agent traces captured end-to-end; custom evaluator passes on 9/10 (one intentional failure); JSON export matches Postgres audit count.

**Expected cost:** Free (open-source). Infra: ~2GB RAM for Phoenix sidecar + Python SDK overhead (~100ms per trace).

### 3. Inspect AI (strong sandboxing, 200+ templates, actively maintained)
**Rationale:** Sandboxing via Docker/K8s (extension API) enables deterministic reproducibility—learning pattern from SWE-bench. 200+ pre-built eval templates provide reference implementations (agent-tool interactions, refusal patterns). Model-graded + custom scorers cover Karant's tool-behavior + output-correctness split. Actively maintained (Aug 2026 release).

**One-week trial shape:**
- Day 1-2: Review Inspect AI documentation + pick 2 pre-built templates closest to Karant agents (agent-tool use, refusal cases).
- Day 3-4: Author 3 Inspect eval cases in Python (agent, dataset, scorer). Use model_graded_qa() for output rubrics + custom tool_invoked_in_order() scorer.
- Day 5: Run inspect eval against a Karant agent with Docker sandbox; examine eval scores + grader explanations.
- Day 6-7: Compare Inspect JSON output vs claude plugin eval JSON shape; design adapter to backfill Postgres.

**Acceptance criterion:** 1 eval case runs deterministically 3 times (same score across runs); Inspect JSON scored graders parsed into Postgres; template library documented for team reuse.

**Expected cost:** ~$0.50-$2.00/trial (Claude calls for model-graded scorers; Inspect SDK free). Infra: Docker image pull (~800MB).

## Recommendation summary

- **Week 1-2: Adopt claude plugin eval immediately** (native, cost-gated, JSON structured). Karant can start writing test cases for existing plugins this week.
- **Week 3-4: Parallel trial of Phoenix + Inspect AI.** Phoenix for ongoing trace instrumentation (lower friction); Inspect for template library + sandboxing rigor.
- **Month 2: Integrate winners into CI.** Claude plugin eval gates plugin changes. Phoenix/Inspect feed agent-behavior reports (weekly digest) to Postgres, surfaced on workspace dashboard.

## Fetches and sources

- [Inspect AI docs](https://inspect.aisi.org.uk) — scorer types, sandboxing
- [Inspect AI GitHub](https://github.com/UKGovernmentBEIS/inspect_ai) — maintenance status (2026-08-21 release, active issues)
- [promptfoo docs](https://www.promptfoo.dev) — red-team scorers, CI integration
- [Braintrust](https://www.braintrust.dev) — trace-to-dataset workflow, scorer types
- [DeepEval](https://deepeval.com) — 50+ scorers, pytest integration
- [W&B Weave guide](https://qaskills.sh/blog/weave-llm-evaluation-tracing-guide-2026/) — code + LLM-as-judge scorers
- [Arize Phoenix docs](https://arize.com/llm-evaluation-platforms-top-frameworks/) — self-hosted, agent tracing, open-source
- [SWE-Bench paper](https://arxiv.org/pdf/2605.13139) — deterministic pinned-env pattern
- [Claude Code plugin-evals docs](https://code.claude.com/docs/en/plugin-evals) — grader types, CI exit codes, JSON schema, isolation details
- [OpenAI Evals GitHub](https://github.com/openai/evals) — maintenance status (2026-04-14 last push, 219 open issues)

## Gaps / UNVERIFIED

- OpenAI Evals: current active use by OpenAI for model evaluation (appears stale but unconfirmed).
- Braintrust: CLI-based CI integration (dashboard-driven only in fetched content; UNVERIFIED if CLI exists).
- W&B Weave: JSON structured output for CI parsing (leaderboard UI primary; UNVERIFIED if --json flag exists).
- Arize Phoenix: CLI gating pattern (dashboard-primary; UNVERIFIED if gate-on-exit-code exists).
- All tools: real-world agent-behavior eval benchmark corpus (all appear domain-agnostic; UNVERIFIED if any ship agent-specific test suites).

## Addendum (same day) — Actions-marketplace preflight, at Anak's prompt

Before hand-rolling more CI eval machinery, the toolbox check:

- **promptfoo-action** (github.com/promptfoo/promptfoo-action, marketplace
  "Test LLM outputs"): base-branch vs PR-branch eval, side-by-side diff
  posted as a PR comment, pass/fail counts, GH-Actions + internal caching.
  The "eval as PR gate with human-readable diff" pattern, rented free.
- **anthropics/claude-code-action**: the FULL Claude Code runtime inside
  an ephemeral runner — repo events (comment, issue, schedule) trigger a
  Claude session that shares nothing with any local session; supports
  plugins (plugin_marketplaces) and claude_args. Two uses for us:
  (1) model-graded scorers for region-shaped eval rows, run in CI;
  (2) A LIFTED OPERATOR — the lift-out doctrine's serverless shape:
  an agent-in-a-container, waiting to be called, zero shared state.
  Setup: /install-github-app from Claude Code.
- **anthropics/skills**: public Agent Skills repo — skills shippable into
  those CI-run sessions, so a lifted operator can carry house procedure.

Implication for the trial order: unchanged (claude plugin eval first),
but behavior-evals.yml should NOT grow bespoke reporting — promptfoo-action
owns the diff-comment pattern, claude-code-action owns model-graded and
lifted-operator cases. Build only the graders; rent the plumbing.

## Addendum 2 — the zero-cost intelligence supply (Anak's two ideas, verified)

1. **OpenRouter free tier, checked live 2026-09-16**: 24 of 444 models at
   $0/$0 (models API, public). Includes nemotron-3-ultra-550b:free (1M
   ctx), nex-n2.5-pro:free, and stealth previews (union-alpha). Fits:
   model-graded eval rows, canary engine, experiment-internal reasoning.
   Two caveats, stated so they cannot be un-stated later: (a) free tiers
   commonly license the traffic for training — fine for OUR experiments,
   NEVER for client/corpus data without the provider-checks pass (S4:
   "a provider adding sub-processors cannot be selected silently");
   (b) free listings churn — fine for evals, wrong for anything promised.
2. **Serverless model calls from ephemeral containers**: Bedrock
   InvokeModel is pay-per-call, no standing infra — an ephemeral runner
   calls intelligence as a function and dies. The Fargate move applied to
   the model layer: rent nothing standing, call everything.
Net: with (1) for region-shaped graders and Actions/local for compute,
the ENTIRE eval + experiment loop runs at $0 — the OpenRouter top-up is
needed only for live client-facing factory stations, on their own terms.

## Correction (same day) — claude-code-action auth, verified against README

The earlier hoped-for subscription/OAuth path DOES NOT EXIST: the action
supports Anthropic API key / workload identity, **Amazon Bedrock**,
Google Vertex, Microsoft Foundry — no CLAUDE_CODE_OAUTH_TOKEN. The
correction lands BETTER than the hope for our case: the Bedrock rail
means the intelligent-unit-in-CI authenticates through Anak's AWS buying
power directly (workload identity, no long-lived key in GitHub), same
Claude family as our tests. The "subscription lock-in" concern dissolves
via AWS, not via OAuth. (Source: anthropics/claude-code-action README.)
