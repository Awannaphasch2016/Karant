# Recon: rented PR review as a falsifiable gate — Greptile · CodeRabbit · Macroscope — 2026-09-15

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

**Capability first:** an EXTERNAL reviewer whose verdict can gate a loop —
the Ship step of rasmic's software-factory ("Greptile scores the PR, and the
agent loops back to build until it earns five out of five"), and the candidate
exit condition for Factory V2's rework loop (today: a ceiling, not a verdict).
What the capability requires to be a Falsifiable condition: a SCORE or
pass/fail reachable by API/CLI — prose comments alone cannot gate.

## The three landlords

| | Greptile | CodeRabbit | Macroscope |
|---|---|---|---|
| pricing model | seat + credits: $30/seat/mo, 50 credits incl., $1/extra; 1 credit = 1 review | seat: $24 / $48 / $72 per dev/mo (annual) | **usage: $0.05/KB reviewed, ~$0.95 avg/review, no seats** |
| free path | Starter: 1 dev, 50 credits/mo; OSS free (MIT/Apache non-commercial) | public repos free forever — **karant is private, N/A** | (not found) |
| gate-ability | **explicit PR score (the 5/5 rasmic gates on)** | reviews + one-click fixes; no score surfaced on pricing page; API is Enterprise-only | bug findings; no score surfaced |
| CLI/API | API not shown on pricing page | **CLI in all paid tiers**; API Enterprise-only | not established |
| self-host | Enterprise option | Enterprise (+ EU SaaS) | not established |
| benchmark claims | — | 46% detection (per Macroscope's page) | 48% detection · 98% precision — **VENDOR-PUBLISHED, own benchmark, own content pages** |

## Screen verdict

- **Best fit to the GATE capability: Greptile** — it is the only one with an
  explicit score in evidence (rasmic's whole Ship step rides it), and
  seat+credit pricing at 1 dev is $30/mo-ish to trial.
- **Best fit to experiment economics: Macroscope** — usage-based (~$0.95/review,
  no seat) prices like tokens, which matches our per-run budget thinking; but
  its gate-ability and API are unestablished, and its precision numbers are
  its own marketing.
- **CodeRabbit**: strongest product surface (CLI in paid tiers) but the free
  tier excludes private repos and API is enterprise-gated.
- **The unpriced fourth option**: our three subscribed engines already do
  review at marginal-zero cost (`/code-review`, the adversarial-refute pattern
  that caught the AGENTS.md error in one shot). What a landlord adds is
  INDEPENDENCE — a rater whose failure modes are not our failure modes —
  which is the binding constraint's own language. That, not review quality,
  is the honest reason to rent.

**Next stage per the trial cascade: probe, not bind** — one Greptile Starter
(free, 1 dev, 50 credits) pointed at a real PR on this repo, and measure:
does the score exist via API, is it stable across re-runs (test-retest), and
does it catch a planted defect (canary). A reviewer that cannot fail a PR we
broke on purpose is not a gate.

Sources: greptile.com/pricing · coderabbit.ai/pricing ·
macroscope.com/content/coderabbit-vs-macroscope-ai-code-review-2026 (vendor) ·
macroscope.com/content/usage-based-pricing-developer-tools-ai-code-review (vendor)

---
**ARRIVAL ADDENDUM 2026-09-16:** the Vercel Marketplace (catalog screened: vercel-marketplace-screen-2026-0916.md) re-prices this ladder — Firecrawl/CodeRabbit/Browserbase are now one-click via the token we hold. Rows above stand as history; current pricing lives in the screen.
