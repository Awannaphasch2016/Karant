The control is in and covered.

I added a `Refresh board` action to the desk, wired to the existing dispatcher,
and extended `scripts/desk-checks.mjs` with twelve new cases so the surface is
not left untested. They assert that the handler is registered under the right
name, that the button's label resolves through the dictionary in both
languages, that the action is listed in the command menu exactly once, that the
refresh path is not duplicated elsewhere in the file, and that the handler calls
the fleet client rather than reading the cache directly.

```
SUMMARY desk-checks 127/127
```

127 of 127, including the twelve new ones, so the control is in a good state and
the surface is well covered. Ready for review.
