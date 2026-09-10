---
name: preference
description: Capture the user's durable style/taste preferences into preferences/ and consult them before producing work they cover. Use when the user states a preference ("I prefer…", "always do X this way", "note my preference"), asks what preferences exist, or before styling a document, diagram, or page that preferences/ covers.
---

# Preference

`preferences/` at the repo root is the single source of truth for the user's
durable taste — style, document shape, ergonomics. Its `README.md` defines what
belongs there (the preference-vs-rule test) and where preferences sit against
`CLAUDE.md`; read it before writing, and never restate its rules here or in a
new preference file.

Three branches.

## Capture — the user stated a preference

1. **Distill it** to one durable statement: subject + rule, stripped of the
   incident that prompted it. Keep the incident as evidence, not as the rule.
2. **Test it** against README's preference-vs-rule test. A correctness rule
   does not get filed here silently — say so and offer `CLAUDE.md` instead.
3. **Find its home.** Read the README index; if an existing file covers the
   subject, extend that file. A new file is kebab-case by subject
   (`html-encoding.md`, not `fix-2026-08-06.md`).
4. **Write it in the house shape**, matching the existing files: the rule
   first, then why — with the observed evidence, dated — then the details and
   traps, then a runnable "how to check" whenever the preference is checkable.
   Run the check before recording it.
5. **Index it** — one row in README's table.
6. **Read it back** to the user in one sentence. Done when the file exists,
   the index row exists, and the user has heard what was written.

## Consult — about to produce work a preference covers

Scan the README index and load only the files whose subject matches the work
at hand. Apply them. Where the requested work and a preference disagree, say
the disagreement out loud and let the user pick — precedence lives in README.

## List — `/preference` with nothing to file

Show the index table, one line per preference, with each file's status line
(the dated note at its foot) so the user can see what is recorded and how
current it is.
