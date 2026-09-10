# Deliverable format — HTML first, PDF is a downstream conversion

**Stated by Anak, 2026-09-03.** A client deliverable is produced as **HTML**
(or Markdown for pure prose), **not** as PDF. PDF — and `.docx`/`.xlsx` — is a
**downstream conversion** run only when the client actually asks for it,
through a "whatever → PDF" step, never the working format.

**Why — and it is the same reason as the check-before-send rule.**
- **HTML is inspectable and controllable.** The agent can read the source,
  verify the format, render it, and fix what is wrong (a mis-drawn diagram, a
  broken layout, a wrong number) *before* it reaches the client. Every
  deliverable this session — the coral dashboard, the architecture
  descriptions, the ISO reports — was render-checked exactly this way.
- **A generated PDF is opaque.** Once produced you cannot cheaply check its
  format or edit it; a formatting defect ships silently. That defeats
  "check before you send."
- **UI control.** HTML lets us control layout, theme, bilingual rendering, and
  interactivity (a live dashboard, an enlarge control) — none of which a PDF
  pipeline gives without a round-trip.

**The conversion, when it is wanted.** HTML/Markdown → PDF/DOCX/XLSX is a late,
mechanical step (a print/pandoc/export workflow) done at the client's request.
Karant already holds export machinery (`src/lib/factory/zip.ts`,
`src/lib/answer/doc-style.ts`, the `.docx`/`.xlsx` writers); a deliverable-to-PDF
step reuses that rather than authoring in PDF.

**Do not confuse this with a product requirement.** ToR §1.6 asks the *client's
own system* to export `.docx`/`.xlsx`/`.pdf` — that is a feature Wewebplus
builds, separate from how *we* format the documents we hand them. This
preference governs the second, not the first.
