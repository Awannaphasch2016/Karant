# speed_to_lead — Andres Povis's outbound caller, mapped onto the eleven-station line model

⚠ AI draft · not run · not tested · not reviewed — mapping and compile only; nothing executes and Andres's repo is untouched.

Date: 2026-09-07 · Skill: `map-workflow` · Source read in full at
`/tmp/claude-1000/-workspaces-karant/treas-sales-ops/retell-gmail-apm-caller/`
(index.js 1125 lines, gmail-poller.js 399, apm-parser.js 73, db.js 232,
sales-hours.js 32, whatsapp-client.js 385). Precedent: the `call_notify`
mapping (yesterday) is not present in this worktree — no `call_notify` string
anywhere under `/workspaces/karant` — so this record follows the skill's own
founding pattern instead: a foreign workflow compiles through the real
`line()` → `compile()` (`src/lib/dsl/core.ts`) as a scratch caller and may
NOT join `src/lib/dsl/lines.ts` (parity with `WORKFLOW_TYPES` is guarded).

## Line spec, one line

```
speed_to_lead · uses [1,2,3,5,6,7,8,9,10,11] · decisions: lead_eligibility@evaluate,
workflow_mode@decide, human_agent_fallback@verify, callback_assignment@confirm (human_gate),
invalid_number_followup@confirm (human_on_exception), missed_lead_reconciliation@continue (human_on_exception)
```

Station 4 (reconstruct) is deliberately not walked: the lead-context assembly
(`enrichedLead`, index.js:737-747; `buildInquiryInformation`, index.js:199-210)
is payload plumbing inside execute, not a reconstruction act of its own.
Claiming all eleven stations would have made the mapping unfalsifiable.

## Convertibility (the skill's three tests)

1. **Discrete acts** — yes; sixteen nameable steps, each with a stateable
   outcome (SQLite statuses `call_created` / `call_failed` /
   `invalid_phone_number` / retry variants, db.js:53, index.js:559, 768, 804).
2. **At least one human judgment** — yes; the WhatsApp summary is literally
   titled `*APM Lead Callback Assignment Needed*` (index.js:333): a person in
   the sales group decides who follows up. Plus two human-on-exception paths
   (invalid number, index.js:395; manual reconcile, index.js:876).
3. **Order compatibility** — yes, with one recorded strain (see residue R9:
   the human-first fallback fires a NEW call from the verify station).

## The acts, in the workflow's own words (station 1 of the skill)

1. Poll Gmail every `GMAIL_POLL_INTERVAL` (default 60 000 ms) for the three
   match cases — gmail-poller.js:51-53, 355-370
2. Strict header guardrail: from/to/subject must match a rule — gmail-poller.js:99-107
3. Dedupe on `processed_apm_emails` — gmail-poller.js:279-281, db.js:83-98
4. Stale check (`MAX_DEFERRED_LEAD_AGE_HOURS`, default 24 h) and mark-stale-as-processed — gmail-poller.js:118-169, 297-314
5. Retry cooldown (`MAX_LEAD_AGE_MINUTES`, default 20 min — a cooldown, not an age cap, despite the name) — gmail-poller.js:54-55, 129-154, 316-324
6. Parse the APM lead from the body; skip if no phone — apm-parser.js:32-69, gmail-poller.js:326-332
7. Florida sales-hours check, 8:00-20:00 ET; outside → throw so the message retries later — index.js:731-734, sales-hours.js:6-24
8. Resolve workflow mode (direct_to_lead / human_first_warm_transfer) — index.js:33-35, 161-171, 192-197
9. Place the Retell call (target: lead directly, or human agent 1 first) — index.js:632-728, 748-755
10. Record the attempt in SQLite — index.js:760-771, db.js:117-169
11. Webhook `call_analyzed`: optional signature verify, event filter, dedupe — index.js:477-509
12. Human-first fallback: agent 1 unavailable → agent 2 → lead direct — index.js:523-592
13. Format and send the WhatsApp operations summary — index.js:331-363, 594-595
14. Mark analyzed / mark message processed — index.js:597, gmail-poller.js:339
15. A person assigns the callback (out-of-band, in WhatsApp) — index.js:333
16. Manual `/reconcile-missed-calls` sweep with dryRun — index.js:876-983

## Station table with evidence

| # | Station | What his code does there | Evidence (file:line) |
|---|---|---|---|
| 1 | trigger | Poll interval fires; email is the true trigger, polling is how it is perceived late | gmail-poller.js:355-370 (interval), :51 (60 s default) |
| 2 | perceive | Fetch full message; header guardrail; dedupe; stale check; cooldown | gmail-poller.js:276-324; db.js:83-98 |
| 3 | interpret | Quoted-printable decode, HTML strip, regex field extraction | apm-parser.js:1-69 |
| 5 | evaluate | Callable NOW? Sales hours + stale threshold + cooldown | index.js:731-734; sales-hours.js:21-24; gmail-poller.js:156-169 |
| 6 | decide | Which workflow mode this lead gets | index.js:192-197 (per-lead), :1007-1055 (runtime config), :163 (env default) |
| 7 | plan | First call target and the human-agent order | index.js:137 (humanAgentSequence), :748 (firstTargetType), :645-646 |
| 8 | execute | Retell `create-phone-call`; attempt row upserted | index.js:712-717 (the API call), :760-771; db.js:117-169 |
| 9 | verify | `call_analyzed` webhook: success flag, human availability, fallback orchestration | index.js:426-445, 477-592 |
| 10 | confirm | WhatsApp summary asks a PERSON to accept the outcome and assign follow-up | index.js:331-363 ("Callback Assignment Needed"), :379-397 (invalid-number variant) |
| 11 | continue | markCallAnalyzed / markMessageProcessed; reconcile sweep for misses | index.js:597; gmail-poller.js:339; index.js:876-983 |

## Typed decisions (stations 3–4 of the skill)

| Decision | At | Shape | Authority | Chosen or defaulted | Where his code hides it |
|---|---|---|---|---|---|
| `lead_eligibility` | evaluate | threshold | **policy_constrained** | CHOSEN | Three constants nobody signed: Florida 8-20 ET hardcoded (sales-hours.js:6-8); `MAX_DEFERRED_LEAD_AGE_HOURS=24` and `MAX_LEAD_AGE_MINUTES=20` are env defaults (gmail-poller.js:55-57); `MARK_STALE_AS_PROCESSED=true` silently discards (gmail-poller.js:58, 308-312) |
| `workflow_mode` | decide | selection | **policy_constrained** | CHOSEN | The mode is an env var / runtime POST (`/workflow-config`, index.js:1007) — a person chooses it out-of-band, once, and every lead inherits it; the per-lead resolution is mechanical, with a test-label override smuggled in (index.js:192-197) |
| `human_agent_fallback` | verify | selection | **policy_constrained** | CHOSEN | Agent-1-unavailable → agent 2 → lead-direct is wired into webhook logic (index.js:523-546); no person sees the fallback happen until the final summary |
| `callback_assignment` | confirm | selection | **human_gate** | CHOSEN | The WhatsApp message REQUESTS the judgment (index.js:333) but nothing records whether it was ever made — a message is not a gate (residue R6) |
| `invalid_number_followup` | confirm | approval | **human_on_exception** | CHOSEN | "_Please review the phone number and contact the lead manually_" (index.js:395) — routed to people, unacknowledged |
| `missed_lead_reconciliation` | continue | approval | **human_on_exception** | CHOSEN | `/reconcile-missed-calls` with dryRun (index.js:876-983) exists but nothing schedules or reminds; recovery depends on someone remembering |

Every authority above is CHOSEN (explicit in the compile input), per core.ts's
rule that absent and chosen must stay distinguishable.

Roles: `caller_agent` (agent-only — places the call), `sales_ops`
(person-only — answers for follow-up), `operator` (either — answers for
policy). `callback_assignment` and `invalid_number_followup` declare
`independentOf: ["caller_agent"]`: the agent that made the call may not
answer for the judgment of its own call's outcome.

## Compile output, verbatim

Compiled through the real DSL: scratch caller
`compile-speed-to-lead.mts` (scratchpad) importing `line`, `compile`,
`authorities`, `surfaces`, `parties` from `src/lib/dsl/core.ts`, run with
`node --no-warnings` (Node v24.14.0) — the same door
`scripts/dsl-parity-checks.mts` uses. Both structural invariants and the
organization rules (role references resolve; independence vs accountability)
passed. Output verbatim:

```
=== compile() output (v2-model projection) ===
[
  {
    "id": "speed_to_lead",
    "uses": [
      1,
      2,
      3,
      5,
      6,
      7,
      8,
      9,
      10,
      11
    ],
    "decisions": [
      {
        "id": "lead_eligibility",
        "at": "evaluate"
      },
      {
        "id": "workflow_mode",
        "at": "decide"
      },
      {
        "id": "human_agent_fallback",
        "at": "verify"
      },
      {
        "id": "callback_assignment",
        "at": "confirm"
      },
      {
        "id": "invalid_number_followup",
        "at": "confirm"
      },
      {
        "id": "missed_lead_reconciliation",
        "at": "continue"
      }
    ]
  }
]
=== authorities() projection ===
{
  "speed_to_lead.lead_eligibility": "policy_constrained",
  "speed_to_lead.workflow_mode": "policy_constrained",
  "speed_to_lead.human_agent_fallback": "policy_constrained",
  "speed_to_lead.callback_assignment": "human_gate",
  "speed_to_lead.invalid_number_followup": "human_on_exception",
  "speed_to_lead.missed_lead_reconciliation": "human_on_exception"
}
=== surfaces() projection ===
{
  "speed_to_lead.lead_eligibility": "threshold",
  "speed_to_lead.workflow_mode": "selection",
  "speed_to_lead.human_agent_fallback": "selection",
  "speed_to_lead.callback_assignment": "selection",
  "speed_to_lead.invalid_number_followup": "approval",
  "speed_to_lead.missed_lead_reconciliation": "approval"
}
=== parties() projection ===
{
  "speed_to_lead.lead_eligibility": {
    "accountable": "operator",
    "informed": [
      "sales_ops"
    ]
  },
  "speed_to_lead.workflow_mode": {
    "accountable": "operator"
  },
  "speed_to_lead.human_agent_fallback": {
    "accountable": "operator"
  },
  "speed_to_lead.callback_assignment": {
    "accountable": "sales_ops",
    "informed": [
      "operator"
    ],
    "independentOf": [
      "caller_agent"
    ]
  },
  "speed_to_lead.invalid_number_followup": {
    "accountable": "sales_ops",
    "independentOf": [
      "caller_agent"
    ]
  },
  "speed_to_lead.missed_lead_reconciliation": {
    "accountable": "operator",
    "informed": [
      "sales_ops"
    ]
  }
}
```

## Residue (station 6 of the skill) — DEFECTS vs QUESTIONS-FOR-ANDRES

**R1 · DEFECT — a lead with an unparsable phone is lost silently.**
gmail-poller.js:329-332: parse failure logs a warn and `continue`s without
marking processed OR recording a failed attempt (the cooldown is only set
when `processApmLead` throws, :342-344). So the message re-fetches and
re-warns every poll for 24 hours, then `markStaleAsProcessed` (:308-312)
buries it. No human is ever told — the invalid-number WhatsApp alert
(index.js:379) requires a phone that PARSED. The line model would route this
to `invalid_number_followup`'s human_on_exception; his code has no path to a
person for it.

**R2 · DEFECT — the webhook returns 200 on processing failure, and the
summary is lost.** index.js:614-629: "Always return 2xx … to avoid retries
loops". If WhatsApp is down (see R5) the catch block returns success,
`markCallAnalyzed` never runs, `processedWebhookIds` is not set — but Retell
will not retry because it was told 2xx. The call happened, the analysis
existed, and no person ever sees it. Durability traded for quiet.

**R3 · DEFECT — a stale lead is marked processed with no notification.**
gmail-poller.js:308-312: after 24 h the lead is buried as processed. Only
`/reconcile-missed-calls` with `includeProcessedWithoutCall=true`
(index.js:880-882, default true) can resurrect it, and nothing schedules
that endpoint — recovery depends on a person remembering an endpoint exists.
This is "what happens to a lead that is never called": silence.

**R4 · QUESTION — poller cadence vs the speed-to-lead SLA.** The product's
whole premise is speed, and the floor is a 60 s poll (gmail-poller.js:51)
plus Gmail latency; worse, a lead arriving off-hours throws (index.js:733),
enters a 20-minute retry cooldown (gmail-poller.js:129-146), so the morning
call lands somewhere in 8:00-8:20 ET rather than at open. Is 60 s + up to
20 min of cooldown jitter acceptable, or does this want Gmail push
notifications and a scheduled at-open dial?

**R5 · QUESTION (fragility) — the WhatsApp session is a QR-linked personal
device.** whatsapp-client.js:7 hardcodes a default group id; the wwebjs
provider needs a phone-linked session that dies silently (the /qr page,
:185-320, exists precisely because it does). Combined with R2, a dropped
session loses summaries rather than queuing them. Should the confirm channel
be something with delivery guarantees?

**R6 · QUESTION — the human gate is a message, not a gate.** The line's one
human_gate, `callback_assignment`, exists in his code only as the WhatsApp
text "Callback Assignment Needed" (index.js:333). Nothing records who took
it, whether it was taken, or nags when it was not. Does Andres want an
acknowledged assignment (the Karant-shaped answer: an ask that stays open
until resolved), or is the group chat's social pressure the intended
mechanism?

**R7 · QUESTION — sales hours are the CALLER's law, hardcoded, with no
weekend.** sales-hours.js:6-8: Florida/ET 8-20, every day of the week —
Saturdays and Sundays included, holidays included. And the compliance rule
for outbound calling (TCPA-style local-time windows) is about the LEAD's
location: the parser extracts `propertyState` (apm-parser.js:45) and the
hours check never reads it. Intended? Multi-state leads would inherit
Florida's clock.

**R8 · QUESTION — a test hook lives in the production decide path.**
`resolveWorkflowModeForMetadata` (index.js:192-197) silently overrides the
mode to human_first when the email matched the `dev-test-mode2` rule — a
subject-line string flips a production decision type. Fine as a dev
convenience; worth an explicit flag.

**R9 · GRAMMAR STRAIN (for #86) — the human-first fallback loops
station-backwards.** Agent 1 unavailable → the verify station (webhook,
index.js:523-592) launches a NEW execute (another Retell call). The
strictly-ascending law arbitrates: within one walk this is illegal, so the
mapping reads each fallback call as a re-entry of the same line (the
bounded retry: agent 1 → agent 2 → lead direct). Recorded rather than
worked around, per the skill. The chain/instance tier (#73/#86) is where a
bounded in-line retry would be expressible.

**R10 · STANDING RESIDUE — speed_to_lead may not join `lines.ts`.** The
founding residue restated: parity with `WORKFLOW_TYPES` and the database
CHECK is guarded (`dsl-parity-checks`), so this foreign workflow stays a
scratch/JSON caller through `compile()`. Also: the `call_notify` precedent
this mapping was asked to follow is absent from this worktree — if it lives
on another branch, the two records should be reconciled when they meet.

**R11 · NOTE — in-memory state is deliberate but worth Andres confirming.**
`callContextByCallId`, `processedWebhookIds` (index.js:42-43) and the retry
cooldown map (gmail-poller.js:66, "Cleared on process restart (intentional
for recovery)") all die with the process. The webhook degrades to Retell's
dynamic variables (index.js:258-300), which mostly covers it — but a restart
between call and webhook loses `callRouting.targetType`, which the fallback
condition (index.js:526) depends on, so a restart mid-call silently disables
the human-first fallback for in-flight calls.

## Open questions for Andres (the short list)

1. What SHOULD happen to a lead that is never called — R1 (unparsable
   phone) and R3 (24 h stale burial) both end in silence today. Who gets told?
2. Is WhatsApp-with-no-ack the intended confirm mechanism (R6), or do you
   want an assignment that stays visibly open until someone takes it?
3. Whose clock governs callable hours — the office's (Florida, as coded) or
   the lead's (propertyState, parsed and unused)? And weekends? (R7)
4. Is up to ~21 minutes of first-call latency at market open acceptable for
   a product named speed-to-lead? (R4)
5. Should a webhook processing failure be re-deliverable instead of
   swallowed with a 200? (R2)
