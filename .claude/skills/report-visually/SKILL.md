---
name: report-visually
description: Generate a published HTML delivery report for something just built, fixed, or investigated — what it is, what moved where, the evidence per claim, what is still unverified, and what was found broken on the way. Use when the user asks for a "report", "delivery report", "what did you just implement", "summarise what landed", or wants a shareable record of completed work.
---

# Report visually

Turn completed work into a published page a reader can trust without having
been in the conversation. This skill is an orchestrator: it holds the
sequence and the report shape. Page design and figure know-how live in the
referenced skills — point at them, never restate them.

**What a report is, and is not.** A report is a *record* — it would become
untrue if the facts changed, not if a taste changed (see `preferences/` for
the distinction). It asks for no decision; a page that asks for one is a
decision brief and follows `preferences/decision-briefs.md` instead. It
explains the mechanism only as far as the reader needs to judge the evidence;
a page whose job is understanding is `explain-visually`.

## Sequence

1. **Gather evidence before prose.** Run the commands whose output the report
   will cite — typecheck, build, guards, the check suites touched, an HTTP
   probe if a route exists — and keep the exact tail of each. Pull counts from
   `git show --stat`, `wc -l`, `grep -c`; never from memory of the work. A
   number the page prints without a command beside it is a claim, and the
   report's whole job is to carry no bare claims.

2. **Load the know-how before writing any HTML.** Invoke `artifact-design`
   (the page) and `artifact-diagramming` (the figures) — or `dataviz` when a
   figure shows quantities rather than mechanism. If one is unavailable in
   the harness, say so and continue with the template.

3. **Check `preferences/README.md`** and apply every file covering this kind
   of work. The template already implements `html-encoding.md` and the
   Enlarge control from `diagrams.md`. `self-describing-references.md` binds
   hard here: every file, commit, issue, route or page the report mentions
   carries its path, hash or URL at the point of mention. Colours that carry
   meaning get a legend beside that figure.

4. **Start from `.claude/skills/explain-visually/templates/page-skeleton.html`**
   — shared on purpose, so the series reads as one. Do not copy it into this
   skill; if the skeleton needs to change, change it there.

5. **Author the page in this order.** Each section is present or says in one
   line why it is empty; none is silently omitted.

   | Section | Carries |
   |---|---|
   | **What the capability is** | Two or three paragraphs in the reader's terms: what a person or agent can do now that they could not before, and who asked for it and why (quote the ask, dated). Every term the page relies on is defined here, on this page. |
   | **Key numbers** | A tile row: files, lines, routes, checks, red→green counts. Each number reappears below beside the command that produced it. |
   | **The shape, before and after** | One figure, one claim, with a legend. Show the mechanism only as far as the evidence needs it. |
   | **Inventory** | A table of what moved where: old location → new location, sizes before and after, the public surface (routes, commands, keys). |
   | **Evidence** | A table, one row per claim: *claim · command · output*. For a `*-checks` script the output column is its final `SUMMARY <name> <passed>/<total>` line, quoted verbatim — never a paraphrase, never a bare tick; a line without the total is a script that has not adopted the standard, and the report says so. A canary is named as a canary (what was broken, that it went red, that it was restored). |
   | **Not verified** | What no command proved and a person still has to do — named concretely, with the reason it could not be done here. This section is never empty on a page written by an agent; if it were, say what was run that makes it so. |
   | **Behaviour that changed** | Any deviation from "a verbatim move", written down rather than smoothed over, with where it is recorded (ADR, header comment). |
   | **Found broken on the way** | Things discovered wrong that predate the work — a suite that could not start, a documented command that does not exist — with what was done about each. |
   | **How to use it** | A runnable snippet for the next person, with placeholders named rather than invented values. |
   | **Where the record lives** | The commit hash and branch, the ADR, the CLAUDE.md lines, the plan paragraph. |

   Voice: active, plain, past tense for what was done, present for what is
   true. No "successfully", no "robust", no "comprehensive". The
   "Never claim completion" table in `CLAUDE.md` governs every sentence: a
   green suite proves those checks passed, not that the software is correct,
   and anything Karant executed is reported as what *it* printed, not as
   what *you* verified.

6. **Close with the AI-draft banner** from `src/lib/ai/draft-banner.ts`,
   verbatim, and one line saying what "not run" means on this page when the
   checks above were in fact run by the agent.

7. **Deliver.** Publish with the Artifact tool — choose a favicon for the
   topic and keep it stable across redeploys — then open the URL with
   `"$BROWSER" <url>`. A report is a one-off: published and linked, never
   committed (`preferences/diagrams.md` §4). The durable half lives in the
   ADR, CLAUDE.md and `docs/plan.md`, and the report says where.

Done when the opened link is in the user's hands, every number on the page
sits beside the command that produced it, the unverified section names real
work for a real person, and nothing on the page would change if the reader
had not been in the conversation.
