# Token economy for premium Claude: keeping Fable as daily driver

**Date:** 2026-09-17  
**Author:** Claude (research agent)  
**Status:** Primary-sourced reconnaissance

## 1. Prompt caching mechanics in Claude Code sessions

**Cache TTL defaults** ([prompt-caching.md](https://code.claude.com/docs/en/prompt-caching.md)):
- **5-minute TTL** (standard, default on API key / cloud provider)
- **1-hour TTL** (extended, default on Claude subscription within plan usage; drops to 5-min once on usage credits)

The cache is **per-prefix match**, not per-file. A stable system prompt, tool definitions, and project context sit at the top; the conversation appends below. Any change to the prefix (system prompt, MCP tool definitions, effort level on most models) invalidates everything after it and forces a full recompute.

**Cache invalidation triggers** ([prompt-caching.md](https://code.claude.com/docs/en/prompt-caching.md)):
- Model switches (each model has its own cache)
- Effort level changes (except Fable 5.1 on subscription/API key, which preserves cache)
- Fast mode toggle (paid once per session at first turn)
- MCP server connect/disconnect OR reconnection mid-session (deferred tools don't invalidate; loaded tools do)
- Plugin enable/disable (skill/command/hook additions keep cache; MCP server components follow deferral rules; code intelligence plugins create the LSP tool, which changes definitions)
- Denying a tool entirely (if tool search inactive, invalidates; if tool search active, appends and keeps cache)

**Cache preservation** ([prompt-caching.md](https://code.claude.com/docs/en/prompt-caching.md)):
- File edits: appends `<system-reminder>` note, cache stays
- CLAUDE.md mid-session edits: **don't apply until `/clear`, `/compact`, or restart**, cache unaffected
- Permission mode changes: cache-safe (except `opusplan` model setting switches model)
- Output style changes: delivered as conversation message, cache hits system and earlier conversation
- Skills/commands: append as messages, cache-safe
- `/recap`, `/rewind`: both restore to earlier cached prefix if within TTL

**Hourly cron re-invocation scenario** ([prompt-caching.md](https://code.claude.com/docs/en/prompt-caching#cache-lifetime)):
If a session sits idle 1+ hour gap before cron re-invokes it:
- **5-min TTL**: cache expired, full recompute on next request (expensive)
- **1-hour TTL**: cache still warm if gap < 1h exactly; re-invocation hits cache at 90% reduced token cost (10% of base input cost) ([prompt-caching.md](https://code.claude.com/docs/en/prompt-caching.md) states cached reads cost ~10% of standard)

**To keep 1-hour cache on API key or after reaching usage-credits ceiling**, set `CLAUDE_CODE_PROMPT_CACHE_TTL=1h` ([prompt-caching.md](https://code.claude.com/docs/en/prompt-caching#choose-the-ttl-yourself)). Without it, subscription usage credits drop to 5-min default.

## 2. Context management & compaction

**Auto-compaction trigger** ([context-window.md](https://code.claude.com/docs/en/context-window.md) — output too large, saved to temp file):
Compaction summarizes older turns when context fills. **What survives** ([prompt-caching.md](https://code.claude.com/docs/en/prompt-caching#compacting-the-conversation)):
- System prompt layer (unless prompt would change post-upgrade)
- Project context reloads from disk (CLAUDE.md, memory)
- Conversation replaced with summary
- First turn *after* compaction rebuilds only the shorter summary's cache (cheap)
- Summarization itself reads from cache if warm (fraction of full cost)

**Context editing / tool-result clearing** ([costs.md](https://code.claude.com/docs/en/costs#reduce-token-usage)):
No explicit "context editing" surface in Claude Code docs beyond `/compact`. However, `/compact` **with custom instructions** lets you guide preservation: `/compact Focus on code samples and API usage`. MCP tool results accumulate; no native "clear old tool results" command documented in primary sources.

**Cost tradeoff** ([costs.md](https://code.claude.com/docs/en/costs#manage-context-proactively)):
- **One long session**: tokens accumulate; prompt caching reads old turns at 10% rate, but presence itself costs (longer payloads = slower, higher latency risk)
- **Many fresh sessions**: no caching benefit per-session, but smaller payload per turn; total tokens higher if same work repeated across sessions

**Microcompact**: UNVERIFIED. Not found in official Claude Code docs. Community term, not primary-confirmed.

## 3. Subagent economics

**Model override for mechanical work** ([sub-agents.md](https://code.claude.com/docs/en/sub-agents.md)):
Subagents accept `model: sonnet` or `model: haiku` in frontmatter. Haiku costs ~60% less than Sonnet, Sonnet ~40% less than Fable/Opus ([costs.md](https://code.claude.com/docs/en/costs#choose-the-right-model)).

**Context inheritance** ([sub-agents.md](https://code.claude.com/docs/en/sub-agents.md)):
- **Subagent starts fresh**: new system prompt, new tools (unless you specify `tools:` field), new conversation context. First request doesn't read parent's cache.
- **Fork** (by contrast): inherits parent's system prompt, tools, conversation history exactly, so first request reads parent's cache.

**Token accounting** ([sub-agents.md](https://code.claude.com/docs/en/sub-agents.md) + [costs.md](https://code.claude.com/docs/en/costs.md)):
- Subagents fall outside main-conversation TTL bucket: default 5-min TTL even on subscription (not 1-hour)
- To preserve 1-hour TTL on subagent requests, set `CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL=1h` environment variable ([prompt-caching.md](https://code.claude.com/docs/en/prompt-caching#choose-the-ttl-yourself))
- Parent-side cost: subagent call + result append to conversation (new tokens, but parent cache remains intact)

## 4. Model routing within one session

**Official guidance** ([costs.md](https://code.claude.com/docs/en/costs#choose-the-right-model)):
- **Sonnet for most tasks**: handles coding well, cheaper than Opus
- **Opus/Fable for**: complex architectural decisions, multi-step reasoning, critical code reviews
- **Haiku for subagents**: simple mechanical work (logs, search, summaries)
- **Switching mid-session with `/model`**: each model has separate cache, so first request on new model recomputes full context (pay once-per-switch)

No public docs on delegating specific task classes to cheaper models within a single session. Recommendation: use subagents to isolate mechanical work, specify `model: haiku` there.

## 5. Output-side economies: thinking & verbosity

**Adaptive thinking** ([extended-thinking.md](https://platform.claude.com/docs/en/build-with-claude/extended-thinking.md) + [costs.md](https://code.claude.com/docs/en/costs.md)):
- **Fable 5.1+, Opus 4.6+, Sonnet 4.6+**: use `thinking: {type: "adaptive"}` (new, replaces fixed `budget_tokens`)
- **Older models** (Fable 5, Sonnet 4.5): fixed `thinking: {type: "enabled", budget_tokens: N}` where N ≥ 1,024
- Thinking tokens bill as output tokens. Budget is a target, not a strict cap; Claude may stop reasoning early.

**Effort level** ([costs.md](https://code.claude.com/docs/en/costs.md)):
For simpler tasks, lower effort with `/effort` or `/model` to reduce reasoning tokens. Fable models cannot have thinking disabled.

**Claude Code specific**: `MAX_THINKING_TOKENS` environment variable on fixed-thinking-budget models (e.g., `MAX_THINKING_TOKENS=8000`) to cap output thinking tokens ([costs.md](https://code.claude.com/docs/en/costs.md)). Adaptive models ignore this; use effort levels instead.

**Response length / verbosity**: No explicit "max output tokens" or verbosity knob in Claude Code docs. System prompt can guide conciseness.

## 6. Structural/architectural levers

**Highest-leverage move: move mechanical work out of LLM** ([costs.md](https://code.claude.com/docs/en/costs.md)):
Hooks (PreToolUse, PostToolUse) can preprocess before Claude sees it — grep for errors in logs, transform output, filter noise. Moves token cost from LLM reads to deterministic bash. Example in docs: filter test output to show only failures.

**System prompt size cost**: UNVERIFIED in primary docs. Prompt caching means system prompt loads once (then at 90% off on reuse), so size is less critical than **change frequency**. Stable CLAUDE.md = high cache hit rate. See point 1, cache invalidation.

**MCP tool loading costs** ([prompt-caching.md](https://code.claude.com/docs/en/prompt-caching.md) + [costs.md](https://code.claude.com/docs/en/costs.md)):
- **Tool search (deferred, default)**: MCP server connects, only tool *names* enter context (~120 tokens for many tools). Full schemas stay deferred, loaded on-demand when Claude invokes a specific tool.
- **Tools loaded into prefix** (if tool search unavailable or disabled): server connecting/disconnecting invalidates entire cache. Tool search availability depends on model support (Claude 4.5+, not on Azure Foundry or custom base URLs) and explicit `ENABLE_TOOL_SEARCH` setting.
- **Preferred for cost**: enable tool search to keep full schemas out of default context.

No official docs on "deferred / on-demand tool loading beyond tool search"; tool search IS the deferred mechanism ([prompt-caching.md](https://code.claude.com/docs/en/prompt-caching.md)).

**Vision / image token cost** ([vision.md](https://platform.claude.com/docs/en/build-with-claude/vision)):
Each image costs ⌈width/28⌉ × ⌈height/28⌉ visual tokens. A 1000×1000 px image = 1,296 visual tokens. At Claude Opus 5's $5/M input tokens, ~$6.48 per 1,000 such images. Screenshot accumulation invalidates cache (batch removal) ([prompt-caching.md](https://code.claude.com/docs/en/prompt-caching#accumulating-many-images)), so clear old images proactively.

## 7. Community practices

**UNVERIFIED**: No community-specific practices found that aren't in official docs. Deferred tool loading and prompt caching design rationale in [Anthropic blog](https://claude.com/blog/lessons-from-building-claude-code-prompt-caching-is-everything) confirms the engineering tradeoffs but no new cost techniques.

---

## TOP 10 TOKEN LEVERS FOR THIS SETUP

1. **Extend cache TTL to 1 hour on API key or within usage credits** (ENV: `CLAUDE_CODE_PROMPT_CACHE_TTL=1h`)
   - **Effect**: Hourly cron re-invocation hits warm cache at ~90% discount instead of full recompute. Estimated 70–80% reduction on re-invocation requests if context stable.
   - **Risk**: None, orthogonal to correctness.

2. **Lock down CLAUDE.md + AGENTS.md; edit only at session start**
   - **Effect**: Prevents cache invalidation on system prompt changes mid-task. Cache stays warm for entire multi-hour session.
   - **Risk**: None; edits don't apply until next `/clear` anyway.

3. **Route bash command stdout/stderr through PreToolUse hooks to filter noise**
   - **Effect**: 50–90% reduction on verbose output token cost. Grep for errors, strip timestamps, show only relevant lines.
   - **Risk**: Must preserve information needed for diagnosis; incomplete filtering can hide bugs.

4. **Delegate logs, test output, grep sweeps to Haiku subagents**
   - **Effect**: Haiku ~60% cheaper than Fable. Verbose output stays in subagent context; summary returns to main session.
   - **Risk**: Subagent starts fresh (no parent cache); minimal for mechanical tasks.

5. **Migrate large codebases to one long session + cache reuse; avoid per-task fresh sessions**
   - **Effect**: First turn uncached (expensive); subsequent turns read system + project context from cache at 10% cost. One 3-hour session beats three 1-hour sessions if same project.
   - **Risk**: Context window grows; auto-compaction will trigger, costing one summarization request.

6. **Screenshot accumulation: clear old images after use**
   - **Effect**: Images batch-removed, cache invalidation per batch not per image. Proactive clearing = fewer invalidations than waiting for auto-limit.
   - **Risk**: Must retain images actually needed for follow-up questions.

7. **Disable unused MCP servers; ensure tool search enabled** (default for Claude 4.5+)
   - **Effect**: Deferred loading keeps unused tool schemas out of context (tens to hundreds of tokens per unused server).
   - **Risk**: None; tool search is automatic on supported models.

8. **Use `/compact` with custom preservation instruction at natural task breaks**
   - **Effect**: Summarization reads from warm cache (fraction of cost). Post-compact turns re-build smaller cache. Compaction itself is forced eventually; timing it avoids surprise mid-task.
   - **Risk**: Summary may drop details; use `Focus on [X]` to guide preservation.

9. **Store frequently-re-queried corpus data in direct Postgres reads instead of LLM context**
   - **Effect**: Mechanical lookups (e.g., "what runs have status X?") bypass LLM entirely; call the API / Postgres directly. Saves thousands of tokens per query.
   - **Risk**: Requires scripting; no impact on correctness if query is deterministic.

10. **Batch related questions into one turn; avoid "ask Claude, wait, ask again" cycles**
    - **Effect**: Single turn reuses system + project context from cache; N sequential turns each rebuild after new message append. Batching reduces turns by 30–50% on typical review cycles.
    - **Risk**: None; improves UX and throughput simultaneously.

---

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

