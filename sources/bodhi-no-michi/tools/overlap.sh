#!/bin/bash
# 文字と操作ボタンの重なりを、iPad 横・iPhone 横・PC・iPhone 縦の 4 つの大きさで調べる（out が空なら重なりなし）
# 大きさを絞るとき: SIZES="390x844 844x390" bash tools/overlap.sh
cd "$(dirname "$0")/.."
J="$(cat tools/overlap-check.js)"; J0="$(sed 's#  g.ui.subtitle(#  if (0) g.ui.subtitle(#' tools/overlap-check.js)"
for s in ${SIZES:-1180x820 844x390 1280x720 390x844}; do
  for j in "$J0" "$J"; do TOUCH=1 node tools/shots.mjs '?auto=court&speed=2' .shots/ov.png ${s%x*} ${s#*x} 9000 1 "$j" 2>&1 | grep -o '"W":[0-9]*,"H":[0-9]*,"out":\[[^]]*\]'; done
done
