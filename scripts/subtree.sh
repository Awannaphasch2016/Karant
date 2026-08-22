#!/usr/bin/env bash
# The FAMILY of one branch: the spine of ancestors above it, the whole subtree
# below it, and for every branch — where it forked from its parent, what has
# flowed since, and which worktree (if any) holds it. scripts/lineage.sh is the
# forest from develop and the consistency check; this is the view from X.
#
# Why the worktree column: two sessions can only run in parallel on branches
# that each have their OWN checkout. A branch with no worktree can only be
# edited in the main checkout, and a dirty worktree is one somebody is in.
#
# Usage: scripts/subtree.sh [branch=current]
set -uo pipefail
. "$(dirname "$0")/lib/branch-parents.sh"
x="${1:-$(git branch --show-current)}"; [ -n "$x" ] || { echo "detached HEAD and no branch given" >&2; exit 1; }
git rev-parse -q --verify "$x" >/dev/null || git rev-parse -q --verify "origin/$x" >/dev/null || { echo "no such branch: $x" >&2; exit 1; }
git fetch -q origin --prune 2>/dev/null || true
load_parents; load_worktrees
here=$(git branch --show-current)

line(){ # <branch> <indent> <marker>
  local b=$1 d=$2 mark=$3 p ref fp flow="" wt
  p=${P[$b]:-}   # a separate statement: ${P[$b]} in the same `local` expands BEFORE b is assigned
  ref=$(ref_of "$b")
  if [ "$b" = develop ]; then fp="(root — the shared trunk; only anak_dev merges it)"
  elif [ -n "$p" ]; then
    read -r sha date kind <<<"$(fork_point "$b" "$p")"
    [ "$kind" = base ] && sha="~$sha"
    fp="← $p @ $sha $date"
    local pref; pref=$(ref_of "$p")
    git rev-parse -q --verify "$pref" >/dev/null && flow="+$(git rev-list --count "$pref..$ref" 2>/dev/null)/-$(git rev-list --count "$ref..$pref" 2>/dev/null)"
  else fp="(no recorded parent)"; fi
  local dep; dep=$(depth_of "$b")
  [ "$dep" != "?" ] && [ "$dep" -gt "$MAX_DEPTH" ] && ! is_proto "$b" && flow="$flow  ⚠ ${dep} hops (rule: $MAX_DEPTH — develop › anak_dev › stream)"
  if [ -n "${W[$b]:-}" ]; then
    wt="${W[$b]}"; [ "${D[$b]:-0}" != 0 ] && wt="$wt  ✎ ${D[$b]} uncommitted"
  else wt="— no worktree"; fi
  printf '%s%s%s  %s  %s  %s\n' "$(printf '%*s' "$d" '')" "$mark" "$b" "$fp" "$flow" "$wt"
}
# spine: ancestors from the root down to X's parent
spine=(); p=${P[$x]:-}; while [ -n "$p" ]; do spine=("$p" "${spine[@]}"); p=${P[$p]:-}; done
d=0; for a in "${spine[@]}"; do line "$a" $d "" ; d=$((d+2)); done
show(){ local b=$1 d=$2; local mark=""; [ "$b" = "$here" ] && mark="★ "
  line "$b" "$d" "$mark"
  for c in $(for k in "${!P[@]}"; do [ "${P[$k]}" = "$b" ] && echo "$k"; done | sort); do show "$c" $((d+2)); done
}
show "$x" "$d"
echo
echo "@ fork point: the lineage root commit where one exists; ~sha = merge-base, the LATEST shared commit, which may be later than the real split"
echo "+a/-b = commits ahead of / behind the parent · ★ = the branch this checkout is on · ✎ = someone is mid-work in that worktree"
un=(); pr=(); for b in $(git for-each-ref --format='%(refname:short)' refs/heads/); do
  [ "$b" = main ] || [ "$b" = develop ] || [ -n "${P[$b]:-}" ] && continue
  is_proto "$b" && pr+=("$b") || un+=("$b"); done
nearest(){ local b=$1 best="" bestn=-1 c n
    for c in "${!P[@]}" develop; do
      [ "$c" = "$b" ] && continue
      n=$(git rev-list --count "$(git merge-base "$b" "$(ref_of "$c")" 2>/dev/null || echo HEAD)" 2>/dev/null || echo 0)
      [ "$n" -gt "$bestn" ] && { bestn=$n; best=$c; }
    done
    local mb; mb=$(git merge-base "$b" "$(ref_of "$best")" 2>/dev/null)
    echo "$best @ $(git rev-parse --short "$mb") $(git log -1 --format=%ad --date=short "$mb")"; }
if [ ${#pr[@]} -gt 0 ]; then
  echo; echo "ephemeral (proto/*) — exempt from the two-hop rule; the result lives in a PR:"
  for b in "${pr[@]}"; do echo "  $b  off $(nearest "$b")  ${W[$b]:-— no worktree}"; done
fi
if [ ${#un[@]} -gt 0 ]; then
  echo; echo "unplaced — no recorded parent (suggestion only; record with: git config branch.<b>.parent <p>):"
  for b in "${un[@]}"; do
    echo "  $b  nearest by merge-base: $(nearest "$b")  ${W[$b]:-— no worktree}"
  done
fi
