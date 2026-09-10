# Recon: Claude for Chrome × Karant's CLI sessions — 2026-09-08

Asked by Anak mid-demo: would Karant benefit from the Chrome plugin, and can
CLI-born sessions use it? Recon via claude-code-guide agent, doc-sourced.

## Facts
- `claude --chrome` DOES connect a CLI session to the Chrome extension —
  but via a NATIVE MESSAGING HOST on the SAME machine (registry/config file).
  Chromium browsers only; not WSL; requires /login auth (an API key silently
  disables it). Plans: Pro/Max/Team, no waitlist.
- Capabilities: read_page/find/console/network reads, click/type/form-fill,
  screenshots, GIF recording; plan-mode is read-only by default.
- OUR TOPOLOGY FAILS IT: sessions live in a GitHub Codespace; Anak's Chrome
  lives on his Windows machine. Same-machine handshake ⇒ the Codespace agent
  cannot reach his browser. No documented remote bridge.
- Managed Agents sandbox has NO browser tool; Computer Use is macOS-only.

## Verdict for Karant
Benefit case is real — the repo holds a standing "needs a human at a
keyboard" gap class (diagrams §7 enlarge control unverified; ui-stream's owed
browser walk; /tutorial never clicked; LINE console UI-only) — but the Chrome
extension cannot serve it from the Codespace TODAY. The serviceable route is
PLAYWRIGHT IN THE CODESPACE (agent-driven via Bash; headless Chromium beside
the dev server — the 2026-09-03 tutorial ground-truth walk already did this).
Chrome extension becomes interesting only for sessions running ON Anak's own
machine (karant-32 local terminal) — there `claude --chrome` would work.

Sources: code.claude.com/docs/en/chrome · support.claude.com 12012173 ·
platform.claude.com browser-use-tool · claude.com/blog/cowork-chrome-side-panel
