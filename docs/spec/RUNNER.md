# The Karant Runner

How Karant comes to know whether generated code actually runs — without ever
running it.

**Nothing in this file is built.** `docs/spec/FACTORY.md` documents live code;
this one is a design for review. Every schema fragment is a draft.

---

## 0. Superseded for Factory V2, 2026-08-09

**Factory V2 no longer uses a runner.** It runs `npm run lint` and
`npm run build` in Karant's own process, at station 9, on whatever machine
Karant is running on — `src/lib/factory/local-build.ts`.

Why the change: nobody ever registered a runner. Every V2 run therefore carried
a panel reading *"queued — nothing has run and nothing will"*, which is an
accurate sentence about a feature that had never once worked. The registration
ceremony — an ordinary account for the machine, added as a junior with no
projects, a `krnr_v1` token — was the friction that stopped it happening, and
the isolation it bought was not being paid for by anybody.

**The trade is stated plainly.** There is no container now, so `npm install`
runs registry scripts and the generated code runs as whoever started Karant.
That is a reasonable call on a developer's own laptop and it is the call this
project has made; it is refused outright on Vercel, and off by default anywhere
that is not `NODE_ENV=development`. A refusal is REPORTED, never silent.

**What is unchanged:** §7. A zero exit says what some commands returned, never
that the software is correct, and `guards`' `build-result-is-not-a-verdict`
enforces that in the copy.

**Superseded EVERYWHERE as of the same day.** The Factory's gate-5 dispatch was
the last caller and now builds the same way, so the daemon, `/api/runner/*`,
the admin registration panel and `runner-checks` are DELETED. Nothing in the
application queues a `runner_jobs` row any more.

**The schema stays** — `0049`–`0053` and `0059` are applied history and
rewriting that is worse than carrying unused tables. **And so does everything
below**, because the design is still correct: it is the answer for a customer
who needs generated code that cannot reach their filesystem, and §11's sandbox
gate is still the answer for one who cannot run a container. Reinstating it is
a matter of restoring deleted files against a schema that never went away.

What replaced it is strictly weaker in isolation and strictly stronger in
existing. That trade was made deliberately and is recorded here so nobody has
to guess whether it was noticed.

---

## Provenance

| claim | how it was established |
|---|---|
| `test_cases.result` already allows `'not_run'`; `traceability` carries `tor_clauses`, `test_ref`, `result` | read from `0005_typed_tables.sql`, 2026-08-06 |
| The claim/reap queue shape | read from `0015_claim_and_reap.sql`, 2026-08-06 |
| Karant cannot mint a JWT; claims travel in a transaction-local GUC | `0010_agent_claims.sql`, measured 2026-07-31 |
| The revocable-credential shape | `0039`, `0041`, and `scripts/s8-connect-checks.mjs` |
| **Everything in §11c** | **read from Cloudflare's documentation, 2026-08-10. No account, no container started, no egress rule observed refusing anything** |
| Everything under **Proposed** | **not built, not run, not tested** |

---

## 1. Why this exists, and what it is not for

`CLAUDE.md` says it plainly: the deployed product cannot build, test or deploy,
because Vercel has no filesystem and no subprocess. That is a property of where
Karant runs, not a gap in it.

So every artifact the Software Factory produces carries `not run · not tested`,
and every row the corpus yields into `test_cases` carries `result = 'not_run'`.
**That value has been in the `CHECK` constraint since S4.** The schema has been
waiting for something to turn it into `'pass'`.

### The reframe

The temptation is to build a code generator. Resist it. A dozen tools write a
calculator better than this one will, and none of them can do the thing that
matters here:

```
TOR clause   →   requirement   →   acceptance test   →   run   →   verdict
  cited          traceability        test_cases        runner    pass/fail
```

What wins a Thai government acceptance review is not "we built it". It is
**"clause 4.2.1 is satisfied — here is the test derived from it, here is the
run output, here is the commit"**. No coding agent produces that, because none
of them have the TOR indexed with resolvable citations. Karant does.

**Execution is a component of that sentence, not the point of it.**

### Two products, and only one is proposed here

| | what it is | scope |
|---|---|---|
| **Prove what was generated** | install, typecheck, run the suite once, report | **this document** |
| **Build a working application** | generate → run → read failure → fix, twenty times | not proposed; open-ended cost, research-grade |

The second grows out of the first if customers pull you there. Building it
first means owning an agentic loop before you own the thing that verifies it.

---

## 2. What Karant still cannot do, after this ships

This is the section to re-read before writing any copy.

- **Karant still does not execute anything.** A runner does, on hardware the
  customer operates. Karant dispatches a job and records what came back.
- **Karant cannot verify the runner told the truth.** It records the runner's
  identity, the commit, and the raw output, and attributes the claim to it.
- **A green suite does not mean the software is correct.** It means those tests
  passed. Whether they were derived faithfully from the clause is a human
  judgement and always will be.
- **A green suite does not mean the TOR is satisfied.** That is the sentence
  this product exists to be careful about, and a runner makes it easier to say
  carelessly, not harder.

---

## 3. Four ways to get an execution environment

| | where code runs | corpus leaves your control | latency | verdict |
|---|---|---|---|---|
| **A** WebContainers, in the browser | the reader's tab | no | seconds | Node-only, no native modules, needs COOP/COEP site-wide, commercial licence. **Rejected: too narrow** |
| **B** Managed sandbox (E2B, Modal, Daytona, Cloudflare Sandboxes) | a third party | **generated code does — a new sub-processor. The corpus does NOT** | seconds | **GATED AND BUILT** — except the vendor call itself. §11, and §11c for Cloudflare |
| **C** The client's own CI | infrastructure they already audit | no new party | minutes | good for regression later; wrong for a gate a person is waiting on |
| **D** Self-hosted runner | a machine the customer operates | **no** | seconds | **This document** |

**D is the default and B is the opt-in.** D wins on the axis that decides it for
this corpus — NDA-bound Thai government documents never reach a party the
customer has not contracted with — and it is less work than it looks, for the
reason in §4.

B is planned alongside it because not every customer has ops capability, and a
product that requires you to operate a Docker host excludes the smaller software
house entirely. **Nothing of it is built.** `0049` added a `transport` column
with `'sandbox'` as a permitted value and that is the entire extent of it — no
dispatcher, no provider notice, no acknowledgement gating. §11 describes what it
must be, not what it is.

Corrected 2026-08-07: this table said "Also built", which was written when the
decision was taken and never revisited when the work stopped at the schema. A
spec that claims a feature exists is worse than one that omits it, because
nobody goes looking.

Corrected 2026-08-10: row B's third column said the corpus leaves your control,
and **§6 and §11 both say the opposite** — only generated code and generated
tests enter the container, and §11 calls that "the one to break the build over".
The table was overstating the disclosure by a wide margin: what a customer is
being asked to accept is that *code written from their TOR* runs on a third
party's machines, not that their documents are shipped there. Two sections of
one document disagreeing about the central question of an option is how an
option gets rejected for the wrong reason.

---

## 4. The runner is a credential you have already built

`0039`/`0041` shipped a credential that a person issues for themselves, that
heartbeats, that **fails closed** when it cannot reach Karant, and that an admin
can revoke with the revocation actually reaching a machine nobody can walk over
to. `connect-checks` proves the secret column is unreadable.

**A runner is that credential pointed the other way.** Same issuance with a
password step-up, same revocation, same heartbeat, same fail-closed default:
a runner that cannot reach Karant stops, rather than running unsupervised.

Reuse it. Do not invent a second credential shape.

### The principal problem, and how `0010` already answered it

Karant **cannot mint a JWT**. Measured 2026-07-31: ES256 signs every access
token and its private half never leaves Supabase; the legacy HS256 secret is a
service-role minting oracle and is banned. So a runner cannot be handed a
purpose-built token with runner claims in it.

`0010`'s answer is the one to copy: **claims travel in a transaction-local GUC
(`karant.claims`), and every policy that reads them is `RESTRICTIVE`** — of the
form `not is_runner() or <narrower predicate>`. Nothing anywhere grants a right
because `is_runner()` is true. So a forged GUC **costs its forger access and
cannot buy any**.

### One addition the agent did not need

A GUC that can only subtract means **the ceiling is whatever the underlying user
could already reach.** For the agent that is acceptable: an agent is scoped to a
run inside a project its operator can see.

A runner must not be able to read the corpus at all. So the ceiling itself has
to be low:

> **A runner's underlying identity is a purpose-made org member with role
> `junior` and NO project assignments.** `visible_project_ids()` returns `{}`
> for it, so every corpus policy yields nothing **even if the runner never
> engages the cage**. The GUC narrows further; it is not what makes this safe.

That distinction is the whole security story. Write it into the migration
header, not just here.

---

## 5. The job queue is a queue you have already built

`claim_next_document` (`0015`) is the pattern, and it should be copied almost
literally:

- `for update skip locked`, so two runners take **different** jobs rather than
  one waiting on the other's lock
- oldest first, so a project does not starve behind a newer one
- `attempts < karant_max_attempts()` — five, then the job is `failed`
- `claimed_at` set on claim, and a **reaper** that releases stale claims,
  increments `attempts`, and records `last_error`

`0015` also contains the line to imitate in spirit:

> `-- An agent reads the corpus; it does not build it.`
> `if is_agent() then raise exception ...`

The mirror image belongs in the runner's claim function: **a runner builds; it
does not read.** Anything that is not `runner_jobs` refuses it outright.

---

## 6. What the runner may do, and what it must never do

Running model-written code is the most dangerous thing this product will ever
do. The rules are not negotiable and belong in the reference implementation, not
in documentation.

**The runner receives:** a job id, a source archive (the ZIP the factory already
builds), and a signed upload URL for its result. Nothing else.

**The runner never receives:** the corpus, a Supabase key, an R2 key, a model
API key, or any customer credential.

| rule | why |
|---|---|
| **No network egress while generated code RUNS** — see the amendment below | model-written code with internet access inside a customer network is the thing this design exists to avoid |
| **Disposable per job** | no shared volume, no reused container, no cache that one job can poison for the next |
| **Hard wall-clock and memory caps** | a killed job is a *result* — `failed`, with the output so far — never a hang |
| **One job shape only**: install · typecheck · test · report | no deploys, no migrations, no shell. The moment it does arbitrary things you operate a remote code execution service inside your clients' networks |
| **The corpus never enters the container** | only generated code and generated tests do. This single rule closes the NDA question |

**Non-negotiable:** the runner is not a general-purpose agent. If a future
requirement needs it to do something else, that is a new job type with its own
review, not a flag on this one.

### Amendment, 2026-08-20 — the job shape is `install · lint · build`

**§12 said there were two shapes. There were three, and two of them were in this
section.** The table above declares `install · typecheck · test · report`; the
2026-08-08 amendment below it runs *"`npm run build`, then `npm test`"*; and
`local-build.ts`, the only thing that has ever actually run, does
`install · lint · build`. A document disagreeing with itself inside one section
is how a reader ends up trusting whichever half they read first.

**Decided: `install · lint · build`.** It is what runs today, and the two steps
being dropped are dropped for reasons rather than for convenience.

| step | kept? | why |
|---|---|---|
| **install** | yes | dependencies resolving is a real result. §6 measured 106 packages to exit 0 |
| **lint** | yes | already runs, and it is skipped when the manifest does not declare it rather than failing a project that has no linter |
| **build** | yes | the strongest honest signal this product can obtain without running the software. `next build` exit 0 is what `local-build.ts` exists for |
| ~~typecheck~~ | **no** | subsumed. `next build` runs `tsc` for the framework the factory actually emits, so a separate step reports the same failure twice and, worse, reports it as two independent confirmations |
| ~~test~~ | **DEFERRED, not dropped** | see below |

**Why `test` is deferred and what would bring it back.** Karant generates the
tests (`0048`), so running them means running a model's tests against the same
model's code. `RUNNER.md`'s own build order already names the hazard: *"if the
generated tests are not faithful to the clauses, a runner just produces
confidently green nonsense, faster."* Every `run_tests.result` is `not run`
today, and that is an honest state.

When it returns it must satisfy `CLAUDE.md`'s runner rule at the point of
reporting: the result names that it was the **generated** suite, on which
machine, at which commit — *"TC-007, derived from clause 4.2.1, passed. Whether
it tests the clause faithfully is a human judgement."* A `tests: 14/14` with no
such qualifier is the single most misleading thing this product could emit.

**The shape is RECORDED, not merely decided.** `JOB_SHAPE` in
`src/lib/factory/local-build.ts` is the list, and it is written into the first
lines of `build.log` — which travels in the archive and outlives every screen.
A reader finding no `npm test` in a log cannot otherwise tell whether the suite
passed silently, was skipped, or was never part of the job; an absent line
renders three different facts identically. §12's requirement was *"either they
converge on one shape, or whatever dispatches a job records which of the two
ran"* — this does both, because converging today does not stop a second shape
existing later.

---

### Amendment, 2026-08-08 — the install phase has network, the run phase does not

This section originally said *no network egress from the container*, full stop,
and §12 listed the consequence as undecided. It had to be decided, because
`--network=none` with `npm install --offline` and no warm cache cannot resolve
`next`, `react` or anything else — so a generated repository could never
install, and **every job failed at step one for a reason that had nothing to do
with the code**.

The job now runs as two disposable containers:

| phase | network | what it does |
|---|---|---|
| 1 install | **on**, plus `--ignore-scripts` | resolves dependencies into a named volume. `--ignore-scripts` matters precisely because this is the phase with egress: a `postinstall` hook is arbitrary code from the registry |
| 2 build + test | **`--network=none`** | `npm run build`, then `npm test`, over the tree phase 1 produced |

**What §6 was protecting is intact: model-written code never executes with
network access.** What changed is that *resolving* a dependency is no longer
treated as the same act as *running* one. Vendoring remains safer and remains
more work; this is the honest interim and it is written here rather than
discovered later in a flag.

Two things were measured while building it, and both are container flags rather
than anything about the code:

- **`--read-only` denies npm a writable home.** `npm install` fails with
  *"Log files were not written due to an error writing to the directory:
  /root/.npm/_logs"* and exits non-zero on a project that installs perfectly
  well. `HOME` and `npm_config_cache` now point inside the tmpfs.
- **`npm run` output must not be scraped to detect a script.** Grepping that
  listing matched nothing, so a project with a working `build` script was
  reported as having none and the job passed **by doing nothing at all**. A
  green run that ran nothing is the worst answer a runner can give. The
  manifest is parsed instead.

Verified 2026-08-08 against the repository from run `7450ad44`: phase 1
installed 106 packages, phase 2 ran `next build` to exit 0 with
`--network=none` and `--read-only`.

**Phase 1's egress is wider than it needs to be, and Docker is the reason.** A
container's network is on or off; there is no `--network=registry-only`. So
`--ignore-scripts` carries the whole weight of a phase that can reach anything.
A platform with hostname-level egress control could make phase 1 reach the
registry and nothing else — strictly tighter than what is written above, and it
is the one place where option B would be *safer* than D rather than merely
easier. §11c.

---

## 7. The honesty rule, amended

`CLAUDE.md`'s "Never claim completion" table stays. It gains precision rather
than exceptions, and **the amendment ships in the same change as the runner** —
not afterwards.

| never write | write instead |
|---|---|
| "All tests pass" | "14 of 14 passed on runner `hq-01`, commit `a3f2c91`, 2026-08-07 — raw output attached" |
| "It works" | "The suite passed. Nobody has used it." |
| "Clause 4.2.1 is satisfied" | "TC-007, derived from clause 4.2.1, passed. Whether it tests the clause faithfully is a human judgement." |

Every claim names **who executed it, on what commit, when** — because Karant did
not, and a product whose entire thesis is provenance must not launder someone
else's assertion into its own.

`no-overclaim` in `guards.mjs` already scans for this class of sentence across
149 files. It needs the new vocabulary before the first result renders.

---

## 8. Where it sits in the eight gates

No new gate. Gate 5 gains a state.

| gate | today | with a runner |
|---|---|---|
| 3 Prebuild | writes what Validate *will* check | **also writes `run_requirements` + `run_tests`, `result='not_run'`** |
| 4 Build | produces the artifact | produces the repo, tests included |
| 5 Validate | asserts properties of the bytes | **dispatches a job; awaits a runner; updates each `test_cases.result`** |
| 6 Release | download | download **plus a clause → test → verdict matrix** |

Gate 5 becomes genuinely asynchronous. The page shows *awaiting a runner*, which
is the first honest use of a live indicator in this product: something really is
happening elsewhere. The existing fork — *fix the input* / *try again* — is
already the right shape for a failing suite.

**Absence of a runner must read as absence of a runner**, never as a pass. A run
with no runner registered stops at gate 5 and says so.

---

## 9. Schema — `0049`, applied 2026-08-06

**Not written.** Drafts only.

```sql
create table runners (
  id            uuid primary key default gen_random_uuid(),
  org_id        uuid not null references orgs(id) on delete cascade,
  label         text not null,
  -- Same shape as mcp_connections. NEVER a table-level grant on this table:
  -- enumerate the readable columns so the secret is excluded by never being
  -- included. 0041 is the migration that learned this the hard way.
  refresh_token text not null,
  registered_by uuid references auth.users(id),
  last_seen_at  timestamptz,
  revoked_at    timestamptz,
  created_at    timestamptz not null default now()
);

create table runner_jobs (
  id           uuid primary key default gen_random_uuid(),
  org_id       uuid not null references orgs(id) on delete cascade,
  run_id       uuid not null references runs(id) on delete cascade,
  runner_id    uuid references runners(id),
  state        text not null default 'queued'
               check (state in ('queued','claimed','done','failed','abandoned')),
  source_key   text collate "C" not null,     -- the factory's ZIP
  attempts     int not null default 0,
  claimed_at   timestamptz,
  -- Capped like run_events.payload: this rides Realtime, and a test suite can
  -- produce megabytes. The full log goes to R2 by reference.
  summary      jsonb not null default '{}'::jsonb,
  log_key      text collate "C",
  last_error   text,
  created_at   timestamptz not null default now(),
  ended_at     timestamptz,
  constraint runner_jobs_summary_small check (pg_column_size(summary) < 8192)
);
```

Plus, mirroring `0015`: `runner_claim_job()` with `for update skip locked`,
`runner_post_result()`, `reap_stale_runner_jobs()`, and `karant_max_attempts()`
reused rather than re-declared.

Plus `is_runner()` — `karant_claims() ->> 'runner_id' <> ''` — with **its own
`SET search_path`**, because `0044` measured what happens to a `LANGUAGE sql`
helper without one, and every RESTRICTIVE policy will call it.

Every new routine, and the migration ends with `select
karant_lock_down_routines();`.

### Requires a decision — touches `0001`–`0038`

| change | why |
|---|---|
| `test_cases.result` written by a runner | today nothing writes it; needs an INSERT/UPDATE policy that a runner can satisfy and a person cannot forge |
| `traceability.result` rolled up from tests | same |

Neither should be written until raised.

---

## 10. The reference runner

One Node daemon, no framework. Roughly:

```
loop:
  POST /api/runner/claim        → job or nothing
  download source archive       → signed GET, the factory's ZIP
  docker run --network=none --memory=512m --pids-limit=256 \
             --read-only --tmpfs /tmp <image> /entrypoint.sh
  POST /api/runner/result       → summary + signed PUT of the full log
  heartbeat                     → so revocation reaches this machine
```

It is deliberately boring. The interesting decisions are all in §6, and none of
them are the daemon's to make — they are the container's flags and the image's
contents.

**It fails closed.** No claim, no work. Cannot reach Karant, stop. Cannot verify
its own revocation, stop. An expired credential that silently returns *no jobs*
would present as "the factory is quiet" — the same class of error as an expired
MCP token reporting an indexed corpus as empty, which cost 2,485 minutes in
August and said nothing anywhere about why.

---

## 11. Option B — a managed sandbox, behind an acknowledgement

E2B, Modal and Daytona all solve execution in an afternoon. The engineering is
not the question; the disclosure is.

**What it buys:** sub-second starts, any language, no hardware to operate, no
image to maintain. A customer with no ops capability gets a working factory on
the day they sign up.

**What it costs, stated plainly and not softened:** generated code derived from
a client's TOR executes on a third party's machines. For a Thai government
delivery the answer to that is often *no* — and the customer, not Karant, is the
one who has to be able to say yes.

### So it is gated the way a model provider is

`0006` and `0023` already built this exact mechanism for AI providers:
`provider_acknowledgements`, `PROVIDER_NOTICE_VERSION`, an append-only audit,
and a write path that **cannot separate the acknowledgement from the setting** —
`set_ai_model_acknowledged()` is one function precisely so nobody can enable a
provider without recording that somebody accepted its notice.

The sandbox transport reuses it, unchanged in shape:

- a new provider entry with its own notice text and version
- **off by default for every org**, including new ones
- an admin turns it on and the acknowledgement is recorded in the same statement
- **the notice version is checked at dispatch, not only at enable.** A notice
  that changes after somebody accepted it re-gates the feature rather than
  riding on a consent given to different words
- **an acknowledgement is never withdrawn, and §11 was wrong to say it could
  be.** `provider_acknowledgements` (0023) has no `withdrawn_at` and should not
  gain one: it records that somebody read a specific text and agreed to it, and
  that is a fact about a moment. What actually stops a sandbox is REVOKING THE
  RUNNER — which exists, and already reaches a machine nobody can walk over to.
  Bumping the notice version is the other lever, and it re-gates the feature
  until somebody agrees to the new words. Corrected 2026-08-07

### One transport, one interface

`runner_jobs` does not change. A sandbox dispatcher claims a job through the
same `runner_claim_job()`, subject to the same `skip locked`, the same attempt
ceiling, the same reaper. What differs is only *what executes* — and the rules
in §6 apply identically:

> **The corpus never enters the container.** Only generated code and generated
> tests do. That rule is what makes B survivable at all, and it is the one to
> break the build over.

A job's result records **which transport ran it**, because "14 tests passed" and
"14 tests passed on a third party's machine" are different sentences to a
government reviewer, and §7 requires naming who executed.

### What is still true

A customer who wants nothing leaving their network runs D and never enables B.
A customer who cannot run D gets B and accepts a disclosure. **Neither is a
downgrade of the other**, and the interface must not present B as the easy path
— the default stays D.

## 11b. Correction: step 1 does not write `test_cases`

This document originally routed generated tests into `test_cases` and
`traceability`, because those tables already carry `result`, `tor_clauses` and
`test_ref`. **That was wrong**, and the reason is `docs/spec/FACTORY.md` §9
arriving through a different door.

Those tables hold what the **corpus** says: `write_test_cases()` populates them
from a delivered test-report spreadsheet, and an acceptance review reads them as
the client's own evidence. A generated row there is an AI draft made
indistinguishable from a vendor's record, in the table a reviewer trusts.

Two further reasons, either sufficient alone:

* `write_test_cases()` opens with `delete from test_cases where document_id =
  ...`. Generating into it would **destroy** rows extracted from that document.
* `test_cases.document_id` is `NOT NULL`. A generated test belongs to a RUN —
  it is derived from clauses across several files — and naming one as its parent
  would be a lie the schema enforces.

`0048` adds `run_requirements` and `run_tests` instead. The **vocabulary is
shared deliberately**: `run_tests.result` uses the same five values as
`test_cases.result`, verified against `pg_constraint` by
`requirements-checks`, so the day a runner turns `'not_run'` into `'pass'` a
generated suite and a delivered one can be read side by side.

---

## 11c. Cloudflare Sandboxes as the option-B vendor

**Moved to `prompt/cloudflare-runner.md`, 2026-08-10.** It grew a UI design and
a measurement plan, and a spec that exists in two files is a spec that drifts.

What stays here is the sentence that decides where it belongs: **Cloudflare is a
vendor in row B, not a fifth option.** It passes `0053`'s gate exactly like E2B
or Modal, the default stays D, and §6 and §7 apply to it unchanged.

Two findings from that work belong in *this* document because they are about the
Docker design rather than about Cloudflare:

- **Phase 1's egress is wider than it needs to be**, and Docker is why — see the
  amendment in §6.
- **The two things called "build" in this system run different commands.**
  `local-build.ts` runs `npm run lint` and `npm run build`; §6 defines the
  runner's shape as `install · typecheck · test · report`. Nothing reconciles
  them, and a control that routes between destinations while calling both
  "build" would report a lint pass where a test run was expected. §12.

---

## 12. What this document does not decide

- Which container image, and who maintains its pinned toolchain.
- ~~Whether `npm install` is allowed at all, or whether the factory must vendor
  dependencies into the archive.~~ **Decided 2026-08-08** — install has network
  and `--ignore-scripts`, execution has none. See the amendment in §6. Vendoring
  is still the safer answer and is still more work.
- What happens to a job whose run is deleted mid-flight.
- **Which sandbox vendor, if B is ever dispatched.**
  `prompt/cloudflare-runner.md` reads Cloudflare in detail because somebody
  asked; that is a survey, not a selection. E2B and Modal have not been read to
  the same depth, and a comparison written from one vendor's documentation is
  not a comparison.
- ~~**Which job shape a runner runs, now that there are two.**~~ **DECIDED
  2026-08-20 — and there were THREE, two of them inside §6.** The shape is
  `install · lint · build`; `typecheck` is subsumed by `build`, and `test` is
  DEFERRED because running a model's tests against that model's code is close to
  circular and this document's own build order names the hazard. It is also
  RECORDED — `JOB_SHAPE` is written into the head of `build.log`, so a result
  read later says which steps were attempted rather than leaving a reader to
  infer it from which ones appear. See the amendment in §6. Adding a second
  shape is still a §6 amendment, not a flag.
- Whether a runner may be shared across orgs. **Default no** — one runner, one
  org, until somebody argues otherwise with a threat model.
- How the clause → test → verdict matrix renders. That is a `/factory` design
  question and deserves its own review.

---

## Build order

1. ~~**Generate traced acceptance tests. No runner, no infrastructure.**~~
   **Done 2026-08-06.** `0048` applied — and NOT into `test_cases`/`traceability`
   as this document first said, see §11b. Wired into **gate 3**, which now does
   what `GATES` has declared since it was written: `costs: true`. The clause →
   requirement → test matrix renders on the run page with every verdict
   `not run`. `npm run requirements-checks`: 17/17.
   Valuable on its own — a human can run them, and the clause → test matrix is
   what a reviewer actually wants. **It is also the honest test of the whole
   idea:** if the generated tests are not faithful to the clauses, a runner just
   produces confidently green nonsense, faster.
2. ~~**`0049`**~~ Applied 2026-08-06 — `runners`, `runner_jobs`, `is_runner()`,
   `runner_claim_job`, `runner_post_result`, `reap_stale_runner_jobs`.
   `npm run runner-checks`: 20/20, behavioural. Neither `0001`–`0038` item was
   needed after all: §11b moved generated tests to `run_tests`, which 0048
   already grants a runner somewhere to write.
3. ~~**The reference runner (D)**~~ **Written 2026-08-08.** `runner/index.mjs`
   claims, downloads, executes in two phases, uploads its log and posts back.
   `0059` added `runner_job_log()` because 0049's `runner_post_result` accepted
   a `p_log_key` VERBATIM — a runner could have named an object in another
   org's namespace and had Karant sign a read of it and render it as this job's
   log. The key is derived from the job's own org and run now, and
   `runner_post_result` no longer writes it at all.
   **Not yet exercised end to end:** registering a runner needs an ordinary
   account for the machine, which nobody has created. The two container phases
   were verified directly against a real generated repository.
4. ~~**The sandbox transport (B)**~~ Gated 2026-08-07, `0053`. Same
   `runner_jobs`; `runner_claim_job` refuses a `sandbox` runner outright unless
   the org has acknowledged, and dispatch additionally requires the CURRENT
   notice version. **The vendor call itself is not written** — an E2B or Modal
   integration against an account nobody has is speculation, and the half that
   matters is the gate. `runner-checks` proves a sandbox is refused
   unacknowledged and claims once agreed.
5. ~~**The honesty amendment**~~ **Shipped with 3, 2026-08-08.** `no-overclaim`
   gained the runner-era vocabulary — *it builds*, *compiles cleanly*, *runs
   correctly*, *tests are green*. And a second guard,
   `runner-result-names-who`, catches the opposite failure that no word list
   can: copy that is technically neutral and still attributes the result to
   nobody. Both canaried.
6. **Gate 5 goes asynchronous**, and the matrix lands on `/factory`.

Step 1 is where to start, and it is worth shipping even if steps 2–5 never
happen.

---

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```
