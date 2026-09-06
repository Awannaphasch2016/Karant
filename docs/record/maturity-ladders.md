# Maturity ladders — the theory, and the foundation for a maturity-ladder agent

*Synthesised 2026-09-03 with Anak, from the many ladders named across the day.
This is the reference the maturity-ladder agent is built on. It is a framework,
not a dated story; the instances below are its training corpus.*

A **maturity ladder** is how a capability grows: not a switch (off→on) but an
ordered climb through rungs of increasing reach, where each step is earned, each
step is reversible, and each step carries its own safety.

## What makes something a ladder (four properties — all four, or it isn't one)

1. **Ordered rungs of increasing reach / risk / commitment.** Higher = does
   more, but costs more, reaches further, is harder to reverse.
2. **Value available at a LOW rung.** You don't need the top to get most of the
   benefit — so climbing is an *option*, never a mandate. (MCP-READ gives ~80%
   of the seamlessness; "don't touch the live repo" gives safety.)
3. **Each climb is gated on PROOF, not desire.** You climb when the lower rung
   has *proven itself* (passed its test) or a blocker cleared — never because
   you want the higher rung. (Cloud-scheduler climbs when it passes the
   priority-equivalence test; the live repo climbs when security clears.)
4. **Each rung is a VALID resting place.** Stopping at any rung is a finished
   state, not a broken half-build. (The observe→declare→enforce no-skip lesson:
   building a higher rung before the one under it is the named failure.)

## The two mechanisms

- **Climb UP on proof.** The lower rung passed its test, or a blocker cleared.
- **Climb DOWN on failure.** A problem at rung N is *evidence it never earned
  rung N* → demote to a rung it can actually hold. A fault is proof-to-descend,
  the mirror of proof-to-ascend.

## The anti-pattern: the unearned climb

Sitting at rung N with **no proof of rung N-1**. It is fragile by construction,
and the first problem there is the demotion evidence. Watch for it wherever a
claim outruns its verification.

**Founding self-instance (2026-09-03):** the agent claimed a login was
"verified" from a localhost test — with *no proof on the real host*. That was an
unearned climb to "verified". When it broke on the github.dev host, the breakage
was exactly the evidence to **demote** to "verified only on localhost". ("Reviewed
is not runs"; "a green tick nobody verified is worse than an unticked box" —
both are unearned-climb guards already in CLAUDE.md.)

## Anatomy of a rung (what the agent records per rung)

- **reach** — what this rung lets the capability do.
- **blast radius** — what a mistake at this rung can damage (the target
  environment: a scratch file · a branch · the repo · a live production system ·
  another party's trust).
- **guardrail** — the disaster-prevention procedure appropriate to *this rung's
  environment*. Guardrails are per-rung, not global.
- **teardown / revoke** — the step that removes the risk surface when the rung
  is *exited*. Principle: **eliminate the surface > rely on discipline**
  (revoke access when done beats trusting "I won't touch it"). Instance: once
  extraction from the live Wewebplus repos was done, the agent declared it no
  longer needed access and Anak had it revoked — rather than keep relying on the
  read-only rule.
- **proof-to-enter** — the test the rung below must pass to earn this one.
- **artifact scope** *(fifth field, added 2026-09-04 — proposed by the
  racing-Nordize seat, approved by Anak)* — what the rung's own records,
  registries, and rules **survive**, and **who can reach them**, with the rule
  **scope ≥ reach**: a governance artifact must be reachable at least as widely
  as the population it governs. The first four fields look *outbound* (what a
  mistake damages); this one looks *inbound* at the rung's own substrate — the
  failure class the anatomy could not previously see. Founding instances: the
  multi-seat harness governing a would-be multi-machine population from one
  codespace's disk (registry/hook/protocol in a gitignored local file); the
  `settings.local.json` loss that silently unregistered the Stop-hook; three
  same-day "process died with the session" failures (dev server ×2, MCP
  endpoint) — all scope &lt; reach. Scope taxonomy for the field's vocabulary:
  **session → process → checkout → OS-user → codespace → git-branch →
  account**. This gives the config-scope gap its framework home.

## Early-detection signals (how the agent spots a ladder before it's named)

- **Staging language** — "first X, then later Y", "for now… eventually", "when
  it's stable", "test locally first then push to cloud".
- **Risk scales with reach** — a safety↔power tradeoff where doing more is more
  dangerous.
- **Readiness uncertainty** — "not sure we're ready", "I want to use it but…".
- **A ready-half + a not-ready-half** — the split *is* the rung boundary. (KB:
  client-docs ready, agent-thoughts not; decision surface: READ ready, WRITE
  not.)
- **Touches a boundary** — security, live state, a policy, another party's
  trust. Boundaries are where rungs matter most.
- **Reversibility gradient** — cheap-reversible low, hard-to-reverse high (a
  licence check, a schema change, a `0001`–`0038` policy).

## What the maturity-ladder agent does

1. **Detect** — sweep events / outputs / conversation for the signals above and
   name a candidate ladder.
2. **Name the rungs** — enumerate them with the rung anatomy (reach, blast
   radius, guardrail, teardown, proof-to-enter, artifact scope).
3. **Locate** — which rung is each thing at now, and **does it have the proof**
   for that rung?
4. **Flag unearned climbs** — anything at rung N without proof of N-1.
5. **Recommend descent on failure** — when a thing at rung N has a problem,
   surface the demotion (to the rung it can hold) as the honest move.
6. **Never auto-climb** — climbing (and descending) is a judgement; the agent
   proposes with the proof/failure evidence, a human rules.

## The corpus — ladders named so far (the agent learns from these)

- **Workflow harvesting** (#103): asked → skilled → delegated → orchestrated →
  declared → registered. Climb on recorded runs, not line counts.
- **Decision surface → MCP-UI**: in-chat card → MCP READ → MCP WRITE → rich MCP
  UI. READ-first; WRITE gated on the gate-posture ruling. (#97)
- **KB as agent-memory**: client-docs ingested → separated understanding store →
  auto-capture → unified search (must not weaken `0061`).
- **Live-repo testing**: don't touch → read-only → clone-to-private → integrate
  when stable / security cleared. Teardown: revoke access when extraction done.
- **Cloud-scheduler for cadences**: in-process (CLI/one machine) → cloud when it
  passes the priority-equivalence test.
- **Reach-out**: send to Anak's own email → auto reach-out to a digital identity.
- **Codespace-as-remote**: dev localhost → public forward → real deploy for a
  client-facing login (the GitHub interstitial is the rung-cost).
- **DSL**: `delegable` landed as the first codified rung.
- **Exception-knowledge per (tool × usage × environment)**: ad-hoc discovery →
  prose lesson → structured searchable → auto-surface at use-time.
- **Config-scope management** (the settings.local.json loss): the scopes need a
  durability rule per scope, currently unmanaged.

```
⚠ AI draft · framework synthesised with Anak, not a running system.
The maturity-ladder agent is not built; this is its foundation.
```

## Backfill pass — artifact-scope applied to the existing corpus (2026-09-04)

*When the anatomy gained its fifth field, every corpus ladder was re-read
against it. "Unchanged" is a **checked verdict**, not an omission (absent ≠
zero). One line each:*

- **Workflow harvesting (#103)** — unchanged: records live at repo/account
  scope, already ≥ its population.
- **Decision surface → MCP-UI** — **relevant, already bitten**: the endpoint
  artifact sat at process scope for a phone-anytime population (died twice);
  daemonized = one rung up, codespace scope still < the eventual population.
- **KB as agent-memory** — **relevant as design input**: the store IS the
  artifact; its scope must ≥ the project's population before rung 1 is built.
- **Live-repo testing** — unchanged: teardown-centric; the clone artifact's
  scope is deliberately narrow.
- **Cloud-scheduler for cadences** — **the field is its essence**: the ladder
  was always session→cloud scope; now expressible in anatomy terms.
- **Reach-out** — **relevant**: click-log lived at session-scratchpad scope
  while future senders/recipients span accounts (scope < reach today, known).
- **Codespace-as-remote** — **the field is its essence** (the scope taxonomy
  is this ladder's spine).
- **DSL delegable** — mildly relevant: the declaration lives on an unmerged
  branch (git-branch scope) while governing runs on karant-stage; resolves at
  merge.
- **Exception-knowledge (tool×usage×env)** — **relevant**: the store must
  reach every future session or the knowledge re-dies; repo/memory scope
  required.
- **Config-scope management** — **absorbed**: this gap was the field's
  founding instance; the field is now its framework home.

*Verdict shape confirmed: 4 unchanged/mild · 5 relevant (2 of them the field's
own essence) · 1 absorbed. A schema change to the theory obliges a checked
pass over the corpus, never a silent assumption that old entries still hold.*

---

## Instance: the standing-unit ladder (adopted as a v1 starting point, Anak 2026-09-06)

The maturity ladder of an intelligent unit's **organizational standing** — one
of the **two orthogonal axes** a unit matures on. (Axis B, implementation form:
ad-hoc workflow → skill → DSL line → chartered. This is Axis A: standing.) Each
rung is tagged with its **reliability level** — Anak's gauge: standing = how
much you can trust / lean on the unit's output.

- **Rung 0 — Ad-hoc call.** One agent, one prompt, no charter. Trust is
  *per-answer*, evidence-bound; nothing is leaned on.
- **Rung 1 — Chartered task force.** A group chartered ad hoc for one purpose.
  **Low / provisional trust** — composition announced-first and audited;
  **sunsets by default**. Proof-to-enter Rung 2: evidence the need *recurs*.
- **Rung 2 — Standing unit** *(the earned middle)*. Kept alive because the need
  recurred. **Rising / conditional trust** — still revocable, still watched.
  Proof-to-enter Rung 3: sustained, proven value (e.g. demo-ops has 2 runs; a
  **third client** is the institutionalization trigger).
- **Rung 3 — Department / institution.** Permanent; granted a **"title of
  honor,"** trusted *by its title*, not by re-audit. **High / lean-on-able**;
  dissolved only by the sovereign.

**Excluded (station-8 ruling, Anak 2026-09-06):** *clan* has no place in the
semantic space yet — it names *belonging* ("who is one of us"), not standing
("how much do I trust its output"). Kept out; the door is left open.

**Reconciles with Agenthood** (`CONTEXT.md`): the charter → registration →
standing → licenses → liability → dissolution arc maps onto these rungs — this
ladder is a refinement of the `standing` term, not a rival to it.

**Status:** adopted as a *starting point* — the rung structure is stable enough
to use; formal `CONTEXT.md` glossary entries for the rung terms (with
`_Tradition_` from government / org theory) await Anak's fuller station-8 pass.
Full synthesis + provenance in `docs/record/standing-unit-ladder-2026-0906.md`.
