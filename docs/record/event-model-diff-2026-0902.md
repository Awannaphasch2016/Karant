# Event-model diff — Karant vs Buzz, measured (2026-09-02)

The sponsor's comparison operation, executed: partition components by
**identity** (identical → dropped, zero cost), test the remainder for
**behavioral equivalence** and **dependency impact**, sum the surviving
contrast as **migration cost**. This exists to end the recurring "is Buzz
really compatible?" stuckness with a table.

Sources, ours: `docs/record/gaps.jsonl` (record shape `id/at/kind/text/source`;
closure-by-later-record — `.claude/skills/gap/SKILL.md:71`) ·
`docs/record/agent-runs.jsonl` + the fold in `scripts/agents.mjs:79`
("snapshots update status only — they never overwrite the launcher's richer
fields") · `supabase/migrations/0001_init.sql:447-465` (`run_events`: 10-value
`type` CHECK, `function_id`, `pg_column_size(payload) < 8192`) ·
`0001_init.sql:472-502` (`asks`: 7-value `reason` CHECK computed by
orchestrator code, `options jsonb`, `state` open/answered/expired,
`body_r2_key` — bodies by reference) · `src/lib/factory/v2-model.ts`
(lines + `DecisionPoint`) · `src/lib/dsl/core.ts:32-46` (the 11 STATIONS) and
`0060_decision_points` (the 29-value `<line>.<decision>` vocabulary).

Sources, theirs: `spikes/buzz/FINDINGS.md` on branch `spike/buzz` — every Buzz
claim below was **OBSERVED** there against a running relay
(`ghcr.io/block/buzz:main`, repo `b47b9b50…` 2026-08-31), not read from docs.
Kind numbers: 0 profile · 9 chat (`h`-tag channels) · NIP-29 relay-signed
39000-39002 membership/metadata · 30620 `WORKFLOW_DEF` + 46020 trigger (the
only two client-writable workflow kinds) · 46001-46012 lifecycle
(**relay-emitted only**) · NIP-42 auth · seven action verbs, five triggers.

---

## 1 · Identity partition — identical, dropped, zero cost

| component | why it drops |
|---|---|
| **Append-only substrate** | Both sides never edit a written record. Our JSONL appends; a Nostr event is signed-immutable. Same invariant, zero adapter. |
| **Closure by later record** | `gap/SKILL.md:71`: a gap "is closed by a later record, never by removing the noticing." Nostr regular events work identically — a later event supersedes by convention, the earlier one stays in the log. This is the one place the "natural fit" claim is simply TRUE. |
| **Derived state, never stored** | `agents.mjs` `fold()` reconstructs run status from the log; every Nostr client does exactly this over a `REQ`. Our fold precedence rule (snapshot may not overwrite record) is app logic either way — it travels unchanged. |
| **Bodies by reference** | `run_events` caps payloads at 8KB and sends markdown "by reference, never inline" (`0001:460-461`); Buzz ships MinIO for the same reason. Same philosophy, no contrast to price. |

So the sponsor's suspicion is half-confirmed at zero cost: **the log layer is a
natural fit.** Everything below is about what sits ON the log.

## 2 · The remainder — behavioral test + dependency impact

Verdicts: IDENTICAL / MAPPABLE (adapter, costed) / MISSING-THERE /
MISSING-HERE / INCOMPATIBLE (named conflict). Cost is t-shirt per row.

| component (ours ↔ theirs) | verdict | behavioral note | dependency note (what breaks if forced) | cost |
|---|---|---|---|---|
| **Profiles** — `0007_profiles` ↔ kind 0 | MAPPABLE | Same fact, different store; kind 0 is replaceable, ours is a table mirror of `auth.users`. | Nothing downstream reads profile shape. | **S** |
| **Org/project scoping** — `org_id`/`project_id` on every row ↔ NIP-29 `h`-tag channels + relay-signed 39000-39002 | MAPPABLE | A channel ≈ a project; membership 39000-39002 is authored by the relay key, which matches our "the orchestrator computes it, never the model" instinct. But channel scoping is a TAG the relay enforces at write; ours is RLS at every read AND write. | The agent cage (`0001:657` restrictive policy) has no Buzz analogue — `restricted_writes` + membership is per-channel, and READ isolation depends on relay query code, not on a policy the data carries. Cross-tenant isolation would rest on Buzz's relay being bug-free, where today it rests on Postgres RLS we test 23 ways (`scripts/rls-test.mjs`). | **L** |
| **Identity / seat registry** — session ids, `agent_claims` (0010), path-shaped ids ↔ npub keypairs + NIP-42 | MAPPABLE — and partly an upgrade | An npub is a portable, self-authenticating seat: better than our session ids for the seat-registry angle, since a seat keeps its identity across relays and sessions and every event is provably its author's. Our records are UNSIGNED — authorship is implicit in the writer. | Key custody becomes our problem (nothing in Karant manages private keys today); and `is_agent()`/`agent_org()` claims would need re-expression as relay membership roles. Revocation: ours is `0039` per-connection and fail-closed; Nostr keys cannot be revoked, only membership can. | **M** |
| **run_events 10-type vocabulary** (`0001:453-457`) ↔ own event kinds | INCOMPATIBLE as kinds, MAPPABLE as cargo | The wall, observed twice: kind 47999 AND in-band 46099 both refused `restricted: unknown event kind` (FINDINGS Q2/C). We cannot mint `karant:ask.raised` as a kind. The escape hatch is real: kind 1/30023 accept arbitrary JSON + arbitrary tags byte-identical (Q2/E) — so `run.created`…`run.failed` can travel as tagged kind-1 cargo. | Everything that today filters `run_events` by `type` + index `(run_id, id desc)` would filter tags client-side; Realtime-style push becomes a REQ subscription (that part is fine). But NO Buzz surface understands the cargo — the desktop app subscribes to 46xxx, not to our tags. Two event systems forever, one of them invisible to the host UI. | **M** (adapter) |
| **Run lifecycle as Buzz's OWN workflow** — our runs ↔ 46001-46012 | INCOMPATIBLE, doubly | (a) 46001-46012 are relay-emitted only — an authenticated relay OWNER publishing 46010 gets the same three words as an undefined kind (Q2/D). We cannot SAY "an approval is pending" in Buzz's vocabulary; we can only cause Buzz to say it. (b) Causing Buzz to say it fails: see next row. | Forcing this means our orchestrator's facts are second-class in the host's own event language. | — (blocked, not priced) |
| **asks — the typed decision** (`reason` 7-value CHECK computed from observables, `options jsonb`, `precedent`, `lookup_audit`, open/answered/expired) ↔ kind-9 prose + `request_approval` | MISSING-THERE, today behaviorally BROKEN there | Buzz's `request_approval` verb exists, and the executor even does it — logs `Step suspended — awaiting approval`, mints a token — then an outer layer marks the run `failed` in 71ms, persists nothing to `workflow_approvals`, emits no 46010, and posts NOTHING to the channel (Q3, WF-08). Kind-9 prose additionally cannot carry our contract: a `reason` an orchestrator computed vs a sentence a model wrote is the exact distinction `0001:479-482` exists for. | This is the product spine. `attention.ts` ("waiting on you"), the precedent key, `0056` (a stalled loop raises its OWN ask), the answered/expired state machine — all derive from the typed ask. Prose asks would un-type the human-in-the-loop boundary that IS Karant. | **XL** (would require forking the relay or waiting on WF-08 + kind extension upstream) |
| **Decision-point vocabulary** — 29 values `<line>.<decision>` (0060), guarded against `v2-model.ts` ↔ 30620 extra keys | INCOMPATIBLE at the engine, MAPPABLE at the log — and the gap is SILENT | The spike's sharpest finding (Q2 amended): 30620 accepted every `karant_*` key, returned them byte-identical off the event, and the engine's `workflows` table shows them all silently normalised away. An adapter would get green `OK`s and be reasoning about a definition Buzz is not running. | Any Karant behavior keyed on decision-point ids (asks' `decision_point` label, precedent lookup, `dsl-parity-checks`) would read its own vocabulary off the log while the executing engine holds none of it. The worst kind of wrong: undetectable by read-back. | **L** if attempted; correctly **not attempted** |
| **Station graph / DSL lines** — 11 stations, decisions-on-stations, roles/RACI/independence (`core.ts`) ↔ seven actions, five triggers, linear steps | MISSING-THERE | Buzz's whole executable vocabulary is `send_message, send_dm, set_channel_topic, add_reaction, call_webhook, request_approval, delay` × `message_posted, reaction_added, diff_posted, schedule, webhook` (Q2/B, relay's own error text). Two of our verbs map (`send_message`, `request_approval` — and the second fails, above). No conditional routing on a decision, no per-decision parties, no rework loop, no `continue`. | The eleven-station line cannot run there; only its transcript can be stored there. `map-workflow` onto Buzz is a one-way projection losing 9 of 11 stations' semantics. | **XL** to recreate; **S** to merely transcribe |
| **8KB payload discipline** ↔ relay `limitation` | IDENTICAL in kind (see partition) — residual: our cap is a CHECK constraint, theirs a relay config | A constraint the data carries vs a setting an operator can change. Minor trust delta. | None. | **–** |
| **gaps.jsonl / agent-runs.jsonl as event streams** ↔ kind-1/30023 cargo | MAPPABLE — the genuinely cheap win | Unsigned JSONL lines become signed, channel-scoped, subscribable events with zero semantic loss: nothing consumes these files on a cadence today (gap g-20260831-4d1248), and a relay subscription is exactly the missing trigger. The fold stays ours. | Adds a network dependency to what is today a flat file; keep the file as source of truth, mirror to relay. | **S** |
| **Realtime push** — Supabase Realtime on `run_events` ↔ live `REQ` subscription | MAPPABLE | Q3 proved live subscription works (two kind-9 events observed as they happened). Behaviorally equivalent for delivery; NOT for authorization (RLS-filtered Realtime vs relay-filtered REQ). | Same trust downgrade as the scoping row — priced there, not twice. | **S** |
| **Buzz has, we lack** — DM (NIP-17), reactions, relay-signed group metadata, a desktop chat surface | MISSING-HERE | Real, and it is the reason Buzz is attractive as a VENUE (demo work already uses it). None of it is event-model migration cost; it is what we'd be buying. | — | n/a |

## 3 · Sum

**Total migration cost: S+L+M+M+XL+L+XL+S+S ≈ two XLs with an L-sized moat
around each** — dominated by one row. The log layer is free (the identity
partition emptied it). The engine layer is where the whole bill lands.

**Three cheapest wins** (real, claimable now, no fork):
1. **Mirror `gaps.jsonl`/`agent-runs.jsonl` to kind-1 cargo events** (S) —
   signed authorship + a subscription trigger for free; the file stays truth.
2. **Seat identity as npub** (M, but the valuable half is S) — give each agent
   seat a keypair; portable, self-authenticating, and it fixes that our
   records currently carry no author signature at all.
3. **Transcribe run transcripts into an h-tag channel** (S) — Buzz as the
   read surface for a run Karant executes at home; `send_message` is one of
   the two verbs that genuinely map.

**The one dealbreaker:** the typed ask. Human-in-the-loop is Karant's spine
(`asks`, `attention.ts`, 0056), and it is exactly the thing Buzz's relay
(a) forbids anyone else to say — 46010 from an authenticated owner:
`restricted: unknown event kind` — and (b) cannot yet say itself — WF-08: the
executor suspends at the gate, then an outer layer marks the run `failed`,
persists no approval, and tells the channel nothing (FINDINGS Q3, observed).

**Verdict sentence for the sponsor:**

> Migrating Karant's event model to Buzz costs one small adapter for the log
> (which fits naturally) plus an XL fork-or-wait for the engine, because the
> one thing that must be the same — a run stopping at a typed, answerable
> human decision — is the one thing that refuses to be: Buzz's relay is the
> sole author of workflow lifecycle (46001-46012 refused from clients), its
> own approval gate marks the run failed in 71 ms (WF-08), and its engine
> silently drops every foreign key the log faithfully returns.

---
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
