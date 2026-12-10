#!/usr/bin/env bash
# 読み上げの音声ファイルを作る（voice-buddy の音声合成。鍵は VOICE_BUDDY_KEY か ~/.voice-buddy-key。チャットには貼らない）
#   1. セリフの一覧 voice/lines.json を作り直す（元データ：src/data/species・asks.json・zoomTrip.ts）
#   2. 文が変わった id の古いファイルを消す（変わっていない文はそのまま＝費用ゼロ）
#   3. tts-build.mjs で public/voice/<声>/normal/<id>.mp3 を作る
#   4. できたファイルの一覧を src/data/voice-manifest.json に写す（ゲームはこれを見て同梱のファイルを使う）
set -euo pipefail
cd "$(dirname "$0")/.."
python3 scripts/build-voice-lines.py
mkdir -p build-cache
[ -f build-cache/tts-build.mjs ] || curl -sfo build-cache/tts-build.mjs https://voice-buddy-yk.netlify.app/tools/tts-build.mjs
node -e '
const fs=require("fs"),path=require("path");
const L=JSON.parse(fs.readFileSync("voice/lines.json","utf8")).lines, now=new Map(L.map(l=>[l.id,l.text]));
let old=[]; try{old=JSON.parse(fs.readFileSync("public/voice/manifest.json","utf8")).lines}catch{}
for(const o of old){ if(now.get(o.id)===o.text) continue; for(const v of ["marin","shimmer","coral","sage"]){ const f=path.join("public/voice",v,"normal",o.id+".mp3"); if(fs.existsSync(f)){fs.unlinkSync(f);console.log("文が変わったので作り直し:",f);} } }'
node build-cache/tts-build.mjs voice/lines.json public/voice
node -e '
const fs=require("fs"),path=require("path");
const m=JSON.parse(fs.readFileSync("public/voice/manifest.json","utf8"));
m.lines=m.lines.filter(l=>m.voices.every(v=>fs.existsSync(path.join("public/voice",v,"normal",l.id+".mp3"))));
fs.writeFileSync("src/data/voice-manifest.json",JSON.stringify({voices:m.voices,lines:m.lines.map(l=>({id:l.id}))})+"\n");
console.log("同梱する音声:",m.lines.length,"件 ×",m.voices.length,"声");'
