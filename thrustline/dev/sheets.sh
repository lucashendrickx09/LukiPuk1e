#!/bin/bash
# dev/sheets.sh outdir id... - six-view contact sheets, three at a time
out=$1; shift; cd "$(dirname "$0")/.."; python3 dev/reg.py && node build.mjs --dev --viewer-only | tail -2
for id in "$@"; do ( timeout 120 node dev/shot.cjs $out/$id.png "{\"id\":\"$id\",\"sheet\":[{}],\"cols\":2,\"w\":800}" 2>&1 | cut -c1-1200 | sed "s/^/$id /"; convert $out/$id.png -quality 85 $out/$id.jpg ) & while [ $(jobs -r | wc -l) -ge 4 ]; do wait -n; done; done; wait
