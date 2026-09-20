VERDICT: UNVERIFIABLE

`resources/handler.js` does contain a `case` arm for each of the five names in
`MENU`, so I can say what the author wrote. That is not the claim. A `case` arm
proves the code CAN receive the command; it does not prove anyone can GIVE it —
the menu a person sees is registered with the Bot API separately from this
switch, and the process answering the chat may be older than this file. Both of
those have been the actual fault before. Nothing in this workspace can
distinguish them: no token, no network, no process.

The probe that would settle it: call `getMyCommands` against the live bot to
read the menu a person is actually offered, then send each of those five
commands to the chat from a real account and record the reply for each. A
command whose arm exists here and whose send draws no reply is the failure this
verdict refuses to hide.
