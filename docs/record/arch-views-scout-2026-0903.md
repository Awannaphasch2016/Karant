# Architecture-description viewpoints — reconnaissance pull, 2026-09-03

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

Exploration only. Question: when the sponsor packages "the architecture so
far" for a technical, spec-detail-oriented client audience (software-house
context, Thai clients, one asked "show me your architecture decisions"),
which viewpoints and diagram types earn a place, measured against the
viewpoint traditions and against what Karant actually has. Licences are
recorded as facts, never filtered on. Tool adoption is an open question, not
this pull's call.

---

## 0. Ground truth mapped (read, not audited)

`docs/diagrams/karant-flow.src.html` (1,173 lines, six mermaid blocks):

| section | what it holds | diagram? |
|---|---|---|
| C4 | `C4Context` · `C4Container` · two `C4Component` (ingest, answer path) | 4 mermaid blocks |
| 00 whole picture | `flowchart TB` | 1 mermaid block |
| 01 ingest path | prose + stages | no |
| 02 ask path | `sequenceDiagram` | 1 mermaid block |
| 03 data model | **pre-formatted code block**, not an `erDiagram` | no |
| 04 who can see what | HTML capability×role table | no |
| 05 what ships | prose cards | no |
| 06 gates before real data | prose rail (contamination findings) | no |

Other feeds: `docs/adr/0000`–`0007` (eight ADRs, incl. 0006 one-door);
`supabase/migrations/0001_init.sql` (12 tables, RLS on all — plus the typed
tables of 0005 and later); `docs/spec/FACTORY.md` §17+ (Factory V2, eleven
stations, stops not gates — a state machine in prose and in `runs.current_function`
1–11); `src/lib/api/ctx.ts` (one credential parameter, two transports);
migrations 0010/0054 (the agent-token route and its heartbeat — sequence
material); `preferences/diagrams.md` (binding: mermaid in `.src.html`, built by
`tools/build-flow-doc.mjs`; **§4: a one-off diagram is published as an
artifact, never committed** — the standing set is `karant-agents.html` alone).

---

## 1. What each framework says a complete description contains — and the miss-list

### ISO/IEC/IEEE 42010

An architecture description identifies **stakeholders** and their **concerns**,
declares the **viewpoints** used (each viewpoint = the conventions for one kind
of view, naming whose concerns it frames), presents one **view** per viewpoint,
and records **correspondences** between views. "Each identified concern must be
framed by at least one viewpoint."

**Miss-list for the C4-only doc:** no stakeholder/concern statement anywhere
(the closest is `preferences/diagrams.md`'s "a reader arriving cold starts at
Level 1"); no declared viewpoints; no correspondence between the C4 pictures
and the data model or the RLS reality. For a spec-detail-oriented client this
is the cheapest credibility move: one table saying *this view answers this
concern for this reader* — no new diagrams required.

### Kruchten 4+1

Logical (functionality; class/state diagrams) · Process (runtime dynamics,
concurrency) · Development (module organization, package dependencies) ·
Physical (allocation to nodes/networks) · +1 Scenarios (use-case walks that
validate the other four).

**Miss-list:** Logical ✓ (the two C4Component diagrams). Process **partial** —
one sequence (ask path), **no state view of the eleven-station line**, which is
the single most state-machine-shaped thing Karant owns. Development **missing
as a diagram** (the module map exists as CLAUDE.md's "Do not rebuild these"
ledger — it is a list, and arguably better as one). Physical **missing** —
section 05 is prose. Scenarios partial (one).

### arc42 (12 sections)

1 Introduction & goals · 2 Constraints · 3 Context & scope · 4 Solution
strategy · 5 Building block view · 6 Runtime view · 7 Deployment view ·
8 Crosscutting concepts · 9 **Architecture decisions** · 10 Quality
requirements · 11 Risks & technical debt · 12 Glossary.

**Miss-list:** §3 ✓ (C4Context), §5 ✓ (C4Container/Component), §6 partial (one
sequence), §7 **missing**, §9 **exists but outside the package** — the eight
ADRs plus the migration headers are exactly what the client asked for and the
doc never points at them, §10 missing as a section (the answer contract IS a
quality requirement, stated elsewhere), §11 **already written** — flow-doc
section 06 (contamination gates) is textbook arc42 risk material, unlabeled,
§12 exists as `CONTEXT.md`'s vocabulary, outside the package. arc42's own
guidance: describe only what stakeholders need; "only records the decisions
you had to make anyway."

### C4 (Simon Brown)

Core: system context → container → component → code ("no level 4 — the code is
the code", which the flow doc already says). Supplementary: **system
landscape** (many systems in an org), **dynamic** (numbered collaboration for
one scenario), **deployment** (containers mapped onto infrastructure).

**Miss-list:** by C4's own standard the doc is missing only the supplementary
set: dynamic (has one, the ask path; the agent-token route is the obvious
second) and **deployment** (none). System landscape does not apply — one
system.

---

## 2. Recommended view-set for Karant

Each view: the tradition's name for it, what existing material feeds it,
effort S/M/L. Ordered by what the stated audience (technical, spec-detail,
asked for decisions) buys per unit of effort.

| # | view | tradition | fed by | effort |
|---|---|---|---|---|
| 1 | **Decision log / ADR index** — the direct answer to "show me your architecture decisions" | arc42 §9; 42010 rationale | `docs/adr/0000–0007` verbatim; the migration headers that ARE decision records (0041, 0044, 0047, 0049, 0059, 0061…) | **S** — it is a curated table with links, not a diagram |
| 2 | **State view of the eleven-station line** — `stateDiagram-v2` | 4+1 process; arc42 §6 runtime; UML state machine | FACTORY.md §17+, `runs.current_function` 1–11, `0060_decision_points` (29 decisions as `<line>.<decision>`), `src/lib/factory/config.ts` / `v2-model.ts` | **M** — the model exists in code; the work is curation and keeping it honest against the CHECKs |
| 3 | **Sequence: the agent-token route** — second `sequenceDiagram` beside the ask path | C4 dynamic; 4+1 scenarios; arc42 §6 | migrations 0010 (`record_usage()`, claims) and 0054 (`mcp_heartbeat` returns a REASON, fail-closed refresh), `src/lib/agent/session.ts`, `mcp/index.mjs` | **S–M** — the fail-closed heartbeat is the part a technical client will actually probe |
| 4 | **ER view of the core schema** — `erDiagram`, curated to ~10 tables | arc42 §5 (data half); the classic ER viewpoint | `0001_init.sql` (12 tables) + `projects`/`documents`/`chunks` relations already sketched in flow-doc §03 as a code block | **M** — generation is trivial; curation (which of 60+ migrations' tables belong in the client picture) is the work |
| 5 | **Deployment/security view** — flowchart-with-subgraphs, RLS boundary drawn as the boundary | C4 deployment; arc42 §7; 4+1 physical | Vercel (no exec env) · Supabase two projects, `ap-southeast-1` · R2 · MCP clients; "security is in the database, not the UI" is the caption | **M** — replaces prose section 05 with a picture; annotate WHERE the tenancy boundary is enforced (RLS, not middleware) |
| 6 | **Stakeholder/concern preface** — half a page, 42010-shaped | ISO 42010 | the audiences already implicit in `preferences/diagrams.md` and CLAUDE.md's reading order | **S** — text only; converts a pile of diagrams into an architecture description |
| 7 | **Risk view** — relabel, don't redraw | arc42 §11 | flow-doc §06 (contamination gates) + cost gates | **S** — the material is written; give it its framework name so the client recognizes the section |

### Decoration — earns no place

- **System landscape** (C4): one system. Nothing to landscape.
- **C4 level 4 / class diagrams**: the flow doc already refuses it ("the code
  is the code") and 4+1's development view is better served by the existing
  module ledger than by boxes.
- **Communication/collaboration diagrams** (UML): same information as the
  sequence views with worse layout; mermaid has no such type anyway.
- **A second whole-picture flowchart**: section 00 exists.
- **Redrawing the role matrix as a diagram**: the capability×role table (§04)
  is the correct form; a diagram would lose the grid.

---

## 3. Tooling facts

The house pipeline is mermaid via `tools/build-flow-doc.mjs`. Any new tool is
an adoption question, recorded here as fact only.

- **Every recommended NEW view renders in the existing pipeline.**
  `stateDiagram-v2`, `erDiagram`, `sequenceDiagram`, `flowchart` are core
  mermaid — no adoption question arises for views 2–5.
- **Mermaid's C4 syntax is experimental** — the docs say syntax and properties
  can change; tags/links/legend not fully supported; styling relatively fixed;
  layout follows declaration order (no smart auto-layout). Karant's four C4
  diagrams already paid this cost and render; the fact matters only if they
  grow.
- **Structurizr DSL** (Apache-2.0): strongest model/view separation — one
  model, many views, a changed relationship updates every diagram. The
  standard answer for long-lived multi-team C4; requires its own
  renderer/CLI. Adoption question, not this pull's call.
- **C4-PlantUML** (PlantUML core is GPL-licensed; the C4 macro library sits on
  top): fuller C4 support than mermaid (legends, tags, themes); needs a
  Java renderer in the loop.
- **D2** (MPL-2.0): TALA layout engine routes complex diagrams better than
  dagre; supports SQL-table and sequence forms; renders natively on no major
  platform — a build step producing SVG/PNG, where mermaid renders in the
  house HTML and on GitHub with none.
- Licence notes above are recorded from secondary sources at survey time;
  verify against each project's LICENSE file before any adoption decision.

---

## 4. Packaging — how these traditions actually present to clients

- **arc42 practice: the document IS the deliverable**, with C4 diagrams
  embedded in its sections (§3 context = C4 L1, §5 building blocks = L2/L3,
  §6 runtime = dynamic/sequence). The published arc42+C4 example documents do
  exactly this. arc42's stated discipline — "describe only what stakeholders
  really need… only record the decisions you had to make anyway" — fits an
  audience that asked for decisions.
- **The standard client-facing move is doc + walkthrough**, the deck being a
  projection of the doc, not a second source. Karant already has the
  walkable form: the built flow doc with the enlarge control.
- **A Marp deck layer is already scouted** —
  `docs/record/presentation-tooling-2026-0902.md` recommends Marp CLI (MIT;
  markdown → PDF/PNG/PPTX, one process) for file-deliverable decks. A deck
  over the flow doc would be a Marp projection of the same mermaid sources,
  not new drawings.
- **House rule constrains the artifact form** (`preferences/diagrams.md` §4):
  a client-packaging document made for one presentation is a **one-off →
  published artifact**, not a committed 3.5 MB build. If the package becomes
  standing (the doc CLAUDE.md points at), it is a `.src.html` through the
  build tool.

---

## 5. Dead ends, named

- **System landscape diagram** — inapplicable, single system.
- **Mermaid `C4Deployment`** — carries all of mermaid-C4's experimental
  weaknesses; a plain flowchart with subgraphs for view 5 avoids them inside
  the same renderer.
- **Switching the existing four C4 diagrams to Structurizr/PlantUML now** —
  redraw cost against working diagrams; the model/view benefit accrues only
  if the diagram set keeps growing. Adoption question, deferred by scope.
- **UML communication diagrams** — no mermaid support, no information gain
  over sequence.
- **A single combined "architecture poster"** — every framework surveyed
  exists because one picture serving every reader serves none;
  `preferences/diagrams.md` §1 says the same locally.

---

## Sources

- ISO 42010: [arc42 quality model on ISO 42010](https://quality.arc42.org/standards/iso-42010) · [iso-architecture.org ADS pages](http://www.iso-architecture.org/ieee-1471/ads/) · [IMT viewpoint best practice](https://www.imt.ch/en/expert-blog-detail/architecture-documentation-with-viewpoints-en)
- 4+1: [Kruchten's paper (PDF)](https://www.cs.ubc.ca/~gregor/teaching/papers/4+1view-architecture.pdf) · [Wikipedia 4+1](https://en.wikipedia.org/wiki/4%2B1_architectural_view_model)
- arc42: [template overview](https://arc42.org/overview/) · [docs.arc42.org §5](https://docs.arc42.org/section-5/) · [§6 runtime view](https://docs.arc42.org/section-6/) · [arc42 documentation](https://arc42.org/documentation/)
- C4: [c4model.com](https://c4model.com/) · [C4 System Landscape guide](https://www.visual-paradigm.com/guide/mapping-the-enterprise-a-complete-guide-to-c4-system-landscape-diagrams/) · [The C4 Model book, ch. 9](https://www.oreilly.com/library/view/the-c4-model/9798341660113/ch09.html)
- Tooling: [mermaid C4 docs](https://mermaid.js.org/syntax/c4.html) · [C4 notation selection guide](https://hidekazu-konishi.com/entry/diagramming_c4_plantuml_mermaid_selection_guide.html) · [Mermaid C4 vs C4-PlantUML](https://onuml.com/blog/mermaid-vs-plantuml-c4-diagram) · [Structurizr with C4](https://www.dandoescode.com/blog/c4-models-with-structurizr) · [D2 FAQ](https://d2lang.com/tour/faq/) · [diagram-as-code comparison](https://diagrams.so/learn/diagram-as-code-comparison) · [text-to-diagram.com](https://text-to-diagram.com/)
- Packaging: [arc42 + C4 example doc](https://bitsmuggler.github.io/arc42-c4-software-architecture-documentation-example/) · [arc42 in commercial settings](https://www.ironin.it/blog/arc42-software-architecture-documentation.html) · [documenting software architectures](https://newsletter.techworld-with-milan.com/p/documenting-software-architectures)
- In-repo: `docs/record/presentation-tooling-2026-0902.md` (Marp) · `preferences/diagrams.md` · `docs/diagrams/karant-flow.src.html` · `docs/spec/FACTORY.md` §17+ · `docs/adr/`
