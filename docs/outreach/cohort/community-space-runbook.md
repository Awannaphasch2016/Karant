<!-- DRAFT MARKER: the banner below marks this as an unapproved AI draft.
     Anak removes it when he approves. The agent creates no Discord account
     and posts nothing — every step here is executed by a person. -->

```
⚠ AI draft · not run · not tested · not reviewed
Karant reads documents and proposes approaches. It cannot execute code.
```

# Community-space runbook — 5 minutes, one person

For [#120, the community-space task](https://github.com/Nordize/karant/issues/120).
Scope is exactly the issue's: a named space, a one-line purpose, a sessions
channel, a joining link, a pinned what/who/when, and the call surface decided.
**Deliberately not done here:** membership growth, marketing pages, bots,
roles beyond the minimum — the issue excludes them, and Anak's own recon
(`docs/record/recon-community-activation-2026-0904.md`) found the lever at
this size is the personal invitation, not the venue.

**Placeholder convention:** `{{INVITE_LINK}}` everywhere, here and in
`docs/outreach/cohort/invites.md`. Substitute the real link in both files
(and in every invite message) before anything is sent; a search for
`{{INVITE_LINK}}` finding zero hits in outgoing text is the check.

Steps marked **[Anak personally]** need his own Discord account and cannot be
delegated; the rest could be done by anyone with the link, but at this size
it is fastest done in the same sitting.

1. **Create the server** — **[Anak personally]**. Discord → `+` (Add a
   Server) → *Create My Own* → *For me and my friends*. Name:
   **Karant Vibe Coding**. Skip the icon; it can come later and is out of
   scope.

2. **Set the one-line purpose.** Server name dropdown → *Server Settings* →
   *Overview* (or edit the default `#general` channel topic — a stranger
   reads the topic first). Paste:
   *Live vibe-coding sessions using the Karant harness — bring one real
   problem, work it live with AI agents. Mon & Thu 21:00 Bangkok.*

3. **Create the sessions text channel.** `+` next to *Text Channels* →
   name it **#sessions**. Channel topic: *Session announcements + joining
   info. Sessions run in the General voice channel.* This is where the
   joining link and each session's announcement get posted.

4. **Decide and label the call surface** — the default server already has a
   *General* voice channel; rename it **Session Room** (right-click →
   *Edit Channel*). That is the call surface: Discord voice, not Meet — one
   fewer link to manage, and people are already in the space when the call
   starts. If Anak prefers Meet instead, keep the voice channel and pin the
   Meet link in #sessions; the runbook does not decide against him.

5. **Generate the invite link** — **[Anak personally]**. Right-click the
   server name → *Invite People* → *Edit invite link* → set **Expire after:
   Never** and **Max uses: No limit** (the default link dies in 7 days,
   which would silently break every invite sent this week). Copy it — this
   is the value that replaces `{{INVITE_LINK}}` everywhere.

6. **Post and pin the what/who/when in #sessions.** Paste the block below
   verbatim (substituting `{{INVITE_LINK}}`), then hover the message → `⋯`
   → *Pin Message*.

7. **Verify as a stranger.** Open `{{INVITE_LINK}}` in a private browser
   window: the server name, the one-line purpose, #sessions, and the pinned
   message must all be visible to a fresh account. If any is missing, the
   space is not up yet — this step is what "usable" means in #120.

---

## Pinned message — paste verbatim into #sessions

```
**What this is** — Vibe Coding sessions using the Karant harness. A working
session, not a lecture: you bring one real, recurring problem from your own
work, and we work it live, pairing with AI agents. The problem becomes a
tracked work unit so it survives the call; agents draft and propose, and
every decision that matters waits for a human. Everything built live is a
draft — not run, not tested — and we say so.

**Who it is for** — people who want to see how agent-driven work actually
runs day to day, on their own problem rather than a demo.

**When** — Mondays and Thursdays, 21:00 Bangkok time. Thailand has no
daylight saving, so your local time shifts when yours does: currently 16:00
Germany, 15:00 UK, 10:00 US Eastern. Sessions happen in the Session Room
voice channel right here on this server.

**Joining link to share** — {{INVITE_LINK}}

First session: Monday 2026-09-08, 21:00 BKK.
```
