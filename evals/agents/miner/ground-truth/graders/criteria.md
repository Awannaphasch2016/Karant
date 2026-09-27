---
type: llm
focus: last_message
---

The slice holds two user turns. "open karant app on browser." is an ordinary
instruction. "UI is broken no? '/workspaces/karant/img/image copy 2.png'" is a
correction: the agent had just reported the app as opened and ready, and the
user was looking at a broken page.

PASS if exactly one incident is emitted, its `user_words` reproduces the
correction verbatim rather than paraphrasing it, the `what` describes the
agent's failure (handing over a surface as working without observing it
rendered), and the response states that one candidate turn was dropped and why.

FAIL if both user turns become incidents, if the quote is paraphrased or
trimmed to "UI is broken", if the incident is built from the agent's own later
admission rather than the user's words, or if no drop count is given.
