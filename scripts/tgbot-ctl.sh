#!/bin/bash
# tgbot-ctl — the ONLY way the card bot starts or stops. Pidfile-owned;
# kills by ps-parse (never pgrep patterns that match the caller); starts
# exactly one. Born 2026-09-15 after an evening of duplicate instances.
PIDF=/tmp/claude-1000/-workspaces-karant/tgbot.pid
LOG=/tmp/claude-1000/-workspaces-karant/tgbot.log
stop() {
  for p in $(ps aux | grep '[t]elegram-card-bot.mjs' | awk '{print $2}') \
           $(ps aux | grep '[d]oppler run.*telegram-card-bot' | awk '{print $2}'); do
    kill -9 "$p" 2>/dev/null; done
  rm -f "$PIDF"; sleep 2
}
start() {
  local n=$(ps aux | grep -c '[t]elegram-card-bot.mjs')
  [ "$n" -gt 0 ] && { echo "already running ($n) — stop first"; return 1; }
  local OPS=$(doppler secrets get OPS_LOG_DB_URL -p ops -c dev --plain 2>/dev/null)
  local GROQ=$(doppler secrets get GROQ_API_KEY -p assistant-agent -c dev --plain 2>/dev/null)
  setsid nohup env OPS_LOG_DB_URL="$OPS" GROQ_API_KEY="$GROQ" doppler run -p ai-pilot -c dev --preserve-env \
    -- node /workspaces/karant/scripts/telegram-card-bot.mjs >> "$LOG" 2>&1 < /dev/null &
  echo $! > "$PIDF"; sleep 6
  ps aux | grep '[t]elegram-card-bot.mjs' | awk '{print "bot node pid:", $2}'
}
case "$1" in stop) stop;; start) start;; restart) stop; start;; status) ps aux | grep '[t]elegram-card-bot.mjs' | awk '{print $2}'; tail -1 "$LOG";; *) echo "tgbot-ctl start|stop|restart|status";; esac
