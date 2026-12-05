// 大きさの表示のくいちがいを調べる（ブラウザ不要）。
// 紹介カード（src/data/species/*.json の size）を正として、顕微鏡の板（src/game/microscope.ts の SCALE）と
// 大きさくらべ（src/ui/sizes.ts）が同じ値か（±15% 以内か）を確かめる。2026-12-05、シュードモナスで 3 µm と 2 µm が食いちがっていたため。
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const range = (s) => {
  const m = String(s).match(/([\d.]+)\s*〜\s*([\d.]+)\s*(µm|mm|cm)/);
  if (!m) return null;
  const k = { 'µm': 1, mm: 1000, cm: 10000 }[m[3]];
  return [parseFloat(m[1]) * k, parseFloat(m[2]) * k];
};
const toUm = (s) => {
  const m = String(s).match(/([\d.]+)\s*(µm|mm|cm)/);
  if (!m) return null;
  return parseFloat(m[1]) * { 'µm': 1, mm: 1000, cm: 10000 }[m[2]];
};
const species = {};
for (const f of readdirSync(join(ROOT, 'src/data/species'))) {
  const d = JSON.parse(readFileSync(join(ROOT, 'src/data/species', f), 'utf8'));
  species[f.replace('.json', '')] = { name: d.nameJa, um: toUm(d.size), range: range(d.size), size: d.size };
}
const ng = [];
const same = (a, b, r) => (r ? b >= r[0] && b <= r[1] : a && b && Math.abs(a - b) / a <= 0.15);

const mic = readFileSync(join(ROOT, 'src/game/microscope.ts'), 'utf8').match(/const SCALE[^{]*\{([^}]*)\}/)[1];
for (const [, id, label] of mic.matchAll(/'?([\w-]+)'?:\s*'([^']+)'/g)) {
  const sp = species[id];
  if (!sp || /子葉/.test(label)) continue;
  const ok = same(sp.um, toUm(label));
  console.log(`${ok ? 'OK' : 'NG'}  顕微鏡の板 ${id}: 「${label}」 / カード「${sp.size}」`);
  if (!ok) ng.push(id);
}

const sizes = readFileSync(join(ROOT, 'src/ui/sizes.ts'), 'utf8');
for (const [, name, size] of sizes.matchAll(/name: '([^']+)', size: ([\d.]+)/g)) {
  const base = name.replace(/（.*?）/g, ''), inner = (name.match(/（(.*?)）/) || [])[1] ?? '';
  const sp = Object.entries(species).find(([, s]) => s.name && (base.startsWith(s.name) || s.name.startsWith(base) || base.includes(s.name) || inner === s.name));
  if (!sp || /種/.test(base)) continue;
  const ok = same(sp[1].um, parseFloat(size), sp[1].range);
  console.log(`${ok ? 'OK' : 'NG'}  大きさくらべ ${base}: ${size} µm / カード「${sp[1].size}」`);
  if (!ok) ng.push(base);
}
console.log(ng.length ? `NG ${ng.length} 件: ${ng.join(', ')}` : 'エラー 0');
process.exit(ng.length ? 1 : 0);
