#!/usr/bin/env bash
# Shared by scripts/lineage.sh and scripts/subtree.sh. Source it; do not run it.
#
# load_parents      fills the associative array P: P[child]=parent, from
#                   branch.<name>.parent config, else the "lineage:" root commit.
# ref_of <branch>   the local ref, or origin/<branch> when only the remote exists
# fork_point <b> <p>  prints "<sha> <date> <kind>": kind=root when the branch
#                   carries a 'lineage:' root commit (the TRUE split), else
#                   kind=base for merge-base — the LATEST shared commit, which is
#                   later than the real split once the branch has merged its
#                   parent. Git records ancestry, not "branched from"; only the
#                   root commit records that.
# load_worktrees    fills W: W[branch]=path, and D: D[branch]=dirty-count
# wt_label <branch>  the worktree column: "⑂ name" · "main checkout" · "—" when the
#                   branch has none, plus "✎n" when n tracked files are modified there.
#                   By NAME because every path shares a long prefix and the answer —
#                   can a second session drive this branch? — belongs where it is read.
# depth_of <b>      hops from develop via recorded parents (develop=0, anak_dev=1, a stream=2)
# is_proto <b>      true for proto/* — ephemeral, exempt from the two-hop rule
MAX_DEPTH=2
declare -A P W D
load_parents(){
  for b in $(git for-each-ref --format='%(refname:short)' refs/heads/); do
    local p; p=$(git config --get "branch.$b.parent" 2>/dev/null || true)
    [ -z "$p" ] && p=$(git log --format=%B "$b" 2>/dev/null | sed -n 's/^lineage: parent=\([^ ]*\).*/\1/p' | tail -1)
    [ -n "$p" ] && P[$b]=$p
  done
}
ref_of(){ git rev-parse -q --verify "$1" >/dev/null && echo "$1" || echo "origin/$1"; }
fork_point(){
  local b=$1 p=$2 ref pref root
  ref=$(ref_of "$b"); pref=$(ref_of "$p")
  root=$(git log --format='%H' --grep="^lineage: parent=$p " "$ref" 2>/dev/null | tail -1)
  if [ -n "$root" ]; then
    local base; base=$(git log -1 --format=%B "$root" | sed -n 's/^lineage: parent=[^ ]* base=\([^ ]*\).*/\1/p')
    echo "$(git rev-parse --short "$base" 2>/dev/null || echo "$base") $(git log -1 --format=%ad --date=short "$base" 2>/dev/null) root"
  else
    local mb; mb=$(git merge-base "$ref" "$pref" 2>/dev/null) || { echo "? ? none"; return; }
    echo "$(git rev-parse --short "$mb") $(git log -1 --format=%ad --date=short "$mb") base"
  fi
}
load_worktrees(){
  local path branch
  while IFS= read -r line; do
    case "$line" in
      worktree\ *) path=${line#worktree } ;;
      branch\ *)   branch=${line#branch refs/heads/}; W[$branch]=$path
                   D[$branch]=$(git -C "$path" status --porcelain --untracked-files=no 2>/dev/null | wc -l | tr -d ' ') ;;
    esac
  done < <(git worktree list --porcelain)
}
depth_of(){ local b=$1 d=0; while [ -n "${P[$b]:-}" ]; do b=${P[$b]}; d=$((d+1)); done; [ "$b" = develop ] && echo $d || echo "?"; }
is_proto(){ case "$1" in proto/*) return 0;; *) return 1;; esac; }

MAIN_WT=$(git rev-parse --show-toplevel 2>/dev/null)
wt_label(){
  local b=$1 wt
  if [ -n "${W[$b]:-}" ]; then
    case "${W[$b]}" in
      */.claude/worktrees/*) wt="⑂ ${W[$b]##*/.claude/worktrees/}";;
      *) [ "${W[$b]}" = "$MAIN_WT" ] && wt="main checkout" || wt="${W[$b]}";;
    esac
    [ "${D[$b]:-0}" != 0 ] && wt="$wt ✎${D[$b]}"
  else wt="—"; fi
  printf '%s' "$wt"
}
