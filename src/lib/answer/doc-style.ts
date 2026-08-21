/**
 * The house style, shared by every document Karant generates.
 *
 * ---------------------------------------------------------------------------
 * WHY THIS IS ITS OWN FILE
 * ---------------------------------------------------------------------------
 *
 * `docs/diagrams/karant-flow.html` and `docs/diagrams/karant-sprints.html` were written by
 * hand and are the standard the generated documents are measured against. Once
 * there is more than one generator, "the same design system" survives only if
 * there is literally one copy of it — two stylesheets that start identical drift
 * within a month, and the drift is invisible until a client has both files open.
 *
 * So: colours, type, callouts and the mermaid bootstrap live here. A generator
 * supplies content and section structure, never chrome.
 */

export const esc = (s: string) =>
  (s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/*
  Colours are declared twice — once for the OS preference, once for an explicit
  `data-theme` — because the second has to win in both directions.
*/
export const DOC_STYLE = `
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
.stage.bad{border-left:3px solid var(--red)}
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

/* A sprint card. Wider than a stage because it carries two lists and a footer. */
.sp{background:var(--card);border:1px solid var(--line);border-radius:4px;padding:1.2rem 1.3rem;margin:1rem 0;border-left:3px solid var(--accent)}
.sp.gate{border-left-color:var(--amber)}
/* A sprint standing behind an unanswered question. The chip and the note say so;
   the card's own edge has to as well, or it reads as ready at a glance. */
.sp.bad{border-left-color:var(--red)}
.sp-head{display:flex;align-items:baseline;gap:.7rem;flex-wrap:wrap;margin-bottom:.5rem}
.sp-id{font-family:var(--mono);font-size:.8rem;font-weight:700;color:var(--accent);border:1px solid var(--accent);border-radius:3px;padding:.05rem .4rem}
.sp-name{font-weight:700;font-size:1.05rem}
.sp-meta{font-family:var(--mono);font-size:.72rem;color:var(--muted);margin-left:auto}
.sp-ships{color:var(--ink-2);font-size:.95rem;margin:.2rem 0 .8rem}
.lbl{font-family:var(--mono);font-size:.68rem;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin:1rem 0 .4rem}
ul.do,ul.ac{padding-left:1.15rem;margin:.2rem 0}
ul.do li,ul.ac li{margin:.4rem 0;color:var(--ink-2);font-size:.95rem}
ul.ac li{list-style:none;position:relative;padding-left:1.1rem}
ul.ac li::before{content:"\\25A1";position:absolute;left:0;color:var(--muted)}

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
  .stage,.as,.diagram,.tw,pre.code,.sp{break-inside:avoid}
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

export function mermaidBoot(): string {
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

/** The `<script>` tags a document needs, or nothing when the bundle is absent. */
export function mermaidScripts(mermaidJs?: string): string {
  return mermaidJs ? `<script>${mermaidJs}</script>\n<script>${mermaidBoot()}</script>` : "";
}
