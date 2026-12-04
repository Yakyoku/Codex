// src の中で `const { … } = tsl;` と `tsl.名前` で使われている TSL の名前を集める（src/core/tsl.ts の読み込む名前の一覧と照らし合わせるため）。
//   node scripts/tsl-names.mjs        … 使われている名前を出す
//   tests/tsl.test.ts がこれを使って、src/core/tsl.ts に漏れがないかを確かめる
import fs from 'node:fs'; import path from 'node:path';
export function usedTslNames(root = path.resolve(import.meta.dirname, '..', 'src')) {
  const names = new Set();
  const walk = (d) => { for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/\.ts$/.test(f) && !p.endsWith(path.join('core', 'tsl.ts'))) scan(fs.readFileSync(p, 'utf8')); } };
  const scan = (s) => {
    for (const m of s.matchAll(/const\s*\{([^}]*)\}\s*=\s*tsl\s*;/g)) for (const n of m[1].split(',')) { const k = n.trim().split(':')[0].trim(); if (k) names.add(k); }
    for (const m of s.matchAll(/\btsl\.([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  };
  walk(root);
  return [...names].sort();
}
if (process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) console.log(usedTslNames().join(', '));
