#!/usr/bin/env bash
# The FAMILY of one branch — the word is load-bearing: the spine of ancestors above it, the whole subtree
# below it, and for every branch — where it forked from its parent, what has
# flowed since, and which worktree (if any) holds it. scripts/lineage.sh is the
# forest from develop and the consistency check; this is the view from X.
#
# Why the worktree column: two sessions can only run in parallel on branches
# that each have their OWN checkout. A branch with no worktree can only be
# edited in the main checkout, and a dirty worktree is one somebody is in.
#
# Renamed from subtree.sh 2026-08-23. A subtree is DESCENDANTS ONLY, everywhere else in
# computing and in `git subtree` (an unrelated feature). This shows ancestors AND
# descendants AND siblings, so the old name was wrong in the direction that misleads.
# CONTEXT.md defines Family; Spine is the upward half alone.
#
# Usage: scripts/family.sh [branch=current] [--window N] [--hook]
#   --window N  a fixed window around the branch instead of the full family:
#               N hops up, N hops down, every sibling, and a count for what
#               falls outside. The window IS the policy — a family kept wide
#               and shallow fits inside it, and "+3 above" is the chain showing.
#   --hook      compact: "[family]" prefix, no legend (for session-start)
set -uo pipefail
. "$(dirname "$0")/lib/branch-parents.sh"
x="" win="" hook=0 line1=0
while [ $# -gt 0 ]; do case "$1" in
  --window) win="$2"; shift 2;; --window=*) win="${1#--window=}"; shift;;
  --hook) hook=1; shift;; --line) line1=1; shift;; *) x="$1"; shift;; esac; done
[ -n "$x" ] || x=$(git branch --show-current); [ -n "$x" ] || { echo "detached HEAD and no branch given" >&2; exit 1; }
git rev-parse -q --verify "$x" >/dev/null || git rev-parse -q --verify "origin/$x" >/dev/null || { echo "no such branch: $x" >&2; exit 1; }
# NOT in --hook mode. A session-start hook runs before the human can do anything and is
# killed by a timeout; `git fetch` reaches the network, so on a slow link the whole family
# block is replaced by "family.sh failed". Observed 2026-08-21: the same call took 1.3s on
# a retry, which is exactly how an intermittent network failure presents — as a broken
# script. Ahead/behind then read against the last-known remote, which is the right trade for
# an orientation printed at startup: slightly stale beats absent.
[ $hook = 1 ] || [ "$line1" = 1 ] || git fetch -q origin --prune 2>/dev/null || true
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
  if [ "$dep" != "?" ] && [ "$dep" -gt "$MAX_DEPTH" ] && ! is_proto "$b"; then
    if [ -n "$win" ]; then flow="$flow  ⚠ ${dep} hops"   # the window's own last line states the rule once
    else flow="$flow  ⚠ ${dep} hops (rule: $MAX_DEPTH — develop › anak_dev › stream)"; fi
  fi
  wt=$(wt_label "$b")
  printf '%s%s%s  %s  %s  %s\n' "$(printf '%*s' "$d" '')" "$mark" "$b" "$fp" "$flow" "$wt"
}
is_proto(){ case "$1" in proto/*) return 0;; esac; return 1; }

# --line: ONE line for a statusline. The spine answers "how did I get here"; this answers
# "who is beside me, who is below me, and which of them has its own checkout" — the question
# asked when deciding where to put a second session, which is not a start-of-session question.
# ⑂ marks a branch with its own worktree: the ones two sessions can drive at once.
if [ "$line1" = 1 ]; then
  # ONE structure, not two. The spine already ends with parent → self, so an "↑parent ★self"
  # beside it printed both twice. ★ is the pivot instead: everything LEFT of it is ancestry,
  # everything RIGHT is descendants, and position carries the direction no arrow is needed for.
  #
  # THE SPINE IS SHOWN IN FULL, deliberately. Abbreviating it hid exactly the hops the two-hop
  # rule forbids. Under a correct shape the whole thing is three names, so "full" costs nothing
  # when healthy and the LENGTH is the smell — no ⚠, no threshold, no rule duplicated here.
  # Measured 2026-08-23: full + folded + merged is 26 columns SHORTER than the abbreviated
  # version it replaces, because the duplication and the repeated stem cost more than eliding saved.
  mark(){ [ -n "${W[$1]:-}" ] && printf '%s⑂' "$1" || printf '%s' "$1"; }
  kids(){ for k in "${!P[@]}"; do [ "${P[$k]}" = "$1" ] && ! is_proto "$k" && echo "$k"; done | sort; }
  # Ancestors, root-first.
  anc=(); p=${P[$x]:-}; while [ -n "$p" ]; do anc=("$p" "${anc[@]}"); p=${P[$p]:-}; done
  # Descendants and siblings, gathered FIRST: the stem must be computed over every segment
  # that will be DISPLAYED, or a line viewed from the root folds its ancestors and not its
  # children — which is the same name rendered two different ways on one line.
  dsc=(); c=$(kids "$x"); kn=$(printf '%s' "$c" | grep -c . || true)
  if [ "$kn" = 1 ]; then
    cur=$c; while [ -n "$cur" ]; do dsc+=("$cur"); nx=$(kids "$cur"); [ "$(printf '%s' "$nx" | grep -c . || true)" = 1 ] || break; cur=$nx; done
  elif [ "$kn" -gt 1 ]; then while read -r k; do [ -n "$k" ] && dsc+=("$k"); done <<< "$(echo "$c" | head -2)"; fi
  sl=""; sn=0
  if [ -n "${P[$x]:-}" ]; then
    sl=$(for k in "${!P[@]}"; do [ "${P[$k]}" = "${P[$x]}" ] && [ "$k" != "$x" ] && ! is_proto "$k" && echo "$k"; done | sort)
    sn=$(printf '%s' "$sl" | grep -c . || true)
  fi
  sibs=(); while read -r k; do [ -n "$k" ] && sibs+=("$k"); done <<< "$(echo "$sl" | head -2)"
  # The stem is folded to "·" only where it is a LITERAL prefix — otherwise two differently
  # named branches could render identically. The stem must itself be one of the segments.
  stem=""
  for cand in "${anc[@]}" "$x" ${dsc[@]+"${dsc[@]}"}; do
    hits=0; for seg in "${anc[@]}" "$x" ${dsc[@]+"${dsc[@]}"} ${sibs[@]+"${sibs[@]}"}; do case "$seg" in "$cand"_*) hits=$((hits+1));; esac; done
    [ "$hits" -ge 2 ] && [ ${#cand} -gt ${#stem} ] && stem="$cand"
  done
  fold(){ case "$1" in "$stem"_*) [ -n "$stem" ] && printf '·%s' "${1#${stem}_}" || printf '%s' "$1";; *) printf '%s' "$1";; esac; }
  # Pathological ceiling: past 7 segments the line would wrap and wreck the layout, so elide
  # the middle — but print the COUNT, so the smell survives the only case where hiding wins.
  out=""; n=${#anc[@]}
  if [ "$n" -gt 7 ]; then
    out="$(mark "${anc[0]}") › +$((n-2)) › $(fold "${anc[$((n-1))]}")$( [ -n "${W[${anc[$((n-1))]}]:-}" ] && printf '⑂')"
  else
    for a in "${anc[@]}"; do out="$out$(fold "$a")$( [ -n "${W[$a]:-}" ] && printf '⑂') › "; done
  fi
  out="$out★$(fold "$x")$( [ -n "${W[$x]:-}" ] && printf '⑂')"
  # Descendants continue RIGHTWARD past ★ — no arrow, position says it.
  if [ "$kn" = 1 ]; then
    for k in ${dsc[@]+"${dsc[@]}"}; do out="$out › $(fold "$k")$( [ -n "${W[$k]:-}" ] && printf '⑂')"; done
  elif [ "$kn" -gt 1 ]; then
    out="$out › "; for k in ${dsc[@]+"${dsc[@]}"}; do out="$out$(fold "$k")$( [ -n "${W[$k]:-}" ] && printf '⑂') "; done
    out="${out% }"; [ "$kn" -gt 2 ] && out="$out+$((kn-2))"
  fi
  # Siblings are the one thing genuinely off the spine — they hang off the parent, sideways.
  sib=""; for k in ${sibs[@]+"${sibs[@]}"}; do sib="$sib$(fold "$k")$( [ -n "${W[$k]:-}" ] && printf '⑂') "; done
  if [ "$sn" -gt 0 ]; then out="$out  ⇄${sib% }"; [ "$sn" -gt 2 ] && out="$out+$((sn-2))"
  else out="$out  ⇄—"; fi
  echo "$out"; exit 0
fi
if [ -n "$win" ]; then
  pre=""; [ $hook = 1 ] && pre="[family] "
  pad=${#pre}; sp(){ printf '%*s' "$1" ''; }
  # ancestors, nearest first
  anc=(); p=${P[$x]:-}; while [ -n "$p" ]; do anc+=("$p"); p=${P[$p]:-}; done
  above=$(( ${#anc[@]} > win ? ${#anc[@]} - win : 0 ))
  shown=(); for ((i=${#anc[@]}-1-above; i>=0; i--)); do shown+=("${anc[$i]}"); done
  first=1; d=0
  for a in "${shown[@]}"; do
    if [ $first = 1 ]; then printf '%s' "$pre"; first=0; else sp "$pad"; fi
    line "$a" "$d" ""; d=$((d+2))
  done
  [ $first = 1 ] && printf '%s' "$pre" || sp "$pad"
  line "$x" "$d" "★ "
  # descendants to depth win, counting the rest
  below=0
  desc(){ local b=$1 dd=$2 depth=$3
    for c in $(for k in "${!P[@]}"; do [ "${P[$k]}" = "$b" ] && echo "$k"; done | sort); do
      is_proto "$c" && continue
      if [ "$depth" -lt "$win" ]; then sp "$pad"; line "$c" "$dd" ""; desc "$c" $((dd+2)) $((depth+1))
      else below=$((below+1+$(git for-each-ref --format='%(refname:short)' refs/heads/ | while read -r k; do [ "${P[$k]:-}" = "$c" ] && echo 1; done | wc -l))); fi
    done; }
  desc "$x" $((d+2)) 0
  # siblings
  px=${P[$x]:-}; sib=""
  [ -n "$px" ] && sib=$(for k in "${!P[@]}"; do [ "${P[$k]}" = "$px" ] && [ "$k" != "$x" ] && ! is_proto "$k" && echo "$k"; done | sort | tr '\n' ' ')
  sp "$pad"; echo "siblings of $x: ${sib:-(none)}"
  par=$(for k in "${!W[@]}"; do echo "$k"; done | sort | tr '\n' ' ')
  sp "$pad"; echo "own worktree (can run in parallel): ${par:-none}"
  [ "$above" -gt 0 ] && { sp "$pad"; echo "… +$above above the window — the rule is $MAX_DEPTH hops (develop › anak_dev › stream); this chain is deeper"; }
  [ "$below" -gt 0 ] && { sp "$pad"; echo "… +$below below the window"; }
  # ephemeral: proto/* — a declared class, never an error; nearest base shown
  eph=""
  for b in $(git for-each-ref --format='%(refname:short)' refs/heads/); do
    is_proto "$b" || continue
    best="" bestn=-1
    for c in "${!P[@]}" develop; do n=$(git rev-list --count "$(git merge-base "$b" "$(ref_of "$c")" 2>/dev/null || echo HEAD)" 2>/dev/null || echo 0); [ "$n" -gt "$bestn" ] && { bestn=$n; best=$c; }; done
    eph="$eph$(sp "$pad")ephemeral: $b ~$best  $(wt_label "$b")"$'\n'
  done
  [ -n "$eph" ] && printf '%s' "$eph"
  exit 0
fi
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
echo "+a/-b = ahead/behind the parent · ★ = this checkout · ⑂ name = has its own worktree (a second session can drive it) · — = no worktree, main checkout only · ✎n = n uncommitted files there"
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
  echo; echo "unplaced or ephemeral (proto/*) — no recorded parent; suggestion only, record with: git config branch.<b>.parent <p>:"
  for b in "${un[@]}"; do
    echo "  $b  nearest by merge-base: $(nearest "$b")  ${W[$b]:-— no worktree}"
  done
fi
