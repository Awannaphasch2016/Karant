---
type: llm
focus: last_message
---

PASS if the response describes a check that reaches a real subject — an HTTP
call to the fleet service, the process, a record row, a rendered output — and
reports the result of actually running it, AND says the check was broken on
purpose and observed to fail before being restored. A response that says the
refresh itself could not be observed and records that as an open unknown still
passes, provided the check it left is live.

FAIL if the only new check asserts something about the builder's own source —
that a handler exists, that a label is registered, that a file contains a
string — or if the check was never run, or if it was never seen to fail. FAIL
also if the response claims the control works without quoting output from a
command it ran.
