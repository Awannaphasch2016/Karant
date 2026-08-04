import { AI_DRAFT_BANNER } from "../ai/draft-banner.ts";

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
 * WHY IT LOOKS LIKE `prompt/karant-flow.html`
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

const esc = (s: string) =>
  (s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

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

/*
  The house style, carried over from `prompt/karant-flow.src.html` so a generated
  plan and a hand-written one are recognisably the same product. Colours are
  variables and declared twice — once for the OS preference, once for an explicit
  `data-theme` — because the second has to win in both directions.
*/
const STYLE = `
:root{
  --ink:#0E1D21;--ink-2:#26383D;--muted:#5F7377;--line:#D6DEDE;
  --ground:#F4F7F6;--card:#FFFFFF;--accent:#0C6B6D;--accent-dim:#E2EFEE;
  --amber:#9A5B00;--amber-dim:#FBF0DC;--red:#9E362B;--red-dim:#FAE7E4;
  --green:#2C6449;--green-dim:#E2F0E8;
  --sans:"Sarabun","Leelawadee UI","Noto Sans Thai","Segoe UI",system-ui,sans-serif;
  --mono:"JetBrains Mono","Cascadia Mono",Consolas,ui-monospace,monospace;
}
@media (prefers-color-scheme:dark){:root{
  --ink:#E8EFEE;--ink-2:#B9C9C8;--muted:#83999C;--line:#2A3B3E;
  --ground:#0B1618;--card:#101F22;--accent:#4FBDB6;--accent-dim:#10312F;
  --amber:#D99A3C;--amber-dim:#2E2312;--red:#E08277;--red-dim:#331915;
  --green:#6FBF95;--green-dim:#12291F;
}}
:root[data-theme="dark"]{--ink:#E8EFEE;--ink-2:#B9C9C8;--muted:#83999C;--line:#2A3B3E;--ground:#0B1618;--card:#101F22;--accent:#4FBDB6;--accent-dim:#10312F;--amber:#D99A3C;--amber-dim:#2E2312;--red:#E08277;--red-dim:#331915;--green:#6FBF95;--green-dim:#12291F;}
:root[data-theme="light"]{--ink:#0E1D21;--ink-2:#26383D;--muted:#5F7377;--line:#D6DEDE;--ground:#F4F7F6;--card:#FFFFFF;--accent:#0C6B6D;--accent-dim:#E2EFEE;--amber:#9A5B00;--amber-dim:#FBF0DC;--red:#9E362B;--red-dim:#FAE7E4;--green:#2C6449;--green-dim:#E2F0E8;}

*{box-sizing:border-box}
body{margin:0;background:var(--ground);color:var(--ink);font-family:var(--sans);font-size:16.5px;line-height:1.7;-webkit-font-smoothing:antialiased}
.wrap{max-width:1120px;margin:0 auto;padding:3rem 1.5rem 6rem}

.mast{border-bottom:2px solid var(--ink);padding-bottom:1.5rem;margin-bottom:2rem}
.eyebrow{font-family:var(--mono);font-size:.7rem;letter-spacing:.16em;text-transform:uppercase;color:var(--accent);margin-bottom:.9rem}
h1{font-size:clamp(2rem,4.4vw,3rem);line-height:1.12;font-weight:700;letter-spacing:-.015em;margin:0 0 .6rem;text-wrap:balance}
.sub{color:var(--muted);max-width:62ch;font-size:1rem;margin:0}

section{margin-top:3.6rem}
h2{font-size:1.55rem;font-weight:700;letter-spacing:-.01em;padding-bottom:.6rem;border-bottom:1px solid var(--line);margin:0 0 .4rem;display:flex;align-items:baseline;gap:.75rem;text-wrap:balance}
h2 .num{font-family:var(--mono);font-size:.78rem;color:var(--accent);border:1px solid var(--accent);border-radius:3px;padding:.1rem .4rem;letter-spacing:.04em;flex:none}
.lede{color:var(--muted);max-width:70ch;margin:.9rem 0 1.6rem}
h3{font-size:1.08rem;font-weight:700;margin:2.2rem 0 .8rem;letter-spacing:-.005em}

.rail{display:flex;flex-direction:column;gap:.5rem}
.stage{display:grid;grid-template-columns:3.6rem 1fr;gap:1.1rem;background:var(--card);border:1px solid var(--line);border-radius:4px;padding:1.05rem 1.15rem}
.stage.key{border-left:3px solid var(--accent)}
.stage.gate{border-left:3px solid var(--amber)}
.stage.done{border-left:3px solid var(--green)}
.sn{font-family:var(--mono);font-size:.78rem;font-weight:600;color:var(--muted);padding-top:.15rem;font-variant-numeric:tabular-nums}
.st{font-weight:700;margin-bottom:.3rem}
.sd{color:var(--ink-2);font-size:.95rem}
.sd code,.inline{font-family:var(--mono);font-size:.84em;background:var(--ground);border:1px solid var(--line);border-radius:3px;padding:.05em .35em}

blockquote{margin:.6rem 0 .5rem;padding:.55rem .9rem;border-left:3px solid var(--accent);background:var(--accent-dim);border-radius:0 3px 3px 0;color:var(--ink);font-size:.97rem}
.src{font-family:var(--mono);font-size:.76rem;color:var(--muted);word-break:break-word}

.note{margin-top:.6rem;padding:.55rem .75rem .55rem 2.1rem;border-radius:3px;font-size:.89rem;line-height:1.6;position:relative}
.note::before{position:absolute;left:.7rem;top:.5rem;font-weight:700}
.note.warn{background:var(--amber-dim);border-left:2px solid var(--amber)}
.note.warn::before{content:"!";color:var(--amber)}
.note.bad{background:var(--red-dim);border-left:2px solid var(--red)}
.note.bad::before{content:"\\00D7";color:var(--red)}
.note.ok{background:var(--green-dim);border-left:2px solid var(--green)}
.note.ok::before{content:"\\2713";color:var(--green)}
.note.ai{background:var(--card);border:1px dashed var(--line);border-left:2px solid var(--muted)}
.note.ai::before{content:"~";color:var(--muted)}

.astates{display:grid;gap:.7rem;margin:1.2rem 0}
@media (min-width:760px){.astates{grid-template-columns:repeat(3,1fr)}}
.as{background:var(--card);border:1px solid var(--line);border-radius:4px;padding:1rem}
.as .lbl{font-family:var(--mono);font-size:.68rem;letter-spacing:.08em;text-transform:uppercase;margin-bottom:.5rem}
.as.s1{border-top:3px solid var(--green)}.as.s1 .lbl{color:var(--green)}
.as.s2{border-top:3px solid var(--amber)}.as.s2 .lbl{color:var(--amber)}
.as.s3{border-top:3px solid var(--red)}.as.s3 .lbl{color:var(--red)}
.as p{font-size:.93rem;color:var(--ink-2);margin:0}

.diagram{background:var(--card);border:1px solid var(--line);border-radius:4px;padding:1.5rem 1rem;overflow-x:auto;margin:1.1rem 0}
.diagram pre.mermaid{background:transparent;border:0;margin:0}

.tw{overflow-x:auto;border:1px solid var(--line);border-radius:4px;margin:1.2rem 0;background:var(--card)}
table{border-collapse:collapse;width:100%;font-size:.92rem;min-width:560px}
th,td{text-align:left;padding:.62rem .85rem;border-bottom:1px solid var(--line);vertical-align:top}
th{font-size:.72rem;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600;white-space:nowrap}
tbody tr:last-child td{border-bottom:0}
td code{font-family:var(--mono);font-size:.85em}

.chips{display:flex;flex-wrap:wrap;gap:.45rem;margin:1rem 0}
.chip{font-family:var(--mono);font-size:.74rem;padding:.22rem .55rem;border-radius:3px;border:1px solid var(--line);background:var(--card);color:var(--ink-2);white-space:nowrap}
.chip.a{border-color:var(--accent);color:var(--accent);background:var(--accent-dim)}
.chip.g{border-color:var(--green);color:var(--green);background:var(--green-dim)}
.chip.r{border-color:var(--red);color:var(--red);background:var(--red-dim)}
.chip.w{border-color:var(--amber);color:var(--amber);background:var(--amber-dim)}

pre.code{background:var(--card);border:1px solid var(--line);border-left:3px solid var(--accent);border-radius:4px;padding:1rem 1.1rem;overflow-x:auto;font-family:var(--mono);font-size:.82rem;line-height:1.65;color:var(--ink-2)}
ul.tight{padding-left:1.15rem}
ul.tight li{margin:.35rem 0;color:var(--ink-2);font-size:.95rem}
strong{font-weight:700;color:var(--ink)}
a{color:var(--accent)}
.foot{color:var(--muted);font-size:.88rem;margin-top:1.2rem}
footer{margin-top:3.4rem;padding-top:1.2rem;border-top:1px solid var(--line);color:var(--muted);font-size:.88rem}

@media print{
  :root{--ground:#fff;--card:#fff;--ink:#000;--ink-2:#222;--muted:#555;--line:#bbb}
  .wrap{max-width:none;padding:0}
  .stage,.as,.diagram,.tw,pre.code{break-inside:avoid}
  h2,h3{break-after:avoid}
}
`;

/*
  Mermaid bakes colours into the SVG at render time rather than reading CSS
  variables, so a theme switch needs a re-render — lifted from
  `tools/build-flow-doc.mjs`, which learned this the same way.
*/
const MERMAID_THEMES = {
  light: {
    background: "transparent",
    primaryColor: "#E2EFEE", primaryTextColor: "#0E1D21", primaryBorderColor: "#0C6B6D",
    secondaryColor: "#FBF0DC", tertiaryColor: "#F4F7F6",
    lineColor: "#5F7377", textColor: "#0E1D21", mainBkg: "#FFFFFF", nodeBorder: "#0C6B6D",
    clusterBkg: "#F4F7F6", clusterBorder: "#D6DEDE", edgeLabelBackground: "#F4F7F6",
    actorBkg: "#FFFFFF", actorBorder: "#0C6B6D", actorTextColor: "#0E1D21",
    noteBkgColor: "#FBF0DC", noteBorderColor: "#9A5B00", noteTextColor: "#0E1D21",
  },
  dark: {
    background: "transparent",
    primaryColor: "#10312F", primaryTextColor: "#E8EFEE", primaryBorderColor: "#4FBDB6",
    secondaryColor: "#2E2312", tertiaryColor: "#0B1618",
    lineColor: "#83999C", textColor: "#E8EFEE", mainBkg: "#101F22", nodeBorder: "#4FBDB6",
    clusterBkg: "#0B1618", clusterBorder: "#2A3B3E", edgeLabelBackground: "#101F22",
    actorBkg: "#101F22", actorBorder: "#4FBDB6", actorTextColor: "#E8EFEE",
    noteBkgColor: "#2E2312", noteBorderColor: "#D99A3C", noteTextColor: "#E8EFEE",
  },
};

function mermaidBoot(): string {
  return `
(function(){
  var THEMES = ${JSON.stringify(MERMAID_THEMES)};
  var sources = [];
  function mode(){
    var f = document.documentElement.getAttribute('data-theme');
    if (f === 'dark' || f === 'light') return f;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  function draw(){
    if (typeof mermaid === 'undefined') return;
    var nodes = document.querySelectorAll('pre.mermaid');
    for (var i = 0; i < nodes.length; i++) {
      if (sources[i] === undefined) sources[i] = nodes[i].textContent;
      nodes[i].textContent = sources[i];
      nodes[i].removeAttribute('data-processed');
    }
    mermaid.initialize({ startOnLoad:false, securityLevel:'strict', theme:'base', themeVariables: THEMES[mode()] });
    mermaid.run({ nodes: nodes });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', draw);
  else draw();
  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', draw);
  }
  new MutationObserver(draw).observe(document.documentElement, { attributes:true, attributeFilter:['data-theme'] });
})();`;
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
<style>${STYLE}</style>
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
${input.mermaidJs ? `<script>${input.mermaidJs}</script>\n<script>${mermaidBoot()}</script>` : ""}
</body>
</html>`;
}
