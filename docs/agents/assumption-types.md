# Assumption types — the register

A **[[Warrant]]** is the unstated license carrying evidence to a claim. Toulmin
gives the SLOT; he does not say what kinds of thing sit in it. Anak, 2026-09-19:
*"if you just say turn things explicit, it's unclear. But if we have a set of
implicit types … we could then keep refining those."*

This is that set. One row per type: the tacit claim, the check that exposes it,
and the dated instances that earned it. **A type with no instance does not
belong here** — this register is seeded from what actually bit, never from
introspection about what might.

**It grows from incidents, and only grows.** Same discipline as
`behavior-inventory.md`: a new failure adds a row or an instance; nothing is
removed, because a type that stopped biting stopped biting for a reason that is
itself worth keeping.

## How it was seeded, and the bias that seeding corrected

The first draft had eight types, all from one week — infrastructure and claims.
A blind draw (every 17th row of `gaps.jsonl`) caught 2 of 5, partially caught 1,
and missed 2. A second, wider draw (every 13th, 44 rows) found the type that
dominates this repo's actual history and that recall had hidden completely:
**mechanism semantics**. Seven of `CLAUDE.md`'s hardest rules are that one type.

The lesson is part of the register: **a founding set drawn by memory
over-represents the last fortnight**, which is itself a [[Level transfer]] —
generalising one week to "our failures". Reseeding is mechanical or it is
biased.

## The types

| # | type | the tacit claim | the check | [[Enforcement grade]] | instances |
|---|---|---|---|---|---|
| 1 | **Mechanism semantics** | this primitive behaves the way I believe | quote the doc or run the probe — never recall | habitual | a column `REVOKE` cannot subtract from a table `GRANT` (0041) · PostgREST reports an RLS-refused write as SUCCESS, zero rows · `.maybeSingle()` ERRORS on two rows · NFKC decomposes `ำ` and shifts every later offset · `<w:br/>` is a space-less JOIN · an R2 object defaults to `application/xml` · `--read-only` denies npm a writable HOME · SigV4's canonical URI is DOUBLE-encoded (2026-09-18)  |
| 2 | **Span transfer** | evidence at boundary A holds at boundary B | name both ends of what actually ran | **structural** — `npm run claim-check-checks`, 10 fixtures, canaried | Bedrock "end to end" meant `callModel`→AWS, never route→`callModel` (2026-09-18)  |
| 3 | **Level transfer** | what holds of the class holds of this member | name the unit the evidence was collected on, and the unit the claim is about | habitual | "free tier is preemptible" used to rule out one measured model (2026-09-19) · the certificate rule already forbids this — `(candidate × rubric × date)`, "never System One models as a class"  |
| 4 | **Projection as witness** | the rendering reports the fact | did I read the substrate, or a view of it? | habitual | GitHub labels as the transition · `ListFoundationModels` lists models that 403 on invoke · the model picker that did not govern the plan step · a click's state row read as the click's intent  |
| 5 | **Reach** | I looked where I expected, so it is absent | state the reach; a reach not taken is UNKNOWN, never clean | partial — `precheck absent` is structural for SECRETS only; every other reach claim is habitual | `OPS_LOG_DB_URL` "missing" after checking 1 of 35 projects · `SUPERDATA_API` searched for as `SUPA*` · `sandbox-notice.ts` called dead when a DB gate reaches it · a rename swept some sites, not all  |
| 6 | **Instrument liveness** | my check is capable of failing | has it ever gone red? | partial — `canary-checks` calibrates the canary instrument; no general "has it gone red" check | `pgrep -fc` matched its own command line and reported the fleet up (2026-09-18) · a canary that updated ZERO rows · `gap-checkpoint` handles three hooks, settings registers one · seat-identity verify canaried, never wired to a cadence  |
| 7 | **Persistence** | what I established is still true | what could have changed it since? | evidential — `dispatcher` beats land rows (INV-5); nothing refuses a stale claim | dev server's AWS env vs a supervisor restart (2026-09-18) · the dev server died on session restart and nothing reported it · P'Tar's crons died with a machine restart  |
| 8 | **Default semantics** | an absent action or unset value means what I assume | say what the blank DOES, out loud | partial — `env-check` refuses two forbidden names; no general default-semantics check | silence-is-consent imposed a batch constraint the sponsor hit · `no_cap_configured` is UNLIMITED · a blank `KARANT_PROD_PROJECT_REF` turns the production interlock OFF  |
| 9 | **Determinism** | this selection returns the same row every run | is there a tiebreak? | habitual | `caption-run-checks` picks its probe org by `role_rank desc limit 1`, no tiebreak · `whoami`'s ORDER BY tie (0046) · the same tie again for duplicate member rows (0082)  |
| 10 | **Authority** | this control governs this action | who actually decides — and what reads it? | habitual | the `/ask` picker vs `ai_settings` (2026-09-18) · `check_coverage` returning `ready=true` beside an absence reason  |
| 11 | **Attribution** | this work or failure is mine, or theirs | what evidence assigns it? | habitual | both guard failures called pre-existing; both were mine (2026-09-18)  |

| 12 | **Subject drift** | the set a check watches is the set it SHOULD watch | is the subject set DECLARED, or derived from what was observed? | **structural** — `npm run fleet-alarm-checks`, 8 fixtures, canaried by removing the binding | the fleet alarm built its subjects from beats, so a finished EXP-003 task and a retired Daytona body alarmed for four days and neither was a fault (2026-09-20) |

## The grades, and what they say

**2 structural · 3 partial · 1 evidential · 6 habitual.** Ten of twelve checks
are still sentences, which is the honest state of this register: it catalogues
failure types well and enforces almost none of them.

The grade column exists so that is visible rather than assumed. A row with a
prose check is not wrong — prose is the earlier stage of the same thing — but a
register that never records the stage lets arrest pass for completion, which is
the defect it would itself classify.

Anak, 2026-09-20: *"you start off with the prose and just stay there and just
make the prose more complicated by adding prose ... text itself is not
deterministic."* Row 2 is what answering that looks like: the rule written
2026-09-18 as a sentence, realized 2026-09-20 as a command that fails on the
commit which motivated it. It took three versions to bite; the first two were
inert against their own founding case.

**The queue is the habitual rows, cheapest first.**

## What is deliberately NOT here

A term used in two senses in one sentence is a real defect and belongs to
`/semantic-alignment`, not here. A register that absorbs every kind of wrongness
stops discriminating, which is the failure mode of every bias catalogue ever
written.

## The check that makes it an instrument

A typology that explains only its founding cases is a description. The test is
adversarial and mechanical: **draw failures this register was not built from and
see how many land.** First blind draw: 2 caught, 1 partial, 2 missed, and the
misses produced types 1 and 9. Run it again when the register is next touched —
a pass rate that never falls is a sign the drawing is not blind.

⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
