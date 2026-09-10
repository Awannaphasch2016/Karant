# Room-UI recon — embeddable stacks for room-per-scope (#134)

**Record**, dated 2026-09-05. Reconnaissance pull, web + repo read-only:
licences and docs were fetched and read; **nothing was RUN** — no library was
installed or rendered, so every behavioural claim is from the projects' own
documents and is **UNVERIFIED-WITHOUT-RUNNING** where it depends on execution.
Delta over the four 2026-09-02 records; sequenced by #134.

## What the prior scouts already settled (the delta baseline)

The Sep-02 records covered STANDALONE venues, not embeddable libraries.
`venue-ui-scout` killed the Slack-like self-hosted family for a venue over the
Buzz relay: Element/Matrix AGPL twice over, Mattermost's moldable edition is
AGPL, Zulip and Rocket.Chat too heavy, Campfire (MIT) clean but a second
substrate — verdict: every viable member demands being the substrate.
`slack-agent-rooms` ruled Slack itself UI-only (untyped events, vendor-throttled
reads) and confirmed the doctrine: a venue UI must be a projection of the log,
never the log. `hosted-venue-scout` priced hosted Buzz (~$15–30/mo Railway).
`event-model-diff` measured the Buzz migration at ~2×XL, with **the typed ask
as the one dealbreaker**: Karant's human-in-the-loop decision (7-value `reason`
CHECK, `options jsonb`, answered/expired states) has no home in any surveyed
substrate. This recon inherits all of that and asks the question they did not:
**which LIBRARY could render rooms inside Karant's own Next.js app, over
Karant's own tables?**

## The bar every candidate is held to

1. **Stack fit** — Next.js + Supabase RLS; `src/` reaches Postgres only through
   PostgREST as the signed-in user (no service-role key, no direct `pg`); every
   operation through a `Ctx` module (one door, ADR-0006).
2. **The decision-surface primitive** — a message a human ANSWERS in place
   (Karant's `asks`: typed reason, options, one recorded answer), not merely
   renders.
3. **Cost** — build-on vs fork vs write-on-own-tables.
4. **Licence** — privately-licensed product; no AGPL into `src/`.

## What Karant already holds (checked before surveying)

`src/lib/workflow/thread.ts` (pure, canaried by `thread-checks` 30) rebuilds a
run's persisted rows into typed turns: `user` (brief · correction · send_back ·
**answer**), `station`, `decision`, **`problem`** (an ask with options and a
recommended option — the decision gate AS a message), `result` (artifact),
`status`. `src/lib/workflow/attention.ts` derives "waiting on you" across both
machines — the unread/attention badge, never stored. `asks` is the answerable
message, already org-isolated by RLS, already answered through the one door.
**This IS a room backend for one run's thread.** What it is not, yet:

- **No room = scope grouping.** A thread is one run; #134's room is a SCOPE,
  which spans runs (and agents' reports, per #132's subscription set).
  `loadProjectWorkflows` groups by project — the closest existing scope unit.
- **No free-form human message.** Every `user` turn is tied to the machine
  (brief/correction/send_back/answer). A room needs a human saying something
  that is not an answer to anything — that is a schema addition (a new
  `run_events` type or a room-messages table), and it is the ONLY missing
  primitive found by this recon.
- **No live push wired to the thread page** — Supabase Realtime on `run_events`
  is RLS-filtered and available; a wiring task, not a gap.

## Survey — embeddable chat-UI libraries (licences via `gh api`, 2026-09-05)

| Candidate | Licence | Shape | Decision-surface primitive | Verdict against the bar |
|---|---|---|---|---|
| **assistant-ui** (12,013★, pushed today) | **MIT** | Composable React primitives, shadcn-style; `ExternalStoreRuntime` renders YOUR message list — it does not own the store | Approval gates exist but live in the RUNTIME (AI SDK v7 `toolApproval`, LangGraph `interrupt()`); reported broken resume flows in issues #1899/#1975 | **Best pattern source.** External-store mode fits "projection of the log". But its message model is assistant/user/tool — Karant's six turn kinds (station, decision, problem, result…) would be squeezed into custom components anyway, at which point the primitives bought little |
| **CopilotKit** (37,208★) | **MIT** | Full frontend stack for agents; `useHumanInTheLoop` / `renderAndWaitForResponse` renders a confirmation UI and resumes on `respond()` | **Yes, natively** — the closest library-level match to ask-as-message | Assumes its own runtime endpoint between UI and agent — a second door beside ADR-0006; HITL state lives in the LangGraph/agent session, not in a Postgres row RLS can see. Steal the render-and-wait pattern; do not import the runtime |
| **AG-UI protocol** (15,731★, CopilotKit's protocol) | **MIT** | Event protocol agent↔UI: streaming, tool calls, **INTERRUPT events** (`reason: "tool_call"`, approve/reject/modify/resume), CUSTOM/RAW passthrough | **Yes — the only PROTOCOL surveyed with a native decision-gate event** | But it is transport vocabulary, not persistence: an INTERRUPT is a stream frame; Karant's ask is a ROW that survives the tab closing (`thread.ts`'s founding rule). Adopt as a mapping target if external agents ever drive a Karant room; not a backend |
| **Vercel AI SDK UI** (`useChat`) | Apache-2.0 | Hooks + typed streamed parts; already the idiom of this stack | Tool-approval parts in v7; render-side only | Thin and licence-clean, but single-conversation, no rooms, no multi-actor. Nothing to build ON beyond what a hand-rolled component costs |
| **Chainlit** (Apache-2.0) | Apache-2.0 | Python server owning websocket + persistence; React ports unofficial | `AskUserMessage`/actions exist | Wrong substrate (Python app beside Next.js), own store. Out |
| **LibreChat** (MIT, 42,835★) | MIT | Full app: MongoDB, own auth, own agents | approvals via its own UI | Substrate-demander — the Campfire verdict again, heavier. Out |
| **Open WebUI** (150,996★) | **NOASSERTION** — BSD-3 + branding clause since v0.6.6 (04-2025), CLA | Full app, own backend | n/a | Licence complicated for a private product + substrate-demander. Out |
| **agno agent-ui** (MIT) | MIT | Next.js chat template for agno's playground API | none | Single-agent playground; a template, not a library. Out |
| **stream-chat-react** / SendBird UIKit | **NOASSERTION** (Stream proprietary licence) / proprietary | Polished room UIs over VENDOR CLOUD stores | none native | Rooms would live in a third-party cloud — the exact tenancy failure the Slack record already priced. Out |
| **Matrix**: matrix-js-sdk Apache-2.0 · matrix-react-sdk **AGPL-3.0, archived 2024** · hydrogen-web **AGPL-3.0** · Synapse AGPL | mixed | homeserver-per-org would be provably isolated… | MSC-level widgets only | …but the server is AGPL, the React SDK is AGPL and dead, and it is a whole second identity/event system per org. The Sep-02 kill stands; homeserver-per-org does not rescue it |
| Zulip topic model · Rocket.Chat · Mattermost plugins | Apache / MIT-core / AGPL-src | standalone platforms | webhooks/bots, prose | Already ruled 09-02: substrate-demanders; unchanged. Their PATTERN worth keeping: Zulip's topic-within-stream is the closest social model to "scope within org" |

## Ranked verdict

1. **BUILD ON KARANT'S OWN TABLES — the room backend already exists.**
   `runs` + `run_events` + `asks` + `workflow_artifacts`, folded by `thread.ts`,
   badged by `attention.ts`, is a typed, RLS-isolated, tab-survivable room
   backend that no surveyed stack matches on the one primitive that matters:
   the ask is already a message a human answers, with the answer recorded as a
   row through the one door. Importing any stack's store re-opens the tenancy
   and one-door questions for a WORSE decision primitive (stream-frame
   approvals vs persisted typed asks). The room layer is: (a) a scope→runs
   grouping (project is the near-term scope unit), (b) ONE schema addition —
   the free-form human room message, (c) Realtime wiring, (d) rendering.
2. **STEAL PATTERNS, import nothing heavy:** assistant-ui's primitive
   composition and external-store stance (MIT — copying components is clean);
   CopilotKit's `renderAndWaitForResponse` shape for the in-place answer UI;
   Zulip's topic-in-stream social model for scope-in-org.
3. **WATCH:** AG-UI (MIT) as the protocol vocabulary if a foreign agent ever
   needs to sit in a Karant room — map `asks` → INTERRUPT, `run_events` →
   CUSTOM cargo; adoption is a projection, same doctrine as Slack.
4. **AVOID:** Matrix (AGPL server + AGPL/dead React SDK), Open WebUI (branding
   licence), stream-chat/SendBird (vendor-cloud store), LibreChat/Chainlit/
   Open WebUI as substrates (second store, second auth).

**Effect on the pane arc (#96/#97):** strengthens it, changes nothing
structural. The room is a PROJECTION — `loadOrgWorkflows` grouped by scope,
each row expanding to `buildThread` turns, `attentionOf` as the unread badge.
The pane arc should plan for the one schema addition (free-form human room
message) and for scope possibly outgrowing project; it should NOT plan for an
imported chat stack.

## Sources

Repo/files (read 2026-09-05): the four 09-02 records named above;
`src/lib/workflow/thread.ts`; `src/lib/workflow/attention.ts`; #134 issue body.
`gh api` licence/activity (2026-09-05): assistant-ui/assistant-ui (MIT, 12,013★),
CopilotKit/CopilotKit (MIT, 37,208★), ag-ui-protocol/ag-ui (MIT, 15,731★),
Chainlit/chainlit (Apache-2.0), danny-avila/LibreChat (MIT, 42,835★),
open-webui/open-webui (NOASSERTION, 150,996★), agno-agi/agent-ui (MIT),
GetStream/stream-chat-react (NOASSERTION), element-hq/hydrogen-web (AGPL-3.0),
matrix-org/matrix-js-sdk (Apache-2.0), element-hq/matrix-react-sdk (AGPL-3.0,
archived 2024-10). Web (fetched 2026-09-05): docs.ag-ui.com/concepts/interrupts
+ learn.microsoft.com AG-UI HITL (INTERRUPT event, tool_call approvals);
assistant-ui.com/docs/tools/tool-ui + github issues #1899/#1975 (approval
gates runtime-dependent, broken resume reports); CopilotKit docs + issue #2770
(`useHumanInTheLoop`, `renderAndWaitForResponse`, manual frontend registration
required); docs.openwebui.com/license + open-webui discussion #8467 + HN/Lobsters
coverage (BSD-3 → branding-clause licence, v0.6.6, CLA).

---
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
