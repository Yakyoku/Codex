// 図鑑の「髪の毛の約N分の1」という比べ方が、大きさの数値（髪の毛の太さ 約70〜80µm）と合っているかを検算する。
//   node scripts/check-compare.mjs
import fs from 'node:fs';
const atlas = JSON.parse(fs.readFileSync('src/data/atlas.json', 'utf8')).entries;
const nums = (s) => [...s.matchAll(/([\d.]+)(?:\s*[〜~-]\s*([\d.]+))?\s*(nm|µm|mm)/g)].map((m) => { const f = { nm: 0.001, µm: 1, mm: 1000 }[m[3]]; return [Number(m[1]) * f, Number(m[2] ?? m[1]) * f]; });
let ok = 0, bad = 0;
for (const e of atlas) {
  const m = e.compare.match(/髪の毛[^。、]*?約?([\d.]+)(?:〜([\d.]+))?分の1/); if (!m) continue;
  const ns = nums(e.size); if (!ns.length) continue;
  const lo = 70 / Number(m[2] ?? m[1]), hi = 80 / Number(m[1]);
  const hit = ns.some(([a, b]) => !(b < lo / 1.6 || a > hi * 1.6));
  if (hit) ok++; else { bad++; console.log(`✗ ${e.id}　${e.size.slice(0, 40)}　｜${m[0]} → ${lo.toFixed(2)}〜${hi.toFixed(2)}µm`); }
}
// 「赤血球（約7.8µm）N個分」も同じように検算する
let ok2 = 0, bad2 = 0;
for (const e of atlas) {
  const m = e.compare.match(/赤血球[^。、]*?約?\s*([\d.]+)(?:〜([\d.]+))?\s*個分/); if (!m) continue;
  const ns = nums(e.size); if (!ns.length) continue;
  const lo = 7.8 * Number(m[1]), hi = 7.8 * Number(m[2] ?? m[1]);
  if (ns.some(([a, b]) => !(b < lo / 1.6 || a > hi * 1.6))) ok2++; else { bad2++; console.log(`✗ ${e.id}　${e.size.slice(0, 40)}　｜${m[0]} → ${lo.toFixed(1)}〜${hi.toFixed(1)}µm`); }
}
bad += bad2;
console.log(`「髪の毛の約N分の1」の検算：合う ${ok} 件／合わない ${bad - bad2} 件　「赤血球 N個分」：合う ${ok2} 件／合わない ${bad2} 件`); if (bad) process.exitCode = 1;
