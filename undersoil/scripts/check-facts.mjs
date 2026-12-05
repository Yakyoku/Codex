// 読み込み画面の豆知識（src/data/facts.json）が、紹介カードの文（src/data/species/*.json の intro）と同じかを調べる（ブラウザは使わない）。
// 2026-12-05 に作った。紹介文だけ直して豆知識が古いまま残ったことがあったため
import { readFileSync, readdirSync } from 'node:fs';
const dir = new URL('../src/data/species/', import.meta.url);
const intros = new Set(readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(new URL(f, dir), 'utf8')).intro));
const facts = JSON.parse(readFileSync(new URL('../src/data/facts.json', import.meta.url), 'utf8'));
let ng = 0;
for (const f of facts) { const ok = intros.has(f.text); if (!ok) ng++; console.log(`${ok ? 'OK' : 'NG'}  ${f.name}`); }
console.log(ng ? `NG ${ng} 件（紹介文と食いちがう豆知識）` : 'エラー 0');
process.exit(ng ? 1 : 0);
