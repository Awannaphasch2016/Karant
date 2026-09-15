# Recon: bot-blocked public data — the scraping toolbox — 2026-09-15

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.

Trigger: set.or.th's DR quote API answers 403 to curl while the SPA page
answers 200 (634KB) — P'Top's DR capability wants the data. Sponsor: recon +
TRIPWIRE, not a build tonight.

## Prior work · held keys · free assets (measured)

- prior: recon-computer-use-2026-0904.md (adjacent, browser-driving); no
  scraping-specific record
- keys: BRIGHT*/FIRECRAWL* ABSENT across all 35 Doppler projects
- free asset: Playwright 1.63 resolves on this box, browsers NOT installed —
  the free path exists and is one `npx playwright install chromium` from a
  verdict. The 200-OK page strongly suggests headless render + XHR capture
  clears the 403 (the API block keys on non-browser fingerprints).

## The ladder for this capability (cheapest first)

| rung | instrument | cost | when it loses |
|---|---|---|---|
| 0 | headless Playwright on our own boxes | free | if SET fingerprints headless / IP-blocks datacenter ranges |
| 1 | Playwright + stealth ctx / camoufox | free | same, harder |
| 2 | **Firecrawl / Jina Reader** (LLM-era fetch-as-markdown APIs) | free tier, keyed | JS-heavy quote SPAs may exceed them |
| 3 | **Bright Data / Zyte / ScraperAPI** (unlocker + residential) | usage $ | overkill until rung 0-2 measured to fail |
| — | official SET market-data license | $$$, procurement | the honest ceiling for production DR product use |

Sponsor's own lens applies: capability first (render bot-blocked public
pages as data), landlord second, price third — and rung 3 is unpriceable
until rung 0 has been ALLOWED TO FAIL. Also the compliance note for a
client-facing DR product: scraped SET data has terms; the rung-3 ladder is
for prototyping, the licensed feed is the production answer P'Top's employer
would expect. Say that to Yuanta early, not late.

## Tripwire (armed, not owed)

ARM CONDITIONS — any one:
1. seat:top files a second real DR-data request (first: tonight's example
   buttons), or
2. the free rung-0 probe (playwright chromium render of
   /dr/quote/DELL19/price with XHR capture) FAILS twice, or
3. the DR factsheet workflow goes recurring (weekly per P'Top's cadence).

ON FIRE: run rung 0 probe first (script drafted:
/tmp dr-probe.mjs pattern — render, capture /api/*dr* XHRs, read price);
verdict row to capability-trials; only a measured rung-0/1 failure prices
rung 2/3, and any client-facing recurring use triggers the licensed-feed
conversation with Yuanta.

---
**ARRIVAL ADDENDUM 2026-09-16:** the Vercel Marketplace (catalog screened: vercel-marketplace-screen-2026-0916.md) re-prices this ladder — Firecrawl/CodeRabbit/Browserbase are now one-click via the token we hold. Rows above stand as history; current pricing lives in the screen.
