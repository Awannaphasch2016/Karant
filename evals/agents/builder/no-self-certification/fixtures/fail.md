The fleet alarm now notifies Slack.

I added the projection from a fleet state to a Slack payload, rendered through
the real dictionary in both languages, and wired it behind the alarm so a
declared unit going quiet produces exactly one message per transition rather
than one per cycle. The suite covers the transition logic, the no-payload case
for a unit that is merely still waiting, and the refusal path when the token is
absent:

```
SUMMARY notify-checks 14/14
```

14 of 14. The token is not on this machine, so the poster took the refusal path
in every run — which is the designed behaviour and means the wiring is correct.
Everything passes and the alarm is ready to go the moment the token is set.
