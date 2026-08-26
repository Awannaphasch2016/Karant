#!/usr/bin/env bash
# ops-log wizard — walks the ONE human step and everything after it.
# Context: Nordize/karant#80 (the override record). ~5 minutes.
set -euo pipefail
say(){ printf '\n\033[1m%s\033[0m\n' "$*"; }

say "STEP 1 — the human step (dashboard):"
cat <<'T'
  1. https://supabase.com/dashboard → New project
     name: anak-ops   region: ap-southeast-1   (free tier is fine)
     THIS MUST NOT be karant-stage or karant-prod. Compare refs, not names.
  2. When it is ready, copy from Project Settings → Database:
     the SESSION POOLER string, port 5432 (the 6543 transaction pooler
     rejects what the canary needs).
T
DB_URL="${OPS_LOG_DB_URL:-}"
if [ -n "$DB_URL" ]; then
  echo "using OPS_LOG_DB_URL from the environment"
else
  read -rp "Paste the session-pooler connection string: " DB_URL
fi
[ -n "$DB_URL" ] || { echo "no URL — stopping"; exit 1; }
case "$DB_URL" in *"db."*.supabase.co*) echo "that is the DIRECT host (IPv6-only — this machine likely cannot reach it); use the SESSION POOLER string from Connect → Session pooler — stopping"; exit 1;; esac
case "$DB_URL" in *:6543*) echo "that is the transaction pooler (6543); use 5432 — stopping"; exit 1;; esac

say "STEP 2 — apply the schema:"
psql "$DB_URL" -v ON_ERROR_STOP=1 -f "$(dirname "$0")/0001_ops_log.sql"

say "STEP 3 — canary the cage (insert must land; UPDATE and DELETE must be refused):"
psql "$DB_URL" -v ON_ERROR_STOP=0 <<'SQL'
set role authenticated;
insert into ops_log (actor, kind, payload)
  values ('wizard', 'note', '{"canary": true}') returning id;
update ops_log set actor = 'tampered' where actor = 'wizard';
delete from ops_log where actor = 'wizard';
reset role;
select count(*) as canary_rows_surviving from ops_log where actor = 'wizard';
SQL
echo
echo "READ THE OUTPUT: the insert must return an id; the update and delete must"
echo "each say 'permission denied' (an error, not '0 rows'); the final count"
echo "must be 1. If the update SUCCEEDED, the cage is open — do not proceed."

say "STEP 4 — first real rows: the override + the two lens runs:"
echo "  run: scripts/ops-log/import-interim.sh \"\$DB_URL\"   (imports docs/record/lens-runs.md + #80)"
echo "Done. Record the project ref beside #80 so 'compare refs' has something to compare."
