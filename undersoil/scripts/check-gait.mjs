// クマムシの脚の順番（歩き方）を、ゲームと同じ混ぜ方で 1 周期を細かく刻んで測る。
// ブラウザは使わない：GLB を Node で読み、ゲームの setKeys（隣り合うシェイプキーを直線で混ぜる）と同じ式で、脚 8 本の足先の高さと前後の位置を出す。
// 出力：Docs/gait-report.json。脚ごとの接地の割合（duty）、足を上げる高さ、浮いている期間の中ほどの位相、左右・前後の位相のずれ。
// 本物（Nirody et al. 2021 PNAS）：1〜3 対目は後ろの脚から前の脚へ順に出る波（後→前）、左右の同じ対は約半周期ずれる。4 対目は主に足場をつかむ。
// 使い方：node scripts/check-gait.mjs [GLB のパス]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const file = process.argv[2] ?? path.join(ROOT, 'public/models/creatures/tardigrade.glb');
const buf = fs.readFileSync(file);
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
await MeshoptDecoder.ready;
const gltf = await new Promise((res, rej) => loader.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '', res, rej));
let body = null; gltf.scene.traverse((o) => { if (o.isMesh && o.name === 'tardigrade_body_LOD0') body = o; });
const geo = body.geometry, pa = geo.attributes.position, mp = geo.morphAttributes.position, dict = body.morphTargetDictionary;
// ゲームと同じ並び（src/game/tardigrade.ts の KEYS）。walk_ で始まるキーを名前順に使う
const KEYS = Object.keys(dict).filter((k) => k.startsWith('walk_')).sort();
const NK = KEYS.length;
// 頂点の位置（重み付きで混ぜる）。GLB は +Y が上、−Z が前
// 圧縮（meshopt）で位置が整数に詰められ、物体の拡大縮小で元の大きさに戻す作りなので、世界の座標に直して使う
gltf.scene.updateMatrixWorld(true); const MW = body.matrixWorld;
const at = (i, w) => { const v = new THREE.Vector3().fromBufferAttribute(pa, i); for (const [k, a] of w) { const m = mp[dict[k]]; v.x += m.getX(i) * a; v.y += m.getY(i) * a; v.z += m.getZ(i) * a; } return v.applyMatrix4(MW); };
// 足先：立っている形で、いちばん低い所にある頂点を、脚ごと（左右 x の符号と前後 z の近さ）に 1 つずつ選ぶ
const all = []; for (let i = 0; i < pa.count; i++) all.push([at(i, []), i]);
const ymin = Math.min(...all.map(([v]) => v.y)), zs = all.map(([v]) => v.z), len = Math.max(...zs) - Math.min(...zs);
const low = all.filter(([v]) => v.y < ymin + 0.6 && Math.abs(v.x) > 1).sort((a, b) => a[0].y - b[0].y);
const feet = []; for (const [v, i] of low) { if (feet.some((f) => Math.sign(f.v.x) === Math.sign(v.x) && Math.abs(f.v.z - v.z) < len * 0.08)) continue; feet.push({ v, i }); }
feet.sort((a, b) => a.v.z - b.v.z);
// 名前：前から 1〜4 対目、x>0 を右（GLB は −Z が前なので、+X は体の右）
const pairs = {}; for (const f of feet) { const key = Math.round(f.v.z); (pairs[key] ??= []).push(f); }
const rows = []; { const zsU = [...new Set(feet.map((f) => f.v.z))]; const byPair = []; for (const f of feet) { let p = byPair.find((b) => Math.abs(b.z - f.v.z) < len * 0.08); if (!p) byPair.push(p = { z: f.v.z, f: [] }); p.f.push(f); } byPair.sort((a, b) => a.z - b.z).forEach((p, k) => p.f.forEach((f) => rows.push({ name: (f.v.x > 0 ? 'R' : 'L') + (k + 1), i: f.i }))); void zsU; }
// 1 周期（ゲームの位相 0〜NK）を 480 に刻む
// 足先のまわり（立っている形で、足先から体長の 5% 以内、高さ 3 単位以内）の頂点
for (const r of rows) { const c = all[r.i][0]; r.near = all.filter(([v]) => v.distanceTo(c) < len * 0.05 && v.y < c.y + 3).map(([, j]) => j); }
const N = 480, track = rows.map(() => []);
for (let s = 0; s < N; s++) {
  const x = (s / N) * NK, i = Math.floor(x), f = x - i;
  const w = [[KEYS[i], 1 - f], [KEYS[(i + 1) % NK], f]];
  // 足の裏は丸いので、脚が前後に傾くと、いちばん低い頂点が入れ替わる。足先のまわりの頂点のうち、そのコマでいちばん低いものの高さを使う
  rows.forEach((r, k) => { let lo = null; for (const j of r.near) { const v = at(j, w); if (!lo || v.y < lo.y) lo = v; } track[k].push([lo.y, lo.z]); });
}
const U = 10;
const legs = rows.map((r, k) => {
  const t = track[k], y0 = Math.min(...t.map((p) => p[0])), y1 = Math.max(...t.map((p) => p[0])), lift = y1 - y0;
  // 接地：最低の高さから 5µm（0.5 単位。体長の約 1%）以内
  const on = t.map((p) => p[0] < y0 + 0.5);
  const duty = on.filter(Boolean).length / N;
  // 浮いている期間の中ほど（いちばん高い所）の位相 0〜1
  let im = 0; t.forEach((p, s) => { if (p[0] > t[im][0]) im = s; });
  // 接地中に足先が前後に動く幅（一歩の幅）
  const zon = t.filter((_, s) => on[s]).map((p) => p[1]); const stride = zon.length ? Math.max(...zon) - Math.min(...zon) : 0;
  return { name: r.name, duty: +duty.toFixed(2), lift_um: +(lift * U).toFixed(1), stride_um: +(stride * U).toFixed(1), swingPeak: +(im / N).toFixed(3) };
});
const ph = Object.fromEntries(legs.map((l) => [l.name, l.swingPeak]));
const d = (a, b) => { let x = (ph[a] - ph[b]) % 1; if (x < 0) x += 1; return +x.toFixed(3); };
// 左右のずれ（0.5 が理想）、同じ側の後ろの脚から 1 つ前の脚への遅れ（後→前の波なら 0 より大きく 0.5 より小さい。設計は 1/3）
const contra = ['1', '2', '3'].map((n) => d('L' + n, 'R' + n));
const ipsi = ['R', 'L'].flatMap((s) => [d(s + '2', s + '3'), d(s + '1', s + '2')]);
const out = { at: new Date().toISOString(), file: path.relative(ROOT, file), keys: KEYS, legs, contralateral_1to3: contra, ipsilateralBackToFront: ipsi,
  ok: { contra: contra.every((x) => Math.abs(x - 0.5) < 0.08), ipsiWave: ipsi.every((x) => x > 0.15 && x < 0.5), liftAll: legs.filter((l) => !/4/.test(l.name)).every((l) => l.lift_um > 3) } };
fs.writeFileSync(path.join(ROOT, 'Docs/gait-report.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
