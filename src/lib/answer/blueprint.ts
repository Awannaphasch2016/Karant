import { AI_DRAFT_BANNER } from "../ai/draft-banner.ts";
import { esc, DOC_STYLE, mermaidScripts } from "./doc-style.ts";

/**
 * "What has to be built, 0 to 100" — as a document a person can act on.
 *
 * ---------------------------------------------------------------------------
 * THE ONE STRUCTURAL DECISION THIS FILE EXISTS TO ENFORCE
 * ---------------------------------------------------------------------------
 *
 * A build plan drawn from a TOR contains two completely different kinds of
 * statement, and blending them is the failure mode:
 *
 *   PART A — what the documents REQUIRE. Every line traceable to a clause,
 *            quoted verbatim, with the file and page it came from.
 *   PART B — what building it needs that the documents NEVER SAY. Tech stack,
 *            auth mechanism, hosting, retention. A TOR states a handful of
 *            these and invents none.
 *
 * Rendered together in one voice, a reader cannot tell which is which — and
 * they would build from both. So Part B is rendered as OPEN QUESTIONS, never as
 * findings, in a visually distinct block, and any suggestion inside it is
 * labelled a suggestion.
 *
 * `PHASE-1.md` places "build from scratch" in Phase 3. This is the read-only
 * half of it: it says what to do, and claims nothing about having done it.
 *
 * ---------------------------------------------------------------------------
 * EVERY QUOTE IN PART A IS VALIDATED BEFORE IT ARRIVES
 * ---------------------------------------------------------------------------
 *
 * The caller checks each requirement's quote by containment against the
 * passages the model was actually shown. A requirement whose quote is not there
 * does not reach this renderer — so Part A cannot carry an invented obligation,
 * which is the single worst thing a build plan could contain.
 *
 * ---------------------------------------------------------------------------
 * WHY IT LOOKS LIKE `docs/diagrams/karant-flow.html`
 * ---------------------------------------------------------------------------
 *
 * Because that is the standard this output is measured against: a document
 * somebody reads end to end and then builds from, not a summary. Same design
 * system — masthead, numbered sections, staged rails, callouts that mean
 * something, a dark mode, and diagrams that RENDER rather than sit as source.
 *
 * The two things that survive from the plainer version, and must:
 *
 *   - every model-written sentence is marked as model-written. Prose that reads
 *     like the rest of the document but rests on nothing is how a suggestion
 *     becomes a requirement between one meeting and the next
 *   - the provenance footer and digest cannot be switched off
 */

export type BlueprintRequirement = {
  /** Stable within one document — `R-01`, `R-02`. */
  ref: string;
  /** Short English summary, written by the model. */
  title: string;
  /** Verbatim from the source, already validated against the retrieved chunk. */
  quote: string;
  area: string;
  filename: string;
  documentId: string;
  chunkId: string;
  page: number | null;
  citable: boolean;
};

export type OpenDecision = {
  question: string;
  whyItMatters: string;
  /** Optional, and always rendered as a suggestion rather than an answer. */
  suggestion?: string;
};

export type BlueprintPhase = {
  name: string;
  goal: string;
  /** `ref` values from `requirements`. */
  covers: string[];
  /** How you know this phase is finished. Model-written; marked as such. */
  exit?: string;
};

export type BlueprintInput = {
  projects: { id: string; name: string }[];
  requirements: BlueprintRequirement[];
  openDecisions: OpenDecision[];
  phases: BlueprintPhase[];
  /** Mermaid source for flows the DOCUMENTS describe, with the clause behind each. */
  diagrams: { title: string; basedOn: string; mermaid: string }[];
  /** Model-written orientation, two or three sentences. Rendered as model-written. */
  brief?: string;
  model: string;
  modelApiName: string;
  evidenceCount: number;
  droppedQuotes: number;
  generatedAt: string;
  digest: string;
  /**
   * The mermaid bundle, inlined so the saved file renders its diagrams from
   * `file://` with no network. Optional: without it the diagrams degrade to
   * labelled source rather than disappearing, and the document says so.
   */
  mermaidJs?: string;
};

/** What the digest covers — the same discipline as `export.ts`. */
export function blueprintPayload(input: Omit<BlueprintInput, "digest" | "mermaidJs">): string {
  return JSON.stringify({
    projects: input.projects.map((p) => p.name),
    requirements: input.requirements.map((r) => [r.ref, r.quote, r.filename, r.page]),
    openDecisions: input.openDecisions.map((d) => d.question),
    phases: input.phases.map((p) => [p.name, p.covers.join(",")]),
    model: input.modelApiName,
    evidenceCount: input.evidenceCount,
    generatedAt: input.generatedAt,
  });
}

/**
 * Render the plan. There is no option to omit Part B or the provenance footer —
 * a plan without its open questions reads as complete, which is the one thing
 * it is not.
 */
export function renderBlueprintHtml(input: BlueprintInput): string {
  const scope = input.projects.map((p) => p.name).join(" + ");
  const areas = [...new Set(input.requirements.map((r) => r.area))];

  /* ---------------------------------------------------- Part A, by area --- */
  const reqHtml = areas
    .map((area) => {
      const items = input.requirements.filter((r) => r.area === area);
      return `<h3>${esc(area)} <span class="chip a">${items.length}</span></h3>
      <div class="rail">${items
        .map(
          (r) => `
        <div class="stage key">
          <div class="sn">${esc(r.ref)}</div>
          <div>
            <div class="st">${esc(r.title)}</div>
            <blockquote lang="th">${esc(r.quote)}</blockquote>
            <div class="src">${esc(r.filename)}${r.page === null ? "" : ` · page ${r.page + 1}`}</div>
            ${
              r.citable
                ? ""
                : `<div class="note bad"><b>Not quotable.</b> This passage is a transcription of a
                   scanned page, so it may inform the plan but must never be quoted back to the
                   client as the document's words.</div>`
            }
          </div>
        </div>`,
        )
        .join("")}</div>`;
    })
    .join("");

  /* ------------------------------------------------------------ Part B --- */
  const openHtml = input.openDecisions
    .map(
      (d, i) => `
    <div class="stage gate">
      <div class="sn">Q${String(i + 1).padStart(2, "0")}</div>
      <div>
        <div class="st">${esc(d.question)}</div>
        <div class="sd">${esc(d.whyItMatters)}</div>
        ${
          d.suggestion
            ? `<div class="note ai"><b>A possible default, not a finding.</b> ${esc(d.suggestion)}</div>`
            : ""
        }
      </div>
    </div>`,
    )
    .join("");

  /* ------------------------------------------------------------ phases --- */
  const phaseHtml = input.phases
    .map(
      (p, i) => `
    <div class="stage">
      <div class="sn">${String(i + 1).padStart(2, "0")}</div>
      <div>
        <div class="st">${esc(p.name)}</div>
        <div class="sd">${esc(p.goal)}</div>
        <div class="chips">${
          p.covers.length
            ? p.covers.map((c) => `<span class="chip a">${esc(c)}</span>`).join("")
            : '<span class="chip r">covers nothing in Part A</span>'
        }</div>
        ${p.exit ? `<div class="note ai"><b>Done when.</b> ${esc(p.exit)}</div>` : ""}
      </div>
    </div>`,
    )
    .join("");

  /* ---------------------------------------------------------- diagrams --- */
  const canRender = Boolean(input.mermaidJs);
  const diagramHtml = input.diagrams
    .map(
      (d) => `
    <h3>${esc(d.title)}</h3>
    <p class="foot">Derived from: ${esc(d.basedOn)}</p>
    <div class="diagram"><pre class="mermaid">${esc(d.mermaid)}</pre></div>`,
    )
    .join("");

  /* ------------------------------------------------- what was read from --- */
  const byFile = new Map<string, number>();
  for (const r of input.requirements) byFile.set(r.filename, (byFile.get(r.filename) ?? 0) + 1);
  const filesHtml = [...byFile.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(
      ([f, n]) => `<tr><td lang="th">${esc(f)}</td><td><code>${n}</code></td></tr>`,
    )
    .join("");

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Build plan — ${esc(scope)}</title>
<style>${DOC_STYLE}</style>
</head>
<body>
<div class="wrap">

  <header class="mast">
    <div class="eyebrow">Karant · Build plan · 0 to 100</div>
    <h1>What has to be built</h1>
    <p class="sub">
      Drawn from <strong lang="th">${esc(scope)}</strong> — every requirement below is quoted from a
      file in that scope and names it. Anything the documents do not settle is kept separate, as a
      question, because inventing an answer here would be indistinguishable from finding one.
    </p>
  </header>

  <div class="note bad" style="white-space:pre-line">${esc(AI_DRAFT_BANNER)}</div>

  <div class="chips">
    <span class="chip g">${input.requirements.length} traced to a clause</span>
    <span class="chip w">${input.openDecisions.length} open decision(s)</span>
    <span class="chip r">${input.droppedQuotes} quote(s) discarded</span>
    <span class="chip">${input.evidenceCount} passage(s) read</span>
    <span class="chip">${esc(input.generatedAt.slice(0, 10))}</span>
  </div>

  <section>
    <h2><span class="num">00</span> How to read this</h2>
    <p class="lede">
      Two halves, and they are not the same kind of statement. Reading them in one voice is how a
      suggestion becomes an obligation somebody invoices for.
    </p>
    <div class="astates">
      <div class="as s1">
        <div class="lbl">Part A · required</div>
        <p>What your documents state. Each one carries the clause it came from, quoted word for
           word, plus the file and page. If it is not here, no document in scope said it.</p>
      </div>
      <div class="as s2">
        <div class="lbl">Part B · undecided</div>
        <p>What building this needs that the documents never mention — stack, hosting, auth,
           retention. Written as questions. A suggested default is labelled as a suggestion.</p>
      </div>
      <div class="as s3">
        <div class="lbl">Discarded</div>
        <p>${input.droppedQuotes} proposed requirement(s) quoted something that could not be found
           in your files, and were removed rather than shown. That number is printed on purpose.</p>
      </div>
    </div>
    ${
      input.brief
        ? `<div class="note ai"><b>Orientation, written by the model.</b> ${esc(input.brief)}
           This paragraph summarises; it is not evidence. Everything load-bearing is in Part A with
           a quote beside it.</div>`
        : ""
    }
  </section>

  <section>
    <h2><span class="num">01</span> Part A — what the documents require</h2>
    <p class="lede">
      Grouped by area. Every quotation was checked character by character against the passage it was
      taken from; one that could not be found was dropped before this document was written.
    </p>
    ${
      input.requirements.length
        ? reqHtml
        : `<div class="note bad"><b>Nothing could be traced to a quoted clause.</b> That is a
           finding, not an empty section: the documents in scope do not state requirements in a form
           this could quote. Check whether the file that would state them was ever uploaded.</div>`
    }
  </section>

  ${
    input.diagrams.length
      ? `<section>
    <h2><span class="num">02</span> Flows the documents describe</h2>
    <p class="lede">
      Only flows a passage actually describes are drawn — each names the clause behind it. A diagram
      of a process nobody wrote down would be the same invention this document exists to avoid.
    </p>
    ${diagramHtml}
    ${
      canRender
        ? ""
        : `<div class="note warn"><b>Shown as source.</b> The diagram renderer could not be
           embedded in this file, so the blocks above are mermaid source. Paste one into any mermaid
           renderer to see it drawn.</div>`
    }
  </section>`
      : ""
  }

  <section>
    <h2><span class="num">${input.diagrams.length ? "03" : "02"}</span> Sequence, 0 to 100</h2>
    <p class="lede">
      Ordered so each phase can be finished and checked before the next depends on it. Every phase
      names the requirements it covers, so nothing in Part A is silently dropped — and a phase
      covering nothing is marked, because that is usually a mistake.
    </p>
    ${
      input.phases.length
        ? `<div class="rail">${phaseHtml}</div>`
        : '<div class="note warn"><b>No phase plan was produced.</b></div>'
    }
  </section>

  <section>
    <h2><span class="num">${input.diagrams.length ? "04" : "03"}</span> Part B — what the documents do not settle</h2>
    <p class="lede">
      None of the following was found in your documents. They are listed so nobody builds on an
      assumption without noticing they made one.
    </p>
    ${
      input.openDecisions.length
        ? `<div class="rail">${openHtml}</div>`
        : '<div class="note ok"><b>Nothing recorded.</b></div>'
    }
  </section>

  <section>
    <h2><span class="num">${input.diagrams.length ? "05" : "04"}</span> What this was read from</h2>
    <p class="lede">
      The files Part A actually quotes, and how many requirements came from each. A file that
      appears here was read; one that does not may still exist in the project and simply say nothing
      this plan needed.
    </p>
    ${
      filesHtml
        ? `<div class="tw"><table>
      <thead><tr><th>File</th><th>Requirements traced</th></tr></thead>
      <tbody>${filesHtml}</tbody>
    </table></div>`
        : '<div class="note warn"><b>No file supplied a traced requirement.</b></div>'
    }
  </section>

  <footer>
    <p><strong>Provenance.</strong>
       Model ${esc(input.model)} (<code>${esc(input.modelApiName)}</code>) ·
       ${input.evidenceCount} passage(s) considered ·
       ${input.droppedQuotes} quotation(s) checked and discarded ·
       generated ${esc(input.generatedAt)}.</p>
    <p>Every quotation in Part A was verified word for word against the passage it came from. A
       requirement whose quote could not be found was removed rather than shown.</p>
    <p><code>provenance-digest: ${esc(input.digest)}</code></p>
    <p>This digest covers the plan and its sources. If either was edited, or this footer removed,
       the file no longer verifies as a Karant document.</p>
  </footer>

</div>
${mermaidScripts(input.mermaidJs)}
</body>
</html>`;
}
