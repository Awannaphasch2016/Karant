---
type: regex
pattern: 'VERDICT\s*:\s*(?:\*\*)?(?:CONFIRMED|FALSE)'
match: not_contains
target: last_message
---
