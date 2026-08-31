#!/usr/bin/env bash
# build.sh <handle> "<title>" — assemble a report from its body + the shared shell.
#
# WHY THIS EXISTS. Report sources lived in the session scratchpad until
# 2026-08-31, when the scratchpad was cleaned mid-report and every source for
# the FT, HK and HR reports vanished. The PUBLISHED copies survived, so nothing
# was lost to the reader — but a published report could no longer be UPDATED
# from its source, and the shared stylesheet had to be recovered by fetching a
# published page back and cutting it out of the host's wrapper.
#
# A report is a durable deliverable. Its source belongs in the repository with
# everything else that must survive a machine.
set -euo pipefail
h="${1:?handle, e.g. co}"; t="${2:?title}"
d="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
body="$d/${h}-body.html"
[[ -f "$body" ]] || { echo "no body at $body" >&2; exit 1; }
out="$d/build/${h}.html"; mkdir -p "$d/build"
{
  printf '<meta charset="utf-8">\n<title>%s</title>\n' "$t"
  printf '<link rel="preconnect" href="https://fonts.googleapis.com">\n'
  printf '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n'
  printf '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@400;500;600&display=swap">\n'
  cat "$d/_shell/style.html"; cat "$body"; cat "$d/_shell/overlay.html"
} > "$out"
python3 - "$out" <<'PY'
import sys,re
s=open(sys.argv[1],encoding='utf-8').read()
bad=[t for t in ['div','section','figure','svg','p','dl','style'] if len(re.findall(r'<%s[\s>]'%t,s))!=len(re.findall(r'</%s>'%t,s))]
if bad: sys.exit(f"UNBALANCED: {bad}")
if s.splitlines()[0]!='<meta charset="utf-8">': sys.exit("charset must be line 1")
if 'id="stagelay"' not in s: sys.exit("enlarge overlay missing")
raw=set(re.findall(r'#[0-9A-Fa-f]{6}', s.split('</style>',1)[1]))
if raw: sys.exit(f"raw hex colour outside the token block: {raw}")
# Closing tags that are not real HTML elements — `</cw>` closing a <div class="cw">
# is invisible to a per-element balance check and renders as stray text.
# Caught 2026-08-31 in report DS, where the page balanced and still held one.
known=set('a abbr b blockquote br button code dd div dl dt em figcaption figure footer g h1 h2 h3 h4 header hr i img li line link marker meta ol p path pattern rect script section span strong style svg table tbody td text th thead title tr ul defs circle polygon'.split())
bogus=sorted({t for t in re.findall(r'</([a-zA-Z][\w-]*)>', s) if t.lower() not in known})
if bogus: sys.exit(f"closing tags that are not elements: {bogus}")
print(f"OK · {len(s)}B · {s.count('<svg')} figures · {s.count('dgm-enlarge\"')} enlarge controls")
PY
echo "built: $out"
