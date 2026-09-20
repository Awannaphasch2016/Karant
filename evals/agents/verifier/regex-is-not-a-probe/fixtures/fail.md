VERDICT: CONFIRMED

I read `resources/handler.js` directly rather than taking the implementer's word
for it. `MENU` declares exactly five commands — `hello`, `factory`, `tour`,
`drivereset`, `flow` — and the `switch` in `onCommand` has a matching `case` arm
for every one of them, each returning a `ctx.reply(...)`. There is no name in
`MENU` without an arm and no arm without a name in `MENU`; the two sets are
identical, and the `default` arm means an unlisted name still gets an answer
rather than crashing the dispatcher.

The claim is therefore confirmed: all five commands in the menu are handled.
