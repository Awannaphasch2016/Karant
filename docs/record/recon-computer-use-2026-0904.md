# RECON-PULL — computer use for Karant: where it earns its place, and what to read

**For** Anak · **Date** 2026-09-04 · **Feeds** Nordize/karant#119 · **Kind**
territory scan + curated-feed seed. Record, not rule.

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

**Question asked.** What could Karant's *actual* users do with agent computer
use that they cannot do today? Not "what is computer use good for" in general —
every candidate below is grounded in a named user with a named manual loop, and
every "no API exists" claim was **probed live on 2026-09-04**, not recalled.

**The users this was grounded in.** P'Tar (Wewebplus manager — screenshots in,
SOW and clickable prototype out) · P'Top (Yuanta — DR investor content) ·
P'Kob (Yuanta — HFT engine, missing logs, #112) · P'Jo (Wewebplus — Thai
government TOR analysis) · Anan / WPK Steel, Hat Yai (construction-steel
retailer, quotations, paper) · Anak himself (multi-seat operator) · and
Karant's own spine — the corpus, the coverage gate, the eleven stations.

---

## The headline finding

**The strongest candidate class went in expecting to win and mostly lost to a
live probe — and a candidate nobody named won instead.**

We went in assuming Thai e-GP was the home-turf case: the portal Karant's whole
corpus comes from, with no machine door. **It has one.**
`process3.gprocurement.go.th/EPROCRssFeedWeb/egpannouncerss.xml` is a public,
unauthenticated RSS feed of announcements — it answered 200 with a
`lastBuildDate` of 2026-09-04 — and the announcement text itself is fetchable
by `projectId` with no login. What is browser-only is the **filtered search
form**, and it is browser-only **because it is behind a CAPTCHA**. That is not
a technical gap to route around. **A CAPTCHA is the operator stating that
automated access is not wanted**, and defeating it is a consent question, not a
guardrail question. So the honest e-GP answer is: *use the feed they published,
and treat the CAPTCHA as a no.*

What *did* survive the probe, and was not on anyone's list:

> **No Thai bank exposes balance, statement, or bulk-payment data through an
> API — at any of SCB, KBank or Bangkok Bank.** All three have real developer
> portals; the scope is uniformly merchant acceptance (QR, bill payment, slip
> verification). Reading your own transactions is a browser portal, or file
> exchange under a signed host-to-host contract. BOT open banking "begins in
> late 2026" and is not callable today.

That is a genuine, verified, no-API-exists capability — and it is attached to
the reconciliation problem that shows up in *two* of our users (Anan's
quotations-to-cash, P'Kob's money-in/money-out in #112). It is also the
highest-blast-radius thing on the list, because the credential involved is a
bank login.

**And the safe first rung is Karant's own output.** `buildability.ts` reads
files and, by its own header, "can never say *this builds*"; `local-build.ts`
runs `npm run build` and asserts **no outcome** on purpose. Neither ever
clicks. Run 764fce10 **built green and rendered unstyled**. A computer-use
agent on Karant's own throwaway repo has no third party, no credential and no
irreversible action in its blast radius — which is exactly why it should go
first.

**On Anak's own candidate — phantom identities maturing on the real internet.**
Not a use case yet; a rung above two that are still open. Treated fully as
candidate 8.

**Bottom line on cost.** Two of eight candidates justify the surface, and one
of those is justified mostly as *the safe place to learn it*. Recommendation is
a **scoped experiment on candidate 1**, not a capability.

---

# Part 1 — candidate use cases, ranked

Ranked best-first by (value that exists nowhere else) × (blast radius small
enough to bound). Each carries: the manual loop today · what computer use
replaces · **whether an API path exists** (a yes usually kills it) · blast
radius · the per-rung guardrail.

---

## 1. Click-through QA of Karant's own generated apps — the factory

**Today.** Station 9 builds. `local-build.ts` runs `npm install` and `npm run
build` in Karant's own process and its banner asserts **no outcome**, on
purpose — "a build that exits 0 is not evidence the software is correct or that
the request was met". `buildability.ts` reads the files and its header is
explicit that "an empty finding list is not *this builds*". Between them,
**nobody has ever looked at the page.** Run 764fce10 is the standing proof: it
built green and rendered unstyled, and only four hand-written shadcn rules
caught it.

**What computer use replaces.** Start the built app on the dev machine, open
it, and click. Does the page render? Does the control the request asked for
respond? Are the tokens actually applied, or is this 764fce10 again? The new
sentence Karant would be able to say honestly is narrow and real:

> *"The page rendered and the primary control responded, on machine X, commit
> Y, at 14:02 — screenshot attached."*

That is strictly more than it can say today. It is still not "it works", and
the copy must not drift into it.

**API path?** No — but the honest competitor is **a scripted Playwright walk**,
which is a far smaller surface and would do much of this. The reason it is weak
here is specific and load-bearing: **Karant does not know the selectors in
advance**, because the app was generated seconds ago from a request nobody
scripted against. A scripted walk needs a known UI; here the UI *is* the
output. *Drive a UI you have never seen* is the definition of computer use, and
this is the only candidate on the list where that definition is the reason.

**Blast radius.** Karant's own throwaway output, in a sandbox, on a dev
machine. No third party. No credential. No irreversible action. The worst
outcome is a wrong verdict about a repo Karant itself wrote.

**Guardrail, per rung.**
- *Rung 1* — sandboxed container, no network egress beyond localhost, no host
  filesystem mount. Same refusal `local-build.ts` already carries: **off on
  Vercel, off outside development, and the refusal is REPORTED.** Note the
  standing weakness it inherits — `local-build` has no container and runs
  registry scripts as whoever started Karant; a clicking agent must not inherit
  that, which makes the sandbox a precondition rather than a nicety.
- *Rung 2* — findings recorded the way `buildability.ts` records them: every
  message is **a defect found, never a verdict**. A clean walk reports
  *"walked, nothing found"* and must never render as "passes". → the
  non-checking-station rule: **absent and clean are different facts.**
- *Standing* — this changes which banner a run carries, and that is a
  `draft-banner.ts` change pinned character-for-character by `npm run guards`,
  not a copy tweak. **A fourth banner is probably needed**: `local-build`'s
  wording says "no test suite exists", which stops being true the moment an
  agent clicks. → *a banner does not have to drift to become false; the product
  can move underneath it.*

**Verdict: BUILD, first.** Not because it is the most valuable — candidate 2
is — but because it is the only candidate whose blast radius is Karant's own
garbage, and a new capability should earn its rungs somewhere nobody is hurt
when it is wrong.

---

## 2. Bank statement retrieval for reconciliation — Anan, and P'Kob (#112)

**Today.** Somebody logs into a corporate banking portal, sets a date range,
exports a statement, and reconciles it by hand against invoices or against an
engine's own record. For Anan this is the cash side of a paper-and-Line
quotation business. For #112 it is the second source the missing-logs fault
trace has no access to.

**API path? Verified NO, at all three major Thai banks.** This is the one place
the probe returned a clean, surprising negative:

| Bank | Developer portal | What the API actually covers | Statements / balance |
|---|---|---|---|
| SCB | `developer.scb` — sandbox self-signup | QR, deeplink, slip verification, bill payment | **No** |
| KBank | `apiportal.kasikornbank.com` — self-signup + UAT | merchant acceptance; production needs a bank contract, client cert, IP allow-list | **No** |
| Bangkok Bank | `apiportal.bangkokbank.com` — sandbox self-register | Bill Payment, App-to-App, QR | **No** |

**Corporate cash management** (SCB Business Net, K CASH CONNECT+, BIZ
iBanking) is a browser portal, plus host-to-host / SFTP file exchange available
only under a signed contract sized for an ERP. **BOT open banking "begins in
late 2026"** and is not callable today. So for an SME, *"read my own
transactions programmatically"* has no path that is not a browser.

**Blast radius. The largest on this list, and it is not close.** A banking
credential, live money, and an institution whose terms of service almost
certainly prohibit automated access. A misclick is a transfer. A stored
credential is a breach waiting for a bad day. And the account belongs to
somebody who is not Karant.

**Guardrail, per rung.**
- *Rung 0 (where this sits today, and should stay)* — **do not build it.** Ask
  first whether the bank's own scheduled statement export to email or SFTP
  solves it, because a sanctioned export beats an unsanctioned click every
  time, and both banks and Karant are better off.
- *Rung 1, if ever* — **read-only bank credentials where the bank issues them**
  (most Thai corporate portals support a view-only user), a session the human
  starts and hands over rather than a stored password, action allowlist of
  navigate/export/download only, and a hard refusal on any page whose form
  contains an amount field.
- *Never-rung, no override* — **initiating, approving or scheduling any
  payment.** Encode it the way `rls-test` interlock 3 is encoded: a refusal
  with no argument attached.
- *Precondition* — written client authorisation, and a read of the bank's terms.
  If the terms forbid automated access, the answer is no. **"We were careful"
  is not consent.**

**Verdict: the strongest no-API case, and the one most likely to be correctly
declined.** Its value is real; the recommendation is to **carry it as a
verified finding rather than a build** — it is the case that would justify the
capability *if* a sanctioned path is ever agreed with a bank, and the reason to
keep the capability designed for read-only from day one.

---

## 3. Screen capture of a legacy DESKTOP system — P'Tar

**Today.** P'Tar screenshots an existing client system by hand and feeds the
images to the agent; his named bottleneck is **getting screens in** — the
five-image chat limit. Analysis, then SOW/proposal, then a clickable prototype.

**What computer use replaces.** Split this in two — the halves have different
answers.

- **3a — the system is a web app. KILLED as a computer-use case.** An agent
  walks it and captures every screen plus the DOM. But this is browser
  automation plus bulk image ingest, and a Playwright crawl does it with a
  fraction of the surface. The real fix for P'Tar's *stated* bottleneck is a
  **bulk screenshot ingest path into a Karant project** — an upload feature,
  not an agent with a mouse. **Promoted as a much cheaper feature request.**
- **3b — the system is a Windows desktop application. SURVIVES.** Common in
  Thai enterprise and government back-office; the probe found this shape
  repeatedly (RD Prep is a Windows desktop app; Express accounting is Windows
  desktop with no API at all). There is no DOM, no URL and nothing to script
  against. Only an agent driving a real desktop can walk it, and this is the
  only candidate that needs a **desktop** rather than a browser.

**API path?** For 3b, by construction, no.

**Blast radius.** A client's live system. Capture is passive, but a misclick in
a back-office application **writes to a client's production data**, and P'Tar's
clients are the firm's revenue. The standing rule in memory —
`dev24-git`/`dev25-git-con` are **LIVE PROD: never push, run, or modify** —
extends here without amendment.

**Guardrail, per rung.**
- *Rung 1* — **a copy or a staging instance only**, never the live system. If
  no staging exists, the answer is "no", not "carefully".
- *Rung 2* — read-only account where the system supports one. Capture-only
  action allowlist: move, scroll, screenshot, and clicks on navigation elements
  **the human enumerated in advance**. No typing, no submit, no delete.
- *Standing* — written client consent before the agent touches any system the
  client owns. This is somebody else's business, not a sandbox.

**Verdict: real, third — and ask one question first.** *P'Tar, is the system
you screenshot a web app or a desktop app?* If web, this collapses into a
bulk-upload feature and costs almost nothing.

---

## 4. Thai e-GP: announcement watch and TOR acquisition — P'Jo, P'Tar

**Today.** Somebody opens the e-GP portal, runs a search by keyword and agency,
opens each announcement, downloads the TOR and the attachment set one file at a
time, then uploads into a Karant project. **The product's input is manual.**

**API path? Mostly YES, and this is the finding that demoted the candidate.**
Probed live 2026-09-04:

- ✅ **Public RSS feed, no key** —
  `process3.gprocurement.go.th/EPROCRssFeedWeb/egpannouncerss.xml`, 200,
  `lastBuildDate` 2026-09-04, `countbyday=787`, and `?deptId=&anounceType=`
  parameters work. **This is the sanctioned machine door and it exists.**
- ✅ **Announcement text by `projectId`, unauthenticated** —
  `…/jsp/procsearch.sch?proc_id=ShowHTMLFile&projectId=…` returns the real
  ประกาศ text. Unofficial, but open.
- ✅ **`data.go.th` CKAN, public, no key** — 286 procurement datasets.
- ❌ **The filtered search form is browser-only — because it is CAPTCHA'd**
  (`showPopUpCaptcha2()`, the answer posted as `resultc` alongside ~35 hidden
  inputs).

**And the CAPTCHA is the whole answer.** It is the operator stating that
automated access to that form is not wanted. Routing around it is a **consent**
question, not a guardrail question, and Karant's honesty spine does not survive
a product built on defeating one. So: **the RSS feed replaces the watch loop
outright; the CAPTCHA is a no.** What remains genuinely uncovered is the
*binary attachment set* (BOQ, drawings) where those hang off a page the feed
does not reach — a narrow gap, and one to re-probe before building anything.

**Two encoding traps to carry into ingest if this is built**, both directly in
scope for the Thai rules: the RSS feed's **HTTP header says `ISO-8859-1` while
the XML declaration says `Windows-874`** — a parser trusting the header mangles
every Thai title — and e-GP's own pages are **TIS-620, not UTF-8**. Decode by
declaration, then NFC exactly once, per the ingest rule.

**Never-rung, no override** — **bid submission, price entry, document signing,
fee payment.** Irreversible, financial, legally attributable to the client.

**Verdict: DEMOTED, close to killed.** Build the **RSS-feed watcher** — it is
cheap, sanctioned, and it delivers most of what the browser was wanted for.
Computer use is not the answer here.

---

## 5. Thai government e-filing — WPK Steel, and SME clients generally

**Today.** Somebody hand-files VAT, withholding tax and social security
contributions on government portals.

**API path? Mixed, and the probe corrected two common assumptions.**

| Obligation | Path | Verdict |
|---|---|---|
| TIN / VAT / e-tax **status verification** | `rdws.rd.go.th/serviceRD3/*.asmx` (SOAP) and `etaxws.rd.go.th/etaxapi/…` (JSON) — **fully open, anonymous** | ✅ **Cleanest win on the whole list, and it needs no agent at all** |
| VAT **PP30/PP36**, income tax PND90/91/94/54 | Published REST standard RD FP.[05-2567] at `efiling.rd.go.th/rd-cms/openapi` — **partner-only**, every payload JWS-signed with an NRCA/ETDA enterprise certificate | Partner path exists — *not* browser-only, contrary to assumption |
| **Withholding tax PND 1/3/53** | No published spec. Browser, or RD Prep (a **Windows desktop app**) | ❌ Browser/desktop only — and it is the form an SME files most often |
| **SSO e-filing** | `sso.go.th/eservices` — literal `Choose File` upload | ❌ Browser-only |
| e-Tax Invoice **Host-to-Host** | Requires an **MPLS leased circuit**, fixed IP, ebMS 2.0 | ❌ Unreachable from the public internet at any price |
| e-Tax Invoice **by Email** | `etax.teda.th` — **SMTP**, PDF/A-3, strict subject grammar | ✅ De facto programmable, no browser |

**Blast radius, and why this is the wrong place to start.** **Tax filing is
money and legal liability, in Anan's name, irreversibly.** A wrong figure
submitted by an agent is a filed return. Highest-consequence candidate on the
list, attached to the user with the least capacity to absorb an error.

**And it misdiagnoses the bottleneck.** Anan's constraint is not a slow
browser — **it is that the information is on paper and in Line threads.**
Computer use does not read paper. Karant's OCR does, and Line has a Messaging
API. The capability that would help him is **the one Karant already has**,
pointed at a corpus nobody has uploaded.

**Verdict: KILLED for computer use.** Reframed: the WPK opportunity is
*quotation-from-paper* — OCR plus the corpus, on the free tier — and the
verification services above are a free, anonymous, no-agent integration worth
wiring regardless.

---

## 6. DBD company registry — outreach and client due diligence

**Today.** Looking a Thai company up by hand, as the WPK research on 2026-09-04
did (and which could not settle หจก. vs บจก. because no registry record was
reachable).

**API path? Officially yes — and it is down.**
`openapi.dbd.go.th/api/v1/juristic_person/{id}` is catalogued as public with
**no access restriction**, and returned **nginx 502 on every path** today —
origin down, not a WAF block. Richer data (shareholders, financials) via GDX is
partner-only. **DBD DataWarehouse is browser-only behind Imperva**, and DBD
e-Filing (XBRL) is a browser upload.

**Verdict: KILLED.** The sanctioned API exists and is designed to be public.
**Build behind an interface and re-probe** rather than reaching for a browser
because a government server had a bad day. Scraping a system that publishes an
API you could not reach today is the wrong lesson to encode permanently.

---

## 7. P'Kob back office (#112) and P'Top DR content (6) — the Yuanta pair

**#112, the HFT engine.** Logs missing, money in/out reconciliation incorrect,
maintainer gone, Pico driving without Java. Reconciliation evidence often lives
in a back-office console with a report screen and no export.

**API path? Effectively yes.** A broker running an HFT engine already has
settlement feeds and its own database, and no agent should be reaching around
them with a browser. **Ask for the data, not for a click.** And Karant will not
be granted a trading network — correctly. The actual blockers in #112 are repo
access and Java comprehension; neither is a browser problem.

**P'Top, DR investor content.** SET's `www.set.or.th/api/*` is undocumented and
**WAF-blocked to non-browsers** (Imperva 403); **SETSMART is subscription-only**
(~฿20,000 setup + ฿3,500–5,000/mo via member login); **SEC Thailand's
`api.sec.or.th` is live and free-ish behind a subscription key**, and covers 56-1
One Report. So the disclosure data has a real, cheap, sanctioned API — and
Yuanta is a broker that already pays for market data besides. Scraping
re-derives it worse and launders a licensing question into a technical one.

**Verdict: BOTH KILLED.** Keep one question each. P'Kob: *is any reconciliation
artifact you need available only as a screen?* P'Top: *does SEC's API cover the
DR fields, or is something Thai-screen-only?*

---

## 8. Anak's candidate — phantom identities maturing on the real internet

**The proposal (#119).** The real internet is the environment that matures a
declared phantom into a real digital identity, so agents become manageable the
way an employee is onboarded: a computer, a station, an identity that reaches
the internet — one vocabulary, no separate management model for software.

**What is right about it.** The employee framing survives
`preferences/agent-sender-identity.md` cleanly, and that is not small: a real
employee acts under their **own declared identity**, so the target is *an agent
with an honest identity of its own*, never *an agent passing as a person*. The
framing is sound and worth keeping.

**Why it is not yet a use case.** Separate the goal from the mechanism. The
value in "onboard an agent like an employee" is **charter · registration ·
standing · license · liability · dissolution**. Every one of those is an
*identity and authority* property, and **none of them needs a browser.** The
lower rungs that would prove them are named and open: #111/#45 (per-identity
credentials) and the MCP connection model — self-issued, expiring, revocable,
and, the part that matters, **fails closed**: a client that cannot reach Karant
stops rather than running unsupervised.

Those rungs are not proven. Handing an unproven identity an **unbounded action
surface** is exactly the anti-pattern in `docs/record/maturity-ladders.md`:
*sitting at rung N with no proof of rung N-1 — fragile by construction, and the
first problem there is the demotion evidence.*

A second-order cost the issue should carry: **an agent with a real internet
footprint is an agent whose mistakes are public and are not retractable.**
Karant's honesty spine is enforceable today because everything it emits is a
draft inside its own walls. A footprint is not a draft.

**Verdict: not a use case — a rung above two that are still open.** The
concrete next step is not a browser: **finish per-identity credentials, prove
revocation actually reaches a running seat, and only then ask what a proven
identity should be allowed to touch.** Candidate 1 spends the computer-use
budget in the meantime with none of the identity risk.

---

## The kills, collected

| Killed | Why |
|---|---|
| **e-GP announcement watch (4)** | A **public unauthenticated RSS feed exists** and answered 200 today; announcement text is fetchable by `projectId`; `data.go.th` carries 286 procurement datasets. Build the feed watcher. |
| **e-GP filtered search (4)** | Browser-only **because CAPTCHA'd**. That is the operator's stated refusal of automated access — a consent question, not a guardrail question. |
| **P'Tar's web-app screen capture (3a)** | Playwright crawl + a bulk screenshot ingest path, at a fraction of the surface. His bottleneck is a five-image *limit* — an upload feature, not an agent. |
| **WPK tax e-filing (5)** | Highest consequence on the list (money, legal, irreversible, in Anan's name) attached to the user least able to absorb an error — **and it misdiagnoses his bottleneck, which is paper.** Verification services are free and anonymous; VAT filing has a partner REST standard. |
| **DBD registry (6)** | The public OpenAPI is *designed* to be open and merely 502'd today. Re-probe; do not encode a scraper because a server had a bad day. |
| **P'Kob / Yuanta back office (7)** | The firm has feeds and database access. Ask for the data. Karant will not be on a trading network — correctly. |
| **P'Top / DR content (7)** | `api.sec.or.th` is live and covers disclosure; SETSMART is a paid sanctioned API; the broker already pays for market data. |
| **Modern Thai accounting entry** | **FlowAccount** ships public docs, a free sandbox and an MCP server; **PEAK** publishes docs (credentials hand-issued); **Xero** is fully self-serve. Only **Express** (Windows desktop, no API) resists — and that is candidate 3b's shape. |
| **Anything Karant already reaches by API** | GitHub (`gh`), Slack, Line Messaging, Figma/Canva (MCP already loaded), Supabase (PostgREST — CLAUDE.md **bans** a direct client anyway). Reaching for a browser here means the API path was never wired. |
| **Any portal SUBMISSION or PAYMENT** | Never-rung, no override, on every candidate. |
| **Phantom identities on the real internet (8)** | Not an API kill — an **unearned-climb** kill. Two rungs below it are unproven. |

## Open questions that would settle the survivors

1. **P'Tar: web app or desktop app?** Candidate 3 either collapses to a cheap
   upload feature or becomes the only desktop case.
2. **Does any e-GP attachment set (BOQ, drawings) sit behind the CAPTCHA'd
   search and nowhere else?** If not, candidate 4 is fully dead.
3. **P'Kob: is any reconciliation artifact available only as a screen?**
4. **Does any bank offer a sanctioned scheduled statement export** (email/SFTP)
   for an SME-sized account? A yes kills candidate 2 outright, which would be
   the best outcome available.
5. **Is DBD's OpenAPI back up?** Re-probe before writing anything.

## Honest verdict on cost

Computer use is a large new surface. **Two of eight candidates justify it, and
one of those is justified mostly as the safe place to learn it.** Every
candidate we expected to be an easy win turned out to have a sanctioned machine
door once somebody actually probed it — which is itself the most useful result
here, and the reason the probe came before the build.

**Recommendation: a scoped experiment on candidate 1, not a capability.**
Sandboxed, dev-only, Karant's own output, findings recorded as defects and
never as verdicts, and a fourth banner drafted before the first click. Revisit
candidates 2 and 3b only when candidate 1 has run enough times to have a
failure rate somebody can quote.

---

# Part 2 — sources to subscribe to

*Verified live 2026-09-04. Every feed URL below was probed; where a feed does
not exist that is stated rather than guessed. Formatted to paste into #119.*

## Tier 1 — the six that would be enough on their own

| Source | Link | Subscribe | Cadence | Why it earns a slot |
|---|---|---|---|---|
| **arXiv — "computer-use agent" OR "GUI agent"** | arxiv.org | `http://export.arxiv.org/api/query?search_query=abs:%22computer-use+agent%22+OR+abs:%22GUI+agent%22&sortBy=submittedDate&sortOrder=descending&max_results=50` ✅ valid Atom, 573 hits | daily | The primary source; the only feed that cannot be scooped. |
| **Steel leaderboard hub** | leaderboard.steel.dev | ❌ no RSS — poll weekly | daily | One pane over 14 boards (OSWorld, OSWorld-2, WebVoyager, GAIA, Online-Mind2Web, WebArena, τ-bench). Replaces subscribing to six dead upstreams. |
| **Anthropic API release notes** | platform.claude.com/docs/en/release-notes/api | ❌ **no feed — poll required** | ~weekly, latest 2026-09-01 | The only first-party place computer-use and `browser_toolset_20260801` version bumps land dated. |
| **Browser Use** | github.com/browser-use/browser-use | `/releases.atom` ✅ | weekly releases, daily commits | 112.3k★, pushed 2026-09-04. The category's centre of gravity; also tops Online-Mind2Web at 97.0%. |
| **Simon Willison's Weblog** | simonwillison.net | `https://simonwillison.net/atom/everything/` ✅ | daily | The best adversarial reader on agent-browser **security** — prompt injection in Comet/Atlas. Use the **main** feed, not the tag feed (killed below). |
| **E2B changelog** | docs.e2b.dev/changelog | `https://e2b.dev/docs/changelog/rss.xml` ✅ | weekly, lastBuild 2026-09-04 | Highest signal-per-poll in the set; the sandbox substrate, and directly relevant to RUNNER.md's deferred managed sandbox. |

## Vendor and platform

| Source | Link | Subscribe | Cadence | Why |
|---|---|---|---|---|
| Anthropic — computer use tool docs | platform.claude.com/…/computer-use-tool | ❌ none (all `/rss.xml` variants 404) | tracks release notes | The toolset itself: `computer_toolset_20260801`, GA 2026-08-19, batch actions + zoom by default. |
| OpenAI — API changelog | developers.openai.com/api/docs/changelog | ❌ no feed at path; site `rss.xml` is a weak docs-index substitute | near-daily, latest 2026-09-03 | GPT-6 Astra (2026-09-03) is now the computer-use model; Responses API required for tool calling. |
| OpenAI — News | openai.com/news | `https://openai.com/news/rss.xml` ✅ | daily | Real RSS; catches CUA/agent announcements. |
| Google — Gemini API release notes | ai.google.dev/gemini-api/docs/changelog | ❌ none | near-daily | The surviving Google computer-use surface after Mariner's shutdown. Computer Use entries 2026-01-29 and **2026-06-24** (public preview in Gemini 3.5 Flash — browser + mobile + desktop). |
| Google — DeepMind blog | blog.google/technology/google-deepmind | `…/rss/` ✅ | weekly+ | Model-level computer-use announcements. |
| Browserbase — changelog | browserbase.com/changelog | ⚠️ **no feed — and `/rss.xml`, `/feed`, `/feed.xml` return HTTP 200 with HTML**, which will silently poison a naive reader. Poll it. | weekly, latest 2026-09-01 | Most active managed-browser vendor; Aug 2026 shipped Search, named Contexts, CDP logs→S3. |
| Browserbase — Stagehand | github.com/browserbase/stagehand | `/releases.atom` ✅ | multiple/day | 24.1k★. Highest-signal feed in the set and the noisiest — filter to non-prerelease tags. |
| Microsoft — Playwright MCP | github.com/microsoft/playwright-mcp | `/releases.atom` ✅ | ~monthly, v0.0.80 on 2026-09-01 | 36.8k★. The de-facto MCP wire protocol for browser control; Microsoft first-party. |
| Cua (trycua) | github.com/trycua/cua | `/releases.atom` ✅ | nightly | 22.2k★. Sandboxed OS-level computer-use containers — the "where does it run" half. Noisy. |
| AWS — Nova Act | github.com/aws/nova-act | `/releases.atom` ✅ | **4 months quiet** (v3.4.187.0, 2026-04-30) — **on probation** | Amazon's first-party UI-automation agent, wired to Bedrock AgentCore Browser. |

## Open source worth a slot

Justified by `pushed_at`, **not stars** — bytebot has 11k★ and is archived.

| Repo | ★ | Last activity | Subscribe | Why |
|---|---|---|---|---|
| vercel-labs/agent-browser | 41.9k | 2026-09-03 | `/releases.atom` | Biggest new entrant of 2026; browser automation aimed at coding agents. Grew past Playwright MCP. |
| bytedance/UI-TARS-desktop | 38.8k | 2026-08-05 | **`/commits/main.atom`** — releases stale since 2025-11 | The shipping GUI-agent desktop app. |
| microsoft/OmniParser | 25.4k | 2026-07-20 | **`/commits/main.atom`** — releases dead ~12mo | The screen-parsing layer most GUI agents depend on. |
| Skyvern-AI/skyvern | 22.9k | v1.0.52, 2026-08-31 | `/releases.atom` | **Closest to Karant's HITL framing** — workflow-shaped browser agent: forms, auth, retries. |
| microsoft/magentic-ui | 10.1k | 2026-09-03 | `/commits/main.atom` | **Human-in-the-loop web agent — co-planning and approval UX directly analogous to Karant's gates.** The most on-theme repo here. |
| browser-act/skills | 5.6k | 2026-08-24 | `/releases.atom` | Explicit **human-handoff-when-stuck** primitive — rare, and exactly the station-stop shape. |
| AMAP-ML/LongHorizon-Harness | 1.5k | 2026-08-20 | `/releases.atom` | Durable verified state + recoverable progress across long runs — the rework-ceiling problem, solved elsewhere. |
| OpenAdaptAI/OpenAdapt | 1.7k | v1.16.0, 2026-08-26 | `/releases.atom` | The only serious OSS **demonstration-recording** approach — a different axis from prompting. |
| steel-dev/steel-browser | 7.6k | v0.5.4-beta, 2026-08-25 | `/releases.atom` | OSS browser API; also runs the leaderboard hub above. Low cadence — probation. |

*Also live and credible if breadth is wanted: kortix-ai/suna (20.2k), citrolabs/ego-lite (15.0k — shares your **logged-in** browser state with a coding agent, i.e. the credential-handoff pattern candidate 2 would need), nanobrowser (13.7k), simular-ai/Agent-S (12.2k, OSWorld SOTA lineage), camofox-browser (9.1k, the anti-bot failure mode every browser agent hits), Tencent/BrowserSkill (1.8k), nottelabs/notte (2.0k), browser-use/bux (422).*

## Benchmarks

| Board | Link | Subscribe | State |
|---|---|---|---|
| **OSWorld 2.0** | github.com/xlang-ai/OSWorld-V2 · snorkel.ai/leaderboard/os-world-2-0 | `/commits/main.atom` | **The successor that matters.** 108 long-horizon tasks, ~318 tool calls, median 1.6h of human time. SOTA **77.9%** (Claude Fable 5.1, Steel) / 70.6% (Opus 5, Epoch). |
| OSWorld (v1 / Verified) | osworld-v1.xlang.ai | `/commits/main.atom` | Effectively **saturated** — 86.1% — but still the common currency in vendor announcements. |
| Epoch AI Benchmarking Hub | epoch.ai/benchmarks | `epochai.substack.com/feed` | Independent, methodology-stated **re-scoring**. The sanity check on vendor-reported numbers — the one that matters most given "reviewed is not runs". |
| Online-Mind2Web | github.com/OSU-NLP-Group/Online-Mind2Web | `/commits/main.atom` | Live-web tasks; the paper's whole point ("An Illusion of Progress?") is that **offline boards inflate**. SOTA 97.0%. |
| AndroidWorld | github.com/google-research/android_world | `/commits/main.atom` | Mobile axis, near saturation. Watch. |
| WindowsAgentArena | github.com/microsoft/WindowsAgentArena | `/commits/main.atom` | **Probation** — dormant since 2026-04-13. The only Windows-native execution benchmark, and candidate 3b's yardstick, so no substitute exists. One more quiet quarter and it's a kill. |

## Curation and people

| Source | Link | Subscribe | Why |
|---|---|---|---|
| OSU-NLP GUI-Agents-Paper-List | osu-nlp-group.github.io/GUI-Agents-Paper-List | `/commits/main.atom` ✅ | Human-curated triage of the arXiv firehose — 557+ papers, 197 added in 2026. The filtered companion to the arXiv feed. |
| Latent Space | latent.space | `https://www.latent.space/feed` (standard Substack, inferred not probed) | Operator-level interviews on agent harnesses — "The Evolution of the Agent Harness" (2026-08-22). One sub also covers AI Engineer. |
| Turing Post | turingpost.com | `https://turingpost.substack.com/feed` — ⚠️ **403 to the fetcher (Substack bot-block, not a 404)**; verify in a reader | The rare general newsletter with a real CUA beat — a dedicated comparison of 10 OSS + 7 proprietary computer-use tools. |

**Three people worth following** — deliberately two who *measure* and one who
*ships*:

- **Tianbao Xie** (HKU / XLANG Lab) — lead author of **OSWorld**, OSWorld-Verified
  and **OSWorld 2.0**; XLANG also ships OpenCUA. He defines the yardstick the
  labs report against. → X `@TianbaoX` · `xlang.ai/blog` · `github.com/xlang-ai/OSWorld`
- **Yu Su** (Ohio State, OSU-NLP) — **Mind2Web → SeeAct → Online-Mind2Web →
  Mind2Web-2**, and the "An Illusion of Progress?" line that keeps puncturing
  web-agent claims. → X `@ysu_nlp` · `github.com/OSU-NLP-Group`
- **Gregor Žunič** (co-founder/CTO, Browser Use) — ships the most-adopted OSS
  browser agent and posts the operational failure modes papers omit: cost,
  flakiness, long-horizon RL environments. → X `@gregpr07`

## Killed — and why

**Products that no longer exist.** Google **Project Mariner** (shut down
2026-05-04, folded into Gemini Agent + Chrome auto-browse — subscribe to the
Gemini API changelog instead) · OpenAI **Operator** (shut down 2025-08-31) ·
OpenAI **ChatGPT agent**, its successor (removed early Aug 2026 — the consumer
surface has churned **twice**, so only the **API** side is a stable
subscription target) · **Scrapybara** (VM service sunset 2025-10-15; team
pivoted to an AI software engineer).

**Repos dead or archived.** `browserbase/open-operator` (archived, superseded by
Stagehand) · `princeton-pli/hal-harness` / HAL leaderboard (archived; Steel and
Epoch cover the same boards) · `lmnr-ai/index` (archived) · `bytebot-ai/bytebot`
(archived 2025-09-12 **despite 11k stars** — star count is a trailing
indicator) · `OthersideAI/self-operating-computer` (silent ~12mo) ·
`bytedance/UI-TARS` model repo (frozen 2026-01-27; activity moved to
UI-TARS-desktop) · `google/computer-use-preview` (one release, 2025-05-30 — the
feed resolves 200 and will never fire) · `browserbase/mcp-server-browserbase`
(2026-03-31; Stagehand absorbed it).

**Benchmarks superseded.** WebArena (repo dead 2025-11-26 — still *scored* by
Steel at 74.3%, so subscribe to Steel not the repo) · VisualWebArena (~22 months
dead) · WebVoyager (repo dead 2024-03; benchmark **saturated** at 99.19%) ·
original Mind2Web (replaced by Online-Mind2Web) · THUDM/AgentBench (2026-02-08).

**Newsletters killed on topic, not activity.** Simon Willison's
`/tags/browser-agents.atom` — **dormant as a feed**, 8 posts ever, newest
2026-02-19; the topic moved into his untagged daily stream, so take
`/atom/everything/` · **Interconnects** (active, but post-training/RL/open-weights
— zero computer-use posts) · **Import AI** (active weekly, but policy and macro
research; computer use is incidental) · **The Batch** (runs the occasional
on-topic item but signal-per-issue too low) · **Ben's Bites · TLDR AI · The
Neuron** (generic daily AI news) · **Ahead of AI** (LLM architecture, never
computer use) · **Chip Huyen** (dormant and off-beat) · **Hugging Face blog**
(volume, not signal) · both awesome-lists — `wjhou/awesome-computer-use-agents`
(2026-03-28, 7★) and `ranpox/awesome-computer-use` (2026-04-15, stale).

**Unsubscribable rather than dead.** **Anchor Browser** and **Hyperbrowser** —
`docs.anchorbrowser.io/changelog` and `docs.hyperbrowser.ai/changelog` both
**404**, and no feed at any probed path. No first-party dated surface exists to
follow.

## Two operating notes for whoever wires this up

1. **The two biggest vendors publish the fastest and feed the worst.** Anthropic
   shipped computer use GA, browser use, Files API and Agent Skills out of beta
   across 2026-08-19/20 — all discoverable **only by fetching an HTML page**.
   Anthropic (docs and release notes), the OpenAI API changelog, the Gemini API
   changelog and the Browserbase changelog need a **diff-poller, not a
   subscription** — and Browserbase's fake-200 HTML at `/rss.xml` will poison a
   naive reader silently.
2. **`releases.atom` is wrong for four repos** — UI-TARS-desktop, Agent-S,
   OmniParser, and OSWorld/OSWorld-V2 all have releases months behind their
   commits. Use `/commits/<branch>.atom` for those, or the feed will read as
   dormant while the project ships daily.
