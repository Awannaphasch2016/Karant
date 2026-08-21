#!/usr/bin/env bash
# Start a branch from the current one, after pulling origin/develop into it.
# Usage: scripts/new-branch.sh <branch-name> [base=develop]
set -euo pipefail
name="${1:?usage: scripts/new-branch.sh <branch-name> [base=develop]}"
base="${2:-develop}"

if [ -n "$(git status --porcelain --untracked-files=no)" ]; then
  echo "refusing: uncommitted tracked changes — commit or stash first" >&2; exit 1
fi
git fetch origin --prune
git merge --no-edit "origin/$base"
git checkout -b "$name"
git push -u origin "$name"
echo "on $name (from $(git rev-parse --short HEAD), includes origin/$base)"
