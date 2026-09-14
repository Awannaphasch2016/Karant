# The Daytona runner — Phase 2, proposed

**A PLAN, NOT A BUILD.** Nothing here exists. Written 2026-09-13, after Phase 0
passed on Daytona and failed on Cloudflare. It proposes; `CLAUDE.md`'s working
agreement says anything touching more than three files gets a written plan
first, and this touches considerably more.

**This file is TRACKED on purpose.** `prompt/cloudflare-runner.md` holds seven
findings' worth of measurement and is gitignored, so it exists on one laptop and
issue #152 links to a file nobody else can open. That mistake is not repeated
here.

---

## 0. What is settled, and what it cost to settle

| | |
|---|---|
| **Cloudflare is not the venue** | five shapes, both SDK lines. `sandbox-sdk` #844 plus a second defect — `outbound` handlers are never invoked at all. Reported upstream |
| **Daytona is** | `domain_allow_list="registry.npmjs.org"` → `npm install` exit 0 in **577 ms**; `network_block_all=True` → the same install fails `EAI_AGAIN`. Denials are REFUSALS, and DNS is genuinely blocked |
| **The ceremony is gone** | no machine to register, no `krnr_v1` token, no ops capability asked of anybody. That is the specific thing that killed the runner in `2bfd2ac` |

Phase 0 rows still open: the DNS attempt (needs a domain whose authoritative log
somebody reads) and the derived allowlist (needs one real generated repo — a
task, not a blocker).

---

## 1. The original Phase 2 no longer fits, and that is the main finding

`prompt/cloudflare-runner.md` §6 Phase 2 says *"restore the dispatcher"* — the
daemon, `/api/runner/*`, the admin registration panel, `runner_jobs` as a
claim/reap queue. **All of that existed because a runner was a MACHINE somebody
owned.** A pull-based queue is how you reach a box you cannot call.

Daytona is called, not registered. There is nothing to claim a job, because
Karant makes the request. **So the queue is not the design any more, and
restoring it verbatim would rebuild the friction §0 says killed the first
attempt.**

### And a background runtime already exists, unused

`src/app/api/inngest/route.ts` is wired, excluded from middleware, and carries
`maxDuration = 300`. It registers `platformProbe`, `concurrencyCanary` and
`deployedProbe` — **probes and canaries, nothing in production.** A build that
outlives a request already has a home, and no daemon needs restoring to get one.

---

## 2. The proposal

**One line changes in the product.** In `v2-run.ts`, at the `buildLocally` call
(line 1165 on 2026-09-14 — it has already moved once from 992, so grep for the
call rather than the number):

```ts
build = dispatch.dispatch ? await buildLocally(stored) : { state: "skipped", … }
```

becomes a choice of venue behind the same interface. That line is where **both**
machines meet — `api/chains/walk` calls the same `runStation` — so a chain and a
single run get the venue by the same route, and the per-line decision your
`requirement_discovery → feature_development → documentation` example needs
falls out for free: a line with no repository to build simply does not ask.

Everything else is plumbing behind it:

| piece | what it does |
|---|---|
| `src/lib/factory/daytona-build.ts` | creates a sandbox with `domain_allow_list`, uploads the files, runs `install · lint · build`, returns the SAME shape `buildLocally` returns, deletes the sandbox in a `finally` |
| an Inngest function | owns the wall-clock. Karant emits an event; the function builds and writes the result back |
| a `runner_jobs` row | written per build **for observability, not for dispatch** — `/pane` already renders these rows and would light up for free |
| `0053` acknowledgement | Daytona is a SUB-PROCESSOR. Off by default for every org, notice version checked **at dispatch**, not only at enable |

**The result shape is the contract.** `buildLocally` returns `{state, phase,
exitCode, log, reason}` and `v2-repo.ts` reads `build.log` to choose which
AI-draft banner the archive carries. A Daytona build that returns the same shape
inherits all of that, including `AI_DRAFT_BANNER_BUILT` becoming reachable in
production for the first time.

---

## 3. Open decisions — named, with a recommendation each

**1. Does a `runners` row exist for Daytona?**
`0049` assumes a registered machine with a `refresh_token` and a heartbeat. A
managed vendor is not a machine. *Recommend:* no `runners` row; write
`runner_jobs` only, with a null runner and the vendor in a column. If that will
not fit `0049`'s constraints, one synthetic row per org — decided out loud, not
worked around.

**2. Synchronous or Inngest?**
*Recommend Inngest.* A 577 ms install is not the case to design for; a real
generated repository installed 106 packages under Docker. Vercel's request
budget is not where that belongs, and the runtime is already there and proven.

**3. Where does `DAYTONA_API_KEY` live?**
*Recommend:* server environment only, never `NEXT_PUBLIC_`, and **never reachable
from the agent path** — `src/lib/agent/session.ts` is the only way the agent
touches Postgres and this key must not become a second door. `env-check` should
fail if it appears anywhere the agent can read.

**4. What does the allowlist contain?**
*Recommend:* derive it before shipping, not after. §5: *"npm reaches CDN hosts,
and any package carrying a native binary fetches a tarball from elsewhere.
Too narrow presents as A BROKEN REPOSITORY, not as a blocked request."* One real
generated repo, denials logged, list pinned **with the date**.

**5. Does the org choose a venue per run?**
`prompt/cloudflare-runner.md` §3 designs a three-state selector — `none` ·
`local` · `sandbox` — and that design is unchanged by the vendor. *Recommend:*
ship it as designed, with `sandbox` absent rather than disabled where the org
has not acknowledged.

**6. Tier.** Measured on the current account: a sandbox with no network
parameters is **already filtered**, which is Daytona's documented Tier 1/2 gate.
*Recommend:* confirm which tier this account is on before building, because
Tier 3/4 changes the default to open and the containment then depends entirely
on the parameter being set correctly every time.

---

## 4. What must ship in the same change, not after

`RUNNER.md` §7 is explicit, and §5 of the Cloudflare document repeats it:

- **`runner-result-names-who` has to be written again.** It was deleted with the
  runner and it catches the failure no word list can — copy that is technically
  neutral and still attributes the result to nobody.
- **`build-result-is-not-a-verdict` survived and still passes.** Do not rewrite
  it; extend around it.
- **Both canaried.** Break each on purpose, watch it go red, put it back.

And the three sentences that stay true however well this works: **Karant still
executes nothing itself**; it **cannot verify the sandbox told the truth**; and a
green build proves those commands returned zero, **not that the software is
correct and not that the TOR is satisfied**.

---

## 5. What this is worth if it stops early

| stops after | what you have |
|---|---|
| **the allowlist derived** | a pinned, dated list and a measured cost per build. Cheap, and it is Phase 0's last open row |
| **`daytona-build.ts` alone** | a venue that works from a script, with no UI and no org gate. Useful to a developer, shippable to nobody |
| **+ the `0053` gate** | shippable — an org opts in, a run builds in a container, the result names who ran it |
| **+ the §3 selector** | the product feature: a person chooses, per run, and the honest default is `none` |

Phase 0 is done. **Everything above is new work and none of it is started.**
