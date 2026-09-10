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
#   develop › <person>_dev › <stream>
# AMENDED 2026-09-04 (Anak's ruling, proposed from the Nordize seat): the hub
# generalizes — every <person>_dev is a sibling under develop (anak_dev,
# nordize_dev, …), and each person's streams are siblings under their own hub.
# Every stream is a sibling under its person's hub; none stacks on another. A stream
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
  *_dev) [ "$parent" = develop ] || { echo "refusing: $name is a person hub — a hub's parent is develop (ruling 2026-09-04)" >&2; exit 1; } ;;
  *) case "$parent" in
       *_dev) ;;                                  # a stream hangs off its person's hub
       *) echo "refusing: $name would be three hops deep (develop › <person>_dev › $parent › $name)." >&2
          echo "  The shape is two hops: streams are siblings under their person's hub (anak_dev, nordize_dev, …)." >&2
          echo "  If you need what $parent built, merge it up first, then branch from the hub. Prototypes may stack: name it proto/$name" >&2; exit 1 ;;
     esac ;;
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
