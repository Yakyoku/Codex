#!/usr/bin/env bash
# 区域の環境音（public/static/audio/*.m4a）を、同じ大きさ（-18 LUFS、山 -1.5dBTP）にそろえる。区域によって -16.6〜-22.2 LUFS と差があり、同じ器官の中でも区域を移ると音の大きさが変わっていた。
#   bash scripts/normalize-beds.sh（そろえたあとは scripts/audio-check.mjs で器官ごとの音楽の係数を測り直す）
set -euo pipefail
cd "$(dirname "$0")/../public/static/audio"
for f in *.m4a; do L=$(ffmpeg -hide_banner -nostats -i "$f" -af ebur128 -f null - 2>&1 | grep -E "^\s+I:" | tail -1 | awk '{print $2}')
  g=$(python3 -c "print(round(-18-float('$L'),2))"); br=$(ffprobe -v error -show_entries format=bit_rate -of csv=p=0 "$f")
  ffmpeg -v error -y -i "$f" -af "volume=${g}dB,alimiter=limit=0.84:level=false" -c:a aac -b:a "${br:-96000}" -movflags +faststart "${f%.m4a}.tmp.m4a" && mv "${f%.m4a}.tmp.m4a" "$f"; echo "$f $L -> $g dB"; done
