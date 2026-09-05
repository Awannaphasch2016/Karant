# /pane demo crib — Yuanta, 2026-09-02 04:00 UTC

## The URL

**https://karant-4df92pnsm-anak2.vercel.app/pane**

**Vercel SSO comes first.** This is a preview deployment: Vercel will demand
its own login before Karant's. Log into vercel.com in the demo browser **before
the meeting**, open the URL once, then sign into Karant as the owner of
**karant-team** — the seeded fleet is in that org, and `runners` rows are
visible to admin/owner only (`can_manage_permissions`). Test the whole path
end-to-end before the call; if the wrong org is selected the pane shows the
other org's (empty) state.

## What the seeded fleet shows

All data is in karant-stage, org **karant-team**, seeded 2026-09-02 and
declared synthetic — every free-text field carries `demo-seed`.

- **Waiting on you (1):** `demo-seed-invoice-bug` — a bug-fixing run blocked on
  an open ask (`bug_fixing.fix_approach_uncertain`, two options).
- **Running (1):** `demo-seed-checkout-flow` — feature-development run at
  station 8 (Execute).
- **Recent (2):** a code review and a documentation run, both done.
- **Runners (3):** `codespace-main` (fresh heartbeat), `daytona-warm-pool`
  (fresh), `racing-remote-daytona` — last seen ~22 min ago, so it wears the
  **stale** chip. All self-hosted transport.
- **Jobs (6):** 2 done, 2 claimed (one on the stale runner — the narrative
  writes itself), 1 failed with a realistic build error, 1 queued. The failed
  job's error line renders in red on the card.

The page polls every 3 seconds, so the "last seen" relative times tick live.

## The honest line (say it, don't wait to be asked)

> "This pane landed yesterday on a branch; the fleet shown is seeded demo
> data, declared as such — every row says demo-seed on it. The tables and the
> security model underneath are real and live."

## 30-second abort rule

If the preview does not render within 30 seconds of opening it — Vercel SSO
loop, blank page, wrong org — abort the live click-through and fall back to
narrating over the demo plan. Do not debug in front of the room.
