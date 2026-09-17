# Scouting run — YouTube tool-review corpus, 2026-09-17

Potential-spotting, not lesson extraction. Corpus: ten YouTube transcripts, mostly
one channel (David Andre) running an affiliate/sponsorship funnel — OpenRouter,
Apify, Appodex, VPS hosts, and his own "deep API" product all carry referral
links inside the "free" framing. Every performance claim below is MARKETING
(demo or assertion, no independent number) unless stated otherwise. Two videos
(Zechner, Fireworks CTO) are working engineers, not affiliate marketers, and are
weighted accordingly.

## 1. Potentials table

| Capability | Source | What it gives us | Premium | Evidence grade | Falsifiable exercise | Doctrine risk |
|---|---|---|---|---|---|---|
| Pre-tool-call guardrail hook (block dangerous commands before they run) | clrUbBtD2j4 | A concrete pattern for the agent cage outside the DB layer — belt-and-suspenders on `local-build.ts`'s already-risky no-container execution | Free (a skill.md + hook config) | Demo shown (blocks a real command in the video) | Plant a command the hook should block (rm -rf, curl \| sh); confirm it is refused, not just logged. If it fires only in the demo's shell config, it loses | Station-that-verifies-nothing if adopted without the plant test |
| Git worktree pattern for parallel agents | clrUbBtD2j4 | Isolation for concurrent agent runs on one machine, same shape as our `develop›anak_dev›stream` worktrees | Free | Assertion only ("essential past 5 agents") | Run 5 agents in worktrees vs. 5 in one checkout; measure file-clobber incidents. If zero incidents in the shared checkout too, claim loses | None — orthogonal to any stored data |
| "Goal loop" / "decisions" prompt skills (structured prompt templates, not tools) | clrUbBtD2j4 | Free prompt-engineering patterns for our own skills/ directory | Free | Assertion only, one Twitter quote as the only backing | Run the same ambiguous task with and without the template on 10 trials; score whether output needs fewer clarifying rounds. A wash loses the claim | None |
| Open-weight model diversification (Kimi K3 / K2.7 via OpenRouter or self-host) | ZW7R3qNw4nk, 40ikbH0Ba-g | A second lane off the metered premium-chat quota — directly answers the "weekly limit just ran out" problem | Free-tier trial via OpenRouter (pennies); self-host needs GPU rental | Benchmark screenshots only, no run against OUR tasks | Route one week of a real internal task class (e.g. corpus-search doc-generation) through Kimi K3 via OpenRouter; compare cost and pass rate against the same task on the metered surface. If Kimi's answers need heavy rework, it loses | None if read-only; never point it at anything with client data without a data-handling check |
| Fine-tuning a large open model (Kimi K2.7) for a narrow task | kxstlfc8Lw4 | Theoretically cheaper, better-fit model for one narrow Karant task (e.g. clause classification) | $100k+ hardware OR rented GPU cluster — NOT free-tier; the video's own number | Assertion + one worked example, no held-out eval shown | Do not spend on this without an eval set first (Fireworks CTO's point, independently corroborated) — the falsifiable test is cheaper eval-first prototyping, not fine-tuning itself yet | Second-source-of-truth risk if a fine-tuned model bakes in a policy (e.g. gate logic) that should live in `0001`-class migrations instead |
| Mixture-of-agents (multi-model aggregation, one model synthesizes several) | 40ikbH0Ba-g | Nothing we lack — it's a way to spend MORE tokens per answer, working against the quota-economy problem, not for it | Multiplies API spend by N models | Assertion only ("defeats GPT-5.5 and Opus") — no benchmark table shown, no methodology given | Run it against a task we already have ground truth for (e.g. a `cite.ts` validation case) vs. single-frontier-model; if the aggregator doesn't beat the best single model, the claim loses immediately | None structural, but a poor fit for our stated cost-down priority |
| Markdown-file-as-skill / "second brain" pattern (Obsidian + agent) | Q0HTefP9DFU | A human-editable surface for skills/config, similar in spirit to our `preferences/` and `skills` directories | Free (Obsidian is free) | Demo only, "185 skills" self-report, no measurement of effect | Not exercise-worthy for us — we already have an equivalent (preferences/, skills). No capability we lack | Real risk if adopted carelessly: markdown skill files edited by hand drift from what an agent actually reads, becoming an ungoverned second source of truth — exactly what CLAUDE.md's "projection" doctrine warns against |
| MCP-based scraping bundle (Apify tools wired to an agent) | V80QfRa7t_c | A ready-made scraping/lead-gen tool surface, IF we ever needed general web scraping | Apify free tier, then metered | Demo only, no output quality shown beyond a screen recording | Not currently a live need — no falsifiable exercise proposed; park it | Credential exposure: an MCP tool with broad scrape access is the kind of blanket grant CLAUDE.md's least-privilege lessons (0008/0041) warn against if wired carelessly |
| Code-driven video assembly (Hyperframes: agent writes HTML/timeline code to render video) | oyWSdPYeQwQ | Answers "deliverable production... possibly video/image assets for clients" directly — a code-first video pipeline an agent can drive without a human editor | Setup free; render cost not stated in this video | Demo reel only, no cost-per-render number, no client-comparable output shown | Render one real client-shaped deliverable (e.g. a 15s explainer of a Karant answer) and clock: setup time, $ per render, whether output is usable un-edited. If it needs heavy manual cleanup, it loses | None structural — output is a generated asset, not a policy or data source |
| Image/video generation via GPT Images 2.0 | XdQq90Ug8eY | Same deliverable-production angle; concrete number given ($0.40/generation for video) — one of the only real numbers in the whole batch | ~$0.40/generation, metered | Number given (cost), but quality claim ("destroyed all AI image tools") is pure hype; the one convincing example needed a much better prompt, i.e. skill-dependent | Generate 10 client-deliverable-shaped images/thumbnails with a disciplined prompt (not the "quick and bad" one shown); score usable-without-edit rate. Below ~50% usable and the "10x'd" framing loses | None |

## 2. Zechner — token economics (sqtX2OmgOF0), weighted highest

What he actually claims, stripped of anecdote:

- **The harness, not the model, degrades.** He built his own agent (`pi`) specifically because Claude Code's harness kept changing underneath him (system prompt rewrites, a March 26 change that silently cleared idle sessions' thinking traces after an hour — "lobotomizing the model for that session"). In `pi`, which he controls end to end, he reports **no** perceived model degradation. He explicitly rejects the "they quantized the model" theory as psychology + harness churn, not a model-quality change.
- **Mechanism, not just assertion**: he names a specific server-side behavior (thinking-trace reconstruction across turns, cleared after 1hr idle) as the actual cause of a specific class of reported "degradation." This is a mechanism claim, not a number — no benchmark given, self-reported only.
- **Token cost mechanism**: open-weight models (Kimi K2.7) can be self-hosted "at cost comparable to what I'd pay through Anthropic," and the marginal cost of serving more users on the same cluster drops per-seat ("I don't need to deploy it for me individually... the cluster will happily serve five more people"). No hard $/token number given — this is a shape claim, not a measured one.
- **Concrete spend figure he does give**: ~$6K/month run-rate on the Anthropic API over the last 30 days, pivoting off it partly because a faster/more-expensive mode (Sonnet-class "fast mode," his words) was 6x the cost of the standard mode for marginal benefit.
- **Distribution/rationing mechanism he actually uses today**: per-teammate API keys with different weekly/total spend caps (e.g., $500/week for a trusted senior, $50 total for a junior) — a working token-economy control, not aspirational.

**Against our two record claims:**

(a) **TrueForge's "the harness, not the model, drives agent cost."** CONFIRMS, independently and from someone with no reason to agree with TrueForge — Zechner's entire founding story for `pi` is that harness churn (not the model) broke his workflows and inflated perceived cost/degradation. This is the strongest corroboration in the whole batch, precisely because he arrived at it from irritation with Anthropic's own product, not from selling a competing claim.

(b) **Recurring work off a metered chat surface costs cents vs. burning a weekly quota.** PARTIALLY CONFIRMS the shape (self-hosted/open-weight inference is cheap at the margin, and API-key-based per-person capping is a real rationing tool he uses) but gives **no cents-level number** — his one hard figure ($6K/month) is API spend, not a hosted-vs-quota comparison. Treat as directionally supportive, not as independent proof of the specific "cents" claim; that still rests on our own demo, not his.

## 3. Fireworks CTO — inference infrastructure (mgPj252Dek8), weighted second

- **Shipped, not roadmap**: Fireworks' serverless API (OpenAI/Claude-API-compatible) serves open-weight models (Kimi, GLM, DeepSeek) "usually available day zero." Fine-tuning platform is live, two tiers — one-button RL-from-reward-function, and a lower-level SDK for custom loss/data sampling.
- **Roadmap/positioning, not a number**: "Fireworks Nexus," an intelligent router between models, launched but no cost/latency numbers given in this transcript.
- **Concrete quality claim with a mechanism, no hard number**: fine-tuning moves a product from "80–90% of ideal" to "95–99%," and can deliver "10x cost savings" when replacing a frontier call with a tuned open-weight model doing a narrower job — his phrase, not independently measured here.
- **The load-bearing claim for us**: fine-tuning only makes sense once you have **evals** — "the pretty much binary criteria whether it's going to work or not is did you actually collect the data for your use case and do you know what's good and bad looks like." This directly gates the fine-tuning row in the table above: don't fine-tune before we have an eval set.
- **Compute scaling claim**: post-training data efficiency has improved — "hundreds of good [examples/environments]" can now suffice for meaningful specialization, versus needing millions/trillions for pre-training from scratch. No number given for OUR domain; treat as a plausibility argument only.
- **1000x framing from the video title is not supported in the transcript** — nothing in his actual remarks claims a 1000x improvement; that's clickbait layered on top of a real but incremental "cost/quality keeps improving, specialization is the mode" argument.

## 4. Top 3 by value-per-effort

1. **Guardrail hook + worktree pattern (clrUbBtD2j4)** — zero premium, directly testable, directly relevant to the agent cage. One-week trial: adopt the pre-tool-call hook pattern in a throwaway sandbox, plant three dangerous commands, confirm all three are refused; run one real multi-agent session in worktrees and count file-clobber incidents against a control run without them.
2. **Open-weight model as a second lane off the metered surface (Kimi K3 via OpenRouter)** — cheap to trial, addresses the live quota-exhaustion problem directly. One-week trial: route one recurring internal task (not client-facing, no sensitive data) through Kimi K3 for five days; log $ spent and rework rate against doing the same task on the metered premium surface.
3. **Code-driven deliverable generation (Hyperframes / GPT Images 2.0) for client assets** — matches the "video/image assets for clients" live concern, has one real number ($0.40/generation). One-week trial: produce three client-deliverable-shaped assets end to end, clock setup + render time + $ + manual-cleanup-needed, and score against "would we ship this un-edited."

## 5. Marketing-only — no adoptable capability, don't re-scout

- **40ikbH0Ba-g** (Hermes mixture-of-agents) — spends more tokens to chase a benchmark claim with no shown methodology; works against our cost-down priority.
- **Q0HTefP9DFU** (Obsidian "second brain") — we already have the equivalent surface (`preferences/`, skills); the pattern it shows (hand-edited markdown as the skill source) is a doctrine risk, not a gain, if copied uncritically.
- **V80QfRa7t_c** (Apify scraping bundle) — no live need identified; the whole video is an affiliate funnel for Apify credits with a demo reel, not a measured capability.

---

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
