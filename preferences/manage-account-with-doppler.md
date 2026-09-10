# Manage accounts with Doppler

**The rule: credentials that constitute an agent-usable identity — OAuth
grants, fill-form login sets, anything that lets an agent act *as* an
account — live in the Doppler `accounts` project, one config per
environment, never in a repo, an `.env` file, or a chat transcript.**

This file is the preference the `accounts` project's own description has
cited since its creation ("Agent identity credentials — OAuth, fill-form,
etc. See preference 'manage-account-with-doppler'"). The reference dangled
from 2026-06-07 until today; recorded 2026-08-27 when
[own-repo-access.md](own-repo-access.md) tripped over it.

## Current state, honestly

As of 2026-08-27 the project is an **intent shell**: created 2026-06-07,
configs `dev` and `dev_per`, holding only Doppler's own meta-variables — no
identity credential has ever been stored. The convention exists; its first
occupant does not. That is fine: the shelf is labelled before the books
arrive, and this file is the label's other half.

## The boundary with its neighbours

- **`accounts`** — who an agent can *be* (identity: OAuth, logins).
- **`ai-pilot`** — what a project's runtime *reaches* (service keys, DB
  URLs, and today `GH_CLAUDE_PLUGINS_TOKEN` — a repo-scoped capability
  token, deliberately NOT an identity, which is why it did not land here;
  see own-repo-access.md's grant-not-account rule).
- **`ops`** — the ops_log and operational plumbing.

If a secret could sit in two, ask which question it answers: *"act as
whom?"* → accounts; *"reach what?"* → the project's own config.

## How to check

```bash
doppler secrets --only-names -p accounts -c dev
```
Anything listed beyond `DOPPLER_*` meta-vars is an identity credential and
should match the rule above. Run 2026-08-27: meta-vars only.

---
*Recorded 2026-08-27. The convention's author is the project description
(2026-06-07); this file writes down what it pointed at, thin on purpose —
it grows when the first real identity credential arrives.*
