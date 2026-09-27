# Agent-UI recon — what makes a UI good for DRIVING an agent, and what two such UIs differ on

**Record**, dated 2026-09-20. Reconnaissance pull, read-only: one video
transcript pulled and read in full, repos and their own docs/READMEs/SKILL.md
files fetched via `gh api`, licences recorded from the repo's own LICENSE or
GitHub's licence endpoint. **Nothing was installed, nothing was rendered, no
skill was run.** Every behavioural claim is from the project's own documents or
the speaker's own words and is **UNVERIFIED-WITHOUT-RUNNING** where it depends
on execution.

**This is a DELTA.** §1 states what the five prior records already settled; a
finding already in one of them is cited, not re-reported.

---

## 0. The question this answers

Anak wants to help Nordize with UI, and intends to build a **second** UI to
compare against Nordize's. So the deliverable is not a vendor list — it is
**the axes on which two agent-driving UIs differ**, and **a rubric a person
looking at both screens can actually score**. §5 is that rubric.

Deliberately out of scope: the agent runtime question (what executes on the
other side of the box) — `harness-chat-ui-recon-2026-0905.md` settled it and
nothing found today moves it; embeddable chat-library selection (#134,
settled); serving UI out through MCP (#135 delta, settled).

---

## 1. The delta baseline — what each prior record already settled

**`room-ui-recon-2026-0905.md` (#134) — what renders the CHANNEL.** Settled:
Karant's own tables (`runs` + `run_events` + `asks` + `workflow_artifacts`,
folded by `thread.ts`, badged by `attention.ts`) already ARE the room backend;
the one missing primitive is a free-form human message; steal patterns from
assistant-ui / CopilotKit (MIT), import no heavy store; avoid Matrix (AGPL),
Open WebUI (branding clause), Stream/SendBird (vendor-cloud store). **The
portable primitive is the ask-as-ROW, not a stream frame.** Not re-scouted.

**`harness-chat-ui-recon-2026-0905.md` (#135) — what renders the INPUT and what
agent is behind it.** Settled: build the chat surface on Vercel AI SDK
(Apache-2.0) over Karant's own tables, thread stays server-authoritative
(`router.refresh()`, never append from client state — the `solver-live`
failure); the agent runtime is a self-hosted Claude Agent SDK on a Karant-owned
runner; **reject Managed Agents on tenancy**; `session.ts` is a read cage and
V2 is a fixed line, so neither can be "the chat agent"; BridgeMind/Factory.ai
checked and rejected on form (native desktop app, no embeddable seam). Not
re-scouted.

**`mcp-ui-recon-2026-0905.md` — should Karant SERVE UI into foreign hosts.**
Settled: MCP Apps (SEP-1865) is final and converged; a read-only pending-asks
card behind `KARANT_MCP_UI=1` is the cheapest pilot; **do NOT serve the ANSWER
through MCP** — `visibility: ["app"]` is enforced host-side, which by Karant's
own doctrine is a hidden nav link, not a policy. Not re-scouted.

**`scouting-aie-talks-2026-0917.md` — nine AIE talks at transcript depth.** Not
re-pulled, per instruction. Two clusters touch this recon and are cited rather
than repeated: **cluster G (durable execution)** — Karant already gets "wait a
month at zero execution cost" free because state is in Postgres, and the named
gap is mid-run signalling; **cluster A/E** — "if your harness gets more complex
as models improve, you are most likely overengineering your harness" (Schmid).
That tripwire is the sharpest thing in the corpus aimed at a UI build, and §4
applies it.

**`scouting-taste-deliverables-2026-0917.md` — taste and deliverables.**
Settled and cited, not repeated: tldraw's **"I don't have to read a chat to know
what's going on. I can look at the state of the agents"** (Max Drake) — already
recorded there as WORTH STEALING *as a list, not a canvas*; a spatial/canvas
harness was **deliberately rejected** for the card/deck seat. Impeccable's
**"an adjective with nothing behind it is just a nicer prompt"** and "you cannot
one-shot design / there will be no auto" are likewise already on that record.
**This recon does not re-open any of those verdicts.** Its new contribution is
that today's primary source is a *worked instance* of the tldraw principle in a
non-canvas, non-spatial form — which is exactly the form that record said was
the one worth having.

---

## 2. Method, and a correction to the record

The brief warned that `transcript-api-screen-2026-0915.md` names the key at
Doppler `ops/dev` as `SUPADATA_API_KEY` while `ops/dev` shows `SUPADATA_API`
and `TRANSCRIPT_API`. **Both halves of that are wrong, and the resolution is
worth writing down:**

- `doppler secrets -p ops -c dev --only-names` holds **neither** name. `ops/dev`
  is `COCKPIT_DB_URL`, `OPS_LOG_DB_URL`, `OPS_REST_KEY`, `OPS_REST_URL` and the
  three `DOPPLER_*` variables. There is no transcript credential in `ops` at all.
- Both keys live in **`ai-pilot/dev`**: `SUPADATA_API` and `TRANSCRIPT_API`.
- **`SUPADATA_API` is exhausted.** `GET api.supadata.ai/v1/transcript` returned
  **HTTP 429 `{"error":"limit-exceeded", ... "Plan usage limit was exceeded"}`**
  — the 100-credit free tier the 09-15 screen priced, spent (the nine AIE talks
  on 09-17 are the plausible consumer; not verified).
- **`TRANSCRIPT_API` (transcriptapi.com — the screen's named cheaper
  substitute) worked, on `Authorization: Bearer`, not on the `api_key` query
  parameter** (that returns `401 {"detail":"Not authenticated"}`).
  `GET transcriptapi.com/api/v1/youtube/transcript?video_id=…` returned 623
  segments / 23,175 characters / 27.1 minutes for `JCaXbIl9pTY`.

So the transcript below **is transcript depth, read in full** — but via the
substitute behind the adapter seam, not via Supadata. **Three things on the
09-15 record are now false and that file still says them** (this unit writes
one file and edits none): the key name, the project/config, and the implied
assumption that Supadata is the live path. The swappable-adapter bet the screen
made is the thing that saved this pull, which is worth noting in its favour.

---

## 3. The primary subject — "I Gave Matt Pocock's /grill-me Skill a UI"

Jason Ku, `youtu.be/JCaXbIl9pTY`, 27 min, transcript read in full. Two further
primary sources for the same artifact, both read: the repo
**`jasonku09/grill-with-ui`** (MIT, 91★, created 2026-09-16, pushed
2026-09-20 — i.e. today) and **its own `docs/design.md`**, which is the design
doc the skill's own grill produced on 2026-09-06.

### 3.1 What was built, over what

A **Claude Code skill** that moves a grilling design interview out of the
terminal and onto a **local browser page**. It does not replace the underlying
skill: *"it's using the same underlying skill which is just um having the agent
walk you through all the designs but you get a nice UI to kind of submit the
decisions."*

The thing underneath is `mattpocock/skills` (MIT, 266,306★, 22,484 forks,
pushed 2026-09-18). Read at source: `skills/productivity/grill-me/SKILL.md` is
six lines and delegates to `grilling`, which is the real prompt — a **design
tree** worked in **rounds**, where the **frontier** is "every decision whose
prerequisites are already settled", each question numbered and carrying the
agent's recommended answer, *"The session is done when the frontier is empty."*
**The UI did not invent the round/frontier/recommendation model — it inherited
it and made it navigable.** That distinction is the whole finding.

### 3.2 The pain it names — quoted

- *"the main issue with the grill me skill is that you are mostly working
  within a terminal and sometimes these grill sessions can go on for quite some
  time … the terminal experience I've found is not the best experience for this
  skill."*
- *"It's a giant wall of text and if you're trying to scroll back through
  anything and uh it can be hard to find and revisit old decisions."*
- The consequence, and the sharpest line in the transcript: *"you might
  encounter a question that uh the agent asks and you want to dive a little bit
  deeper on that. And again, with the giant wall of text, it can be hard to dive
  in and **sometimes it's easy to just get lazy and be like, 'Okay, you know
  what? Let's just let's just go with your recommendation.'**"*

The repo's own `docs/design.md` states the same as a structural claim: *"A long
grill in the terminal has no navigation: digging deeper on one question means
scrolling back through the whole transcript, and there is no way to answer an
earlier question without losing your place."*

**What giving the skill a UI changed, therefore, is not speed and not looks. It
changed the cost of scrutinising a recommendation — and so it changed how often
the human actually exercises the decision the gate exists to obtain.** A gate
whose examination cost is high degrades into a rubber stamp without ever
reporting that it did. That is a Karant concern stated in Karant's own
vocabulary: *a station that verifies nothing is worse than one that is absent* —
here, a **gate** that is answered without examination is worse than one that was
never offered, and the UI is the variable that decides which it is.

### 3.3 The mechanism, from the repo's own words

- **State is two files with split ownership** (locked decision 2): `state.json`
  written **only by the agent**; `events.jsonl` appended **only by the page**,
  one line per Send. *"Nobody writes the other's file, so there are no locks and
  no half-written JSON reads."*
- **The server IS the monitor** (locked decision 3): the skill opens one
  persistent Monitor whose command is the server; the line it prints to stdout
  is what wakes the agent. *"It lives exactly as long as the monitor … Nothing
  to orphan."* For agents without Monitor there is **wait mode** — a blocking
  foreground `node server.mjs wait` that returns on the next Send or after eight
  minutes.
- **One session; threads are labeled messages** (locked decision 4): a
  discussion reply arrives in the same session tagged with its question id.
  *"'Not losing context' is automatic because nothing is separate under the
  hood. Rejected: a subagent per thread, which loses exactly the context the
  feature exists to keep."*
- **Staging, not streaming**: everything done on the page is a **staged action**
  that survives a reload until one press of **Send N to Agent** ships the lot as
  **one event and one agent turn**. The one exception is **Explore deeper**,
  which fires immediately and returns a pros-and-cons table into the discussion
  panel. In the video: *"you can either send one question at a time to the agent
  or you can answer a bunch of questions and it will send your responses all at
  the same time."*
- **Send is disabled while the agent is working**, staged actions keep
  accumulating — *"so there is one event per turn and no round gets rewritten
  under the user's hands."*
- **Stuck-agent recovery is on the page**: *"working since HH:MM"* with a live
  counter; after five minutes Send is re-enabled with a note that the agent may
  not be listening.
- **Terminal is not abandoned, it is demoted to a status line**: *"it prints a
  single line for each event that you send"*, and in the video, *"we will not
  need to go back to the terminal after this."*
- **Visualize** spawns a **subagent** so the interview never blocks: *"in order
  to not block the main agent, the instruction whenever creating visualizations
  is to spin up a sub agent to do that work so that you can always continue
  grilling while it's building the the visualization."* It draws a pure-HTML
  prototype — *"we don't want to have to worry about um spinning up the app user
  authentication and all of that."*
- **Auto-refresh of the visual was tried and REMOVED**: *"I did try the auto
  regenerate feature and it just turned out to be too much too much churn
  because some of these questions don't automatically result in an update."* It
  is a manual **Regenerate**, and stale state is labelled **Out of date**.
- **A running glossary**: *"as you grill through the questions, the agent will
  also render this list of terms or definitions so that you can keep track of
  everything that you've defined."*
- **Compaction is safe because the state is not in the transcript**: *"if the
  context does get long, it's really easy to just do a compact here because you
  have all of your state, the design decisions, everything is saved in the root
  file."*
- **Output is two artifacts handed onward**: a design doc plus the saved
  `visual.html`. *"I send these two files or I just point an agent to these two
  files and I have an orchestrator agent basically take a look at this … and then
  start implementing it with additional sub agents."*

### 3.4 One measured engineering fact, and it is the best one here

`design.md`, dated **2026-09-18** — twelve days after the locked decisions, so
this is a lesson learned in use, not a design guess:

> *"Rewriting the whole file on every Send put the entire state into the agent's
> transcript as output each turn; real grills reach 55–66 KB (~15k tokens) after
> 11–20 sends, so each send cost more than the last."*

The fix is `node server.mjs patch` — a JSON patch merged and renamed atomically.
**"Measured on the largest real grill (62 KB, 20 sends): one typical send … is a
3.0 KB patch against a 64.7 KB whole file."** Their own summary of why:
*"Incoming Sends were already diffs; this makes the outgoing side one too."*

**This is a cost axis nobody's UI screenshot will show you, and it is a real
one:** a surface-first UI that keeps shared state outside the transcript must
decide how the agent WRITES that state, and whole-file rewriting makes every
turn more expensive than the last. It is in the rubric (§5, R9).

### 3.5 One discrepancy between the two primary sources — recorded, not smoothed

The video says the skill *"will automatically create this girl with UI folder on
your desktop"*. The repo's locked decision 6 says session state lives under
`~/.grill-with-ui/sessions/<project-key>/…`, keyed by the git common root,
*"never in the repo"*. Both are primary; the repo is dated later and is the
shipped artifact. Most likely a version delta or a misspeak; **not verified**,
and it does not bear on any finding here.

---

## 4. The design axes — where two agent-driving UIs actually differ

Eight axes. Each is a real fork with both poles attested in a primary source
read for this recon, not a spectrum invented to fill a table.

**A1 · Chat-first vs. surface-first.** Chat-first: the conversation is the
interface, state is inferred by reading back. Surface-first: the interface is a
laid-out set of objects, and the conversation is one channel into it.
grill-with-ui is the clean surface-first case — *"the questions live on a local
browser page instead of the terminal"* — and it is emphatically **not** a
canvas, which is the form the taste record already rejected for Karant's seat.
This is the primary axis and most of the others follow from it.

**A2 · What state is VISIBLE vs. INFERRED.** In a terminal the open decisions
exist only as scrollback — present but not visible. grill-with-ui makes the
frontier, each question's status (`open / answered / deferred / reopened`), the
agent's working/waiting status, and the accumulated glossary all first-class on
screen. The general form of the axis: **can the user name the current state
without reading history?** Karant already holds the derived-state machinery for
its own answer to this (`attention.ts`, "waiting on you", derived never stored);
the axis is whether a UI *shows* it.

**A3 · How a gate is presented.** Poles: (a) a line of prose ending in a
question, answered by typing; (b) a structured card — title, body, lettered
options, one highlighted recommendation, a one-paragraph rationale, and a
**one-click path to more reasoning that does not cost your place** (Explore
deeper). §3.2's quote is the evidence that the difference is behavioural, not
cosmetic. Karant's `asks` row (typed `reason` CHECK, `options jsonb`,
recommended option, rendered as `thread.ts` `kind:"problem"`) is **already
shaped like pole (b)** — it is a structured gate looking for a surface.

**A4 · Turn model: immediate vs. staged.** Does each interaction fire a turn, or
do interactions accumulate and ship as one? grill-with-ui stages by default
(**Send N**, one event line, one turn) with exactly one immediate escape hatch.
Staging is what makes out-of-order answering possible at all, and it is what
makes "answer three, defer one, reopen an old one" a single coherent act rather
than four racing ones.

**A5 · How a long-running agent reports progress.** Poles: a spinner; a token
stream; or **a named state with a clock and a recovery affordance** —
*"working since HH:MM"*, a live counter, and after five minutes Send re-enabled
with an honest note that the agent may not be listening. That third pole is the
only one of the three that tells the truth when the agent has died. This is the
same doctrine as FACTORY.md §12 (*the band must not lie about motion*), reached
independently by someone else.

**A6 · What the user does WHILE waiting.** Poles: nothing (blocked); read a
stream; or **keep working on the rest of the frontier**. grill-with-ui takes the
third on purpose, twice: the interview continues while Visualize is drawn in a
subagent, and staged actions keep accumulating while Send is disabled. *"you can
also go on to the next questions"* while the pros-and-cons table generates.
**A UI that only lets you watch has made the agent's latency into the user's
latency.**

**A7 · Where the shared state lives, and who may write it.** Poles: in the
transcript (chat-first's default); in a file with split single-writer ownership
(grill-with-ui's locked decision 2); in a database with RLS (Karant's). This is
the axis that decides whether closing the tab loses anything, whether
`/compact` is safe, and — per §3.4 — what a turn costs. It is also where
Karant's existing doctrine is strictly stronger than the artifact studied here:
a row that survives the tab closing, isolated by policy rather than by
convention about who writes which file.

**A8 · Freshness honesty for derived views.** When a generated artifact (a
mockup, a diagram, a summary) is downstream of decisions that have since
changed, does the UI (i) silently regenerate, (ii) silently go stale, or (iii)
**label itself Out of date and require a deliberate Regenerate**? grill-with-ui
tried (i), measured it as churn, and shipped (iii). Karant's own version of this
question is live: a station's note, a chip, a band — the rule *absent and clean
are different facts* is the same rule one level up.

### What this changes for Karant's three states and eleven gates

Nothing structural, and that is the finding. **Karant's answer contract is a
harder case than anything in this recon**: grill-with-ui has one state kind (a
question with options), while `answer.ts` has **three states that must be
visually distinguishable — Answered, Silent, Absent** — where the most dangerous
failure is Absent rendering as something a reader takes for Silent. No surface
studied today has a three-state primitive; they all have "pending / answered".
**That is a genuine gap in the prior art, and it means the Absent state's
treatment is something Karant must design rather than borrow.** It is R5 in the
rubric for exactly that reason.

---

## 5. THE COMPARISON RUBRIC

Ten items. Each is phrased so a person with both screens open can answer it
**from the screens**, without reading either codebase. Score each 0 / 1 / 2
(absent / partial / done), and record the evidence sentence — a score with no
sentence behind it is the unticked-box failure CLAUDE.md names.

| # | Question to ask of each screen | What a 2 looks like | Axis |
|---|---|---|---|
| **R1** | Without scrolling, how many decisions are open right now, and can you point at each one? | The open set is a visible list or board; the count is on screen | A1/A2 |
| **R2** | Can you answer the third question before the first, and does the UI keep both? | Out-of-order answering with per-item status (open/answered/deferred/reopened) | A2/A4 |
| **R3** | Pick one recommendation. How many clicks to get the reasoning BEHIND it, and do you lose your place? | One click, reasoning arrives beside the item, position and other work preserved | A3 |
| **R4** | Is the recommended option visually distinct from the others, and is its rationale on screen before you decide? | Recommendation marked, one-paragraph rationale visible without a click | A3 |
| **R5** | **Show the screen an ABSENT answer** (asked, nothing in the corpus covers it). Does it read differently from a Silent answer and from a pending one? | Three visually distinct treatments; absence names what is missing | Karant-specific |
| **R6** | Start something long. Without touching the keyboard, can you tell (a) that it is running, (b) for how long, (c) what to do if it has died? | Named state + live elapsed clock + an explicit recovery affordance | A5 |
| **R7** | While that long thing runs, what can you do? | Continue on unrelated open items; input is accepted and queued, not discarded | A6 |
| **R8** | Close the tab mid-flow and reopen it. What is lost? | Nothing — staged input, statuses and history all return | A7 |
| **R9** | Ask each UI: where does the shared state live, and who is allowed to write it? Then: **does the cost of a turn grow as the session grows?** | One named writer per store; per-turn payload is a diff, not the whole state | A7 |
| **R10** | Find a derived view (mockup, summary, diagram) whose inputs have changed since it was made. Does the screen say so? | It is labelled stale and offers a deliberate refresh — it neither lies nor silently churns | A8 |

**Two rules for using it.** First, **R5 and R9 are the ones that separate a
Karant-grade UI from a good-looking one**, and they are the two a screenshot
tour will skip — R5 needs a deliberately constructed absent case, R9 needs one
question asked out loud. Budget for both. Second, **score the same task on both
UIs, not each UI's own demo**: a demo is chosen to flatter, and every axis above
is about what happens when something is slow, stale, missing or dead.

**And the tripwire to hold over the whole exercise**, from the AIE record
(Schmid, cited not re-pulled): *"If your harness gets more complex as models
improve, you are most likely overengineering your harness."* A UI that scores 20
by adding ten panes has not won. grill-with-ui is the counter-example worth
holding up: **one Node script, one HTML file, no dependencies, no build step**,
and it scores well on most of this rubric. If the second UI needs a framework to
beat that, the framework is the finding.

---

## 6. Prior art — named, current as of 2026-09-20

Licence is recorded as a **fact**, not applied as a filter (adoption is a later
gate). Stars/dates from `gh api` today. **Nothing below was installed or run.**

| Project | Licence | Signal | What it is, and why it is on this list |
|---|---|---|---|
| **jasonku09/grill-with-ui** | **MIT** | 91★, created 09-16, pushed **today** | The subject. Surface-first UI over a skill; the only artifact read here whose own design doc records a *measured* state-cost lesson (§3.4) |
| **mattpocock/skills** | **MIT** | 266,306★, 22,484 forks, pushed 09-18 | The substrate underneath it. `grilling` is the round/frontier/recommendation model; `grill-me` is a six-line delegate. The design model the UI renders |
| **slopus/happy** | **MIT** | 23,844★, pushed **today** | Mobile + web client for Claude Code / Codex, realtime voice, E2E encryption. The strongest current example of A1's other pole — a *faithful* remote chat-first surface over a real agent |
| **BloopAI/vibe-kanban** | **Apache-2.0** | 28,140★, pushed 09-19 | Kanban board over coding agents — the surface-first pole applied to *many* runs rather than many questions. The list-shaped form of the tldraw "look at the state of the agents" idea the taste record already endorsed |
| **omnara-ai/omnara** | **Apache-2.0** | 2,862★, pushed **today** | Self-describes as "the open-source alternative to Claude Managed Agents". Directly relevant: #135 rejected Managed Agents **on tenancy**; this is the shape that rejection leaves room for. **Not evaluated here** — flagged for a later look |
| **winfunc/opcode** | **AGPL-3.0** | 22,408★, pushed 09-18 | GUI + toolkit for Claude Code (custom agents, session management, background agents). **AGPL — fact recorded; under CLAUDE.md's no-AGPL-into-`src/` rule it is a pattern source only** |
| **stravu/crystal** (now Nimbalyst) | MIT | 3,119★, pushed 2026-02-26 | Parallel agent sessions in git worktrees, desktop app. **Renamed and 7 months stale** — recorded so it is not re-proposed as live |
| **humanlayer/humanlayer** | NOASSERTION | 11,590★, pushed 2026-06-19 | Was the named OSS answer to human-approval-in-the-loop. **Its own README now says: "the code here is pretty much all deprecated"**, rebuilt closed at humanlayer.com. Recorded because the approval-gate primitive it stood for is exactly A3, and the open-source instance of it is gone |
| **openai/chatkit-js** | Apache-2.0 | 1,957★, pushed 2026-07-31 | OpenAI's embeddable chat surface; starter app `openai/openai-chatkit-starter-app` (MIT, 880★) is **six months stale**. The vendor-shaped chat-first pole |
| **vercel/ai** | **Apache-2.0 (LICENSE file, read today)** | 26,862★, pushed today | #135's chosen substrate, still current. **Note: GitHub's licence API now reports `NOASSERTION` while the LICENSE file plainly reads Apache-2.0** — the 09-05 record's file-read method was right and the API is not to be trusted here |
| assistant-ui · CopilotKit · ag-ui | MIT · MIT · MIT | 12,224★ · 37,430★ · 15,958★, all pushed 09-19/20 | All three from the 09-05 records, all still actively pushed. **Verdicts unchanged; listed only to confirm currency.** |

**Not found / corrected:** `tldraw/agent-starter-kit` returns 404 under that
name — the taste record cites the talk, not this path; the repo's real location
was not established and the verdict there (reject a canvas for the card seat)
does not depend on it.

---

## 7. What I could NOT establish

- **Nothing was run.** No skill installed, no page rendered, no UI compared.
  Every screen-level claim above is from a speaker's words or a repo's own docs.
  **Scoring the rubric requires driving both UIs, which has not happened.**
- **Nordize's UI was not seen.** This recon had no access to it and makes no
  claim about it. The rubric is written to be applied to two screens; only zero
  have been looked at.
- **`omnara` was not evaluated** beyond its self-description and licence. Its
  claim to be a Managed-Agents alternative is the vendor's own and bears
  directly on a settled #135 rejection — it deserves its own pass.
- **Why `SUPADATA_API` is exhausted is inferred, not proven.** The 09-17 nine-talk
  pull is the plausible consumer; no usage log was read.
- **The desktop-vs-`~/.grill-with-ui` discrepancy (§3.5) is unresolved.** Both
  sources are primary; the repo is later.
- **Whether grill-with-ui's approach survives multiple concurrent users is
  unknown and probably untrue.** Its whole state model is single-user, local,
  file-based, no auth — it has no tenancy question because it has no tenants.
  Karant's does. **Nothing in the mechanism transfers to a multi-tenant web app
  without redesign**; only the *interaction design* transfers.
- **`humanlayer.com`'s rebuilt product was not examined** — only its GitHub
  README's deprecation notice was read.
- **No measurement supports the central behavioural claim.** "A UI reduces
  rubber-stamping" is Jason Ku's stated experience and this recon's reading of
  it; **no A/B, no decision-quality data, nobody's numbers.** It is a hypothesis
  the rubric is designed to expose, not a finding.
- **Licences are recorded from GitHub metadata and LICENSE files only.** No
  counsel, no dependency-tree audit. The `vercel/ai` NOASSERTION/Apache
  disagreement (§6) is direct evidence that the metadata alone is not reliable.

---

## Sources

**Video (transcript, read in full 2026-09-20):** `youtu.be/JCaXbIl9pTY`, "I Gave
Matt Pocock's /grill-me Skill a UI", Jason Ku — 623 segments, 23,175 chars,
27.1 min, pulled via `transcriptapi.com/api/v1/youtube/transcript` with
`TRANSCRIPT_API` (Doppler `ai-pilot/dev`, Bearer auth) after
`api.supadata.ai` returned HTTP 429 limit-exceeded.

**Repos and their own documents (`gh api`, 2026-09-20):**
`jasonku09/grill-with-ui` — README, `docs/design.md`, file tree;
`mattpocock/skills` — `skills/productivity/grill-me/SKILL.md`,
`skills/productivity/grilling/SKILL.md`, folder listing;
`vercel/ai` LICENSE (file contents, not the API's classification);
`humanlayer/humanlayer` README + licence endpoint; metadata for `slopus/happy`,
`BloopAI/vibe-kanban`, `omnara-ai/omnara`, `winfunc/opcode`, `stravu/crystal`,
`openai/chatkit-js`, `openai/openai-chatkit-starter-app`,
`assistant-ui/assistant-ui`, `CopilotKit/CopilotKit`, `ag-ui-protocol/ag-ui`.

**Repo records (read 2026-09-20, cited not re-scouted):**
`docs/record/harness-chat-ui-recon-2026-0905.md`,
`docs/record/room-ui-recon-2026-0905.md`,
`docs/record/mcp-ui-recon-2026-0905.md`,
`docs/record/scouting-aie-talks-2026-0917.md`,
`docs/record/scouting-taste-deliverables-2026-0917.md`,
`docs/record/transcript-api-screen-2026-0915.md` (three facts in it are now
false — see §2). Karant constraints from `CLAUDE.md`.

**Credential resolution:** `doppler secrets -p ops -c dev --only-names` and
`-p ai-pilot -c dev`; no secret value is reproduced in this file.

---
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
