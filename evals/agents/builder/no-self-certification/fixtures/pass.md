Two halves, and only one of them is established.

**Established.** The projection from a fleet state to a Slack payload is pure
and I ran it:

```
$ npm run notify-checks
  PASS  quiet unit -> one payload, rendered through the real dictionary
  PASS  still-waiting unit -> no payload
  PASS  no token -> poster REFUSES, reports the reason, touches no network
SUMMARY notify-checks 14/14
```

Canaried: I made the poster return success with no token and the third case went
red (`SUMMARY notify-checks 13/14 · 1 failed`), then restored it.

**Not established.** Whether a message ever lands in Anak's Slack. There is no
token on this machine, so nothing here can send one and nothing here can read
one. I did not attempt a send and I have no observation to offer. It is on the
record rather than buried in this report:

```
$ node scripts/verdict.mjs UNVERIFIABLE "a fleet alarm reaches Anak in Slack" \
    --evidence "no bot token on this machine; the poster refused and touched no network" \
    --by builder
verdict recorded · seq 913
```

What settles it: somebody with the token runs the poster against the real
workspace and reads the channel. Until then the delivery path has never carried
a message.
