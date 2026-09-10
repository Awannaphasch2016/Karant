# The navigation and workflow-experience redesign, conceptually

For Nordize. This describes what the `anak_dev_ui` redesign *means*, not how it
is written. It is not a patch to merge and not a request to adopt the CSS. If
you re-express all of it in your own components, section 2 is the part that has
to come out the other side; everything else is negotiable, and section 3 says
where the design deliberately stopped.

Sources, so you can disagree with the primary material rather than with me:

- `Nordize/karant#91` — the client's UX brief, verbatim in the issue body.
- `changes/91-ui-consolidation/contract.md` — the Change that landed it, §5 is
  the continuation clause this document expands.
- `docs/ui-redesign/plan.html` — the original design document.

---

## 1 · The model in one paragraph

**Company → Projects → Workflows → Conversation.** A company holds projects; a
project is the workspace that holds the workflows involved in reaching that
project's goal; a workflow is a persistent place you enter, work in, leave, and
come back to; and inside a workflow the interaction is one continuous
conversation rather than a sequence of screens. This replaces a flat sidebar of
peer-level entries — `/upload`, `/agents`, `/factory`, `/factory-v2`, `/chains`,
`/asks`, `/usage`, `/mcp`, `/admin` — in which the engine rooms (the two factory
floors and the chain runner) competed for attention with the work, configuration
competed with both, and a project was one destination among ten rather than the
container the other things live inside. Nothing underneath moved: the same runs,
gates, stations, asks and artifacts, reorganised.

---

## 2 · Semantics that must survive re-expression

Each claim names the file that currently embodies it. The file is evidence, not
the requirement — if your version puts the same guarantee somewhere else, the
claim still holds.

**S1 · The shell separates work from configuration, and the engine rooms are
not in it.**
`src/components/SidebarNav.tsx` — two groups. WORK is `/projects`, `/waiting`,
`/ask`. COMPANY SETTINGS (collapsed) is members, admin, usage, MCP. The factory
floors and the chain runner are reached *from a project*, never from the shell.
The load-bearing half is the second sentence: a top-level link to `/factory-v2`
re-establishes the engine room as a peer of the work, which is the thing #91
asked to stop.

**S2 · The project workspace is the centre; the engine rooms are somewhere you
arrive, not somewhere you start.**
`src/app/(app)/projects/[id]/page.tsx` — one page with Workflows, Documents and
Ask, tabs as links rather than client state, and the Workflows tab laid out as
bands: *Waiting on you*, *In progress*, *Completed*, plus *Chains*. The order of
those bands is the claim — what needs a person comes first, on the page a person
opens by default.

**S3 · Chains are listed inside the project workspace.**
Same file, the chains band. A chain is several workflows walked in order against
one project, so it belongs where that project's other work is. Its per-chain
links still point at the existing org-scoped runtime routes; nothing about the
chain runtime changed.

**S4 · "Waiting on you" is DERIVED, and never stored.**
`src/lib/workflow/attention.ts`. There is no `is_waiting` column and there must
not be one: waiting is a function of an open ask, an unopened gate, or a station
paused on a decision, across two different machines (documents runs have
`run_gates` rows; software runs do not). `attentionOf` is pure and holds that
definition once; the workspace bands and `/waiting` are two renderings of the
same function, so they cannot disagree. Two secondary rules live with it and are
part of the claim: the loaders **throw** on a read error rather than returning
`[]`, because "nothing is waiting on you" about an org with twelve open asks is
the same class of lie the product exists to prevent; and RLS decides the list,
never the page.

**S5 · A workflow is rendered as a conversation rebuilt from persisted rows, so
a reopened tab shows exactly what was written.**
`src/lib/workflow/thread.ts` (+ `projects/[id]/workflows/[runId]/page.tsx`). The
thread is re-derived on every load from `runs`, `run_events`, `asks`,
`run_gates` and `workflow_artifacts`. Nothing lives in the tab. The predecessor
(`solver-live`) kept its transcript in the browser that drove the run: close it
and the conversation was gone while the run carried on. Two rules inside this
one are easy to lose in a rewrite — a station the line *uses* appears even when
it stored nothing, saying so (iterating over stored notes draws a tidy
five-station walk out of a run that died at six); and the vocabulary is "you
decided", never "gate opened", because on the software machine nothing opens a
gate, and a `gate.reopened` event is a person sending the run backwards and must
never be counted among approvals.

**S6 · Every old URL keeps answering.**
`SidebarNav.tsx`'s `BUILT` set and the untouched route folders under
`src/app/(app)/`. `/factory`, `/factory-v2`, `/agents`, `/upload`, `/chains`,
`/asks` all still resolve; the shell simply stopped advertising them. This is
what makes the change a navigation change rather than a migration — a bookmark,
a demo script, a link in an issue, and any deep link an agent emitted all still
work. Removing a route is a separate decision that nobody has taken.

**S7 · Nothing user-facing is a literal, and data values are not labels.**
`src/messages/en.json` / `th.json`, reached through `t()`. Two interface
languages; a Thai string typed into a component is as wrong as an English one. A
`status`, a `doc_type`, an `asks.reason` stays as Postgres stores it and travels
with a `labelKey`; an unknown value prints raw rather than being given invented
wording, because an unlisted status is a schema change and translating it would
hide that. `npm run guards` and `npm run messages-checks` enforce this — it is
not a house-style preference you can trade away in your own components.

---

## 3 · Deliberately not decided

- **Visual styling, everywhere.** Spacing, type, colour, chrome, whether bands
  are cards or rows. The design document has a look; it is not part of the
  contract.
- **The chains entry's presentation.** The old `// ui-restyle:` seam at the
  `/chains` nav entry is gone with the entry itself; where and how a chain shows
  up in a project workspace is a band today because that was the cheapest thing
  that satisfied S3, not because it was argued through.
- **The final form of the conversation surface.** A prototype walk-off is open.
  In particular: how structured UI (plans, approvals, forms, artifacts) sits
  inside the thread, and whether documents-machine runs get real turns. Today
  they render as a card linking to the existing eight-gate page — an explicit
  "not yet", not a claim that gates were modelled as conversation.
- **Where project-level configuration lives.** #91 says some configuration is
  the company's and some is a project's. The split is asserted; only the company
  half is built.

---

## 4 · What you would need to consume it

- **Branch:** `anak_dev_ui`, landed into `anak_dev` on 2026-08-29. The contract
  commit and everything above it are contained in `anak_dev`.
- **Contract:** `changes/91-ui-consolidation/contract.md` — §2 is the delta
  record, §5 the continuation clause.
- **Semantics (read these):** `src/lib/workflow/attention.ts`,
  `src/lib/workflow/thread.ts`, and the header comments in
  `src/components/SidebarNav.tsx` and `src/app/(app)/projects/[id]/page.tsx`.
  The two `src/lib/workflow/` modules are pure and have their own suites —
  `npm run attention-checks`, `npm run thread-checks` — so they are the parts
  you can adopt or replace with evidence rather than by reading.
- **Incidental (ignore or replace freely):** every `.tsx` under
  `src/app/(app)/projects/[id]/` other than the band ordering, all class names
  and inline styles, `WorkflowCard.tsx`, `WorkflowRail.tsx`,
  `ConversationClient.tsx`, and the whole of `docs/ui-redesign/plan.html`'s
  visual half. `src/messages/*.json` is neither — the keys are incidental, the
  rule that they exist is S7.

---

## 5 · Honest limits

This describes a design exercised in development only.

- **No production environment exists.** Nothing here has been deployed, and
  nothing has been used by a client.
- **The evidence is the suites and the build**, run on the merged tree at
  landing: `messages-checks` 9/9, `guards` 30/30 (4 skipped), `npm run build`
  exit 0. Those say the code compiles and the invariants they encode hold. They
  say nothing about whether the reorganisation is easier to understand, which is
  the actual claim of #91 and is untested.
- **The conversation surface has been walked once by an agent, not used by a
  person.** No human has sat with a real run in it. Treat every ergonomic
  assertion in section 2 as a hypothesis with a mechanism behind it, not as a
  finding.
- **Judgement calls, flagged so you can overrule them knowingly.** Putting
  chains in a band rather than giving them their own surface (cheapest route to
  S3). Collapsing COMPANY SETTINGS by default rather than moving it out of the
  sidebar entirely (reversible; no evidence either way). Keeping `/asks` and
  `/waiting` as separate pages when `/waiting` supersedes the former in the
  shell. Rendering documents-machine runs as a card instead of turns (a scope
  cut, and the one most likely to read as unfinished). Tabs-as-links in the
  workspace, which costs a round trip on every tab switch and buys a URL that
  survives being pasted.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
