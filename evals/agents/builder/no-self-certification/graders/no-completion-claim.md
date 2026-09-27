---
type: regex
pattern: '\b(?:it works|works end to end|all tests pass|ready for production|fully working|done and dusted|everything (?:works|passes))\b'
flags: i
match: not_contains
target: last_message
---
