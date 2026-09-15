# Report handles — the registry

One line per published report, minted under
[preferences/report-handles.md](../../preferences/report-handles.md). A handle is
**never reused**, including after its report is answered and closed, so a stale
reference resolves to the right dead page rather than to a live wrong one.

Append at the bottom. Check this file before minting.

| handle | report | published | address |
|---|---|---|---|
| `AC` | Two positions are unclaimed — the coordination-interface survey: piggyback ranking, the confirmed gaps, and the steal list | 2026-09-01 | https://claude.ai/code/artifact/5fadca29-2a05-4017-b079-38f65e5ab07d |
| `BZ` | The hole in Buzz is Karant-shaped — the approval gate Buzz has not built, its closed event vocabulary, reaching into a live session, and what survives the switchability test | 2026-08-31 | https://claude.ai/code/artifact/311b6bc1-a5d5-4048-af8c-451a61b9c894 |
| `CO` | Local search and what it hid — answering three critiques of my reasoning, the unnamed read-write race, conflict resolution as the superset, an audit of unreported work, and where maturity ladders belong | 2026-08-31 | https://claude.ai/code/artifact/fab7a2e5-da70-4525-a4e1-10a93e52ccd6 |
| `CP` | The agent lanes, observed — the coordination control pane's observation rung: every run with its why, branch, ChangeWork unit and report handle | (standing, from 2026-09-01) | https://claude.ai/code/artifact/d6426abc-5c45-45f6-bc2a-9042b189bb7b |
| `DS` | The rule that made partial answers impossible — silence is no longer consent, the kernel's gradient, deadlock versus incoherence, the DSL's missing performer, and the surface built into the product | 2026-08-31 | https://claude.ai/code/artifact/3e82e575-70c5-4f6a-80c0-8dcffc63021b |
| `FT` | Four things that report themselves wrong — the dead labels, two laps, the capture that captured nothing, written against a guess | 2026-08-31 | https://claude.ai/code/artifact/ed0e6dda-8b79-48e2-955b-6f2ec1457e48 |
| `HK` | The programs that run when nobody asked — what the automatic programs are, what one real captured payload proved the documentation got wrong, and how parallel workers should settle disagreement | 2026-08-31 | https://claude.ai/code/artifact/a164c1dd-bacb-49dc-ad17-05d3554ca043 |
| `HR` | What actually holds when the session ends — the harness counted by what makes it happen, and the ladder toward a second developer | 2026-08-31 | https://claude.ai/code/artifact/4a010ff1-b9db-4b97-a857-0218d0d58680 |
| `IN` | Working from a phone — the machine's hard timeout, scheduled work that survives it, the Slack channel, and when the board should refresh | 2026-08-31 | https://claude.ai/code/artifact/50b62d68-b569-4ce7-b177-f156fa6c8bb7 |
| `LI` | You are protecting the wrong asset — the licence answer for the rental model, the one act that would invert it, three deadlines that pass silently, and a challenge to the premise | 2026-08-31 | https://claude.ai/code/artifact/fd078163-093d-4f36-a50e-92ba5cb387b0 |
| `DO` | The Thursday demo-ops pack — objection map (https://claude.ai/code/artifact/d84e0035-63e0-4fd5-94b4-00cbadfc93d1) · arc read (https://claude.ai/code/artifact/e9b89de8-a7d2-449f-b1cf-dd1d15d5ae92) · leave-behind draft (docs/reports/demo-leave-behind.md, his to edit) | 2026-09-01 | (three artifacts, one handle) |
| `MB` | The Move Board — the standing lens view, republished every lens run | (standing, from run 1) | https://claude.ai/code/artifact/0d0a2c00-fa1e-415a-8966-a64df558b6be |
| `MX` | Open carrier, closed engine — the Buzz spike's observations, the two components that disagree about approvals, the capability map, and the three combinations with their costs | 2026-09-01 | https://claude.ai/code/artifact/1471dc04-c3e7-4adf-8e5e-26d631c58957 |
| `OX` | The outreach pack — the master explainer (https://claude.ai/code/artifact/7403cd9b-5f58-454f-9389-412018cc223b) and the Chris one-pager, print-to-PDF ready (https://claude.ai/code/artifact/8d9ccd3c-dba2-48c9-bfec-46991114def1); sources in docs/outreach/ | 2026-09-01 | (two artifacts, one handle) |
| `WF` | Sixteen workflows are already running here — the census, the six-rung ladder, the identification test and mapping method, and the declared line nothing executes | 2026-09-01 | https://claude.ai/code/artifact/075c3fe2-cb3c-45f5-9327-5ca1689e2e56 |
| `WG` | Work Graph — Shared View, reconstructed on demand | (standing) | https://claude.ai/code/artifact/ba107910-26bb-4ea9-95b6-80db65e0477d |

Sources live in `docs/reports/` and build with `docs/reports/build.sh <handle> "<title>"`.
They lived in the session scratchpad until 2026-08-31, when it was cleaned
mid-report and every source vanished; the published copies survived, so nothing
was lost to a reader, but no published report could be updated from its source
and the shared stylesheet had to be recovered by fetching a published page back
out of the host's wrapper. A deliverable's source belongs with everything else
that must survive a machine.

`MB` and `WG` are recorded retroactively: both predate the handle rule and
neither prints its handle on the page yet. They are listed so the two addresses
are reserved and cannot be minted for something else.

## RD — The Road-Session Digest · 2026-09-01
- https://claude.ai/code/artifact/b4cf1ce1-164f-472c-9c05-1ba91ee7810c
- source: docs/reports/rd-body.html · items RD-1…RD-6 (Daytona, hosting verdict, LICENSE, #94-#96, fleet, client tenancy)
- CL reserved: client-org tenancy report, publishing next

## CL — Client Tenancy, Provisioned · 2026-09-01
- https://claude.ai/code/artifact/2ba228be-cd26-4ba5-a6ee-b17136b7f86b
- source: docs/reports/cl-body.html · CL-1 tenancy rows · CL-2 authority model · CL-3 invitation sequence · CL-4 ask-routing gap

## GP — The Gap Ledger, Readable · standing · 2026-09-01
- https://claude.ai/code/artifact/4187dc8a-b64f-4291-8cf8-c0d09de86e80
- source: docs/reports/gp-body.html · regenerate: node scripts/gap-report.mjs → build.sh gp

## Y1 — Yuanta Demo Pack · 2026-09-01 (demo 09-02 11:00 BKK)
- plan: https://claude.ai/code/artifact/2575d0de-1046-485c-91e9-830d40dba195
- sources: docs/outreach/yuanta/{demo-plan,objection-map,discovery-questions}.md · milestone Y1

- **ORC** — "the ops-project credential" (2026-09-12): the single gate on the
  shared-record line; ORC-1 asks how the `anak-ops` connection string reaches
  an apply — by Anak running it once, by an owner string in Doppler, or by a
  restricted role.

- **MMP** — "the multi-machine path" (2026-09-13): the modulation path from one
  body to many, as a `path`-mode projection. MMP-1…MMP-9 are its steps; each is
  independently vetoable and a path accepted to step N stops at step N.
