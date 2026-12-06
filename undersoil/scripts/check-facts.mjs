// 読み込み画面の豆知識（src/data/facts.json）が、紹介カードの文（src/data/species/*.json の intro）と同じかを調べる（ブラウザは使わない）。
// 2026-12-05 に作った。紹介文だけ直して豆知識が古いまま残ったことがあったため
import { readFileSync, readdirSync } from 'node:fs';
const dir = new URL('../src/data/species/', import.meta.url);
const intros = new Set(readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')).intro));
const facts = JSON.parse(readFileSync(new URL('../src/data/facts.json', import.meta.url), 'utf8'));
let ng = 0;
for (const f of facts) { const ok = intros.has(f.text); if (!ok) ng++; console.log(`${ok ? 'OK' : 'NG'}  ${f.name}`); }
// 2026-12-06：「考えてみよう」の予想の選択肢（src/data/asks.json の pick）も調べる。2〜3 個、重ならない、はじめ（正解）の言葉が答えの説明に出てくる
const asks = JSON.parse(readFileSync(new URL('../src/data/asks.json', import.meta.url), 'utf8'));
const strip = (t) => t.replace(/（[^）]*）/g, '').replace(/[、。・\s]/g, '');
for (const [id, k] of Object.entries(asks)) {
  if (id === '_note' || !k.pick) continue;
  const p = k.pick, words = strip(p[0]).match(/[\u4e00-\u9fff]{2,}|[\u30a0-\u30ff]{3,}|[\u3040-\u309f]{3,}/g) ?? [strip(p[0])];
  const ok = p.length >= 2 && p.length <= 3 && new Set(p).size === p.length && words.some((w) => strip(k.a).includes(w.slice(0, 2)));
  if (!ok) ng++; console.log(`${ok ? 'OK' : 'NG'}  考えてみよう ${id}：${p.join(' / ')}`);
}
console.log(ng ? `NG ${ng} 件` : 'エラー 0');
process.exit(ng ? 1 : 0);
