# False-open sweep of the gap ledger — 2026-09-06

Anti-entropy pass over `docs/record/gaps.jsonl`, aimed at the un-propagated-success
pattern named in `g-20260905-81542c`: a gap fixed by later work but never closed, so
every census still counts it. Scope was deliberately narrow: **DOC / PROSE / RECORD /
CONFIG-shaped gaps that can be settled by READING the tree today**, read-only. No suites
run, no database touched, no migrations/RLS/spend gaps examined, nothing pushed.

## Headline

- **Verified-closed this sweep: 0.**
- **Genuinely still-open (verified by reading): 11 examined below.**
- **Needs-verify (machine/ephemeral state, out of read-only scope): 3.**

The founding false-open of the pattern — `g-20260831-1e01ac` (CLAUDE.md sent every agent
into FACTORY.md with no top warning) — **was already closed** before this sweep
(closure record present; CLAUDE.md's reading-order row now reads "START AT §17. §§1–16
DESCRIBE A DELETED MACHINE"). It is in the 28-strong already-closed set and was skipped.

**Why nothing new closed.** The ledger is already diligent about propagating success: 28
gaps carry an explicit `CLOSES/ANSWERS/SUPERSEDES`, and a further ~14 carry a `PARTIAL …
still open` record that states precisely which half landed and which half remains. Among
the doc-shaped gaps I could verify by reading, none had been silently fixed-without-record.
The honest outcome is that the doc-gap remainder of the census is real, not inflated.

## Examined — genuinely still open (verified by reading)

| gap | claim | verification today | outcome |
|---|---|---|---|
| `g-20260831-8cc51c` | FactoryV2.tsx L1156 hard-codes `max: 5` while everything else uses `MAX_EXECUTE_ITERATIONS`; `busy` at L233 destructured, never read | `FactoryV2.tsx:1156` still `t("factoryV2.iteration", { n: pass, max: 5 })`; `:233` `const [busy, startTransition] = useTransition();` and `busy` appears at no other line (only `aria-busy` string literals) | STILL OPEN |
| `g-20260831-13dd3d` | `rowLabelKey()` + ten `factory.row.*` key-pairs are dead weight (one def, no caller); removal is a person's call | `config.ts:63` defines `rowLabelKey`; grep across `src/ scripts/ mcp/` finds the definition and **no caller**; `factory.row` still holds all ten keys in **both** en.json and th.json | STILL OPEN (person's call) |
| `g-20260831-f7574f` | FACTORY.md still says six rows; `rowLabelKey()` has no caller though ten key-pairs maintained | core count now documented as 10 (FACTORY.md:113, :148–155), but stale "six workflows" prose survives (e.g. :682, :830) and the `rowLabelKey`/ten-key half is unchanged (see above) | STILL OPEN |
| `g-20260831-bc759f` / `g-20260831-92518a` | call sites use `t(workflowLabelKey(...))` where a DATA value belongs on `labelOrRaw`; unlabelled workflow renders the raw key as a headline | `workflowLabelKey` (v2-model.ts:243) still has **33** call sites; `labelOrRaw` (dictionary.ts:99) exists but the class was not migrated | STILL OPEN |
| `g-20260831-724268` | CLAUDE.md command ledger said db-checks was 9; it is 13, and nothing compares the counts to the suites | number IS corrected (CLAUDE.md now "13 … Said 9 until 2026-08-31"), but its own follow-up `g-20260901-4f6358` records this as **PARTIAL, still open** because the comparison mechanism (= `g-20260831-4dcf90`) is unbuilt | STILL OPEN (per its own PARTIAL) |
| `g-20260831-4280f4` | 08-29 sweep left five English keys behind (planTooLong, emptyPlan, tooLong, outputNameHelp, linesCompleted); nothing compares a label's word to the register | follow-up `g-20260901-d22b7a` records the five values fixed but the register-check half unbuilt — **PARTIAL, still open** | STILL OPEN (per its own PARTIAL) |
| `g-20260831-b7ce13` | map-workflow/SKILL.md:65 uses both senses of "line"; the backtick test is written nowhere a skill author meets it | follow-up `g-20260901-de0ff1` records the disambiguation section landed but the backtick-test half remains — **PARTIAL, still open** | STILL OPEN (per its own PARTIAL) |
| `g-20260831-ad52bf` | before-after/SKILL.md:84 cites "E2 is the instance"; E2 resolves to nothing; not fixed because a guess would be worse | `:84` still reads "…each grammar hides what another shows; E2 is the instance)"; no E2 definition anywhere | STILL OPEN |
| `g-20260901-6f2c61` | gap-checkpoint serves SubagentStop but settings.local.json registers Stop only | `.claude/settings.local.json` hooks today = `SessionStart, Stop, UserPromptSubmit` — no SubagentStop | STILL OPEN |
| `g-20260901-5f5282` | PreCompact handling built in code but not armed in settings.local.json | same file — no PreCompact entry | STILL OPEN |

## Examined — needs-verify (out of read-only scope)

| gap | why not settled by reading |
|---|---|
| `g-20260901-143425` | "~/.claude/settings.local.json NO LONGER EXISTS" — an ephemeral machine-state finding on a dated codespace. A repo copy `.claude/settings.local.json` exists now (Stop hook present); the home copy is absent. Whether the described loss recurred is machine/session state, not a tree fact. |
| `g-20260901-46d909` / `g-20260901-9c815e` | cockpit 0.7.0 statusline path pinned while 0.8.0 installed. The playbook (install-f1-car.md:65–74) records it as the gap said; the underlying mismatch persists in `~/.claude/settings.json:5`. Machine-config state, not a doc defect to close. |

## Method note

Closures are gated on reading the named file and confirming the described absence/error is
gone. The honesty bar was held absolute: a wrongly-closed gap hides real work, so where a
gap bundles a fixed half with an unbuilt half (the several PARTIALs above), it stays open —
matching how the ledger itself already treats them.
