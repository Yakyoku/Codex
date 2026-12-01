#!/usr/bin/env bash
# 録音した声を、1本ずつ同じ大きさ（-20 LUFS、最大の山 -2dBTP）にそろえる。声どうし（シマー -19 〜 セージ -31 LUFS）や行ごとの差をなくす。
#   bash scripts/normalize-voices.sh　（再び実行しても、すでにそろっているものはほぼ変わらない）
set -euo pipefail
cd "$(dirname "$0")/../public/static/voice"
norm() { f="$1"; L=$(ffmpeg -hide_banner -nostats -i "$f" -af ebur128 -f null - 2>&1 | grep -E "^\s+I:" | tail -1 | awk '{print $2}')
  g=$(python3 -c "L=float('$L'); print(round(max(-6,min(14,-20-L)),2))")
  ffmpeg -v error -y -i "$f" -af "volume=${g}dB,alimiter=limit=0.79:level=false" -c:a aac -b:a 32k -ac 1 -ar 24000 -movflags +faststart "${f%.m4a}.tmp.m4a" && mv "${f%.m4a}.tmp.m4a" "$f"; }
export -f norm
ls */*.m4a | xargs -P 8 -I{} bash -c 'norm "$@"' _ {}
echo done
