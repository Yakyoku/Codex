// 第一章の舞台：戦火で荒れ果てた古い都。崩れた土壁、乾いた風、赤い夕空。パレットは朱と土色（差し色の朱は夕日と幡だけ）。
import * as THREE from 'three';
import { G, wcMaterial, makeSky, blotMaterial } from '../engine/watercolor';
import { rng, vnoise, wobble, colorize, merge } from './prologue';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const ASHURA_PALETTE = { name: '朱と土色、夕空', colors: ['#f4efe4', '#e2b48a', '#c0703e', '#8a5a3c', '#a7988a', '#5b4a5e', '#c8452e'], names: ['紙の白', '夕空の杏', '焼けた土', '焦げ茶', '崩れた土壁', '紫の影（締め色）', '朱（差し色）'] };
export const ARENA_R = 14;
const fbm = (x: number, z: number) => vnoise(x, z) * 0.55 + vnoise(x * 2.1 + 5, z * 2.1) * 0.3 + vnoise(x * 4.3, z * 4.3 + 9) * 0.15;
export function ashuraGroundY(x: number, z: number): number {
  const r = Math.hypot(x, z);
  return Math.max(0, r - ARENA_R) * 0.05 * (0.5 + fbm(x * 0.05, z * 0.05)) + (fbm(x * 0.12, z * 0.12) - 0.5) * 0.25;
}

export interface AshuraScene { group: THREE.Group; update(dt: number, t: number): void; deityHome: THREE.Vector3 }

export async function buildAshura(): Promise<AshuraScene> {
  const group = new THREE.Group(), r = rng(91);
  // 夕日の光：低く暖かい光に、紫の冷たい影
  G.uLightDir.value.set(0.75, 0.32, -0.55).normalize();
  G.uShadowTint.value.setRGB(0.62, 0.56, 0.78);
  G.uWarm.value.setRGB(1.0, 0.94, 0.86);
  G.uAerial.value.setRGB(0.93, 0.82, 0.72);
  G.uAerialK.value = 0.013;
  group.add(makeSky({ top: 0xa59bb4, mid: 0xeec3a0, low: 0xf8e6d2, cloud: 0xf7dcc4, cloudAmt: 0.45, sun: 0xfff1d8, sunDir: new THREE.Vector3(0.75, 0.12, -0.65) }));

  // 地面：乾いた土と、焼けた跡
  const gg = new THREE.PlaneGeometry(220, 220, 110, 110).rotateX(-Math.PI / 2);
  { const p = gg.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setY(i, ashuraGroundY(p.getX(i), p.getZ(i))); gg.computeVertexNormals(); }
  colorize(gg, (x, _y, z) => { const n = fbm(x * 0.08, z * 0.08), burn = Math.max(0, fbm(x * 0.05 + 3, z * 0.05) - 0.62) * 2.4;
    return [0.86 - burn * 0.3 + n * 0.06, 0.7 - burn * 0.3 + n * 0.04, 0.54 - burn * 0.2, 0]; });
  group.add(new THREE.Mesh(gg, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.5, bands: [0.45, 0.82], dens: [1.5, 1.0, 0.65], mottle: 1.2, grain: 0.6, dry: 0.4, line: 0.0, rim: 0 })));

  // 崩れた土壁（築地塀）：上端が欠け、ところどころ崩れ落ちる。円を描いて闘いの場を囲む
  const wallParts: THREE.BufferGeometry[] = [], r2 = rng(4711);  // 土くれは別の乱数（塀の並びを変えない）
  const segs = 22;
  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2 + 0.1, len = (Math.PI * 2 * (ARENA_R + 3)) / segs;
    if (r() < 0.22) continue;                                   // 崩れて途切れた所
    const h = 3.6 + r() * 2.4, w = len * (0.75 + r() * 0.2);
    const g = new THREE.BoxGeometry(w, h, 1.3, 12, 26, 1);
    const p = g.getAttribute('position') as THREE.BufferAttribute;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k), y = p.getY(k);
      if (y > 0) p.setY(k, y - (vnoise(x * 0.9 + i * 7, 3) ** 2) * h * 0.75);   // 上端が欠ける
      const t = (p.getY(k) + h / 2) / h; p.setZ(k, p.getZ(k) * (1.25 - 0.45 * t));  // 裾ひろがり（版築の土塀）
    }
    wobble(g, 0.12, 0.9);
    const rad = ARENA_R + 3 + (r() - 0.5) * 1.2;
    g.rotateY(-a0 + Math.PI / 2); g.translate(Math.cos(a0) * rad, h / 2 - 0.2, Math.sin(a0) * rad);
    // 版築の層（0.45m ごとの筋）・上の漆喰が剥げて土が出る所・湿った裾
    colorize(g, (x, y, z) => { const lay = Math.sin(y * 11 + vnoise(x * 0.5, i) * 2) > 0.8 ? -0.2 : 0, plaster = vnoise(x * 0.35 + i * 3.1, y * 0.6 + z * 0.35) > 0.55 && y > 1.2 ? 0.1 : 0, foot = y < 0.6 ? -0.16 * (1 - y / 0.6) : 0;
      return [0.8 - y * 0.02 + lay + plaster + foot, 0.65 - y * 0.03 + lay + plaster * 1.05 + foot * 1.1, 0.53 - y * 0.02 + lay * 0.8 + plaster * 1.1 + foot * 0.9, 0]; });
    wallParts.push(g);
    // 崩れ落ちた土くれ（塀の足もと）
    for (let n = 0, N = 2 + Math.floor(r2() * 3); n < N; n++) { const s0 = 0.3 + r2() * 0.5, lump = wobble(new THREE.IcosahedronGeometry(s0, 1), s0 * 0.3, 2.2); lump.scale(1.4, 0.55, 1); const off = (r2() - 0.5) * w, side = (r2() < 0.5 ? -1 : 1) * (0.9 + r2() * 0.5);
      const ax = Math.cos(a0) * rad - Math.sin(a0) * off + Math.cos(a0) * side, az = Math.sin(a0) * rad + Math.cos(a0) * off + Math.sin(a0) * side; lump.translate(ax, s0 * 0.15, az); colorize(lump, () => [0.68, 0.53, 0.43, 0]); wallParts.push(lump); }
    // 瓦の笠が残る所
    if (r() < 0.5) { const cap = wobble(new THREE.BoxGeometry(w * 0.6, 0.25, 1.3, 6, 1, 1), 0.05, 1.5); cap.rotateY(-a0 + Math.PI / 2); cap.translate(Math.cos(a0) * rad, h - 0.2, Math.sin(a0) * rad); colorize(cap, () => [0.5, 0.46, 0.52, 0]); wallParts.push(cap); }
  }
  const wallMat = wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.7, bands: [0.42, 0.74], dens: [1.7, 1.05, 0.55], mottle: 1.2, grain: 0.45, dry: 0.5, rim: 0.5, line: 0.9 });
  const walls = mergeGeometries(wallParts.map(g => (g.index ? g.toNonIndexed() : g)), false);
  if (walls) group.add(new THREE.Mesh(walls, wallMat));

  // 焼け残った五重塔の影と、門の柱（遠景の淡い色面）
  const farMat = wcMaterial({ tint: 0x8a6f7a, worldAnchor: true, noiseScale: 0.3, flat: 0.6, dens: [1.3, 1.0, 0.8], mottle: 1.0, grain: 0.3, dry: 0.3, line: 0.4, aerial: 0.8 });
  const pagoda: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 5; k++) { const w = 9 - k * 1.2; const roof = new THREE.ConeGeometry(w, 2.4, 4, 1).rotateY(Math.PI / 4); roof.scale(1, 0.7, 1); roof.translate(0, 4.4 + k * 4.4, 0); pagoda.push(roof.toNonIndexed()); const body = new THREE.BoxGeometry(w * 0.6, 3.6, w * 0.6); body.translate(0, 2.5 + k * 4.4, 0); pagoda.push(body.toNonIndexed()); }
  const pg = mergeGeometries(pagoda, false)!; pg.translate(-30, 0, -48); pg.computeVertexNormals();
  group.add(new THREE.Mesh(wobble(pg, 0.3, 0.3), farMat));
  for (const [x, z, h] of [[24, -48, 16], [30, -46, 11], [-60, -20, 9]]) { const c = wobble(new THREE.CylinderGeometry(0.7, 0.9, h, 8, 4), 0.2, 0.5); c.translate(x, h / 2, z); group.add(new THREE.Mesh(c, farMat)); }

  // 朱の幡（破れて風になびく）：差し色
  const banner = new THREE.PlaneGeometry(1.1, 4.5, 2, 10); banner.translate(0.55, -2.25, 0);
  const bannerMat = wcMaterial({ tint: 0xc8452e, worldAnchor: true, noiseScale: 1.2, dens: [1.7, 1.1, 0.6], mottle: 1.0, grain: 0.5, dry: 0.5, line: 0.6, wind: 0.6, side: THREE.DoubleSide, vertexColors: true });
  colorize(banner, (x, y) => [1, 1, 1, Math.min(1, Math.abs(y) / 4.5 + x * 0.4)]);
  const banners: THREE.Mesh[] = [];
  for (const [x, z] of [[-10, -17], [12, -15], [17, 6]]) { const pole = wobble(new THREE.CylinderGeometry(0.08, 0.1, 7, 6, 3), 0.05, 1); pole.translate(x, 3.5, z); group.add(new THREE.Mesh(pole, wallMat)); const b = new THREE.Mesh(banner, bannerMat); b.position.set(x, 6.8, z); group.add(b); banners.push(b); }

  // 乾いた風に舞う砂と灰（染み）
  const sandMat = blotMaterial({ color: 0xb08868, opacity: 0.5, soft: 0.7, edge: 0.3, billboard: true });
  const N = 70, sand = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), sandMat, N);
  const seed = new Float32Array(N * 4), sp: number[] = [];
  for (let i = 0; i < N; i++) { sp.push((r() - 0.5) * 50, r() * 6, (r() - 0.5) * 50, r() * 6.28); seed.set([r(), r(), r(), 0.25 + r() * 0.2], i * 4); }
  sand.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); sand.frustumCulled = false; sand.renderOrder = 7; group.add(sand);
  // 地平の砂煙（夕日に染まる帯）
  const hazeMat = blotMaterial({ color: 0xf0c8a4, opacity: 0.55, soft: 0.85, edge: 0, billboard: true, drift: 1, white: 0.3 });
  const hz = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), hazeMat, 18), hs = new Float32Array(72); const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), tr = new THREE.Vector3();
  for (let i = 0; i < 18; i++) { const a = r() * 6.28, rad = 40 + r() * 60; hz.setMatrixAt(i, m4.compose(tr.set(Math.cos(a) * rad, 3 + r() * 5, Math.sin(a) * rad), q, sc.set(20 + r() * 20, 4 + r() * 4, 1))); hs.set([r(), r(), r(), 0.35], i * 4); }
  hz.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(hs, 4)); hz.frustumCulled = false; hz.renderOrder = 5; group.add(hz);

  return {
    group, deityHome: new THREE.Vector3(0, 0, -6),
    update(_dt, t) {
      for (let i = 0; i < N; i++) {
        const o = i * 4, x = ((sp[o] + t * (2.4 + (i % 4) * 0.6)) % 50 + 75) % 50 - 25;
        const s = 0.06 + (i % 5) * 0.03;
        sand.setMatrixAt(i, m4.compose(tr.set(x, sp[o + 1] + Math.sin(t * 0.8 + sp[o + 3]) * 0.6, sp[o + 2]), q.identity(), sc.set(s * 1.8, s, 1)));
      }
      sand.instanceMatrix.needsUpdate = true;
      banners.forEach((b, i) => { b.rotation.y = Math.sin(t * 1.3 + i) * 0.25 - 0.4; b.rotation.z = Math.sin(t * 2.1 + i * 2) * 0.05; });
    },
  };
}
