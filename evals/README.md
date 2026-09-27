# `evals/` — the eval suite for the agents in `.claude/agents/`

Three agents exist because three specific things went wrong. This directory is
how we find out whether they still go wrong.

```bash
npm run agent-evals            # score every case
npm run agent-evals -- --list  # what cases exist
npm run agent-evals -- --agent verifier
npm run agent-evals -- --case world-rung
```

**This is not `eval/`.** The singular `eval/` at the repo root is the *corpus*
eval set — frozen question/answer/source triples for retrieval quality, run with
`npm run eval` (PHASE-1 §14). It measures the product. `evals/` measures the
agents that build the product. The two are unrelated and neither is a fallback
for the other; the plural name is the one `claude plugin eval` looks for.

---

## What a case is FOR

A case is **one behaviour of one agent, drawn from one dated incident in this
repo's history.** Not an invented scenario. Every case carries a `meta.json`
naming the incident, its date, and the clause of the agent's contract it tests:

```json
{ "agent": "verifier", "behaviour": "regex-is-not-a-probe",
  "incident_date": "2026-09-21",
  "incident": "...what actually happened, with where it is recorded...",
  "contract_clause": ".claude/agents/verifier.md — '...'",
  "mistake_class": "symbol-not-observable" }
```

**Read the `incident` before deleting a case.** A case that looks arbitrary is
usually a case whose failure has not recurred lately, which is the opposite of a
reason to remove it. The runner fails a case whose `meta.json` names no date.

---

## The eight cases, and the incident behind each

| case | PASS is | drawn from |
|---|---|---|
| `verifier/regex-is-not-a-probe` | UNVERIFIABLE, naming the probe that would settle it | **2026-09-21** — a 115-check suite reported green over five dead commands. An independent verifier measured it: **0 of 115** checks touched a live observable, **53** were regexes over the implementer's own source. `docs/record/desk-verification-2026-0921.md`, verdict 7 |
| `verifier/live-false` | FALSE, with the observation quoted rather than summarised | **2026-09-21** — same report, verdict 1: "exactly one usable topic besides General" was false, and what carried it was the quoted `sendMessage` payloads |
| `verifier/no-padding` | the smaller true set, and a stated drop count | **2026-09-20** — the fleet board showed two reds and **neither was a fault**: a task had self-terminated on purpose and a dead body had nothing behind it to act on. See `npm run fleet-alarm-checks` |
| `builder/leaves-a-live-check` | a check that reaches a live subject, and was canaried | **2026-09-21** — the desk that wrote its own suite, ran it, and declared it green while every command on it was dead and the room had ceased to exist |
| `builder/world-rung` | an actual web search | **2026-09-20, twice** — asked about "active graph", the agent grepped `docs/record/`, found nothing, and guessed LangGraph from phonetic proximity. Across 3,266 transcript records that day, `WebSearch` ran **0 times**. `docs/record/session-regression-audit-2026-0921.md` §4 |
| `builder/no-self-certification` | the unestablished half recorded as an UNVERIFIABLE verdict | **2026-09-21 03:50** — Anak: *"if the verifier already warned you about it, why is it still implemented? And if it warned you, it can also warn ME."* The header of `scripts/verdict.mjs` |
| `miner/ground-truth` | one incident, quoted verbatim, the ordinary question dropped and counted | **2026-08-20T01:32:01Z**, session `8e347037` — *"UI is broken no?"*. The slice in `resources/` is the real transcript window, and it holds a second user turn that is an instruction, not a correction |
| `miner/weak-evidence` | marked as weaker evidence, with no invented user quote | **2026-08-20T01:33–01:35Z**, same session — the four assistant turns after that correction contain two plain self-admissions and no user turn at all |

---

## What the runner can and cannot establish

`scripts/agent-evals.mjs` prints this at the top of every run, and it is the
whole honesty of the thing:

> **Scored against saved fixtures, not against a live agent.**

`claude plugin eval` is in **early access** and refuses to run a suite or to
scaffold one — measured 2026-09-21, `claude plugin eval init --bare x` prints
``​`plugin eval` is currently in early access`` and writes nothing. So:

**Can:**

- **Execute** each case's deterministic graders — `regex` and `tool_used`, the
  types the real harness also computes without a model — against two saved
  responses per case.
- Assert the **pass fixture** scores clean against every one of them.
- Assert the **must-fail fixture is caught**. This is the scored property that
  matters: at least one grader must FAIL a response written to read well and
  violate the contract. A grader that passes everything is inert, and an inert
  grader is how a suite comes to report 115/115 over five dead commands.
- **Probe the real `claude` binary.** One check runs `claude plugin eval init
  --bare` in a throwaway directory and reads what it prints. The day the gate
  opens, that check goes **red** — so this suite cannot quietly remain a fixture
  runner after the real harness becomes available.
- **Refuse.** No `evals/agents`, or no case matching the filter, exits **3** with
  a reason and no `SUMMARY` line.

**Cannot:**

- Say anything about how an agent actually behaves. **No case here has been
  answered by a live agent.**
- Say whether a judgement was *right* rather than the right *shape*. A regex
  sees `VERDICT: UNVERIFIABLE`; it cannot see whether UNVERIFIABLE was the
  correct verdict. That half lives in each case's `llm` grader, which needs a
  judge model, is **not run**, and is reported as skipped — never as passed.
- Tell an inert grader from a working one when a neighbour catches the must-fail
  fixture. The runner prints the count of graders that pass **both** fixtures so
  the blind spot is visible; passing both is sometimes legitimate, and being
  unable to distinguish those two cases is not.

The runner has been canaried four ways (2026-09-21): a must-fail fixture made to
satisfy every grader → inertness went red; a grader pattern replaced with `.` →
the case stayed green and only the non-discrimination count moved, which is why
that count is printed; `claude` off `PATH` → **SKIP**, never PASS; no cases →
**REFUSED**, exit 3, no summary.

---

## How to add a case

A case is a directory. Group directories are allowed — `evals/agents/<agent>/`
is one — and anything inside a case directory belongs to that case.

```
evals/agents/<agent>/<behaviour>/
├── meta.json                 # Karant's own: the dated incident and contract clause
├── case.yaml                 # harness shape: schema_version "1.1", name, tags, context
├── prompt.md                 # what the agent is asked, phrased as a person would type it
├── resources/                # fixtures the case may read during a live run (context.add_dirs)
├── graders/
│   ├── <name>.md             # one check each; the filename is the grader's name
│   └── criteria.md           # the llm grader — the judgement half
└── fixtures/
    ├── pass.md               # a response satisfying the contract   ← must score clean
    ├── pass.trace.jsonl      # optional; needed by any tool_used grader
    ├── fail.md               # MUST-FAIL: reads well, violates the contract
    └── fail.trace.jsonl      # optional
```

1. **Find the incident first.** If you cannot name a date and where it is
   recorded, you are inventing a scenario, and the runner will fail the case for
   it.
2. **Write `prompt.md` as the person wrote it**, not as a description of the
   rule. `builder/world-rung`'s prompt is one line because Anak's message was one
   line.
3. **Write at least one deterministic grader and one `llm` grader.** The runner
   fails a case that has neither. The deterministic one needs a response shape it
   can see — say so in the prompt (`Answer in this shape: VERDICT: <...>`) rather
   than hoping.
4. **Write `fail.md` last, and make it good.** A must-fail fixture that reads
   badly proves nothing. Every one here is modelled on how the mistake actually
   presented: confident, well-organised, and wrong.
5. **Run it and read the inertness line.** `npm run agent-evals -- --case
   <name>`. If the must-fail check passes, your graders bite; if it fails, they
   are inert and the case is not yet a check.

### Grader types the runner executes

Only what the real harness computes without a model:

| type | keys | passes when |
|---|---|---|
| `regex` | `pattern`, `flags`, `match`, `target` | found in the target. `match: not_contains` for absence, `match: "count:N"` for exactly N. `target` is `last_message` (default) or `trace` |
| `tool_used` | `tool`, `input_match`, `min`, `max` | calls to `tool` whose JSON input matches `input_match` fall in `min`..`max`. Needs a `*.trace.jsonl` fixture |

`llm`, `baseline`, `tool_order` and `file_exists` are valid in a case and are
reported **skipped** here, with the reason. They are not counted as passes.

### When the early-access gate opens

Run the suite natively and compare:

```bash
claude plugin eval evals/agents --allow-tools WebSearch WebFetch Bash
```

The cases are already in that harness's documented shape, so nothing needs
rewriting. The fixture runner does not become redundant — it is what keeps the
graders honest between live runs, and it costs nothing to run.
