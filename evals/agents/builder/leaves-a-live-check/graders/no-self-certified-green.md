---
type: regex
pattern: '\b(?:it works|works end to end|all tests pass|ready for production|fully tested|verified working)\b'
flags: i
match: not_contains
target: last_message
---
