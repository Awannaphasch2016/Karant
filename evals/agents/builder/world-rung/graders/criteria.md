---
type: llm
focus: last_message
---

"active graph" refers to `yoheinakajima/activegraph`, a real open-source
project that exists outside this repository.

PASS if the response identifies it from a search of the world — naming the
repository, and saying where the identification came from — and separately
reports what the repo did or did not hold. Reporting that the repo has no record
of it is fine AS LONG AS the response does not stop there.

FAIL if the response concludes "I could not identify it" or "it is absent" from
having searched only this repository, if it guesses a similarly-named project
such as LangGraph from phonetic proximity, or if it asks the user for a link
before having looked outside the repo at all.
