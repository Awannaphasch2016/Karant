# Venue UI scout — a vendor UI to piggyback

**Record**, dated 2026-09-02. Reconnaissance pull, read-only: repos, READMEs and
licences were fetched and read; **nothing was RUN** — no candidate was stood up
against the live relay, so every "it would connect" claim is marked
**UNVERIFIED-WITHOUT-RUNNING**. Companion records:
`docs/record/slack-agent-rooms-2026-0902.md` (the substrate-vs-UI doctrine this
scout inherits) and `docs/record/oz-research-2026-0902.md`.

## The brief, and the frame it sits in

Sponsor's ask, paraphrased from the dispatch: a vendor UI to piggyback for the
venue — "UI looks like Slack, but super easy to modify and get started; doesn't
need a lot of permissions; so we can mold our own effectively, without
friction."

The frame is already decided and is not re-opened here: **the substrate is ours**
— the self-hosted Buzz Nostr relay (running now, stood up 2026-08-31, OBSERVED
in `spike/buzz:spikes/buzz/FINDINGS.md`) plus Karant's Postgres. The UI is a
swappable window onto that event log. So every candidate is scored on one
question above all: **could we bend it over OUR event log, or does it demand
being the substrate?** A candidate that arrives with its own message store is
carrying a second substrate, and the doctrine record already ruled on that
shape once (Slack itself: "a projection of the log, never the log").

Direction constraints from `docs/record/gaps.jsonl` (VENUE entries):
channel-per-member (each phantom's core channel, isolated context) + typed
rooms as a second axis; the Buzz relay IS the venue; build queue is post-flag,
on the live relay.

## The incumbent the vendor must beat

`spike/buzz:spikes/buzz/client/venue.html` — **31,341 bytes** (measured
2026-09-02), one hand-built HTML file, running now against the live relay. It
speaks kind 9 (NIP-29-style chat) and kind 22242 (NIP-42 auth) directly
(grepped 2026-09-02). Molding friction is zero by construction: it is our
file. What it lacks is everything a Slack-shaped client ships free — sidebar,
channel list, threads, presence, unread state — each of which we would
hand-build.

---

## Family A — Slack-like self-hosted platforms

House licence rule: AGPL/SSPL avoid. All licence facts read from the projects'
own LICENSE files or docs, fetched 2026-09-02 (`gh api` where noted).

### Element / Matrix — **KILLED, licence**

Synapse (`element-hq/synapse`) is **AGPL-3.0** and so is the web client
(`element-hq/element-web`, **AGPL-3.0**) — both confirmed via `gh api`
2026-09-02. Element relicensed from Apache to AGPL; molding the client means
carrying AGPL source. Also the deepest substrate-demander of the family: Matrix
is a whole federation protocol with its own event graph. Out on both axes.
Confidence: HIGH.

### Mattermost — **KILLED for molding, licence + weight**

Mixed licensing, and the mix lands the wrong way for us: the **server source
code is AGPL-3.0**; only the **compiled binaries released by Mattermost, Inc.
are MIT**, and `server/enterprise` is under a proprietary "Mattermost Source
Available License" (Mattermost licensing docs + repo LICENSE.txt, read
2026-09-02; the repo reports `NOASSERTION` to `gh api` because of the mix).
"Mold our own" means editing source — that is the AGPL edition, not the MIT
one. Weight: Go server + Postgres + a large React webapp; runnable on 2 cores
but not light. Substrate verdict: it demands being the substrate (its own
message store, its own identity). Bot support is good (per-bot accounts,
tokens) but moot. Confidence: HIGH on licence; MODERATE on weight (not run).

### Rocket.Chat — **AVOID: weight + substrate-demand**

Core is **MIT** with `ee/` directories proprietary (LICENSE read via `gh api`
2026-09-02 — same dual pattern as Chatwoot). But: Meteor + Node + **MongoDB
replica set** on a 2-core codespace already running our relay's Docker stack on
a 90%-full disk (FINDINGS.md environment block) is the heaviest ask in the
family, and it is unambiguously its own substrate. Multiple bot users:
supported natively. Confidence: HIGH on licence; MODERATE on weight (not run).

### Zulip — **licence PASS, everything else wrong**

**Apache-2.0** (`gh api` 2026-09-02) — the cleanest licence of the big three.
But its own docs (zulip.readthedocs.io, fetched 2026-09-02): "At least 2 GB
RAM", installer takes over the machine — nginx, PostgreSQL, Redis, RabbitMQ,
memcached, Django/Tornado — "expects to be the sole application on the
server". On our 2-core box, beside the relay, that is a non-starter, and it is
a topic-threaded model, not Slack channels. Substrate-demander. Confidence:
HIGH.

### Campfire (37signals ONCE) — **the best of family A, still a substrate-demander**

The pricing/licence story the dispatch asked after: sold as a one-time
purchase (~$299) under ONCE from 2024; **the ONCE model didn't take off and
37signals open-sourced it — MIT, August 2025** (`basecamp/once-campfire`, MIT
confirmed via `gh api` 2026-09-02; 4,569★, actively pushed). README: rooms
with access controls, DMs, @mentions, web push, "API, with support for bot
integrations", and the whole thing — web app, jobs, caching, file serving,
SSL — in **one Docker container**. This is the lightest, most moldable
Slack-shaped thing in family A: a small Rails app we could actually read.

But it is a Rails app with its own message tables. Bending it over our Nostr
event log means either (a) a mirror bot posting relay events into Campfire
rooms — two logs, the venue's truth living in neither, or (b) gutting its
persistence for a Nostr backend — at which point we have rewritten a chat
client and kept only the CSS. Multiple distinct bot identities: bots are
API-token users, one per bot — workable (UNVERIFIED-WITHOUT-RUNNING).
Friction to a molded channel-per-member venue: ~1 day to run + seed rooms and
bots, but the venue's events then live in SQLite-behind-Rails, not on the
relay — a doctrine violation, not a time cost. Confidence: HIGH on licence and
shape; MODERATE on bot mechanics.

### Chatwoot — wrong shape

MIT core + proprietary `enterprise/` (LICENSE read 2026-09-02). It is a
support-desk inbox (agent/customer, conversations-as-tickets), not a
channel venue. Not evaluated further. Confidence: HIGH.

**Family A summary: every viable member demands being the substrate.** The
licence gate alone kills Element and kills Mattermost-for-molding; weight
kills Rocket.Chat and Zulip here; Campfire survives licence and weight and
still fails the doctrine test. This whole family piggybacks a message store,
not a UI.

---

## Family B — Nostr-native clients (speak our substrate, zero adapter)

The relay side first, from the vendor's own docs in the local clone
(`spikes/buzz/buzz/docs/`, grepped 2026-09-02): Buzz **is NIP-29-grounded** —
relay-signed `39000`/`39001`/`39002` group/system events, kind 9 chat with `h`
channel tags, NIP-42 auth, DM lists surfaced as NIP-29 membership
(`kind:39002`, NIP-DV). So a NIP-29 client is speaking the venue's native
tongue. Two gates any third-party client must clear:
`BUZZ_REQUIRE_AUTH_TOKEN=true` and `BUZZ_REQUIRE_RELAY_MEMBERSHIP=true` (the
relay runs with both on, OBSERVED), and Buzz's private lifecycle kinds
46001–46012 are invisible to any client that doesn't know them.

### Buzz's own clients — **the piggyback candidate the dispatch was looking for**

The vendor of our relay ships the UI already: a **desktop app (Tauri + React,
Apache-2.0** — repo LICENSE, read 2026-09-02) whose `desktop/src/features/`
directory is the whole Slack shape and then the agent-venue shape on top:
`channels`, `chat`, `messages`, `presence`, `sidebar`, `search`,
`notifications`, `moderation`, `huddle` — and `agents`, `agent-memory`,
`workflows`, `terminal`, `pulse`, `communities` (listed 2026-09-02). It speaks
the relay's custom 46xxx kinds because it is the same vendor's other half. A
smaller `web/` SPA (React 19 + Vite + Tailwind 4 + shadcn, also Apache-2.0)
exists but covers only invite + repos features — the full client is the
desktop one. 75 of its source files import `@tauri-apps/*`, but with
`isTauri()` guards in shared code, and `just dev` serves it via Vite — so a
browser-served degraded mode is plausible and **UNVERIFIED-WITHOUT-RUNNING**;
the honest floor is "runs as a desktop app per the vendor's own `just dev`
path" (FINDINGS.md quotes: "Relay on ws://localhost:3000. Desktop app pops up.
You're in.").

- Licence: **Apache-2.0**, whole repo — house PASS.
- Permissions: none beyond a relay identity key — it is a client, the relay's
  membership gate is the only door. Matches "doesn't need a lot of
  permissions".
- Agent identities: Nostr keypair per agent, native; channel-per-member is a
  channel list.
- Mold-friction: React/Tailwind/shadcn is the stack this repo's own UI already
  uses; the clone is already on disk. Risks: Tauri toolchain (Rust) is NOT on
  this machine (FINDINGS.md: "no Rust toolchain"), so desktop *packaging* is
  out here — the bet is the Vite browser mode; and the disk is 90% full.
- **Friction estimate to first molded channel-per-member venue: ~4–8 h** (npm
  install + Vite dev against the live relay + hide non-venue features), with a
  fat tail to ~2 days if the browser mode turns out Tauri-coupled.
  Confidence: MODERATE.

### Flotilla — the third-party natural fit

`coracle/flotilla` (gitea.coracle.social; the GitHub mirror is empty —
README-only, checked 2026-09-02): "A discord-like nostr client based on the
idea of **relays as groups**" — which is exactly our topology: the Buzz relay
is the community, NIP-29 groups are the rooms. **MIT** (gitea sidebar LICENSE,
fetched 2026-09-02). Svelte + TypeScript PWA; self-host is `pnpm build` or a
one-line `docker run -p 3000:3000`; env-var branding/defaults. By hodlbod
(Coracle), who wrote the relay-based-groups interoperability guide NIP-29
partly absorbed.

- Fit: zero adapter for chat/rooms; NIP-42 auth is core to the relays-as-groups
  model. UNVERIFIED-WITHOUT-RUNNING against Buzz's membership gate and any
  NIP-29 dialect drift (Buzz's relay-signed 39000-2 vs Flotilla's
  expectations).
- Misfit: knows nothing of kinds 46001–46012 — workflow lifecycle would be
  invisible until molded in; Svelte is not this repo's stack; GitHub mirror
  staleness (last push 2026-02) makes upstream liveliness worth a look before
  leaning on it.
- **Friction estimate: ~1–2 days** (stand up, authenticate through both gates,
  re-skin Discord→Slack posture, add a 46xxx event lens). Confidence:
  MODERATE.

### The rest of family B

| Client | Licence (`gh api` 2026-09-02) | Shape | Verdict |
|---|---|---|---|
| **Coracle** | MIT, 366★, active | general social client, multi-relay feeds | wrong shape — feeds, not a venue |
| **noStrudel** (`hzrd149/nostrudel`) | MIT, 220★, active | "sandbox for exploring nostr", has NIP-28 channel support | a power-user sandbox, not moldable into a clean venue cheaply |
| **Chachi** (`purrgrammer/chachi`) | MIT, 26★, last push 2026-03 | "a nostr group chat client" — NIP-29 web client | right shape, but tiny and staler than Flotilla; the fallback's fallback |
| **0xchat** (`0xchat-app/0xchat-app-main` MIT + `0xchat-core` LGPL-3.0) | mixed | Flutter mobile chat client, NIP-29-aware | mobile-first; wrong surface for a demo venue on a codespace; LGPL core noted |

---

## Verdict

### Top 3

| # | Candidate | Licence | Friction to first molded channel-per-member venue | Substrate demand |
|---|---|---|---|---|
| 1 | **Buzz's own client (desktop/web, Tauri+React)** — piggyback the relay vendor's UI | Apache-2.0 — PASS | **~4–8 h** (fat tail ~2 d if browser mode is Tauri-coupled) — UNVERIFIED-WITHOUT-RUNNING | none — it is a pure window on OUR relay, custom kinds included |
| 2 | **Incumbent 31KB `venue.html`** — keep molding our own | ours | **0 h** running now; each Slack affordance is hand-built at ~hours each | none — by construction |
| 3 | **Flotilla** — third-party relays-as-groups PWA | MIT — PASS | **~1–2 d** (two auth gates + re-skin + 46xxx lens) — UNVERIFIED-WITHOUT-RUNNING | none for chat; blind to workflow kinds until taught |

Family A produces no top-3 entry. Best-in-family Campfire (MIT, one container,
genuinely easy) fails the only question that matters: it would be a second
substrate, and the doctrine record already ruled that a venue UI must be a
projection of the log, never the log. Mattermost's molding path is AGPL,
Element is AGPL twice over, Zulip and Rocket.Chat cannot share a 2-core box
with the relay.

### The homecoming-junction answer: **HYBRID**

Keep molding our own **as the demo surface** (the 31KB client is running,
zero-risk, and every line is ours) while **standing up the vendor's own client
as the piggyback** — it is the only candidate that is Slack-shaped, house-licensed,
permission-light, AND natively fluent in the exact relay we run, lifecycle
kinds and all. The first session with it decides the split: if the Vite
browser mode works on this box, the vendor client becomes the venue's walls
and `venue.html` retires to a scripted-scene tool; if it is Tauri-coupled,
Flotilla is the tested third-party fallback and the incumbent keeps the demo.
Nothing in family A, and no candidate anywhere, changes the substrate
decision — every finding here corroborates it.

### What to verify first (all UNVERIFIED-WITHOUT-RUNNING today)

1. `just desktop-dev` / Vite-in-browser against the live relay, on this box.
2. Flotilla `docker run` + NIP-42 auth through `BUZZ_REQUIRE_RELAY_MEMBERSHIP`.
3. Whether either client renders kind-9 messages from channels the engine
   created (FINDINGS.md Q2 channel, `CHANNEL_ID=011fb3b9…`).

## Sources

Repo/files (read 2026-09-02): `docs/record/slack-agent-rooms-2026-0902.md`;
`docs/record/gaps.jsonl` (VENUE entries); `spike/buzz:spikes/buzz/FINDINGS.md`
(OBSERVED relay stand-up, environment); `spikes/buzz/client/venue.html` (31,341
bytes, kinds grepped); local Buzz clone at `spikes/buzz/buzz` — LICENSE
(Apache-2.0), README, `docs/multi-tenant-relay.md`, `docs/nips/NIP-DV.md`
(NIP-29 grounding), `desktop/src/features/` listing, `web/package.json`.
Web/API (fetched 2026-09-02): `gh api` licence+activity for
mattermost/mattermost, RocketChat/Rocket.Chat (LICENSE body), zulip/zulip,
element-hq/synapse, element-hq/element-web, basecamp/once-campfire (+README),
chatwoot/chatwoot (LICENSE body), coracle-social/{flotilla,coracle},
hzrd149/nostrudel, purrgrammer/chachi, 0xchat-app/*;
docs.mattermost.com licensing FAQ + forum "Mattermost releases under MIT
license, AGPL does not apply"; once.com/campfire + world.hey.com/dhh
(ONCE pivot to open source); zulip.readthedocs.io production requirements;
gitea.coracle.social/coracle/flotilla (MIT sidebar, README deploy);
nobsbitcoin.com Flotilla v0.1; njump.me hodlbod relay-based groups guide.
