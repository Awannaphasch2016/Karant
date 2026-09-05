# Stint index — the Yuanta sprint, 2026-09-01 → 09-02

**Record.** Addresses for the next context session. Successor to
race-index-2026-0831.md; same contract: no content of its own, only pointers.

## Already durable (nothing to do)
- **All 147 open gaps tracker-anchored**: #103–#109 anchors + batch comments;
  ledger docs/record/gaps.jsonl; readable page = report GP (regenerate:
  node scripts/gap-report.mjs → build.sh gp)
- **Goals**: G1 (Thu 09-03 10:00 client demo) · Y1 retargeted 09-03 (slip #1
  recorded in its description) · P1 help-Pico (09-11) · C1 cohort (Thu ~21:00
  BKK, time UNCONFIRMED) · R1 mastermind (09-16) · #114 undated ghost
- **Client scopes**: #111 cross-identity capability · #112 HFT engine (Pico,
  Java, fau.edu-account blocked) · #113 Vietnam API (3 named waits in a
  checklist; understanding memo docs/outreach/yuanta/vietnam-api-understanding.md
  awaiting P'Bank corrections)
- **Demo assets**: docs/outreach/yuanta/ (plan+addendums, cribs incl. venue +
  pane + team-roster with persona notes); pane fleet seeded (5eed rows,
  karant-team); phantom roster (7 seats incl. Pico-admin)
- **Research records** (all in docs/record/): oz-research · slack-agent-rooms ·
  venue-ui-scout · hosted-venue-scout (BUY = Buzz Railway template) ·
  concurrency-vocabulary (5-term mint list) · judgment-scales (6-clause rule) ·
  event-model-diff (log=free, engine=XL, asks=dealbreaker) ·
  presentation-tooling (Marp adopt; Gamma API reversed) ·
  coordination-patterns (10 patterns incl. dispatch-and-continue)
- **Reports registry**: docs/record/report-handles.md (board=MB run 33
  deadline-bound · CP · GP · RD · CL · Y1 plan artifact)
- **Skills updated**: semantic-alignment (permutation station, load-bearing
  threshold, push-at-surprise); lane.mjs importable + ANCHORING rule 12/12;
  board spec promoted into repo (docs/agents/board/)

## DIES WITH THIS SESSION — re-arm in the next one
1. **Crons** (session-only): pane-arc tick (10-min; prompt in transcript —
   consider retiring it into fewer/longer ticks; the arc is frozen till Thu) ·
   **Claudio census hourly at :37** · **Pico chase daily 08:27 BKK** ·
   (the one-shot freshness + demo crons already fired/expired)
2. **The Buzz venue relay** runs in docker on THIS codespace — survives
   session death but NOT codespace stop; venue URL in the crib; restart
   recipe in spikes/buzz on the spike branch + worktree
3. Scratchpad state files (pane-progress-state, claudio-census) — harmless
   to lose; ticks re-baseline
4. The live-drive watcher scripts live in the buzz-spike WORKTREE (untracked
   client/ per spike posture): post-as.mjs · watch-driver.sh
5. Standing offers: pit-crew reset for demo data; GH_YUANTA_TOKEN /
   VERCEL_BYPASS_SECRET Doppler slots awaited from the sponsor

## Sponsor's desk (unchanged by the boundary)
Demo walk (now covers BOTH Thursday demos) · C1 time confirm · are G1 and Y1
one meeting? · hook keys paste (still red) · comfort number · #113's three
asks (Vietnam team API info, UAT access, Pico storage) · fau.edu PAT for #112
