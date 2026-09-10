// Builds docs/diagrams/karant-flow.html: the artifact source plus an inlined mermaid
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

  /* ---------------------------------------------------------------- zoom
     One lightbox, reused. The SVG is cloned on open rather than moved, so
     the inline diagram is never disturbed and a theme redraw underneath
     cannot empty the stage. */
  var lb = null, stage = null, canvas = null, pctEl = null, lastFocus = null;
  var scale = 1, tx = 0, ty = 0, natW = 0, natH = 0;

  function applyTransform() {
    canvas.style.transform = 'translate(' + tx + 'px,' + ty + 'px) scale(' + scale + ')';
    pctEl.textContent = Math.round(scale * 100) + '%';
  }

  function zoomAt(factor, cx, cy) {
    var next = Math.min(8, Math.max(0.1, scale * factor));
    if (next === scale) return;
    // Keep the point under the cursor fixed while scaling.
    tx = cx - (cx - tx) * (next / scale);
    ty = cy - (cy - ty) * (next / scale);
    scale = next;
    applyTransform();
  }

  function fit() {
    var r = stage.getBoundingClientRect();
    if (!natW || !natH) { scale = 1; tx = 0; ty = 0; applyTransform(); return; }
    var pad = 32;
    scale = Math.min((r.width - pad) / natW, (r.height - pad) / natH);
    if (!isFinite(scale) || scale <= 0) scale = 1;
    tx = (r.width - natW * scale) / 2;
    ty = (r.height - natH * scale) / 2;
    applyTransform();
  }

  function buildLightbox() {
    lb = document.createElement('div');
    lb.className = 'dgm-lb';
    lb.setAttribute('role', 'dialog');
    lb.setAttribute('aria-modal', 'true');
    lb.setAttribute('aria-label', 'Enlarged diagram');

    var bar = document.createElement('div');
    bar.className = 'dgm-bar';

    function mk(label, aria, fn) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = label;
      b.setAttribute('aria-label', aria);
      b.addEventListener('click', fn);
      bar.appendChild(b);
      return b;
    }

    mk('−', 'Zoom out', function () {
      var r = stage.getBoundingClientRect();
      zoomAt(1 / 1.25, r.width / 2, r.height / 2);
    });
    pctEl = document.createElement('span');
    pctEl.className = 'pct';
    bar.appendChild(pctEl);
    mk('+', 'Zoom in', function () {
      var r = stage.getBoundingClientRect();
      zoomAt(1.25, r.width / 2, r.height / 2);
    });
    mk('Fit', 'Fit diagram to screen', fit);
    mk('100%', 'Actual size', function () {
      var r = stage.getBoundingClientRect();
      var f = 1 / scale;
      zoomAt(f, r.width / 2, r.height / 2);
    });

    var sp = document.createElement('span');
    sp.className = 'sp';
    bar.appendChild(sp);

    var hint = document.createElement('span');
    hint.className = 'dgm-hint';
    hint.textContent = 'scroll to zoom · drag to pan · Esc to close';
    bar.appendChild(hint);

    mk('Close', 'Close enlarged diagram', close);

    stage = document.createElement('div');
    stage.className = 'dgm-stage';
    canvas = document.createElement('div');
    canvas.className = 'dgm-canvas';
    stage.appendChild(canvas);

    lb.appendChild(bar);
    lb.appendChild(stage);
    document.body.appendChild(lb);

    stage.addEventListener('wheel', function (e) {
      e.preventDefault();
      var r = stage.getBoundingClientRect();
      zoomAt(e.deltaY < 0 ? 1.12 : 1 / 1.12, e.clientX - r.left, e.clientY - r.top);
    }, { passive: false });

    var dragging = false, px = 0, py = 0;
    stage.addEventListener('pointerdown', function (e) {
      dragging = true; px = e.clientX; py = e.clientY;
      stage.classList.add('drag');
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      tx += e.clientX - px; ty += e.clientY - py;
      px = e.clientX; py = e.clientY;
      applyTransform();
    });
    function endDrag(e) {
      if (!dragging) return;
      dragging = false;
      stage.classList.remove('drag');
      try { stage.releasePointerCapture(e.pointerId); } catch (_) {}
    }
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);

    window.addEventListener('resize', function () { if (lb.classList.contains('on')) fit(); });
  }

  function close() {
    if (!lb) return;
    lb.classList.remove('on');
    canvas.innerHTML = '';
    document.body.style.overflow = '';
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function openLightbox(host, trigger) {
    var svg = host.querySelector('svg');
    if (!svg) return;
    if (!lb) buildLightbox();
    lastFocus = trigger || null;

    var clone = svg.cloneNode(true);
    // Mermaid emits useMaxWidth styling that forces the SVG to its container.
    // Strip it so the stage can show the diagram at true size.
    clone.removeAttribute('style');
    clone.removeAttribute('width');
    clone.removeAttribute('height');

    var vb = (svg.getAttribute('viewBox') || '').split(/[\\s,]+/);
    natW = vb.length === 4 ? parseFloat(vb[2]) : svg.getBoundingClientRect().width;
    natH = vb.length === 4 ? parseFloat(vb[3]) : svg.getBoundingClientRect().height;
    if (!natW || !natH) {
      var r = svg.getBoundingClientRect();
      natW = r.width; natH = r.height;
    }
    clone.setAttribute('width', natW);
    clone.setAttribute('height', natH);

    canvas.innerHTML = '';
    canvas.appendChild(clone);
    lb.classList.add('on');
    document.body.style.overflow = 'hidden';
    fit();
    var first = lb.querySelector('button');
    if (first) first.focus();
  }

  document.addEventListener('keydown', function (e) {
    if (!lb || !lb.classList.contains('on')) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    var r = stage.getBoundingClientRect();
    if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomAt(1.25, r.width / 2, r.height / 2); }
    if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomAt(1 / 1.25, r.width / 2, r.height / 2); }
    if (e.key === '0') { e.preventDefault(); fit(); }
  });

  function boot() {
    var nodes = document.querySelectorAll('pre.mermaid');
    for (var i = 0; i < nodes.length; i++) {
      var pre = nodes[i];
      var wrap = document.createElement('div');
      wrap.className = 'dgm-wrap';
      var host = document.createElement('div');
      host.className = 'mermaid-host';
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dgm-enlarge';
      btn.textContent = 'Enlarge';
      btn.setAttribute('aria-label', 'Enlarge diagram ' + (i + 1));
      (function (h, b) {
        b.addEventListener('click', function () { openLightbox(h, b); });
      })(host, btn);
      wrap.appendChild(host);
      wrap.appendChild(btn);
      sources.push({ def: pre.textContent, host: host });
      pre.parentNode.replaceChild(wrap, pre);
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

  /* --- Enlarge control -------------------------------------------------
     A C4 container diagram scaled to fit an article column is unreadable.
     The button opens the same SVG on a zoom-and-pan stage at its natural
     size. It lives in .dgm-wrap, a SIBLING of the host, because draw()
     overwrites host.innerHTML on every theme change. */
  .dgm-wrap { position: relative; }
  .dgm-enlarge {
    position: absolute; top: 8px; right: 8px; z-index: 2;
    font: 600 10.5px/1 ui-sans-serif, system-ui, "Segoe UI", sans-serif;
    letter-spacing: .08em; text-transform: uppercase;
    padding: 7px 11px; border-radius: 5px; cursor: pointer; color: inherit;
    background: rgba(128,128,128,.14); border: 1px solid rgba(128,128,128,.38);
    opacity: .62; transition: opacity .15s ease, background .15s ease;
  }
  .dgm-wrap:hover .dgm-enlarge { opacity: 1; }
  .dgm-enlarge:hover { background: rgba(128,128,128,.26); }
  .dgm-enlarge:focus-visible { opacity: 1; outline: 2px solid currentColor; outline-offset: 2px; }

  .dgm-lb { position: fixed; inset: 0; z-index: 99999; display: none; background: rgba(6,14,10,.94); }
  .dgm-lb.on { display: flex; flex-direction: column; }
  .dgm-bar {
    display: flex; align-items: center; gap: 6px; padding: 9px 12px; flex-wrap: wrap;
    background: rgba(0,0,0,.42); border-bottom: 1px solid rgba(255,255,255,.12); color: #e9f1ea;
    font: 500 12px/1 ui-sans-serif, system-ui, "Segoe UI", sans-serif;
  }
  .dgm-bar .sp { flex: 1; }
  .dgm-bar .pct { min-width: 62px; text-align: center; font-variant-numeric: tabular-nums; opacity: .85; }
  .dgm-bar button {
    background: rgba(255,255,255,.1); color: #e9f1ea; border: 1px solid rgba(255,255,255,.2);
    border-radius: 5px; padding: 7px 12px; cursor: pointer; font: inherit; min-width: 36px;
  }
  .dgm-bar button:hover { background: rgba(255,255,255,.2); }
  .dgm-bar button:focus-visible { outline: 2px solid #7fd3a5; outline-offset: 2px; }
  .dgm-hint { opacity: .6; font-size: 11px; }
  .dgm-stage { flex: 1; overflow: hidden; position: relative; cursor: grab; touch-action: none; }
  .dgm-stage.drag { cursor: grabbing; }
  .dgm-canvas { position: absolute; top: 0; left: 0; transform-origin: 0 0; }
  .dgm-canvas svg {
    max-width: none !important; width: auto !important; height: auto !important;
    display: block; margin: 0;
  }
  @media (prefers-reduced-motion: reduce) { .dgm-enlarge { transition: none; } }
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
 