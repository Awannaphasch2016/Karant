# Preferences

How Karant's own artefacts should look and behave, written down so the next
person — or the next agent — does not have to guess or re-litigate.

## What belongs here

A **preference** is a durable choice about presentation or ergonomics that is
not a correctness rule. "Diagrams get an enlarge button" is a preference. "The
coverage gate runs before retrieval" is not — that is a product invariant and it
lives in `CLAUDE.md`.

The test: if breaking it produces something that *works but is worse to use*, it
is a preference. If breaking it produces a wrong answer, a leaked document or a
failed check, it is not — put that in `CLAUDE.md` or a migration comment.

## Precedence

```
CLAUDE.md  ─────────────►  wins over everything here
docs/spec/SPRINTS.md · PHASE-1.md  ─────►  win on scope, ordering and rationale
preferences/  ─────►  presentation and ergonomics only
```

Nothing in this folder overrides a **Non-negotiable**. Where a preference and a
rule appear to disagree, the rule wins and the disagreement gets said out loud
rather than resolved quietly.

## Index

| File | Covers |
|---|---|
| [decision-briefs.md](decision-briefs.md) | Generated pages — single surface, per-figure legends, contract-not-plan content, and stories storyboarded behind a grammar panel (the split-surface rules) |
| [diagrams.md](diagrams.md) | Architecture diagrams — C4 at four levels, mermaid, the enlarge control, why a one-off diagram is published rather than committed, and why a legend takes the diagram's colours rather than the theme's |
| [html-encoding.md](html-encoding.md) | Every standalone HTML file starts with `<meta charset="utf-8">`, and why its absence hides |
| [statusline.md](statusline.md) | The Claude Code statusline is the `cockpit` plugin — seven lines in two registers (alarm · instrument), why a reading never gets a colour, and why it is a plugin rather than a repo file |
| [manage-account-with-doppler.md](manage-account-with-doppler.md) | Agent identity credentials live in the Doppler `accounts` project — the file its description cited for 2½ months before it existed; identity ("act as whom?") vs capability ("reach what?") |
| [own-repo-access.md](own-repo-access.md) | Pushing to my own repos from a workspace opened on someone else's — the grant is the unit, not the account; the three-rung provisioning ladder; and why a credential canary must write |
| [secrets.md](secrets.md) | Doppler is the source of environment and secrets — no `.env.local`; the 24-script `--env-file` migration it requires |
| [self-describing-references.md](self-describing-references.md) | Never make the reader resolve a reference — name options, spell out counts, and link anything that lives off the page |
| [asks-on-you.md](asks-on-you.md) | Every reply ends with a structured ask block or the words "no asks on you"; the Move Board carries the open asks as a standing strip |
| [demo-access.md](demo-access.md) | Demos on a Codespace are reached through the forwarded localhost URL (`npm run dev`), never Vercel; the port-public and Server-Actions-origin conditions that make an outsider's login work |
| [deliverable-format.md](deliverable-format.md) | Client deliverables are produced as HTML (inspectable, controllable, render-checkable), never authored as PDF; PDF/DOCX/XLSX is a downstream conversion on request |
| [agent-sender-identity.md](agent-sender-identity.md) | Outward messages are sent by the agent IN Anak's name, never as Anak — recipients always know which words are the AI's; pairs with the permanent per-send gate |

## Changing one

Edit the file and say so in the change. A preference that is silently reversed
is worse than one that was never written down, because the next reader will
assume the file is current.
- [TOC as decision cards](toc-as-decision-cards.md) — a requested TOC of open items renders as interactive pickable cards, not a table
- [telegram-interface.md](telegram-interface.md) — the seat rules, in Anak's words: receipts carry the next move, every choice is tappable, no silent anything, judge visuals on visuals
