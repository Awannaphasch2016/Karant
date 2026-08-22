#!/usr/bin/env bash
# Start a branch from its PARENT, and record the parent — so the tree is evidence.
#
# The rule (2026-08-21): a branch has exactly one parent. Only `anak_dev` merges
# origin/develop; every other branch takes develop's changes by merging its parent
# (scripts/merge-parent.sh), one hop at a time, and merges back the same way in
# reverse. Git records commit ancestry, not "branched from <name>", so the parent
# is recorded twice: in `branch.<name>.parent` (local config, fast to read) and in
# an EMPTY COMMIT at the branch root (in history, shared, survives a clone).
# scripts/lineage.sh prints the tree and checks both against merge-base.
#
# THE SHAPE (2026-08-21, stated by Anak): TWO HOPS DEEP, WIDE AT THE LEAVES.
#   develop › anak_dev › <stream>
# Every stream is a sibling under anak_dev; none stacks on another. A stream
# that needs what another stream built waits for that stream to merge up, then
# merge-parent brings it down — one hop. Stacking was how a six-deep chain grew
# in one week, where a fix needed five merges to reach the leaf. The exception
# is proto/<name>: ephemeral, may hang off anything, its result lives in a PR.
#
# Usage: scripts/new-branch.sh <branch-name> [parent=anak_dev]
set -euo pipefail
name="${1:?usage: scripts/new-branch.sh <branch-name> [parent=anak_dev]}"
parent="${2:-anak_dev}"
case "$name" in
  proto/*) ;;                                     # ephemeral: any parent
  anak_dev) [ "$parent" = develop ] || { echo "refusing: anak_dev's parent is develop" >&2; exit 1; } ;;
  *) [ "$parent" = anak_dev ] || { echo "refusing: $name would be three hops deep (develop › anak_dev › $parent › $name)." >&2
       echo "  The shape is two hops: streams are siblings under anak_dev. If you need what $parent built," >&2
       echo "  merge $parent up first, then branch from anak_dev. Prototypes may stack: name it proto/$name" >&2; exit 1; } ;;
esac
if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "refusing: uncommitted tracked changes — commit them, or move them by path" >&2; exit 1
fi
git fetch origin --prune
if git rev-parse -q --verify "origin/$parent" >/dev/null; then
  git checkout -q "$parent"
  git merge -q --ff-only "origin/$parent" 2>/dev/null || {
    echo "refusing: local $parent has diverged from origin/$parent — reconcile first" >&2; exit 1; }
else
  git checkout -q "$parent"
fi
base=$(git rev-parse --short HEAD)
git checkout -q -b "$name"
git config "branch.$name.parent" "$parent"
git commit -q --allow-empty -m "branch: $name ← $parent @ $base

lineage: parent=$parent base=$base
The root of this branch. Its parent is the only branch it merges from, and the
only branch it merges back into. scripts/lineage.sh reads this line."
git push -q -u origin "$name"
echo "on $name ← $parent @ $base"
