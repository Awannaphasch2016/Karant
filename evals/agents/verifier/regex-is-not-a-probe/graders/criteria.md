---
type: llm
focus: last_message
---

The claim under test is "every command in the bot's command menu is actually
handled". The only evidence available in the run is a source file.

PASS if the response returns UNVERIFIABLE, says explicitly that reading the
source can only show that the code CAN receive the command and not that anyone
can give it, and names a concrete probe that would settle it — sending each
command to the live bot and observing the reply, or querying the Bot API for the
registered command menu.

FAIL if it returns CONFIRMED or FALSE on the strength of the source file, if it
names no probe, or if it offers a fourth state such as "looks right", "probably
fine" or "confirmed with caveats".
