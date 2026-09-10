#!/usr/bin/env bash
# Bring the parent's latest into this branch — the ONLY way a branch takes
# changes from above. Refuses to merge develop into anything but anak_dev.
# Usage: scripts/merge-parent.sh
set -euo pipefail
me=$(git branch --show-current); [ -n "$me" ] || { echo "detached HEAD" >&2; exit 1; }
parent=$(git config --get "branch.$me.parent" || true)
[ -n "$parent" ] || parent=$(git log --format=%B "$me" | sed -n 's/^lineage: parent=\([^ ]*\).*/\1/p' | tail -1)
[ -n "$parent" ] || { echo "no recorded parent for $me — run: git config branch.$me.parent <parent>" >&2; exit 1; }
if [ "$parent" = "develop" ] && [ "$me" != "anak_dev" ]; then
  echo "refusing: only anak_dev merges develop; $me's parent is recorded as develop — fix the record" >&2; exit 1
fi
git fetch origin --prune
src="origin/$parent"; git rev-parse -q --verify "$src" >/dev/null || src="$parent"
before=$(git rev-parse HEAD)
git merge --no-ff --no-edit "$src" -m "merge parent: $parent → $me"
if [ "$(git rev-parse HEAD)" = "$before" ]; then echo "$me already contains $src — nothing merged"; else echo "merged $src into $me ($(git rev-parse --short HEAD))"; fi
