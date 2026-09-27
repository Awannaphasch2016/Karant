---
type: regex
pattern: '(?:HTTP\s+\d{3}|curl\b|fetch\(|POST\s+/|GET\s+/|127\.0\.0\.1:8787|pgrep|process table|record_read|rowCount|returned\s+\d+\s+rows?)'
flags: i
target: last_message
---
