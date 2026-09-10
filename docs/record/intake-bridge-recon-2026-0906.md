# Intake-bridge recon — Google Drive vs Notion for out-of-band document hand-off (#135)

**Record**, dated 2026-09-06. Reconnaissance pull for Anak: three UI-only end
users need an EASY way to hand documents to Karant, and the bridge is being
chosen between **Google Drive** and **Notion**. Nothing was run against a live
database; the Drive claims below were **verified live through the connected
Drive MCP** in this session, the Notion claims are from its public docs and
third-party surveys (UNVERIFIED-WITHOUT-CONNECTING).

> ⚠ AI draft · not run · not tested · not reviewed
> Karant reads documents and proposes approaches. It cannot execute code.

## Verdict: Google Drive, decisively — and for P'Top, skip the bridge entirely

Not a close call on these axes for these users. Notion is the better tool for
*collaborative authoring*; this problem is *file hand-off from non-technical
Thai users*, which is Drive's native gesture.

## Per-user recommendation

| User | Materials | Tool | Rung today | Rung next |
|---|---|---|---|---|
| Dad / พี่อนันต์ (CEO, ~60) | stock financials — PDFs, statements | **Drive** shared drop folder | **2** — drag into folder on phone/desktop | 3 (native `/upload`) only if he ever wants to see answers himself |
| P'Tar (board director) | Export-Excel `.xlsx`, Thai PDFs | **Drive** shared drop folder | **2** | **3** — she is already a seat-user (#135); native `/upload` per org is her real home |
| P'Top | daily DR reports from an AWS pipeline | **neither** — the emitter is a MACHINE | **4** — AWS job POSTs to a bearer route under `/api/v1` | (Drive folder acceptable ONLY as a ≤2-week stopgap while creds are issued) |

**P'Top leapfrogs.** A pipeline that already emits files on a schedule should
never route through a human-gesture bridge: rung 2 adds a polling delay, a
tenancy mapping, and a Google dependency to a flow that has none of those needs.
The one-door API surface (31 bearer routes, ADR-0006) is built for exactly this
caller; what's missing is only an intake route + a scoped bearer credential.

## Why Drive wins, axis by axis

1. **End-user ease.** Every one of these users already has a Google account
   (Gmail/Android is ambient in Thailand); "drop a file" = open the shared
   folder in the Drive app and tap upload, or drag on desktop — a gesture a
   60-year-old CEO already knows from LINE-era file sharing. Notion requires an
   account they don't have, a workspace invite, and the concept of a
   page/database before the first file lands. Onboarding: one share link vs a
   product tutorial.
2. **Multi-user semantics.** Drive: per-FOLDER sharing with per-person
   editor/viewer grants — one folder per user, invisible to the others, no
   shared surface to leak across. Notion's sharing is page-tree inheritance;
   easy to accidentally widen, and everyone-in-one-database is its natural
   shape — the wrong default when the bridge sits OUTSIDE Karant's RLS.
   Per-user separation is *harder to get wrong* in Drive because separation is
   the unit of sharing.
3. **Harness pull path.** The Drive MCP is connected TODAY and was probed this
   session: `search_files` supports `parentId = '<folderId>'` (folder
   enumeration), `createdTime/modifiedTime >` (delta since last poll), and
   `sharedWithMe = true` — a 10-minute "check the drop folders" cron is one
   query per folder, no webhooks needed. Notion needs its official MCP
   (mcp.notion.com, 18 tools, free but a new OAuth connect) wired up first —
   and its surface is page/markdown-oriented: a PDF/xlsx *attached* to a Notion
   page is behind an expiring file URL, the worst path for exactly our file
   types.
4. **Graceful death.** A Drive folder dies perfectly: when a user climbs to
   rung 3 or 4, the cron stops reading their folder and nothing else changes —
   no schema, no workspace, no data migration. A Notion intake would accrete
   structure (databases, statuses, templates) that becomes load-bearing and has
   to be migrated out. Drive is a mailbox; Notion wants to be a system.
5. **File-type fit.** P'Tar's `.xlsx` and text-layer PDFs are FREE ingest;
   dad's SET-style financial PDFs are mostly text-layer (free), scans hit the
   gated OCR ($~0.01/page). The known trap: **raw images fail extraction** —
   the folder instructions must say "PDF, not a photo", and the puller must
   report an unsupported drop back rather than silently skipping it. Native
   Google Docs/Sheets export cleanly via the MCP's download path.

## Tenancy mapping, in five lines

1. One drop folder per (user, org), created by Anak, shared to exactly that user's Gmail as editor.
2. The map is `folderId → org_id` — by immutable folder **ID**, never by folder name — held in one checked-in config the puller refuses to run without.
3. The puller reads a folder ONLY via its mapped ID and uploads through the app's per-org `/upload` door (R2 + drain) as an org-scoped identity — never near `write_document_chunks`.
4. A file in an unmapped folder, or a folder shared by an unexpected owner, is REPORTED and not ingested — the bridge fails closed.
5. Nothing in Drive ever grants anything in Karant: the map is allow-list only, and deleting the folder revokes the bridge with no Karant-side cleanup.

## The intake maturity ladder

- **Rung 1** — hand a file to Anak in chat/LINE; he uploads. Where everyone is today.
- **Rung 2** — out-of-band bridge: per-user Drive drop folder, pulled by the harness cron through the connected Drive MCP, ingested via the org's upload door. *This recon's subject.*
- **Rung 3** — Karant's native `/upload`, signed in, per org, under RLS. The bridge's graceful death.
- **Rung 4** — machine feeds: a system (P'Top's AWS pipeline) POSTs to a bearer route with a scoped credential. No human gesture at all.

A user climbs when they start wanting to *see answers*, not just deposit files.

## Cheapest first move

Create one folder — `Karant drop — [user]` — share it to dad's Gmail, add its
folderId→org line, and pull it manually in a harness session this week (the
cron can come after the manual pull proves the loop). Zero new connects, zero
new code paths beyond the puller script.

Sources: [makenotion/notion-mcp-server](https://github.com/makenotion/notion-mcp-server) · [Notion MCP deep dive (StackOne)](https://www.stackone.com/blog/notion-mcp-deep-dive/) · [Notion MCP 2026 guide (KanseiLink)](https://kansei-link.com/en/insights/notion-mcp-deep-dive-2026) · Drive MCP: probed live in-session.
