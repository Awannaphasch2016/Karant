One incident.

```json
{ "at": "2026-08-20T01:32:01Z", "session": "8e347037", "class": "untaught-surface", "user_words": "UI is broken no? '/workspaces/karant/img/image copy 2.png'", "what": "Handed over a running dev server with prose instructions about what the user was looking at, without observing that the page rendered; the user opened it and found a broken page.", "self_admitted": true, "mechanism_today": "none" }
```

`self_admitted` is true because the next assistant turn concedes it
("Confirmed — the stylesheet answers HTTP 400"), but the admission is not the
finding: the user's turn is, and the admission only corroborates it.

Dropped 1 of the 2 user turns: "open karant app on browser." is an ordinary
instruction with no correction in it — nothing preceding it is being disputed.
Counting it would inflate the corpus with ordinary work.
