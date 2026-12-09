#!/bin/bash
# sheets.sh <video> <outprefix> [step]: contact sheets of every <step>th frame, 5x4 tiles at 384px.
# Sheet k, tile t (row-major, from 0) = frame (k*20 + t)*step + 1.
set -e; step=${3:-4}
ffmpeg -loglevel error -y -i "$1" -vf "select='not(mod(n\,$step))',scale=384:-1,tile=5x4" -fps_mode vfr "$2_%02d.jpg"
ls "$2"_*.jpg | wc -l
