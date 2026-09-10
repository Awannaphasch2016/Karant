#!/usr/bin/env bash
# The lens's one door for every non-interactive activation path (#48, #81).
# THIN by design: it invokes the skill and adds nothing — a wrapper that grew
# logic would be a second implementation, the corruption vector lens.md's
# Activation-paths section forbids.
#   scripts/lens.sh "demo first"   → headless-spoken (the arg is the lens)
#   scripts/lens.sh                → headless-inferred (fresh transcript ≤30min)
#                                     or last-confirmed, per lens.md's table
set -euo pipefail
cd "$(dirname "$0")/.."
exec claude -p "/work-graph lens ${*:-}"
