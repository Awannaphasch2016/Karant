# Presentation-creation automation — reconnaissance pull, 2026-09-02

Web-only, read-only research. Question: what gives an agent a full
create-AND-verify loop for decks (author programmatically, render, LOOK at the
result, iterate) with the sponsor out of the creation loop. Confidence stated
per claim; every claim cites its source.

---

## 1. "Hyperframe" — identified, with stated confidence

**Primary candidate: `heygen-com/hyperframes` (GitHub) — confidence HIGH
(~75%).** "Write HTML. Render video. Built for agents."
<https://github.com/heygen-com/hyperframes>

Match against his recollection:

- **Name**: exact modulo plural (Hyperframes vs "Hyperframe").
- **HTML-layering**: compositions are plain HTML files; layered video/audio/
  graphics tracks via `data-track-index`; animation runtimes GSAP, CSS
  keyframes, Lottie, Three.js, Anime.js, WAAPI — layered, seek-safe keyframe
  authoring. That is the "stacked HTML pages" instinct, literally.
- **Smooth transitions "the Disney way"**: ships a catalogue of transition
  blocks — CSS primitives (push slide, blur crossfade, zoom through) and
  shader transitions (flash-through-white, liquid-wipe, cross-warp-morph,
  chromatic-split). No literal "Disney"/multiplane wording found, but layered
  keyframe animation over stacked planes is the multiplane idea.
- **Usable for presentations**: a `/slideshow` skill exists — "discrete
  slides, fragment reveals, branching, hotspot navigation" — though the
  primary output is deterministic MP4/WebM video, not an interactive deck.
- **Agent-native**: 20 installable skills for Claude/Cursor/Gemini CLI
  (`npx skills add heygen-com/hyperframes`); explicit verify loop —
  `preview` / `lint` / `check` / `snapshot` before `render`.
  Also surfaced as a packaged skill in Nous Research's Hermes agent docs
  (<https://hermes-agent.nousresearch.com/docs/user-guide/skills/optional/creative/creative-hyperframes>).
- **Licence**: Apache 2.0 — house-safe (no AGPL/SSPL). Requirements:
  Node 22+, FFmpeg, headless Chrome via Puppeteer.

Ruled out: **Hyperfy** is a 3D web-worlds engine, not this. Nothing else
literally named "Hyperframe" surfaced. If his memory is of something *older*
than ~2025, the nearest fits by description (not name) are **Tumult Hype**
(keyframe HTML5 animation app, proprietary, macOS, no agent loop) and
**turn.js** (book-flip, but non-commercial BSD — commercial licence required,
so house-unsafe anyway). Checked and non-matching by name: impress.js,
reveal.js, Flowtime.js, WebSlides, Motion Canvas, StPageFlip.

Confidence caveat: the WebFetch summary reported "last updated January 2025",
which is inconsistent with the repo's apparent recency; treat the timeline as
unverified. The identification rests on name + description fit, which is
strong.

## 2. Gamma — the answer changed since he last checked

**Gamma now has a real Generate API.** His ~4-month-old "none" is stale.

- **API v1.0 is Generally Available since 2025-11-05**; v0.2 sunsets
  2026-01-16 — i.e. already sunset. Docs: <https://developers.gamma.app/>,
  getting-started at <https://developers.gamma.app/docs/getting-started>.
- **Auth**: API keys from Settings → API Keys, available on **Pro, Ultra,
  Teams, Business** plans; OAuth for third-party apps.
  <https://developers.gamma.app/get-started/access-and-pricing>
- **Endpoints**: `POST /generations`, `POST /generations/from-template`,
  `GET /v1.0/generations/{id}` (returns credit `deducted`/`remaining`).
- **Pricing**: credit-metered — 1–3 credits/card for text; images 2–125
  credits depending on tier (Standard 2–15 … Ultra 30–125).
- **Export**: the API supports **export to PPTX/PDF**, themes, folders, email
  sharing (per <https://gamma.app/integrations/gamma-api> and the developer
  docs index). So output IS programmatically retrievable — an agent can pull
  the PDF and inspect it page by page.
- **No official CLI, no official MCP server** found in Gamma's docs
  (confidence: medium — third-party wrappers exist on MCP directories).

**Honest assessment of the loop**: create = prompt-shaped (you send text /
markdown-ish input; Gamma's own model does layout, and you pay per credit).
Verify = real (poll the generation, export PPTX/PDF, inspect). But **iterate
is weak**: there is no fine-grained "move this box, change slide 3's chart"
edit surface — a re-generation is a re-spend and a re-roll. It is a
generate-and-accept API, not an authoring API. For "agent verifies and
iterates end-to-end", Gamma is now *possible* but expensive and coarse.

## 3. The field — agent-runnable create+verify loops

Licence policy applied: AGPL/SSPL avoided; all "safe" below are MIT/Apache/BSD.

| Tool | Licence | CREATE loop | VERIFY loop | 2-core codespace friction |
|---|---|---|---|---|
| **Slidev** | MIT | Markdown → deck; full CLI (`@slidev/cli`) | `slidev export` → **PDF, PNG, PPTX, md** via Playwright headless — agent renders and LOOKS. <https://sli.dev/guide/exporting> | Playwright Chromium download (~150MB) + Vite dev server; export works headless; fine on 2 cores, just slow-ish |
| **Marp** | MIT | Markdown → deck; `marp-cli` one-shot | PDF/PNG/PPTX via bundled Puppeteer/Chromium, no dev server needed | Lightest of the browser-based options; single binary-ish CLI |
| **reveal.js** | MIT | Plain HTML (or md plugin) — pure files, no toolchain | No built-in export; pair with `decktape` or Playwright screenshot | Near zero — it is a JS file and CSS |
| **Presenterm** | BSD-2-Clause (confidence: medium) | Markdown → terminal deck, Rust binary | Renders in the terminal itself; PDF export via helper. An agent can read the terminal output directly | Minimal; no browser at all |
| **python-pptx** | MIT | Fully programmatic .pptx authoring — precise, deterministic | **No render step of its own**; verifying "how it looks" needs LibreOffice headless (`soffice --convert-to pdf`) — heavy install | pip install trivial; LibreOffice ~400MB is the tax |
| **Google Slides / PowerPoint (Graph) APIs** | n/a (SaaS) | Real authoring APIs | Thumbnails/export endpoints exist | OAuth/tenant setup friction is the whole cost; house has no Google/MS tenant wired |
| **Gamma API** | n/a (SaaS, paid credits) | Prompt-shaped generation | PPTX/PDF export via API | No local footprint; per-credit spend, coarse iteration |
| **Hyperframes** | Apache 2.0 | HTML compositions, agent skills | `preview`/`lint`/`check`/`snapshot`/`render`; deterministic MP4 | FFmpeg + Puppeteer; **video encoding on 2 cores is slow** — this is a video tool wearing a slideshow hat |

**MCP servers for decks exist, all third-party** (confidence: high they exist,
none vetted): `joelbarmettlerUZH/slidev-mcp` and `LSTM-Kirigaya/slidev-mcp`
(generate/render/host Slidev), `raykuonz/slidev-mcp-server` (exports PDF),
`GongRzhe/Office-PowerPoint-MCP-Server` (python-pptx over MCP),
`Ichigo3766/powerpoint-mcp`, `nanameru/Majin-Slide-MCP` (Marp-flavoured). No
official Gamma MCP found. An MCP wrapper adds little for us — the agent
already has a shell; the CLI *is* the agent interface.

## 4. House context — does a deck tool beat our own HTML pages?

What we already have: `docs/reports/build.sh` + `_shell/` house style
assembles a report from a body file and **verifies it structurally** (balanced
tags, token-only colours, bogus-closing-tag check); the Artifact pipeline
publishes it. That is already an agent-runnable create+verify loop for
*pages*. What it lacks for *decks*: paged layout, transitions, and a visual
(not just structural) verify.

**Assessment: the stacked-HTML instinct is right for house-branded decks, and
the thin layer exists off the shelf.** Two licence-checked options:

- **reveal.js (MIT)** — the transition layer proper: stacked `<section>`
  elements, hardware-accelerated transitions (including zoom/convex/concave),
  fragments, speaker notes. Drop-in over house-styled HTML bodies; verify
  with a Playwright screenshot per slide (we can add a `deck.sh` sibling to
  `build.sh` that screenshots every slide and fails on overflow).
- **StPageFlip (MIT)** — if he specifically wants the *book-flip* feel:
  realistic page-turning over complex HTML blocks.
  <https://nodlik.github.io/StPageFlip/>. turn.js does the same but is
  non-commercial BSD — **avoid**.

Where a deck tool still wins: when the deliverable must be a **file someone
else opens** (PPTX for a Thai-government client, PDF leave-behind). Our HTML
pages don't export to PPTX; Marp/Slidev do, in one CLI call, with fonts and
Thai text under our control (Sarabun via CSS — same rules as the report
shell). Note the house Thai constraints travel with us either way; a
browser-rendered pipeline keeps them, python-pptx would re-litigate them.

## 5. Verdict

**Top-3 agent-runnable create+verify loops:**

1. **Marp CLI** — markdown in, PDF/PNG/PPTX out, one process, MIT, lightest
   verify loop on a 2-core box. Best default for "agent makes a deck, looks
   at the PNGs, fixes, re-renders" with zero services.
2. **House HTML + reveal.js (MIT) + Playwright screenshots** — the sponsor's
   stacked-HTML instinct, realised as a thin layer over the pipeline we
   already trust; strongest for house-branded, web-delivered decks; weakest
   for PPTX handover.
3. **Slidev** — richest authoring (Vue components, code slides, themes),
   full export matrix, existing MCP wrappers; costs a Vite toolchain and is
   the heaviest of the three locally.

**Adopt / observe / steal:**

- **Adopt**: Marp CLI for file-deliverable decks; a `deck.sh` verify step
  (render → per-slide PNG → agent inspects) regardless of authoring tool.
- **Steal**: the stacked-HTML idea — reveal.js as a transition layer over the
  existing report shell; and Hyperframes' verify vocabulary
  (`lint`/`check`/`snapshot` before `render`) for our own deck script.
- **Observe**: Gamma API (real now, but generate-and-accept, credit-metered,
  coarse iteration — revisit if a client demands Gamma-quality auto-design);
  Hyperframes itself (it answers "video from HTML", not "deck" — relevant
  the day the sponsor wants motion pieces, too CPU-hungry for the codespace
  today).

**Homecoming junction: nothing here changes the pace.** No finding blocks or
re-orders current streams; the whole adopt column is a half-day spike (Marp +
a screenshot verify script) that can sit in the agent lane whenever a deck is
actually owed. Gamma's API existing is the one fact worth carrying home to
the sponsor, because it reverses his last check.

---

Sources: <https://github.com/heygen-com/hyperframes> ·
<https://hermes-agent.nousresearch.com/docs/user-guide/skills/optional/creative/creative-hyperframes> ·
<https://developers.gamma.app/> ·
<https://developers.gamma.app/get-started/access-and-pricing> ·
<https://developers.gamma.app/docs/getting-started> ·
<https://gamma.app/integrations/gamma-api> ·
<https://help.gamma.app/en/articles/11962420-does-gamma-have-an-api> ·
<https://sli.dev/guide/exporting> · <https://sli.dev/builtin/cli> ·
<https://www.npmjs.com/package/@slidev/cli> ·
<https://nodlik.github.io/StPageFlip/> ·
<https://github.com/joelbarmettleruzh/slidev-mcp> ·
<https://github.com/LSTM-Kirigaya/slidev-mcp> ·
<https://github.com/GongRzhe/Office-PowerPoint-MCP-Server> ·
<https://revealjs.com/> · <https://marcolago.github.io/flowtime.js/>

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
