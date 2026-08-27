#!/usr/bin/env bash
# admit.sh <d1a|d1b|d3|d4|all> — the chain-merge admission gates.
# Runs each delta's named commands and greps their contracts. One verdict line
# per criterion; a criterion that cannot run prints ABSENT, never a silent
# pass (a station that verifies nothing is worse than one that is absent).
# The SUMMARY contract: every *-checks script ends `SUMMARY <name> <p>/<t>`.
# This script turns chips green; nothing else may.
set -uo pipefail
cd "$(git rev-parse --show-toplevel)"
pass=0; fail=0; absent=0
ok(){ printf '  ✓ %s\n' "$1"; pass=$((pass+1)); }
bad(){ printf '  ✗ %s\n' "$1"; fail=$((fail+1)); }
gone(){ printf '  ∅ ABSENT %s\n' "$1"; absent=$((absent+1)); }
run_summary(){ # run_summary <label> <cmd...> — expects SUMMARY line, 0 failed
  local label=$1; shift
  local out; out=$("$@" 2>&1); local rc=$?
  local sum; sum=$(grep -E '^SUMMARY ' <<<"$out" | tail -1)
  if [ -z "$sum" ]; then gone "$label — no SUMMARY line (rc=$rc)"; return; fi
  if grep -q 'failed' <<<"$sum"; then bad "$label — $sum"; else ok "$label — $sum"; fi
}
d1a(){
  echo "Δ1 · pass A (static)"
  if npm run build >/tmp/admit-build.log 2>&1; then ok "build — zero errors"; else bad "build — see /tmp/admit-build.log"; fi
  run_summary "guards" npm run guards --silent
  if git grep -qi "inFactory" -- src/lib/dsl/ 2>/dev/null; then bad "parity — inFactory still in src/lib/dsl/"; else ok "parity — inFactory gone from dsl/"; fi
  if [ -e prompt ] && git ls-files --error-unmatch prompt >/dev/null 2>&1; then bad "prompt/ — resurrected in tree"; else ok "prompt/ — not resurrected"; fi
}
d1b(){
  echo "Δ1 · pass B (live — requires Δ4 applied)"
  local s; local found=0
  for s in $(node -e "const p=require('./package.json').scripts;for(const k in p)if(/chain/.test(k)&&/check/.test(k))console.log(k)" 2>/dev/null); do
    found=1; run_summary "$s" npm run "$s" --silent
  done
  [ "$found" = 0 ] && gone "chain suites — no chain*check scripts found in package.json (parse the manifest, never scrape)"
}
d3(){
  echo "Δ3 · semantic"
  # scope per d3-term-map: src/ + scripts/ fully; legacy docs/spec mentions and
  # CONTEXT.md/ADR retired-term documentation are RECORDED EXCEPTIONS, not passes
  local hits; hits=$(git grep -il "production line" -- src/ scripts/ ':!scripts/deltas' 2>/dev/null | wc -l)
  if [ "$hits" = 0 ]; then ok "grep 'production line' = 0 in src/ + scripts/ (docs exceptions recorded in d3)"; else bad "grep 'production line' — $hits files in src|scripts still carry it"; fi
  run_summary "messages-checks" npm run messages-checks --silent
}
d4(){
  echo "Δ4 · database (stage only, read-backed)"
  run_summary "db-checks" npm run db-checks --silent
  echo "  (applied-list vs files is scripts/deltas/d4-verify output — read it, it is the stateful evidence)"
}
case "${1:-all}" in
  d1a) d1a;; d1b) d1b;; d3) d3;; d4) d4;;
  all) d1a; d3; d4; d1b;;
  *) echo "usage: admit.sh <d1a|d1b|d3|d4|all>"; exit 2;;
esac
echo "ADMIT REPORT: $pass ok · $fail failed · $absent absent"
[ "$fail" -eq 0 ] && [ "$absent" -eq 0 ]
