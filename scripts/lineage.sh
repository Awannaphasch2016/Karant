#!/usr/bin/env bash
# Print the branch tree from the RECORDED parents, and check each against the
# graph. Record = branch.<name>.parent config, else the "lineage:" root commit.
# Graph = is the parent's merge-base with the child an ancestor of the parent tip
# (true), and has the child merged anything ELSE from above (a cross-merge).
# Exit 1 if any recorded parent disagrees with the graph.
set -uo pipefail
git fetch -q origin --prune 2>/dev/null || true
. "$(dirname "$0")/lib/branch-parents.sh"   # MAX_DEPTH, depth_of, is_proto; P is re-filled below
for b in $(git for-each-ref --format='%(refname:short)' refs/heads/); do
  p=$(git config --get "branch.$b.parent" 2>/dev/null || true)
  [ -z "$p" ] && p=$(git log --format=%B "$b" 2>/dev/null | sed -n 's/^lineage: parent=\([^ ]*\).*/\1/p' | tail -1)
  [ -n "$p" ] && P[$b]=$p
done
bad=0
show(){ local b=$1 d=$2; local p=${P[$b]:-}   # two statements: ${P[$b]} expands BEFORE b is assigned in one
  local ref="$b"; git rev-parse -q --verify "$b" >/dev/null || ref="origin/$b"
  local ahead="" flag=""
  if [ -n "$p" ]; then
    local pref="$p"; git rev-parse -q --verify "$p" >/dev/null || pref="origin/$p"
    if git rev-parse -q --verify "$pref" >/dev/null; then
      ahead=" +$(git rev-list --count "$pref..$ref" 2>/dev/null) -$(git rev-list --count "$ref..$pref" 2>/dev/null)"
      git merge-base --is-ancestor "$(git merge-base "$ref" "$pref")" "$pref" 2>/dev/null || { flag=" ✗ not descended from $p"; bad=1; }
      # cross-merge: a merge commit on this branch whose second parent is develop, and this is not anak_dev
      if [ "$b" != "anak_dev" ] && [ "$p" != "develop" ]; then
        x=$(git log --merges --format=%s "$pref..$ref" 2>/dev/null | grep -ciE "origin/develop|'develop'|from Nordize/develop" || true)
        [ "$x" -gt 0 ] && flag="$flag ⚠ $x merge(s) from develop (cross-merge)"
      fi
    else flag=" ? parent $p not found"; fi
  fi
  local dep; dep=$(depth_of "$b")
  [ "$dep" != "?" ] && [ "$dep" -gt "$MAX_DEPTH" ] && ! is_proto "$b" && flag="$flag ⚠ $dep hops deep (rule: $MAX_DEPTH)"
  printf '%s%s%s%s\n' "$(printf '%*s' $((d*4)) '')" "$b" "$ahead" "$flag"
  for c in $(for k in "${!P[@]}"; do [ "${P[$k]}" = "$b" ] && echo "$k"; done | sort); do show "$c" $((d+1)); done
}
echo "develop"; show anak_dev 1
# orphans: recorded-parent branches whose root is not develop-rooted
for b in "${!P[@]}"; do p=${P[$b]}; while [ -n "${P[$p]:-}" ]; do p=${P[$p]}; done; [ "$p" != "develop" ] && echo "(orphan) $b … root $p"; done
unrec=$(git for-each-ref --format='%(refname:short)' refs/heads/ | while read -r b; do [ -z "${P[$b]:-}" ] && [ "$b" != "main" ] && [ "$b" != "develop" ] && echo "$b"; done)
[ -n "$unrec" ] && echo "no recorded parent: $(echo $unrec | tr '\n' ' ')"
exit $bad
