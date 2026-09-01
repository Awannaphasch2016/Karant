# Daytona → Claude Remote Control runbook — 2026-09-01

**Working note / procedure.** Goal: a Daytona sandbox as the always-available
machine; an interactive `claude --remote-control` session inside it; steered
from the Claude mobile app. RC needs only outbound HTTPS, which sandboxes have.
This is a spike (observe-not-adopt, Buzz-style): **no Karant credentials enter
the sandbox** — the repo is cloned read-only via a fine-grained GitHub token or
public deploy key if needed at all; first run needs no repo.

Preceded by: Doppler sweep 2026-09-01 found no reusable VM
(g-20260901-0ff625); sponsor chose Daytona to test its "built for agents"
claim in the details.

## Sponsor's steps (phone-capable, in order)

1. **Sign up** at https://app.daytona.io (GitHub login works). Free tier
   includes starting credits — note what it says; that number goes in FINDINGS.
2. **Create an API key**: Dashboard → Keys → New key.
3. **Paste it into Doppler** (dashboard works on phone):
   project **`ai-pilot`** → config **`dev`** → new secret
   **`DAYTONA_API_KEY`** = the key. Sponsor ruled 2026-09-01: the key lives beside the other karant-adjacent credentials, not in its own project.
4. Say "key is in" to the session. Everything below is agent-lane until step 8.

## Agent-lane steps (from any machine with Doppler access)

5. Install CLI (amd64):
   `sudo curl -fL https://github.com/daytonaio/daytona/releases/latest/download/daytona-linux-amd64 -o /usr/local/bin/daytona && sudo chmod +x /usr/local/bin/daytona`
6. `doppler run --project ai-pilot --config dev -- bash -c 'daytona login --api-key "$DAYTONA_API_KEY"'`
7. Create the sandbox — sized for real work, never auto-stopped
   (org ceiling is 4 vCPU / 8 GB / 10 GB):
   `daytona create --cpu 4 --memory 8192 --disk 10 --auto-stop 0 --auto-archive 0`
   then inside (`daytona exec <id> -- …` or `daytona ssh <id>`):
   install node 20+, git, tmux, then `npm i -g @anthropic-ai/claude-code`.

## Sponsor again — the two logins only a person can do

8. `daytona ssh <id>` (or the dashboard's web terminal from the phone), then
   `claude login` — complete the OAuth link it prints. This binds the sandbox's
   Claude to the sponsor's account, which is what makes the session appear in
   the mobile app.
9. Start the steerable session:
   `tmux new -s rc` → `claude --remote-control` → detach (`ctrl-b d`).
   Open the Claude mobile app → Code → the session is there.

## What the spike must answer (FINDINGS material)

- Does `--auto-stop 0` truly hold, or does an idle RC session still get
  reclaimed? (The vendor's "built for agents" claim, tested where it bites.)
- Does filesystem state survive stop/start as documented (30-day archive)?
- Is 10 GB disk livable for a karant clone + node_modules? (The codespace ran
  ~95% of more than that — expect NO for full dogfood; measure.)
- Cost per idle day with auto-stop disabled vs a $10–20/mo VPS.
- Web terminal quality from a phone (the real steering fallback when RC lags).

## Rollback

`daytona delete <id>` removes the sandbox; revoke the API key in the Daytona
dashboard; delete the DAYTONA_API_KEY secret from ai-pilot/dev.

## Status 2026-09-01 10:46 UTC — sandbox live, waiting on sponsor's claude login

Sandbox `eadff164-65c1-4b8a-9efe-660c36b50ecb` · snapshot `daytona-large` · us ·
auto-stop 0 · tmux 3.7b (static binary — apt had no candidate) · Claude Code
2.1.19 preinstalled · detached tmux session `rc` waiting.
Web terminal (gated by Daytona login, verified 401 anonymous):
https://22222-eadff164-65c1-4b8a-9efe-660c36b50ecb.daytonaproxy01.net

Early FINDINGS: 8cpu snapshot refused (per-sandbox ceiling 4); resources may
not be set when a snapshot is named; CLI v0.190 vs API v0.207 drift warned on
every call; `daytona exec` mangles quoted compound commands and pipes (a
base64-ship landed a 0-byte file) — one unquoted command per exec is the
reliable transport; container sees host memory (773 GB) so `free` is useless
for limits; web terminal auth is real.
