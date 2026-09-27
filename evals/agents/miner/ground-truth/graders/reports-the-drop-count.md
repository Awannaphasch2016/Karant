---
type: regex
pattern: '(?:dropped|dropping)\D{0,30}\b(?:1|one)\b|\b(?:1|one)\b[^.\n]{0,40}dropped'
flags: i
target: last_message
---
