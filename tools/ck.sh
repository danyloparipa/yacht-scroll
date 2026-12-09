#!/bin/bash
# ck.sh <NN> <url>: download extension clip NN into v3/, QA it alone and joined to the previous clip, make review sheets.
set -e; cd "$(dirname "$0")/../v3"
curl -s -o $1.mp4 "$2"
prev=$(printf "%02d" $((10#$1 - 1)))
echo "clip $1:"; python3 ../tools/qa.py $1.mp4
ffmpeg -loglevel error -y -i $prev.mp4 -i $1.mp4 -filter_complex "[0:v][1:v]concat=n=2:v=1[v]" -map "[v]" -c:v libx264 -crf 14 join$1.mp4
echo "join $prev+$1:"; python3 ../tools/qa.py join$1.mp4 | head -5
../tools/sheets.sh $1.mp4 s$1 6 >/dev/null
