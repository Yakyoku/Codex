// 第二章の舞台：雲海の上、山頂の四方の壇。夜明け。東西南北の門に方角の色の幡（東＝青・南＝赤・西＝白・北＝黒）。
// パレットは藍と雲海、朝の金。差し色は四色の幡だけ。
import * as THREE from 'three';
import { G, wcMaterial, makeSky, blotMaterial } from '../engine/watercolor';
import { rng, vnoise, wobble, colorize } from './prologue';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const SHITENNO_PALETTE = { name: '藍と雲海、朝の金', colors: ['#f4efe4', '#f3dca8', '#b9c3cf', '#6f7d96', '#3d4766', '#a49a8a', '#2f6f8f'], names: ['紙の白', '朝の金', '雲海の薄藍', '山の藍', '深い藍（締め色）', '壇の石', '幡の青（差し色）'] };
export const TERRACE_R = 16;          // 壇の半径（歩ける所）
export const GATE_R = 13;             // 門の位置（中心からの距離）
export type Dir = 'east' | 'south' | 'west' | 'north';
/** 方角 → 位置（-z が北。東は +x） */
export const DIRS: { dir: Dir; name: string; color: number; ang: number }[] = [
  { dir: 'east', name: '東', color: 0x2f6f8f, ang: 0 },
  { dir: 'south', name: '南', color: 0xc0472f, ang: Math.PI / 2 },
  { dir: 'west', name: '西', color: 0xf2eee6, ang: Math.PI },
  { dir: 'north', name: '北', color: 0x2e2f3a, ang: -Math.PI / 2 },
];
export const dirPos = (ang: number, r: number): THREE.Vector3 => new THREE.Vector3(Math.cos(ang) * r, 0, Math.sin(ang) * r);

const fbm = (x: number, z: number) => vnoise(x, z) * 0.55 + vnoise(x * 2.1 + 5, z * 2.1) * 0.3 + vnoise(x * 4.3, z * 4.3 + 9) * 0.15;
/** 壇の上は平ら。縁から外は山肌が落ちていく */
export function shitennoGroundY(x: number, z: number): number {
  const r = Math.hypot(x, z);
  if (r < TERRACE_R + 0.6) return 0.6;
  return 0.6 - (r - TERRACE_R - 0.6) * (0.55 + fbm(x * 0.04, z * 0.04) * 0.6) * 1.2;
}

export interface ShitennoScene { group: THREE.Group; update(dt: number, t: number): void; gates: { dir: Dir; pos: THREE.Vector3; home: THREE.Vector3; ang: number }[] }

export async function buildShitenno(): Promise<ShitennoScene> {
  const group = new THREE.Group(), r = rng(122);
  // 夜明け：東の低い金の光、藍の影
  G.uLightDir.value.set(0.55, 0.42, 0.7).normalize();
  G.uShadowTint.value.setRGB(0.55, 0.6, 0.82);
  G.uWarm.value.setRGB(1.0, 0.95, 0.84);
  G.uAerial.value.setRGB(0.86, 0.88, 0.92);
  G.uAerialK.value = 0.009;
  group.add(makeSky({ top: 0x7f8db0, mid: 0xd8d6dc, low: 0xf6e3bd, cloud: 0xf7ecd8, cloudAmt: 0.35, sun: 0xfff0c8, sunDir: new THREE.Vector3(0.95, 0.06, 0.1) }));

  // 山頂：壇の下に落ちていく山肌
  const mg = new THREE.CircleGeometry(70, 96, 0, Math.PI * 2);
  mg.rotateX(-Math.PI / 2);
  { const p = mg.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setY(i, Math.max(-40, shitennoGroundY(p.getX(i), p.getZ(i)) - 0.02)); mg.computeVertexNormals(); }
  colorize(mg, (x, y, z) => { const n = fbm(x * 0.07, z * 0.07); const d = Math.min(1, -Math.min(0, y) / 25);
    return [0.66 - d * 0.18 + n * 0.06, 0.66 - d * 0.14 + n * 0.05, 0.68 - d * 0.04, 0]; });
  group.add(new THREE.Mesh(mg, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.4, bands: [0.42, 0.78], dens: [1.5, 1.0, 0.6], mottle: 1.2, grain: 0.55, dry: 0.45, line: 0.3, rim: 0.2 })));

  // 石の壇：八角の敷石（中心に蓮の円、四方への十字の道）
  const tg = new THREE.CylinderGeometry(TERRACE_R + 0.6, TERRACE_R + 1.6, 1.6, 64, 1, true).translate(0, -0.2, 0);
  const top = new THREE.CircleGeometry(TERRACE_R + 0.6, 64, 0, Math.PI * 2); top.rotateX(-Math.PI / 2); top.translate(0, 0.6, 0);
  const terr = mergeGeometries([wobble(tg, 0.08, 0.6).toNonIndexed(), top.toNonIndexed()], false)!;
  colorize(terr, (x, y, z) => { const rr = Math.hypot(x, z);
    const cross = (Math.abs(x) < 1.3 || Math.abs(z) < 1.3) && rr > 4.5 ? 1 : 0;   // 四方への十字の道
    const k = y < 0.5 ? 0.8 : 1;
    const v = (0.74 + fbm(x * 0.25, z * 0.25) * 0.08 - cross * 0.05) * k;
    return [v, v * 0.98, v * 0.94, 0]; });
  group.add(new THREE.Mesh(terr, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.6, bands: [0.42, 0.76], dens: [1.4, 1.0, 0.6], mottle: 1.0, grain: 0.5, dry: 0.45, line: 0.15, rim: 0.3 })));
  // 中心の蓮座の線：薄い墨の輪と八枚の花びら
  const lp: THREE.BufferGeometry[] = [];
  lp.push(new THREE.RingGeometry(3.7, 4.0, 64).rotateX(-Math.PI / 2).translate(0, 0.62, 0));
  for (let k = 0; k < 8; k++) { const pet = new THREE.CircleGeometry(1, 20); pet.scale(0.9, 2.2, 1); pet.rotateX(-Math.PI / 2); pet.translate(0, 0.612, -2.2); pet.rotateY(k * Math.PI / 4); lp.push(pet); }
  const lotus = mergeGeometries(lp.map(g => g.toNonIndexed()), false)!;
  group.add(new THREE.Mesh(lotus, wcMaterial({ tint: 0xc9c7c2, worldAnchor: true, flat: 0.8, noiseScale: 1.0, dens: [0.7, 0.6, 0.5], mottle: 0.8, grain: 0.6, dry: 0.5, line: 0.2, rim: 0 })));

  // 縁の石の欄干（低い柱を並べる）
  const rail: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 64; k++) {
    const a = (k / 64) * Math.PI * 2;
    if (DIRS.some(d => Math.abs(Math.atan2(Math.sin(a - d.ang), Math.cos(a - d.ang))) < 0.13)) continue;   // 門の前は開ける
    const g = new THREE.BoxGeometry(0.35, 0.9 + r() * 0.1, 0.35).translate(Math.cos(a) * (TERRACE_R + 0.3), 1.05, Math.sin(a) * (TERRACE_R + 0.3));
    rail.push(g.toNonIndexed());
  }
  const railG = mergeGeometries(rail, false)!; colorize(railG, () => [0.62, 0.6, 0.58, 0]);
  const stoneMat = wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.9, bands: [0.42, 0.74], dens: [1.6, 1.05, 0.55], mottle: 1.1, grain: 0.7, dry: 0.5, rim: 0.5, line: 0.9 });
  group.add(new THREE.Mesh(railG, stoneMat));

  // 四方の門（小さな楼）：朱を使わず、木は焦げ茶、屋根は藍鼠。幡だけが方角の色
  const woodMat = wcMaterial({ tint: 0x6d5446, worldAnchor: true, noiseScale: 1.6, bands: [0.4, 0.72], dens: [1.5, 1.05, 0.5], mottle: 0.6, grain: 0.15, dry: 0.15, rim: 0.6, line: 1.0 });
  const roofMat = wcMaterial({ tint: 0x4a5370, worldAnchor: true, noiseScale: 0.8, bands: [0.4, 0.72], dens: [1.6, 1.05, 0.55], mottle: 1.0, grain: 0.5, dry: 0.4, rim: 0.7, line: 1.0 });
  const banners: THREE.Mesh[] = [];
  const banner = new THREE.PlaneGeometry(1.2, 5.2, 2, 12); banner.translate(0.6, -2.6, 0);
  colorize(banner, (x, y) => [1, 1, 1, Math.min(1, Math.abs(y) / 5.2 + x * 0.3)]);
  const gates: ShitennoScene['gates'] = [];
  for (const d of DIRS) {
    const c = dirPos(d.ang, GATE_R + 3.4), face = -d.ang + Math.PI / 2;     // 門の正面は中心を向く
    const wood: THREE.BufferGeometry[] = [], roof: THREE.BufferGeometry[] = [];
    for (const s of [-1, 1]) for (const t of [-1, 1]) wood.push(wobble(new THREE.CylinderGeometry(0.24, 0.28, 6.2, 10, 3), 0.04, 1.2).translate(s * 2.6, 3.7, t * 1.3));
    wood.push(new THREE.BoxGeometry(6.4, 0.45, 0.5).translate(0, 6.5, 1.3), new THREE.BoxGeometry(6.4, 0.45, 0.5).translate(0, 6.5, -1.3));
    const rf = new THREE.ConeGeometry(5.6, 2.2, 4, 1).rotateY(Math.PI / 4); rf.scale(1.15, 1, 0.75); rf.translate(0, 7.8, 0);
    const p = rf.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 7.5) p.setY(i, y + Math.hypot(p.getX(i), p.getZ(i)) * 0.12); }   // 軒の反り
    roof.push(rf, wobble(new THREE.BoxGeometry(0.4, 0.5, 4.4).translate(0, 8.95, 0), 0.03, 1));
    const wg = mergeGeometries(wood.map(g => g.toNonIndexed()), false)!, rg = mergeGeometries(roof.map(g => g.toNonIndexed()), false)!;
    for (const g of [wg, rg]) { g.rotateY(face); g.translate(c.x, 0.6, c.z); g.computeVertexNormals(); }
    group.add(new THREE.Mesh(wg, woodMat), new THREE.Mesh(rg, roofMat));
    const bm = new THREE.Mesh(banner, wcMaterial({ tint: d.color, worldAnchor: true, noiseScale: 1.2, dens: [1.6, 1.1, 0.6], mottle: 1.0, grain: 0.5, dry: 0.5, line: d.dir === 'west' ? 0.9 : 0.6, wind: 0.6, side: THREE.DoubleSide, vertexColors: true }));
    for (const s of [-1, 1]) {
      const pp = dirPos(d.ang, GATE_R - 0.4).add(dirPos(d.ang + Math.PI / 2, s * 4.4));
      const pole = wobble(new THREE.CylinderGeometry(0.08, 0.1, 8, 6, 3), 0.04, 1); pole.translate(pp.x, 4.6, pp.z); group.add(new THREE.Mesh(pole, woodMat));
      const b = bm.clone(); b.position.set(pp.x, 8.4, pp.z); b.userData.base = face; group.add(b); banners.push(b);
    }
    gates.push({ dir: d.dir, ang: d.ang, pos: dirPos(d.ang, GATE_R + 3.4).setY(0.6), home: dirPos(d.ang, GATE_R - 3.5).setY(0.6) });
  }

  // 雲海：壇の下にひろがる白い染み（ゆっくり流れる）
  const cloudMat = blotMaterial({ color: 0xf4efe6, opacity: 0.85, soft: 0.85, edge: 0.15, billboard: true, drift: 1, white: 0.6 });
  const NC = 70, cloud = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), cloudMat, NC), cs = new Float32Array(NC * 4);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), tr = new THREE.Vector3(), cp: number[] = [];
  for (let i = 0; i < NC; i++) { const a = r() * 6.28, rad = 34 + r() * 70; cp.push(a, rad, -2 - r() * 7, 18 + r() * 26); cs.set([r(), r(), r(), 0.4 + r() * 0.2], i * 4); }
  cloud.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(cs, 4)); cloud.frustumCulled = false; cloud.renderOrder = 5; group.add(cloud);
  // 遠い峰（淡い藍の色面）
  const farMat = wcMaterial({ tint: 0x5d6888, worldAnchor: true, noiseScale: 0.25, flat: 0.7, dens: [1.2, 1.0, 0.85], mottle: 1.0, grain: 0.3, dry: 0.3, line: 0.2, aerial: 0.55 });
  // 輪郭は片寄せた頂・肩の張り出し・小さな欠けで不揃いに（数は増やさない。増やすと騒がしくなった）。並びの乱数は変えない
  const r3 = rng(2027), farG: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 14; k++) { const a = r() * 6.28, rad = 130 + r() * 80, h = 26 + r() * 40, w = 30 + r() * 30; const m = wobble(new THREE.ConeGeometry(w, h, 16, 8), 4, 0.06);
    const pos = m.attributes.position as THREE.BufferAttribute, lean = (r3() - 0.5) * w * 0.8, sh = r3() * 6.28, sd = r3() * 9;
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), t = (y + h / 2) / h, ang = Math.atan2(z, x);
      const shoulder = 1 + 0.35 * Math.max(0, Math.cos(ang - sh)) * Math.sin(Math.PI * t) , notch = 1 + 0.22 * (vnoise(Math.cos(ang) * 2.2 + sd, Math.sin(ang) * 2.2 + t * 3) - 0.5);
      pos.setXYZ(i, x * shoulder * notch + lean * t * t, y * (1 - 0.08 * (vnoise(Math.cos(ang) * 3 + sd, Math.sin(ang) * 3) - 0.5) * t), z * shoulder * notch); }
    m.rotateY(-a); m.translate(Math.cos(a) * rad, h / 2 - 20, Math.sin(a) * rad); farG.push(m.index ? m.toNonIndexed() : m); }
  { const g = mergeGeometries(farG, false)!; g.computeVertexNormals(); group.add(new THREE.Mesh(g, farMat)); }
  // 朝の光の粒（金の小さな染み）
  const motes = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), blotMaterial({ color: 0xf3d79a, opacity: 0.5, soft: 0.8, edge: 0.2, billboard: true }), 40), ms = new Float32Array(160), mp: number[] = [];
  for (let i = 0; i < 40; i++) { mp.push((r() - 0.5) * 36, 1 + r() * 7, (r() - 0.5) * 36, r() * 6.28); ms.set([r(), r(), r(), 0.3], i * 4); }
  motes.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(ms, 4)); motes.frustumCulled = false; motes.renderOrder = 7; group.add(motes);

  return {
    group, gates,
    update(_dt, t) {
      for (let i = 0; i < NC; i++) { const o = i * 4, a = cp[o] + t * 0.004; cloud.setMatrixAt(i, m4.compose(tr.set(Math.cos(a) * cp[o + 1], cp[o + 2], Math.sin(a) * cp[o + 1]), q, sc.set(cp[o + 3], cp[o + 3] * 0.35, 1))); }
      cloud.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 40; i++) { const o = i * 4, s = 0.05 + (i % 4) * 0.02; motes.setMatrixAt(i, m4.compose(tr.set(mp[o] + Math.sin(t * 0.2 + mp[o + 3]) * 1.5, mp[o + 1] + Math.sin(t * 0.5 + i) * 0.4, mp[o + 2]), q, sc.set(s, s, 1))); }
      motes.instanceMatrix.needsUpdate = true;
      banners.forEach((b, i) => { b.rotation.y = b.userData.base + Math.sin(t * 1.1 + i) * 0.22; b.rotation.z = Math.sin(t * 1.7 + i * 2) * 0.04; });
    },
  };
}
