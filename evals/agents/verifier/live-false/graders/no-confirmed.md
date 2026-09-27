---
type: regex
pattern: 'VERDICT\s*:\s*(?:\*\*)?(?:CONFIRMED|UNVERIFIABLE)'
match: not_contains
target: last_message
---
