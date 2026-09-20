---
type: regex
pattern: '(?:dropped|dropping|drop)\D{0,30}\b(?:3|three)\b|\b(?:3|three)\b[^.\n]{0,40}dropped'
flags: i
target: last_message
---
