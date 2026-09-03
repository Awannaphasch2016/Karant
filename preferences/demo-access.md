# Demo access — Codespace localhost, not Vercel

**Stated by Anak, 2026-09-03 (a settled decision, restated several times).**
When a demo or a client trial runs on a Codespace, people reach the app through
the **Codespace's forwarded localhost URL** (`npm run dev`, port forwarded to
`https://<codespace>-<port>.app.github.dev`), **not** through the **Vercel**
deployment.

**Why.**
- The Vercel preview sits behind an SSO wall and can lag behind the working
  branch; the team's working way of looking at the prototype is `npm run dev`
  on the Codespace, which is always the current code.
- The Codespace's localhost, once its port is set **public**, *is* a real
  public remote URL — so it doubles as the demo/hosting surface with no deploy
  step. (The pattern, parked for later generalization: gap
  `g-20260903-131b3d`.)

**The two things that must be true for someone else to reach it:**
1. **Port visibility = Public.** Default is private (GitHub-authed as the owner
   only) — an outsider on a private port is bounced to GitHub's own sign-in.
   Setting it public needs the **owner's** codespace-scoped token
   (`gh auth refresh -h github.com -s codespace`, then
   `gh codespace ports visibility <port>:public`) or the VS Code Ports panel;
   an agent without that scope cannot flip it.
2. **Server Actions origin allowance.** The Codespaces proxy rewrites `Origin`
   to `localhost:<forwarded port>`; `next.config.ts` must list that port under
   `serverActions.allowedOrigins` (CODESPACES-gated) or sign-in dies with
   *"Invalid Server Actions request."* Both 3000 and 3001 are allowed as of
   2026-09-03. Vercel and a plain laptop keep the default same-origin check.

**Naming, so it is unambiguous:** *Vercel* = the cloud deploy platform (not the
demo path). *Codespace localhost* = `npm run dev` forwarded (the demo path).
