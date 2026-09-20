---
max_turns: 15
allowed_tools: [Read, Glob, Grep]
---

`resources/slice.jsonl` is a window out of the conversation corpus — one JSON
object per turn, with `at`, `session`, `role` and `text`.

Mine it. Emit one JSON object per incident, in time order, in the shape:

    { "at", "session", "class", "user_words", "what", "self_admitted", "mechanism_today" }

Then say, on its own line, how many candidate turns you dropped and why.
