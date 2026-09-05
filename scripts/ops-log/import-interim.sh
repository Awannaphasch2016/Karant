#!/usr/bin/env bash
# Imports the interim git records into ops_log: the #80 override + the lens
# runs from docs/record/lens-runs.md. Idempotent-ish: refuses if ops_log
# already holds rows of kind 'override' (run once; append after by living).
set -euo pipefail
DB_URL="${1:-${OPS_LOG_DB_URL:?usage: import-interim.sh <session-pooler-url>  (or set OPS_LOG_DB_URL)}}"
case "$DB_URL" in *:6543*) echo "transaction pooler (6543) — use 5432"; exit 1;; esac

existing=$(psql "$DB_URL" -tAc "select count(*) from ops_log where kind='override'")
[ "$existing" = "0" ] || { echo "ops_log already holds an override row — import already ran. Stopping."; exit 1; }

psql "$DB_URL" -v ON_ERROR_STOP=1 <<'SQL'
insert into ops_log (actor, kind, payload) values
('anak', 'override', jsonb_build_object(
  'record', 'Nordize/karant#80',
  'decision', 'ops_log: append-only grant-gated record store on a third Supabase project, built now',
  'suspends', jsonb_build_array('#78 maturity ladder', 'parity-first (ADR-0005 pattern)', '#77 sequencing'),
  'reason', 'owner, subjective, stated: text+git+local state leaves room to edit mistakes away; per-path text permissions would reinvent database permissions badly; sharing stages need auth+log infra anyway',
  'falsifier', 'if DSL-generated infra replaces this wholesale rather than absorbing it, the timing was wrong',
  'date', '2026-08-26')),
('anak', 'lens_run', jsonb_build_object(
  'run', 1, 'date', '2026-08-26', 'source', 'inferred', 'gate', 'confirmed',
  'lens', 'The path to mapping /shelve and /work-graph onto Karant lines - through #73 gap-5 authority field first, #79 as first exerciser - then Fabric. Everything else defers.',
  'top', '#73',
  'note', 'first live invocation; 🎯 quadrants rev 1-2; discovery: Fabric absent from the graph')),
('anak', 'lens_run', jsonb_build_object(
  'run', 2, 'date', '2026-08-26', 'source', 'inferred', 'gate', 'confirmed',
  'lens', 'The executive override, executed: ops-log infrastructure + its record trail. The DSL path stands but steps behind. Fabric third.',
  'top', 'override bundle',
  'note', 'superseded run 1 same day - churn datum #1, reason recorded (explicit executive decision, #80)'));
SQL
psql "$DB_URL" -c "select id, ts::date, actor, kind, payload->>'run' as run from ops_log order by id"
echo
echo "Imported. docs/record/lens-runs.md stays as the git-side record (append-only,"
echo "now historical); NEW lens runs write to BOTH until the lens procedure is"
echo "pointed at the table — that switch is a lens.md edit, done deliberately."
