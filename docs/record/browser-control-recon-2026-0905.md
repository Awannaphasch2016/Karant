# RECON-PULL — browser control for the Karant harness: claude-chrome and the alternatives

**For** Anak · **Date** 2026-09-05 · **Feeds** Nordize/karant#119 · **Kind**
tool survey + ranked recommendation. Record, not rule.

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

**Question asked.** Nordize named a concrete tool out-of-band — the
**claude-chrome plugin** — and Anak said "I want more capability to interact
with browser." The gap proven repeatedly this session: no Playwright/Chrome
connected, so the harness could not create a Gmail account, could not verify a
booking page beyond a raw HTML fetch, and cannot click-through-test Karant's own
generated apps. This scout evaluates the named tool and its alternatives as a
path to **browser control an agent can drive**, ranked against the three named
unlock candidates. It does **not** re-run the use-case ranking or the feed/
newsletter landscape — see `recon-computer-use-2026-0904.md` for those.

**Standing line carried in (unchanged).** Solving CAPTCHAs is **out** — a CAPTCHA
is the operator saying automated access is unwanted. **Attended** step-up is
**in**: the agent drives, the human clears the non-delegable gate (CAPTCHA, SMS
OTP, banking 2FA) on their own device, the agent continues. And
`preferences/agent-sender-identity.md`: **declared, never disguised.**

---

## The headline finding

**"claude-chrome" resolves to two different things, and the important one is
already agent-callable from a Claude Code harness — attended.**

1. **Claude in Chrome / Claude for Chrome** — Anthropic's own browser extension.
   As of 2026 it connects to **Claude Code** over Chrome's Native Messaging API:
   `claude --chrome` installs a native-messaging host
   (`com.anthropic.claude_code_browser_extension.json`) on first use, no MCP
   config, and `/mcp → claude-in-chrome` exposes the browser tools to the agent.
   So the harness **can** drive a real Chrome — navigate, click, fill,
   screenshot, read DOM — **but only on a machine where that Chrome is running
   and the human is present.** It is attended by construction (Native Messaging
   binds to a desktop Chrome profile; Chrome/Edge only, not WSL, not headless,
   not Vercel).

2. **Community "browser control" tools** — several unrelated projects share the
   name shape (a "Claude Code Browser Control" Chrome extension; MCP servers that
   attach to a Chrome started with `--remote-debugging-port=9222`). These drive
   the human's **existing logged-in session** — cookies, 2FA, extensions intact
   — which is powerful and dangerous for the same reason.

Which one Nordize means matters less than the shared fact: **every browser-
control path that reaches a real logged-in session is attended and desktop-
bound.** None of them gives the *deployed* Karant product (Vercel: no
filesystem, no subprocess, no display) a browser. What they give is a
**developer running the Karant harness on their own laptop** a browser — which
is exactly the environment where unlock #1 (click-through QA) lives.

**Bottom line.** Adopt **Playwright MCP** as the harness's default agent-callable
browser for unlock #1 (autonomous, headless, self-hosted, sandboxable, no
credential in blast radius). Keep **Claude-for-Chrome (`claude --chrome`)** as
the **attended** tool for unlocks #2 and #3, where a real session and a human at
the keyboard are the point, not an obstacle. Do not wire browser control into
the deployed product at all — there is no machine there to drive.

---

## Survey

| Tool | What it is | Agent-callable? | Attended vs autonomous | Self-host / cloud | License | Session model |
|---|---|---|---|---|---|---|
| **Playwright MCP** (Microsoft) | MCP server over Playwright; exposes `browser_snapshot` (accessibility tree as text), `browser_navigate`, `browser_click`, etc. | **Yes** — callable tools, text-model friendly | **Autonomous** (headed by default, `--headless` for CI; Docker image) | Self-host; local | Apache-2.0 | Fresh clean context by default; can attach to a profile |
| **Chrome DevTools MCP** (Google Chrome team) | 29 tools: automation + perf tracing + network/console/Lighthouse over CDP/Puppeteer | **Yes** — official Claude Code plugin, ~100k installs | **Autonomous**, but a real Chrome | Self-host; local Chrome | Open source (Apache-2.0) | Drives a Chrome you launch |
| **Claude in Chrome** (Anthropic) | Official extension; `claude --chrome` bridges to Claude Code via Native Messaging | **Yes** — `/mcp claude-in-chrome` | **Attended** — desktop Chrome/Edge, human present, manual/auto approve modes | Desktop only; not WSL/headless | Proprietary; research-preview access-gated | The human's **real logged-in** session |
| **Community "Browser Control" (CDP :9222)** | Extension/MCP that attaches to an already-open Chrome | Yes | **Attended** — your live session, all cookies/2FA | Self-host | Varies (mostly MIT) | Real logged-in session |
| **browser-use** | Python agent framework driving Chromium (DOM + vision) | Yes (its own loop; MCP wrapper exists) | Autonomous | Self-host or cloud | MIT | Fresh or profile |
| **Browserbase / Stagehand** | Cloud headless browsers + `act/extract/observe` on top of Playwright | Yes (MCP + SDK) | Autonomous, **cloud** | **Cloud** (their infra) | Stagehand MIT; platform paid | Cloud browser; captchas/proxies as a service |
| **Anthropic computer-use (reference)** | Screenshot→action loop in a container (the `computer` tool) | Yes | Autonomous | Self-host container | Reference code, open | Whatever the container holds |

Notes that bear on Karant specifically:
- **Playwright MCP reads the accessibility tree as text**, so it does not need a
  vision model and it is deterministic per-`ref` — the right default for
  driving a UI in a sandbox.
- **Browserbase/Stagehand is cloud.** That collides head-on with
  privately-licensed Karant and the no-third-party-substrate posture: a client's
  logged-in session would transit someone else's browsers. Avoid for anything
  touching a real credential; acceptable only for throwaway public-page checks,
  and even then it earns nothing Playwright MCP doesn't.
- **Prompt injection is the named top risk** for any tool that drives a *real
  logged-in* session (Anthropic's own words: "the biggest risk facing browser-
  using AI tools… the risk is not zero"). Claude-for-Chrome ships mitigations —
  manual/auto approve modes, high-risk site categories (financial, adult)
  blocked by default, per-site permissions, published red-team results. Those
  mitigations are the reason the attended tools stay attended.

---

## Against the three named unlocks

**1. Click-through QA of Karant's own generated apps** — *the strongest fit, and
the safe first rung.* `buildability.ts` can say "this is wrong", never "this
builds"; `local-build.ts` asserts no outcome; run 764fce10 built green and
rendered unstyled with nobody looking. Blast radius is Karant's own throwaway
repo — no third party, no credential, no irreversible act.
→ **Adopt Playwright MCP.** Autonomous, headless-capable, sandboxable (no egress
beyond localhost, no host mount), and its accessibility-snapshot model lets the
agent drive a UI **it has never seen** (the app was generated seconds ago; there
are no known selectors to script). The one honest new sentence it earns: *"the
page rendered and the primary control responded, on machine X, commit Y, at
14:02 — screenshot attached"* — strictly more than today, still **not** "it
works", and the banner rules in CLAUDE.md must not let the copy drift into it.
Claude-for-Chrome would also work here but drags in a desktop Chrome and a human;
for CI-shaped self-testing, Playwright MCP is the lighter, autonomous fit.

**2. Delegable-gate step-up flow** (agent drives → human clears CAPTCHA/SMS →
agent continues) — *fits the attended tool, by design.* This is the Gmail-signup
/ real-account-maturity shape from #119, and it **requires** a real session and a
human who can clear the non-delegable gate.
→ **Use Claude-for-Chrome (`claude --chrome`)** with **manual-approve mode**: the
human sees each action, and the CAPTCHA/OTP is theirs to clear on their device.
Playwright MCP *can* pause for a human too, but it starts from a clean context
and has no session-handoff ergonomics; the extension's approve-modes and real-
profile binding are exactly this job. **Never** automate the gate itself — that
is the standing "CAPTCHA is a no" line. And the identity acting must be the
agent's **own declared** identity, never a persona passing as a person.

**3. Demo-surface / booking-link verification** — *either tool; prefer the
autonomous one.* Confirming a booking page renders and its primary CTA responds
is public-surface, low-blast-radius, no credential.
→ **Playwright MCP** (headless, scriptable, screenshot as evidence). Reach for
Claude-for-Chrome only when the check must run inside a logged-in demo session a
human is already in.

---

## Ranked recommendation

1. **Adopt now (attended browser work, dev machine only): Playwright MCP** as the
   harness's default agent-callable browser, for unlock #1 and #3. Self-hosted,
   Apache-2.0, headless, deterministic, sandboxable, no credential in blast
   radius. Gate it the way `local-build.ts` is already gated: **off on Vercel,
   off outside development, and the refusal reported** — there is no browser to
   drive in the deployed product, and pretending otherwise is the failure this
   repo names repeatedly.
2. **Keep as the attended tool: Claude-for-Chrome (`claude --chrome`)** for
   unlock #2 (delegable step-up) and any real-session demo check. It **is**
   agent-callable from a Claude Code harness via Native Messaging — the honest
   answer to Nordize's lead — but it is **human-attended and desktop-bound**, not
   a background/headless capability, and it drives the human's real logged-in
   session. Run it in **manual-approve** mode for anything with a credential.
3. **Watch: Chrome DevTools MCP** — the same agent-callable driving as Playwright
   plus perf tracing / Lighthouse / Core-Web-Vitals. Worth it later **if** the
   QA question becomes "is the generated app slow/accessible", not just "does it
   render". Not needed for the first rung.
4. **Avoid for anything with a real credential: Browserbase/Stagehand and any
   cloud browser.** Cloud substrate collides with privately-licensed Karant and
   the no-third-party-session posture. Acceptable only for throwaway public-page
   checks, where it out-earns nothing.

**Honest note on the named lead.** "claude-chrome" is **agent-callable from a
Claude Code harness** — real, via `claude --chrome` and `/mcp claude-in-chrome`.
But it is a **human-alongside desktop tool**, not a capability a background agent
(a scout, a subagent, the deployed product) can invoke unattended. It answers
"give the developer-at-the-keyboard a browser the agent shares", which covers
unlock #2 well. It does **not** answer "give the Karant *product* a browser" —
nothing does, because Vercel has no machine to drive. For the autonomous,
sandboxed self-testing of Karant's own output (unlock #1, the safe first rung),
**Playwright MCP is the better fit than the extension Nordize named.**

---
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
Drafted by the Karant agent on behalf of Anak.
