#!/bin/bash
# 章ごとの HUD（瞋・戒・灯・花びら・珠 など）と文字・操作ボタンの重なりを、4 つの大きさで調べる（out が空なら重なりなし）
# 使い方: CHS="1 5" SIZES="390x844" bash tools/overlap-ch.sh
cd "$(dirname "$0")/.."
J="$(cat tools/overlap-check.js)"
for c in ${CHS:-1 2 3 4 5 6 7 8}; do
  for s in ${SIZES:-1180x820 844x390 1280x720 390x844}; do
    echo -n "ch$c $s "; TOUCH=1 node tools/shots.mjs "?ch=$c&auto=begin&speed=2" .shots/ovc-$c-$s.png ${s%x*} ${s#*x} 14000 1 "$J" 2>&1 | grep -o '"out":\[[^]]*\]' || echo "(測れず)"
  done
done
