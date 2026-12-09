// 第五章の舞台：山上の経堂の前、月に照らされた白砂の庭（智慧の庭）。
// 夜の藍と砂の銀白、締め色は経堂の墨、差し色は月の淡い金。白い砂の上では、真の姿だけが月の影を落とす。
import * as THREE from 'three';
import { G, wcMaterial, makeSky, blotMaterial } from '../engine/watercolor';
import { rng, vnoise, wobble, colorize } from './prologue';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const MONJU_PALETTE = { name: '夜の藍と砂の銀白', colors: ['#f4efe4', '#e4e3dc', '#a9adb8', '#4d5878', '#262b40', '#d9c27a', '#7d6a58'], names: ['紙の白', '白砂', '月の灰', '夜の藍', '経堂の墨（締め色）', '月の金（差し色）', '松の幹'] };
export const MONJU_R = 14;
export function monjuGroundY(x: number, z: number): number {
  const r = Math.hypot(x, z);
  return r < MONJU_R + 2 ? 0 : Math.min(4, (r - MONJU_R - 2) * 0.12) * (0.6 + vnoise(x * 0.05, z * 0.05));
}

export interface MonjuScene { group: THREE.Group; update(dt: number, t: number): void; homes: [THREE.Vector3, THREE.Vector3] }

export async function buildMonju(): Promise<MonjuScene> {
  const group = new THREE.Group(), r = rng(505);
  // 月の光：高い所から、やや左前。影は深い藍
  G.uLightDir.value.set(-0.35, 0.75, 0.55).normalize();
  G.uShadowTint.value.setRGB(0.48, 0.54, 0.78);
  G.uWarm.value.setRGB(0.92, 0.94, 1.0);
  G.uAerial.value.setRGB(0.66, 0.7, 0.82);
  G.uAerialK.value = 0.018;
  group.add(makeSky({ top: 0x2c3352, mid: 0x5d6788, low: 0xa6aec4, cloud: 0x8790ac, cloudAmt: 0.25, sun: 0xb4bcd2, sunDir: new THREE.Vector3(-0.3, 0.35, -0.9) }));

  // 白砂の庭：同心円と平行の砂紋（色の濃淡で描く）
  const gg = new THREE.PlaneGeometry(140, 140, 160, 160).rotateX(-Math.PI / 2);
  { const p = gg.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setY(i, monjuGroundY(p.getX(i), p.getZ(i))); gg.computeVertexNormals(); }
  const rocks: [number, number, number][] = [[-9, 6, 1.6], [10, 4, 1.3], [7, -9, 1.1], [-11, -5, 1.0]];
  colorize(gg, (x, y, z) => {
    const d = Math.hypot(x, z), n = vnoise(x * 0.2, z * 0.2);
    let rip = Math.sin(z * 3.2) * 0.5 + 0.5;                                     // 平行の砂紋
    for (const [rx, rz, rs] of rocks) { const dr = Math.hypot(x - rx, z - rz); if (dr < rs * 3) rip = Math.sin(dr * 3.6) * 0.5 + 0.5; }   // 石のまわりは同心円
    const sand = d < MONJU_R + 2;
    const v = sand ? 0.86 - rip * 0.06 + n * 0.03 : 0.5 + n * 0.08 - Math.min(0.15, y * 0.02);
    return sand ? [v * 0.98, v * 0.98, v * 1.0, 0] : [v * 0.62, v * 0.72, v * 0.66, 0];
  });
  group.add(new THREE.Mesh(gg, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.6, bands: [0.42, 0.78], dens: [1.35, 0.95, 0.55], mottle: 0.8, grain: 0.5, dry: 0.35, line: 0.2, rim: 0.2 })));
  // 庭石（苔をのせた低い石）と縁石
  const stones: THREE.BufferGeometry[] = [];
  for (const [rx, rz, rs] of rocks) { const b = wobble(new THREE.IcosahedronGeometry(rs, 2), rs * 0.25, 0.9); b.scale(1.3, 0.6, 1.0); b.translate(rx, rs * 0.2, rz); colorize(b, (_x, y) => y > rs * 0.45 ? [0.42, 0.5, 0.4, 0] : [0.5, 0.52, 0.56, 0]); stones.push(b.toNonIndexed()); }
  for (let i = 0; i < 64; i++) { const a = (i / 64) * Math.PI * 2, b = new THREE.BoxGeometry(1.5, 0.22, 0.4); b.rotateY(-a + Math.PI / 2); b.translate(Math.cos(a) * (MONJU_R + 2), 0.08, Math.sin(a) * (MONJU_R + 2)); colorize(b, () => [0.46, 0.47, 0.52, 0]); stones.push(b.toNonIndexed()); }
  { const sg = mergeGeometries(stones, false)!; sg.computeVertexNormals(); group.add(new THREE.Mesh(sg, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 1.0, bands: [0.42, 0.74], dens: [1.55, 1.05, 0.5], mottle: 0.9, grain: 0.6, dry: 0.45, line: 0.9, rim: 0.4 }))); }

  // 経堂：庭の奥、高床の小さな堂（墨の屋根・素木の柱・白壁）
  const hz = -MONJU_R - 6, wood = wcMaterial({ tint: 0x7d6a58, noiseScale: 1.5, dens: [1.5, 1.0, 0.5], mottle: 0.7, grain: 0.5, dry: 0.3, line: 0.9, rim: 0.3 });
  const hall: THREE.BufferGeometry[] = [];
  for (const x of [-5, -1.7, 1.7, 5]) for (const z of [-3, 3]) { const g = new THREE.CylinderGeometry(0.22, 0.24, 5.4, 10); g.translate(x, 2.7, hz + z); hall.push(g.toNonIndexed()); }
  { const f = new THREE.BoxGeometry(11.4, 0.5, 7.4); f.translate(0, 1.1, hz); hall.push(f.toNonIndexed()); const st = new THREE.BoxGeometry(3.4, 0.9, 2); st.translate(0, 0.45, hz + 4.6); hall.push(st.toNonIndexed()); }
  { const g = mergeGeometries(hall, false)!; g.computeVertexNormals(); group.add(new THREE.Mesh(g, wood)); }
  const wall = new THREE.BoxGeometry(10, 3.6, 0.2); wall.translate(0, 3.2, hz - 2.8);
  group.add(new THREE.Mesh(wall, wcMaterial({ tint: 0xe9e4d6, noiseScale: 1.5, dens: [1.2, 0.95, 0.6], mottle: 0.5, grain: 0.3, dry: 0.2, line: 0.8 })));
  const roof = new THREE.ConeGeometry(9.5, 3.4, 4, 3, true).rotateY(Math.PI / 4);
  { const p = roof.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i), d = Math.hypot(x, z) / 9.5; p.setY(i, y + Math.pow(d, 3) * 1.2 - d * 0.3); p.setX(i, x * 1.25); p.setZ(i, z * 0.9); } roof.computeVertexNormals(); }
  roof.translate(0, 7.1, hz);
  group.add(new THREE.Mesh(roof, wcMaterial({ tint: 0x30354a, noiseScale: 1.2, dens: [1.55, 1.05, 0.5], mottle: 0.6, grain: 0.3, dry: 0.2, line: 1.0, rim: 0.5, side: THREE.DoubleSide })));
  // 経堂の内の灯（障子越しの淡い金）
  const lampMat = blotMaterial({ color: 0xe8cf86, opacity: 0.55, soft: 0.85, edge: 0.2, billboard: true, white: 0.1 });
  for (const x of [-3.2, 0, 3.2]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lampMat); m.position.set(x, 3.0, hz - 2.4); m.scale.set(1.3, 1.1, 1); m.renderOrder = 6; group.add(m); }

  // 松：曲がった幹と、墨のにじみのような葉の塊
  const trunks: THREE.BufferGeometry[] = [], crowns: THREE.BufferGeometry[] = [];
  for (const [px, pz, ps] of [[-16, -12, 1.2], [15, -10, 1.0], [-19, 4, 0.9], [18, 8, 1.1], [-7, -21, 0.8], [9, -22, 0.9]] as [number, number, number][]) {
    const pts = [new THREE.Vector3(px, 0, pz), new THREE.Vector3(px + 0.8 * ps, 3 * ps, pz), new THREE.Vector3(px - 0.6 * ps, 5.5 * ps, pz + 0.4), new THREE.Vector3(px + 1.2 * ps, 7.5 * ps, pz)];
    trunks.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.32 * ps, 7).toNonIndexed());
    // 葉の塊は枝先ごとに小さな雲を寄せ集め、段（棚）をつくる。下面は濃く、上面だけ月に淡く光る
    for (let k = 0; k < 16; k++) {
      const tier = k % 3, q = pts[1 + tier].clone(), big = (0.55 + r() * 0.45) * ps * (tier === 2 ? 0.8 : 1);
      const c = wobble(new THREE.SphereGeometry(big, 9, 7), 0.4, 1.4); c.scale(1.7, 0.62 + r() * 0.2, 1.3);
      const side = (k % 2 ? 1 : -1) * (0.6 + r() * 1.4) * ps;
      c.translate(q.x + side, q.y + 0.5 + r() * 0.4, q.z + (r() - 0.5) * 1.8);
      colorize(c, (_x, y) => { const t = Math.max(0, Math.min(1, (y - (q.y + 0.3)) / (big * 0.9))); return [0.17 + 0.16 * t, 0.24 + 0.15 * t, 0.24 + 0.12 * t, 0]; });
      crowns.push(c.toNonIndexed());
    }
  }
  { const g = mergeGeometries(trunks, false)!; g.computeVertexNormals(); group.add(new THREE.Mesh(g, wcMaterial({ tint: 0x5a4a40, noiseScale: 2, dens: [1.55, 1.05, 0.5], mottle: 0.8, grain: 0.5, dry: 0.4, line: 0.9, rim: 0.3 }))); }
  { const g = mergeGeometries(crowns, false)!; g.computeVertexNormals(); group.add(new THREE.Mesh(g, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.9, bands: [0.5, 0.82], dens: [2.3, 1.7, 1.0], mottle: 1.2, grain: 0.45, dry: 0.45, line: 0.75, rim: 0.2 }))); }

  // 遠景の峰（雲の上に頭を出す）
  const peaks: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2 + r() * 0.3, d = 90 + r() * 30, h = 16 + r() * 18; const g = new THREE.ConeGeometry(14 + r() * 10, h, 11, 5); wobble(g, 3.6, 0.06); g.translate(Math.cos(a) * d, h / 2 - 6, Math.sin(a) * d); colorize(g, (_x, y) => { const t = Math.max(0, Math.min(1, (y + 6) / (h + 2))); return [0.4 - 0.06 * t, 0.44 - 0.06 * t, 0.58 - 0.05 * t, 0]; }); peaks.push(g.toNonIndexed());
    // 稜線の手前に、低く淡い峰をもう一つ（重なりで奥行き）
    const g2 = new THREE.ConeGeometry(10 + r() * 8, h * 0.55, 9, 3); wobble(g2, 2.8, 0.06); g2.translate(Math.cos(a + 0.12) * (d - 14), h * 0.27 - 6, Math.sin(a + 0.12) * (d - 14)); colorize(g2, () => [0.5, 0.53, 0.64, 0]); peaks.push(g2.toNonIndexed()); }
  { const g = mergeGeometries(peaks, false)!; g.computeVertexNormals(); group.add(new THREE.Mesh(g, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.3, bands: [0.45, 0.78], dens: [1.15, 0.95, 0.75], mottle: 1.2, grain: 0.2, dry: 0.3, line: 0.12, aerial: 0.35 }))); }

  // 月：経堂の屋根の上、淡い金のにじみ
  const moon = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blotMaterial({ color: 0xf6ecc4, opacity: 0.95, soft: 0.35, edge: 0.3, billboard: true, white: 0.6 }));
  moon.position.set(-14, 26, hz - 40); moon.scale.setScalar(4.2); moon.renderOrder = 1; group.add(moon);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blotMaterial({ color: 0xdcd6c0, opacity: 0.35, soft: 0.9, edge: 0.1, billboard: true, white: 0.5 }));
  halo.position.copy(moon.position); halo.scale.setScalar(10); halo.renderOrder = 0; group.add(halo);

  // 夜霧と、舞う蛍のような小さな光
  const mistMat = blotMaterial({ color: 0xc9cede, opacity: 0.45, soft: 0.9, edge: 0.05, billboard: true, drift: 1, white: 0.6 });
  const NM = 22, mist = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mistMat, NM), msd = new Float32Array(NM * 4), mp: number[] = [];
  for (let i = 0; i < NM; i++) { const a = r() * 6.28, d = MONJU_R + 4 + r() * 24; mp.push(Math.cos(a) * d, 0.5 + r() * 2, Math.sin(a) * d, 4 + r() * 6); msd.set([r(), r(), r(), 0.3], i * 4); }
  mist.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(msd, 4)); mist.frustumCulled = false; mist.renderOrder = 7; group.add(mist);
  const flyMat = blotMaterial({ color: 0xf0e2a0, opacity: 0.8, soft: 0.6, edge: 0.2, billboard: true, white: 0.3 });
  const NF = 30, fly = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), flyMat, NF), fs = new Float32Array(NF * 4), fp: number[] = [];
  for (let i = 0; i < NF; i++) { fp.push((r() - 0.5) * 36, 0.5 + r() * 3, (r() - 0.5) * 36, r() * 6.28); fs.set([r(), r(), r(), 0.3], i * 4); }
  fly.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(fs, 4)); fly.frustumCulled = false; fly.renderOrder = 9; group.add(fly);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), tr = new THREE.Vector3();
  return {
    group, homes: [new THREE.Vector3(-3.2, 0, -6), new THREE.Vector3(3.2, 0, -6)],
    update(_dt, t) {
      for (let i = 0; i < NM; i++) { const o = i * 4, s = mp[o + 3]; mist.setMatrixAt(i, m4.compose(tr.set(mp[o] + Math.sin(t * 0.12 + i) * 1.5, mp[o + 1], mp[o + 2]), q, sc.set(s, s * 0.35, 1))); }
      mist.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < NF; i++) { const o = i * 4, s = 0.05 * (0.6 + 0.4 * Math.sin(t * 2.3 + fp[o + 3])); fly.setMatrixAt(i, m4.compose(tr.set(fp[o] + Math.sin(t * 0.3 + fp[o + 3]) * 1.5, fp[o + 1] + Math.sin(t * 0.7 + i) * 0.4, fp[o + 2] + Math.cos(t * 0.25 + i) * 1.5), q, sc.set(s, s, 1))); }
      fly.instanceMatrix.needsUpdate = true;
    },
  };
}
