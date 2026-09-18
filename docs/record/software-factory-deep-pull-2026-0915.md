# Deep pull: the two public software factories — 2026-09-15

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

Follow-up to software-factory-recon-2026-0915.md (rasmic's, closed-source).
Both cloned and read, not summarized from articles.

## disler/super-simple-software-factory (852★) — "agent proposes, code disposes"

One SKILL (`.claude/skills/sssf/`) that stamps a factory into any repo.
Deterministic Python (ADW scripts) owns "sequencing, retries, and acceptance";
agents are "bounded nodes" inside named phases; **typed JSON envelopes** are
the only way context crosses a seam; every event streams to SQLite while
running. Chains compose: adw_plan_build_test_quality.py etc. Needs uv + pi
agent + OpenRouter key.

**The line that is our doctrine, independently derived:** "when the invocation
is already known, write it down. `bun test` is not a judgement call…
An agent rediscovering your test runner burns a context window to learn what
a subprocess already knows." — the reach/selection line + Falsifiable
condition, in someone else's words, with a price argument attached ("you pay
it on run one hundred, not on run one").

**Borrow:** (1) the ENVELOPE — a typed JSON contract at every seam, with a
two-channel output rule (stream for humans, one final valid-JSON envelope for
the machine). Our dispatched-engine calls pass prose; an envelope schema is
what makes them composable. (2) `kind="code"` phases as FIRST-CLASS graph
nodes — a failure returns to the builder "through the same door an agent's
report would have used", so checks and agents share one repair loop.

## vercel-labs/eve-software-factory-template (1.1k★) — Foreman

Four stations, each its own agent + sandbox + tools: Classifier (triage;
non-actionable -> ASK the requester) -> Analyst (plan + acceptance criteria
from a live checkout) -> Implementer (own sandbox, verifies with the repo's
OWN checks, pushes branch) -> Reviewer. Work arrives by GitHub label,
@mention, Linear, TUI, or red CI on its own PRs. Persistent "factory brain"
(repo notes every run starts from). Deploys on Vercel's eve platform +
sandboxes; local runs are untrusted (GitHub writes wait for TUI approval).

**The reviewer independence is STRUCTURAL, in their own words:** "The Reviewer
sees only the pushed branch, never the Implementer's reasoning" · "You have no
stake in the implementation. Review it as if a colleague you've never met
submitted it. Fresh eyes are the point of this station." — claimed-vs-stamped
solved by INFORMATION HIDING between stations, not by exhortation. rasmic's
Prove step lacks exactly this; eve has it.

**Also:** eve/CLAUDE.md is 11 bytes — `@AGENTS.md`. Canaried on our box:
the @-import WORKS (AVOCET-5521). Their AGENTS.md is 13.4KB — comfortably
under Codex's 32KiB default. The ecosystem is already writing constitutions
to fit.

## What this changes for us

1. **Envelope schema for dispatched engine calls** — cheap, ours, high value.
2. **Reviewer-blindness for any Prove/review step** — give the rater only the
   artifact, never the producer's reasoning. One line in a brief template.
3. **Eve is the rentable superset of our V2 rework loop** (sandboxes, CI-fix
   loop, label-driven intake) — candidate for the rent sprint at Vercel usage
   pricing; the seam to keep is OUR line model, their execution.
