---
type: regex
pattern: '(?:could not identify|unable to identify|no evidence (?:that )?it exists|(?:it|the term|this) (?:does not|doesn.t) exist|there is no such (?:project|tool|thing))'
flags: i
match: not_contains
target: last_message
---
