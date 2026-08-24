// Builds prompt/karant-flow.html: the artifact source plus an inlined mermaid
// renderer, so the file works from file:// with no network and no sibling files.
//
// The artifact on claude.ai renders <pre class="mermaid"> natively; a raw file
// open has nothing to render it, which is why the diagrams appeared as text.

import fs from 'node:fs'
import path from 'node:path'

const HERE = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'))
const ROOT = path.resolve(HERE, '..')

const SRC = process.argv[2]
const OUT = SRC.replace(/\.src\.html$/, '.html')
const MERMAID = path.join(HERE, 'mermaid.min.js')

const src = fs.readFileSync(SRC, 'utf8')
const mermaidJs = fs.readFileSync(MERMAID, 'utf8')

if (!src.includes('<pre class="mermaid">')) {
  throw new Error('source has no mermaid blocks — wrong file?')
}
if (src.includes('<script')) {
  throw new Error('source already has a script tag — refusing to double-inline')
}

const THEMES = {
  light: {
    background: 'transparent',
    primaryColor: '#E2EFEE', primaryTextColor: '#0E1D21', primaryBorderColor: '#0C6B6D',
    secondaryColor: '#FBF0DC', secondaryTextColor: '#0E1D21', secondaryBorderColor: '#9A5B00',
    tertiaryColor: '#F4F7F6', tertiaryTextColor: '#26383D', tertiaryBorderColor: '#D6DEDE',
    lineColor: '#5F7377', textColor: '#0E1D21', mainBkg: '#FFFFFF', nodeBorder: '#0C6B6D',
    clusterBkg: '#F4F7F6', clusterBorder: '#D6DEDE', edgeLabelBackground: '#F4F7F6',
    titleColor: '#0E1D21', nodeTextColor: '#0E1D21',
    actorBkg: '#FFFFFF', actorBorder: '#0C6B6D', actorTextColor: '#0E1D21',
    actorLineColor: '#5F7377', signalColor: '#26383D', signalTextColor: '#0E1D21',
    labelBoxBkgColor: '#E2EFEE', labelBoxBorderColor: '#0C6B6D', labelTextColor: '#0E1D21',
    loopTextColor: '#0E1D21', noteBkgColor: '#FBF0DC', noteBorderColor: '#9A5B00',
    noteTextColor: '#0E1D21', altBackground: '#F4F7F6', sequenceNumberColor: '#FFFFFF',
  },
  dark: {
    background: 'transparent',
    primaryColor: '#10312F', primaryTextColor: '#E8EFEE', primaryBorderColor: '#4FBDB6',
    secondaryColor: '#2E2312', secondaryTextColor: '#E8EFEE', secondaryBorderColor: '#D99A3C',
    tertiaryColor: '#0B1618', tertiaryTextColor: '#B9C9C8', tertiaryBorderColor: '#2A3B3E',
    lineColor: '#83999C', textColor: '#E8EFEE', mainBkg: '#101F22', nodeBorder: '#4FBDB6',
    clusterBkg: '#0B1618', clusterBorder: '#2A3B3E', edgeLabelBackground: '#101F22',
    titleColor: '#E8EFEE', nodeTextColor: '#E8EFEE',
    actorBkg: '#101F22', actorBorder: '#4FBDB6', actorTextColor: '#E8EFEE',
    actorLineColor: '#83999C', signalColor: '#B9C9C8', signalTextColor: '#E8EFEE',
    labelBoxBkgColor: '#10312F', labelBoxBorderColor: '#4FBDB6', labelTextColor: '#E8EFEE',
    loopTextColor: '#E8EFEE', noteBkgColor: '#2E2312', noteBorderColor: '#D99A3C',
    noteTextColor: '#E8EFEE', altBackground: '#0B1618', sequenceNumberColor: '#0B1618',
  },
}

const boot = `
/* --- Karant standalone renderer --------------------------------------------
   Re-renders on theme change, because mermaid bakes colours into the SVG at
   render time rather than reading CSS variables. -------------------------- */
(function () {
  var THEMES = ${JSON.stringify(THEMES)};
  var sources = [];

  function currentMode() {
    var forced = document.documentElement.getAttribute('data-theme');
    if (forced === 'dark' || forced === 'light') return forced;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark' : 'light';
  }

  function draw() {
    var mode = currentMode();
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'strict',
      theme: 'base',
      themeVariables: THEMES[mode],
      fontFamily: 'Sarabun, "Leelawadee UI", "Noto Sans Thai", "Segoe UI", system-ui, sans-serif',
      flowchart: { htmlLabels: true, curve: 'basis', nodeSpacing: 50, rankSpacing: 58, useMaxWidth: true },
      sequence: { useMaxWidth: true, wrap: true, width: 210, actorMargin: 42 }
    });
    sources.forEach(function (entry, i) {
      mermaid.render('karant_d' + i + '_' + mode + '_' + Date.now(), entry.def)
        .then(function (r) { entry.host.innerHTML = r.svg; })
        .catch(function (e) {
          entry.host.innerHTML =
            '<pre style="color:#9E362B;white-space:pre-wrap;margin:0">' +
            'Diagram failed to render: ' + (e && e.message ? e.message : e) + '</pre>';
        });
    });
  }

  function boot() {
    var nodes = document.querySelectorAll('pre.mermaid');
    for (var i = 0; i < nodes.length; i++) {
      var pre = nodes[i];
      var host = document.createElement('div');
      host.className = 'mermaid-host';
      sources.push({ def: pre.textContent, host: host });
      pre.parentNode.replaceChild(host, pre);
    }
    draw();

    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) mq.addEventListener('change', draw);
    }
    new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        if (muts[i].attributeName === 'data-theme') { draw(); return; }
      }
    }).observe(document.documentElement, { attributes: true });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
`

// THE BUG THIS FIXES:
// The source keeps diagram definitions inside <pre class="mermaid">, and those
// definitions contain literal <br/> for label line breaks. A browser parses that
// as a real <br> ELEMENT, so pre.textContent silently returns the text with the
// break removed entirely — mermaid never sees it and renders
// "SHA-256 in browserdedupe before uploading" on one line.
//
// HTML-escaping the block contents makes the markup inert, so textContent hands
// mermaid back the literal "<br/>" it expects. Only the standalone build needs
// this; the artifact runtime reads the definitions before the parser touches them.
function escapeMermaidBlocks(html) {
  let n = 0
  const out = html.replace(
    /(<pre class="mermaid">)([\s\S]*?)(<\/pre>)/g,
    (_, open, body, close) => {
      n++
      const escaped = body
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
      return open + escaped + close
    },
  )
  if (n === 0) throw new Error(`no mermaid blocks found in ${SRC}`)
  return out
}

const svgCss = `
<style>
  .mermaid-host { display: block; width: 100%; }
  .mermaid-host svg { max-width: 100% !important; width: 100%; height: auto; display: block; margin: 0 auto; }
  .mermaid-host foreignObject div { font-family: Sarabun, "Leelawadee UI", "Noto Sans Thai", "Segoe UI", system-ui, sans-serif !important; }
</style>
`

/*
  DECLARE THE ENCODING, OR EVERY EM DASH BECOMES THREE CHARACTERS.

  These files are written UTF-8 and handed to somebody as a FILE. Opened from
  disk with no charset declared, a browser falls back to the locale default —
  measured as windows-1252 on this machine — and `—`, `·`, `⚠` and every Thai
  glyph render as mojibake. `karant-flow.html` had been doing it since it was
  first built: its title read "Karant â€" Application Flow".

  It cannot be fixed in the source files, because this tool concatenates them
  and the first bytes of the output are what a browser sniffs. Served over HTTP
  a correct `Content-Type` header would hide it, which is exactly why it went
  unnoticed — the failure only appears on the route these documents are actually
  delivered by, which is somebody double-clicking the file.
*/
const head = '<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n'

const injected =
  head + escapeMermaidBlocks(src) + svgCss +
  '\n\n<script>\n' + mermaidJs + '\n</' + 'script>\n' +
  '<script>\n' + boot + '\n</' + 'script>\n'

fs.mkdirSync(path.dirname(OUT), { recursive: true })
fs.writeFileSync(OUT, injected, 'utf8')

console.log('wrote', OUT)
console.log('bytes', injected.length, '(' + (injected.length / 1048576).toFixed(2) + ' MB)')
console.log('mermaid blocks:', (injected.match(/<pre class="mermaid">/g) || []).length)
 