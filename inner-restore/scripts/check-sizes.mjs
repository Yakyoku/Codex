// 模型の大きさを、図鑑（src/data/atlas.json）の実際の大きさと比べる（世界の 1 単位＝1µm）。
//   node scripts/check-sizes.mjs　→ 項目ごとに「模型の最大の長さ」と「図鑑の数値」を並べ、大きく外れたものに印を付ける
import fs from 'node:fs';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const src = fs.readFileSync('src/game/viewer.ts', 'utf8');
const models = [...src.matchAll(/^\s+(\w+): \{ url: '([^']+)', mesh: '(\w+)'(?:.*?scale: ([\d.]+))?(?:.*?noBar: '([^']*)')?/gm)].map((m) => ({ id: m[1], url: m[2], mesh: m[3], scale: Number(m[4] ?? 1), noBar: m[5] }));
const atlas = Object.fromEntries(JSON.parse(fs.readFileSync('src/data/atlas.json', 'utf8')).entries.map((e) => [e.id, e]));
const docs = new Map();
const mul = (a, b) => { const o = new Array(16).fill(0); for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 4; k++) o[j * 4 + i] += a[k * 4 + i] * b[j * 4 + k]; return o; };
// 図鑑の数値と模型の長さが直接は比べられないもの（模型が一部分・付属物を含む・図鑑に長さの数値がない）。理由を確かめたうえで外す
const NOTE = { lens_fiber: '線維の一部分（実物は mm 単位の長さ。断面 約10µm は合う）', fovea: '中心窩の錐体19本だけ（中心窩全体ではない）', endothelial: '内皮細胞1個の長さ（図鑑の数値は毛細血管の内径）',
  drusen: '「小」のドルーゼン（63µm未満）', goblet_cell: '図鑑に高さの数値がない（高さ:幅＝約4:1 は合う）', mucus: '粘液のかたまり1つ（図鑑の数値は粘液の層の厚み）', olfactory_neuron: '突起の先の玉と嗅線毛（線毛は最大 約100µm）',
  enterobacteria: 'べん毛を含む長さ（体は 約2µm で図鑑と合う）', crystallin_aggregate: '粒の集まり（1粒は 約0.1〜0.2µm）',
  oligodendrocyte: '腕を広げた全体の大きさ（図鑑の 約12µm は細胞体だけ）', cardiac_fibroblast: '体の中の細長い形の長さ（図鑑の 約8µm は取り出して丸くなった細胞の直径。体の中での長さの実測値は見つかっていない）' };
let bad = 0; const rows = [];
for (const m of models) {
  const file = 'public' + m.url; if (!docs.has(file)) docs.set(file, await io.read(file));
  const doc = docs.get(file);
  const node = doc.getRoot().listNodes().find((n) => n.getName() === m.mesh || n.getMesh()?.getName() === m.mesh);
  if (!node?.getMesh()) { rows.push(`${m.id}\t模型なし（${m.mesh}）`); continue; }
  let M = node.getWorldMatrix();
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const p of node.getMesh().listPrimitives()) { const a = p.getAttribute('POSITION'); const v = [0, 0, 0];
    for (let i = 0; i < a.getCount(); i++) { a.getElement(i, v); const w = [0, 1, 2].map((r) => M[r] * v[0] + M[4 + r] * v[1] + M[8 + r] * v[2] + M[12 + r]); for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], w[k]); hi[k] = Math.max(hi[k], w[k]); } } }
  const len = Math.max(...hi.map((h, k) => h - lo[k])) * m.scale;
  const e = atlas[m.id]; const sz = e?.size ?? '';
  // 図鑑の大きさの文から、数値（µm に直す）をすべて拾う。模型の長さが、いずれかの数値の 0.5〜2 倍なら合格
  const nums = [...sz.matchAll(/([\d.]+)(?:\s*[〜~-]\s*([\d.]+))?\s*(nm|µm|μm|mm|cm)/g)].flatMap((x) => { const f = x[3] === 'nm' ? 0.001 : x[3] === 'mm' ? 1000 : x[3] === 'cm' ? 10000 : 1; return [Number(x[1]) * f, ...(x[2] ? [Number(x[2]) * f] : [])]; });
  const ok = !nums.length || m.noBar || nums.some((n) => len >= n * 0.5 && len <= n * 2.0) || (nums.length >= 2 && len >= Math.min(...nums) * 0.5 && len <= Math.max(...nums) * 2);
  const why = !ok ? NOTE[m.id] : '';
  if (!ok && !why) bad++;
  rows.push(`${ok ? '  ' : why ? '△ ' : '✗ '}${m.id}\t模型 ${len.toFixed(2)}µm\t図鑑「${sz.slice(0, 60)}」${m.noBar ? '（部分の模型）' : ''}${why ? `　→ ${why}` : ''}`);
}
console.log(rows.join('\n')); const tri = rows.filter((r) => r.startsWith('△')).length;
console.log(`図鑑の数値の 0.5〜2 倍：${models.length - tri - bad} 件／理由つきで直接は比べない（△）：${tri} 件／外れ（✗）：${bad} 件　（全 ${models.length} 件）`);
if (bad) process.exitCode = 1;
