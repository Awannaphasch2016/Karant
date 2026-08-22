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
# Usage: scripts/new-branch.sh <branch-name> [parent=current branch]
set -euo pipefail
name="${1:?usage: scripts/new-branch.sh <branch-name> [parent=current branch]}"
parent="${2:-$(git branch --show-current)}"
[ -n "$parent" ] || { echo "refusing: detached HEAD and no parent given" >&2; exit 1; }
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
