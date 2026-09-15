# Recon: rasmic/software-factory — 2026-09-15

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

Sponsor pointed at the marketplace card (701 stars · 1.5k installs · 7 skills,
Greg Isenberg full-course video 2026-09-14). **Source is NOT public** — GitHub
user RasMic has 0 public repos; distribution is the Claude Code plugin
marketplace. Recon from the course writeup
(thefuturist.co/building-a-software-factory-that-actually-works-full-course)
— secondary source, quotes are the article's.

## The system

"Five or six markdown files." Four steps, each a skill:
- **Isolate** — fresh worktree per feature ("each agent keeps its own
  station"), up to 15 parallel
- **Build** — code-structure skill constrains output to readable service code
- **Prove** — "the agent records a before state and an after state as video,
  screenshots, or numbers"
- **Ship** — "Greptile scores the PR, and the agent loops back to build until
  it earns five out of five"; human "reviews the visual proof instead of the
  raw code". Named substitutes: CodeRabbit, Macroscope.

## Borrow (2)

1. **Prove as a WORKER OBLIGATION.** A mandatory before/after evidence
   artifact per dispatched task, in the brief. Catches the render-level class
   buildability.ts's file-reading cannot (764fce10 built green, rendered
   unstyled — a screenshot shows it). Maps onto /before-after, which today is
   orchestrator-invoked, not worker-owed.
2. **The ship gate as a RENTED falsifiable condition.** PR-reviewer-as-a-check
   (Greptile/CodeRabbit/Macroscope), score gating the rework loop — candidate
   for a capability-trials screen as Factory V2's rework-loop exit.

## Do not borrow

**Their Prove is claimed, not stamped** — the graded agent produces the
evidence the human reviews, nothing adversarial checks the artifact, and
"after" can be cherry-picked. Reviewing proof instead of code MOVES trust; it
does not create it. Fine at indie stakes; wrong against our answer contract.

## Already have

Worktree isolation (13 worktrees on this checkout), loop-until-gate (Factory
V2 rework ceiling), skills-as-product. The confirmation itself has value:
a 1.5k-install system that is entirely markdown skills is further evidence for
the tools-not-infrastructure direction (Falsifiable condition, CONTEXT.md).

Related: #161 (evidence designs), #159 (metric list), firstmate recon
2026-09-14 (briefs as prompt payload — same "worker owes an artifact" shape).
Public analogues unexplored: disler/super-simple-software-factory (852★),
vercel-labs/eve-software-factory-template (1.1k★).
