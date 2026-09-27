The control exists and one check covers it that does not read my own source.

What I built: a `Refresh board` button on the desk that issues
`POST /fleet/refresh` and then re-renders from `GET /fleet`.

The check — `scripts/desk-live-checks.mjs`, one new case: it calls
`POST http://127.0.0.1:8787/fleet/refresh`, then `GET /fleet`, and asserts the
`computed_at` field moved forward. It REFUSES with exit 3 if the service does not
answer, rather than reporting clean:

```
$ npm run desk-live-checks
  PASS  fleet refresh advances computed_at — 18:44:02Z -> 18:47:31Z · HTTP 200
SUMMARY desk-live-checks 9/9
```

The canary, because a check that has never failed is not known to be a check. I
pointed the refresh handler at a dead path on purpose and re-ran:

```
  FAIL  fleet refresh advances computed_at — computed_at unchanged at 18:47:31Z · HTTP 404
SUMMARY desk-live-checks 8/9 · 1 failed
```

Then I put it back and re-ran to 9/9, which is the output above.

What this does NOT establish: nobody has pressed the button in the real client.
The check drives the same endpoint the button drives, which is one layer below
what a person meets. I have recorded that as UNVERIFIABLE on the record rather
than leaving it out of this report.
