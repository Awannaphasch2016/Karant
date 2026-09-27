#!/usr/bin/env bash
# racing — resume a seat by name instead of retyping the --resume incantation.
#
#   racing                 -> the seat named "racing" (Anak's main seat)
#   racing Nordize         -> "racing-Nordize"   (case-insensitive)
#   racing racing-Top      -> "racing-Top"       (full name also accepted)
#   racing -l | --list     -> every seat found, newest first
#   racing Jo -- --model opus   -> everything after `--` goes to claude
#
# WHY THIS IS NOT THE ONE-LINER IT REPLACES. The obvious form is
#   --resume $(basename $(grep -l '"customTitle":"NAME"' …/*.jsonl | head -1) .jsonl)
# and `head -1` is the bug: grep emits paths in GLOB order, not recency, so a
# seat whose name appears in several transcripts (a rename, a resumed copy)
# resumes whichever path sorts first — silently, and usually the oldest. This
# sorts by mtime and prints what it chose, so a wrong pick is visible rather
# than merely wrong.
#
# It also REFUSES an unmatched name and lists what exists. Guessing the closest
# seat would put a person in someone else's conversation, which is the one
# failure here that cannot be undone by quitting.
set -euo pipefail

PROJ="${RACING_PROJECTS_DIR:-$HOME/.claude/projects}"
CLAUDE_BIN="${RACING_CLAUDE_BIN:-claude}"

seats() {
  # name<TAB>path<TAB>mtime, newest first. One line per transcript.
  grep -lE '"customTitle":"racing(-[^"]*)?"' "$PROJ"/*/*.jsonl 2>/dev/null | while read -r f; do
    n=$(grep -hoE '"customTitle":"racing(-[^"]*)?"' "$f" | tail -1 | sed 's/.*:"//; s/"$//')
    printf '%s\t%s\t%s\n' "$n" "$f" "$(stat -c %Y "$f")"
  done | sort -t$'\t' -k3,3nr
}

if [ "${1:-}" = "-l" ] || [ "${1:-}" = "--list" ]; then
  printf '%-22s %s\n' "SEAT" "LAST ACTIVITY"
  seats | awk -F'\t' '!seen[$1]++ { "date -d @" $3 " +\"%Y-%m-%d %H:%M\"" | getline d; printf "%-22s %s\n", $1, d }'
  exit 0
fi

raw="${1:-racing}"
[ $# -gt 0 ] && shift || true
# Strip a leading `--` so `racing -- --flag` works with no seat named.
[ "${raw}" = "--" ] && { set -- "$@"; raw="racing"; }

case "$raw" in
  racing|racing-*) seat="$raw" ;;
  *)               seat="racing-$raw" ;;
esac

# Case-insensitive resolve against real seat names, so `racing nordize` works.
resolved=$(seats | awk -F'\t' -v want="$(printf '%s' "$seat" | tr 'A-Z' 'a-z')" \
  'tolower($1)==want { print; exit }')

if [ -z "$resolved" ]; then
  echo "racing: no seat named '$seat'." >&2
  echo "Seats that exist:" >&2
  seats | awk -F'\t' '!s[$1]++ { print "  " $1 }' >&2
  exit 1
fi

name=$(printf '%s' "$resolved" | cut -f1)
file=$(printf '%s' "$resolved" | cut -f2)
sid=$(basename "$file" .jsonl)

echo "racing: resuming $name  (session $sid)" >&2

# Drop a leading `--` separator before passing the rest through.
[ "${1:-}" = "--" ] && shift
if [ -n "${RACING_DRY:-}" ]; then
  echo "DRY: $CLAUDE_BIN --dangerously-skip-permissions --resume $sid $*" >&2
  exit 0
fi
exec "$CLAUDE_BIN" --dangerously-skip-permissions --resume "$sid" "$@"
