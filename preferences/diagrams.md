# Diagrams

Applies to every architecture diagram Karant ships as a browsable HTML document.

---

## 1. Architecture is drawn as C4, at four levels

The system diagrams use the **C4 model**, and all four levels are present rather
than a single box-and-arrow picture that tries to serve every reader at once:

| Level | What it answers | In `docs/diagrams/karant-flow.src.html` |
|---|---|---|
| **1 — System context** | Who uses it, and what it talks to | `C4Context` |
| **2 — Containers** | What the deployable pieces are | `C4Container` |
| **3a — Components, ingest worker** | Inside the thing that reads documents | `C4Component` |
| **3b — Components, answer path** | Inside the thing that answers questions | `C4Component` |

A reader arriving cold starts at Level 1. A reader changing the chunker needs
3a and nothing above it. One combined diagram serves neither.

**Diagrams are written in mermaid**, in `<pre class="mermaid">` blocks inside a
`<div class="diagram">` wrapper, and rendered in the browser. They are not
exported images: an image cannot be diffed, cannot be searched, and goes stale
without anyone noticing.

---

## 2. Every rendered diagram carries an enlarge control, top right

**The preference:** a button labelled **Enlarge** sits at the **top-right corner
of the rendered diagram**, and opens that diagram full-screen on a stage that
zooms and pans.

**Why.** A C4 container diagram scaled to fit an article column is unreadable —
the labels are the content, and at column width they are a few pixels tall. The
diagram is not decorative; if it cannot be read at a comfortable size it is not
doing its job. Browser page-zoom is not a substitute: it reflows the prose and
loses your place in the document.

### What the control must do

- **Open on click**, showing the same diagram at its natural size, fitted to the
  screen on open.
- **Zoom** — in, out, fit-to-screen, and actual size. Scroll-wheel zoom anchors
  at the pointer, so the reader zooms into what they are pointing at rather than
  the centre of the diagram.
- **Pan** by dragging.
- **Close** with a button and with `Escape`.
- **Keyboard** — `+`, `-`, `0` for fit. The control is a real `<button>` with an
  `aria-label`, reachable by tab, with a visible focus state.
- **Never obscure the diagram.** Resting opacity is partial, full on hover or
  focus.

### Two implementation constraints, learned the hard way

Both are properties of how these documents are built. Ignore either and the
control appears to work, then quietly stops.

1. **The button is a SIBLING of the diagram host, never a child.** The renderer
   re-runs on every light/dark theme change and overwrites the host's
   `innerHTML` — mermaid bakes colours into the SVG at render time rather than
   reading CSS variables, so a redraw is the only way to re-theme. A button
   placed inside the host vanishes the first time the reader switches theme.
   It lives in a `.dgm-wrap` wrapper instead.

2. **The enlarged view CLONES the SVG, it does not move it.** Moving the node
   would empty the inline diagram, and a theme redraw underneath would then
   empty the enlarged stage too. Cloning also means the clone can have mermaid's
   `useMaxWidth` sizing stripped — which is what allows true-size display —
   without disturbing the inline copy.

---

## 3. Where this is implemented

`tools/build-flow-doc.mjs` — the control's CSS and behaviour are injected at
build time, so it applies to every document built by that tool and survives
regeneration.

**Never hand-edit `docs/diagrams/karant-flow.html` or `docs/diagrams/karant-sprints.html`.**
They are build output, ~3.5 MB each, and the next build discards your change.
Edit the `.src.html`, or the tool, then rebuild:

```bash
node tools/build-flow-doc.mjs docs/diagrams/karant-flow.src.html
node tools/build-flow-doc.mjs docs/diagrams/karant-sprints.src.html
```

`tools/mermaid.min.js` is gitignored and will be absent in a fresh clone — the
build fails on it with `ENOENT`. The runtime is inlined in the already-built
HTML; extract it from there rather than fetching a version from a CDN that may
not match what produced the current files.

A new HTML document that renders diagrams should go through this tool. If it
cannot, it carries its own equivalent control — the preference is about what the
reader gets, not about which file implements it.

---

## 4. A one-off diagram is published, not committed

**A diagram drawn to explain, decide or report once is published as an artifact
and linked. It does not enter the repository.** Committing a diagram is reserved
for the standing set — the documents `CLAUDE.md` points at to orient a new
reader, which today means `karant-flow`, `karant-sprints` and `karant-agents`.

The test is lifespan, not subject: *will someone need this in six months to
understand the system?* A C4 level that answers "how is this built" is standing.
A picture made to settle one argument, walk one scenario, or report one
investigation is a one-off, however good it is.

**Why.** A built diagram document is **~3.5 MB**, because the mermaid runtime is
inlined so the file survives being opened from `file://`. Every rebuild writes a
fresh blob that no one can review in a diff, and a reader outside the repo
cannot open it at all without cloning and building. An artifact costs the
repository nothing, opens on a link, and can be shared with someone who has no
checkout.

Measured 2026-08-16: `prompt/` (now `docs/diagrams/`) held **7.1 MB** of tracked build output across two
files, beside six ignored siblings — an inconsistent rule that had accumulated
one decision at a time. The five one-off sources in that folder had **one**
inbound reference between them.

**The trap this creates.** §2's enlarge control is injected by
`tools/build-flow-doc.mjs`, and an artifact never runs that tool. A published
diagram page therefore carries its own equivalent control — §2 says the
preference is about what the reader gets, not which file implements it. On
claude.ai the mermaid renderer is native, so the artifact copy is the **source**
plus a control, not the 3.5 MB build.

**How to check** — the tracked built documents, which should be only the
standing set:

```bash
git ls-files 'docs/diagrams/*.html' | grep -v '\.src\.html$'
```

Run 2026-08-16: three files — `karant-agents.html`, `karant-flow.html`,
`karant-sprints.html`. Whether the last two stay tracked at all was
[Nordize/karant#69](https://github.com/Nordize/karant/issues/69).

**Decided 2026-08-21, with the move of `prompt/` into `docs/`:** they do not.
`mermaid` is a devDependency and `scripts/build-mermaid-bundle.mjs` derives the
runtime, so the one reason for tracking a built page was gone. The standing set
is now `karant-agents.html` alone; any built page appearing in that listing is
the drift this check catches.

---

## 5. A legend uses the diagram's own colours, never the page's theme tokens

**The preference:** a legend, a status chip, or any swatch that explains a
colour *inside a rendered diagram* is painted with the same literal value the
diagram uses — fixed, not a CSS token that switches with the theme.

**Why.** Mermaid bakes colour into the SVG at render time (`classDef`,
`UpdateElementStyle`), so a diagram's boxes look the same in light and dark.
A legend built from the page's theme tokens switches when the theme does, and
in dark mode it no longer matches the boxes it claims to explain. Measured
2026-08-21 on the blast-radius C4 page: legend swatches on `var(--new-bg)`
turned dark green while every "new" box in the diagram stayed `#e7f4ec`. The
page looked right in light mode, which is the mode it was checked in.

**The rule in one line:** colour that explains a diagram follows the diagram,
not the page. Say so in a caption under the legend, so the next reader does
not "fix" the swatches back to tokens.

**The inverse holds too.** If a diagram is drawn to follow the theme — inline
SVG on `currentColor`, or mermaid with a theme-aware init — then its legend
uses the same tokens the diagram reads. Either both follow the theme or
neither does; a mismatch is the bug, whichever direction it runs.

---

## 6. Not covered by this preference

- **`docs/diagrams/karant-agents.html`** holds no diagrams — it is four HTML tables.
  Zoom is not the right control for a table, and it does not get one.
- **`graphify-out/graph.html`** is vis-network output with its own built-in
  wheel-zoom and drag. It is generated by an external tool; leave it alone.
- Diagrams inside generated `.md` deliverables. Those follow
  `src/lib/answer/doc-style.ts`, which is the single stylesheet for every
  generated document and is out of scope here.

---

## 7. Status

Added 2026-08-06. The build was re-run for both documents and the injected
script was checked with `node --check`. **The rendered behaviour has not been
confirmed in a browser** — that needs a human at a keyboard, and until someone
reports it, treat the visual result as unverified.

§4 added 2026-08-16, after a C4 document for Factory V2 was built into `prompt/` (now `docs/diagrams/`)
at 3.4 MB and then had to be republished as an artifact anyway so a second
developer could read it without merging a branch. The check in §4 was run before
recording; the two theme blocks and the enlarge control in the artifact copy were
`node --check`ed, and its diagrams remain **unverified in a browser** for the same
reason as above.

§5 added 2026-08-21, after the legend on a published blast-radius page was
checked in light mode only and disagreed with its diagrams in dark.
