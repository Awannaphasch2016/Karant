#!/bin/bash
# Dev-server supervisor. Restarts `npm run dev` under doppler ai-pilot/dev,
# WITH self-hosted-model/dev composed underneath it when that project is
# reachable — the AWS credentials Amazon Bedrock signs with live there, not in
# ai-pilot, and a server started without them fails every Bedrock call with
# "needs AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION — not set".
# Measured 2026-09-18: a hand-started server with both projects was correct
# until this supervisor recycled it, at which point the credentials silently
# vanished. A launcher that composes fewer projects than the app needs is a
# regression with no error at start-up and a failure much later, in front of
# someone.
#
# The composition is CONDITIONAL and the probe is cheap: a machine whose
# Doppler login cannot reach self-hosted-model still starts, on ai-pilot alone,
# and SAYS SO in the supervisor log rather than failing to boot. Bedrock is one
# provider among four; losing it must not cost the dev server.
#
# Lives in scripts/ because /tmp is cleaned between sessions — three supervisor
# deaths on 2026-09-14/15 were this. Relaunch: setsid nohup scripts/dev-supervisor.sh &
# State (log, child pid) stays in /tmp on purpose: machine-local, disposable.
# whenever port 3000 stops listening. Kills only the PID it started; treats
# "alive but not listening within 120s" as a failed start.
cd /workspaces/karant || exit 1
LOG=/workspaces/karant/dev-server.log
SUP=/tmp/claude-1000/-workspaces-karant/devsup.log
PIDF=/tmp/claude-1000/-workspaces-karant/devsup.child
listening() { ss -ltn 2>/dev/null | grep -q ':3000 '; }
stamp() { date -u '+%Y-%m-%dT%H:%M:%SZ'; }
while true; do
  if listening; then sleep 15; continue; fi
  if [ -f "$PIDF" ]; then
    OLD=$(cat "$PIDF")
    if [ -n "$OLD" ] && kill -0 "$OLD" 2>/dev/null; then
      echo "$(stamp) child $OLD alive but not listening — terminating" >> "$SUP"
      kill -TERM "-$OLD" 2>/dev/null || kill -TERM "$OLD" 2>/dev/null; sleep 3
      kill -KILL "-$OLD" 2>/dev/null || kill -KILL "$OLD" 2>/dev/null
    fi
    rm -f "$PIDF"
  fi
  echo "$(stamp) starting dev server" >> "$SUP"
  # Probed per start, not once: project access can be granted while this runs.
  if doppler secrets -p self-hosted-model -c dev --only-names >/dev/null 2>&1; then
    echo "$(stamp) AWS project reachable — Bedrock enabled" >> "$SUP"
    setsid doppler run -p self-hosted-model -c dev -- \
      doppler run -p ai-pilot -c dev -- npm run dev >> "$LOG" 2>&1 &
  else
    echo "$(stamp) self-hosted-model NOT reachable — starting without it; Bedrock models will refuse by name" >> "$SUP"
    setsid doppler run -p ai-pilot -c dev -- npm run dev >> "$LOG" 2>&1 &
  fi
  echo $! > "$PIDF"
  for _ in $(seq 1 60); do sleep 2; listening && break; done
  if listening; then echo "$(stamp) up — port 3000 listening" >> "$SUP"
  else echo "$(stamp) FAILED to bind in 120s — will reap and retry" >> "$SUP"; fi
done
