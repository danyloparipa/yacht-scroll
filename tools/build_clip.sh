#!/bin/bash
# Usage: tools/build_clip.sh <clip.mp4> <name> <width> [<width>...]
# Extracts frame sets for each width into frames/<name>/<width>/ and records the
# clip in film.json, with a motion-based pace curve (fast stretches get more scroll).
set -euo pipefail
cd "$(dirname "$0")/.."
clip="$1"; name="$2"; shift 2; widths=("$@")
for w in "${widths[@]}"; do
  rm -rf "frames/$name/$w"; mkdir -p "frames/$name/$w"
  ffmpeg -loglevel error -y -i "$clip" -vf "scale=$w:-2:flags=lanczos" -q:v 3 "frames/$name/$w/%04d.jpg"
done
n=$(ls "frames/$name/${widths[0]}" | wc -l | tr -d ' ')
ffmpeg -hide_banner -i "$clip" -vf "scale=480:-1,signalstats,metadata=print:key=lavfi.signalstats.YDIF:file=-" -f null - 2>/dev/null \
  | grep -o 'YDIF=[0-9.]*' | cut -d= -f2 \
  | python3 -c "
import sys, json, statistics as st
d = [float(x) for x in sys.stdin][:$n]
d[0] = 0.0
m = st.median(d[1:])
sm = [sum(d[max(1,i-3):i+4]) / len(d[max(1,i-3):i+4]) if i else 0.0 for i in range(len(d))]
w = [0.0] + [max(x, 0.45 * m) for x in sm[1:]]
tot = sum(w); acc = 0.0; pace = []
for x in w:
    acc += x; pace.append(round(acc / tot, 5))
film = json.load(open('film.json'))
film['clips']['$name'] = {'n': len(pace), 'sizes': sorted(int(x) for x in '${widths[*]}'.split()), 'pace': pace}
json.dump(film, open('film.json', 'w'))
print('$name: frames', len(pace))
"
