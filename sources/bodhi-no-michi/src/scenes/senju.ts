// 第四章の舞台：朝霧の蓮池。池の中央に朱の欄干の小さな堂、その前の円い石の舞台。
// 水の浅葱と蓮の淡紅、締め色は堂の朱、差し色は朝日の金。水面に漂う灯籠に、施しの花びらで火がともる。
import * as THREE from 'three';
import { G, wcMaterial, makeSky, blotMaterial } from '../engine/watercolor';
import { rng, vnoise, wobble, colorize } from './prologue';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const SENJU_PALETTE = { name: '水の浅葱と蓮の淡紅', colors: ['#f4efe4', '#cfe0dc', '#8fb3ad', '#5d7f86', '#b5432e', '#e8b8b4', '#e6b75a'], names: ['紙の白', '朝霧', '水の浅葱', '深い水', '堂の朱（締め色）', '蓮の淡紅', '朝日の金（差し色）'] };
export const SENJU_R = 13;                 // 石の舞台の半径
const STAGE_Y = 0.35, WATER_Y = -0.25;
/** 石の舞台は平ら。外は池の水面 */
export function senjuGroundY(x: number, z: number): number {
  const r = Math.hypot(x, z);
  return r < SENJU_R ? STAGE_Y : r < SENJU_R + 0.8 ? STAGE_Y - (r - SENJU_R) * 0.75 : WATER_Y;
}

export interface SenjuScene { group: THREE.Group; update(dt: number, t: number): void; deityHome: THREE.Vector3; lanterns: THREE.Vector3[]; light(i: number, on: boolean): void; lit(): number }

export async function buildSenju(): Promise<SenjuScene> {
  const group = new THREE.Group(), r = rng(404);
  // 朝：東の低いやわらかな光、影は浅葱
  G.uLightDir.value.set(0.7, 0.5, 0.5).normalize();
  G.uShadowTint.value.setRGB(0.6, 0.72, 0.78);
  G.uWarm.value.setRGB(1.0, 0.95, 0.86);
  G.uAerial.value.setRGB(0.9, 0.92, 0.9);
  G.uAerialK.value = 0.02;
  group.add(makeSky({ top: 0x9fb8c0, mid: 0xe4e6dc, low: 0xf4e8d4, cloud: 0xf2ece0, cloudAmt: 0.25, sun: 0xfff0c8, sunDir: new THREE.Vector3(0.8, 0.12, 0.4) }));

  // 池の水面：舞台から離れるほど深い浅葱
  const water = new THREE.PlaneGeometry(220, 220, 80, 80).rotateX(-Math.PI / 2); water.translate(0, WATER_Y, 0);
  colorize(water, (x, _y, z) => { const d = Math.hypot(x, z), n = vnoise(x * 0.05, z * 0.05); const k = Math.min(1, Math.max(0, (d - SENJU_R) / 40)); return [0.72 - k * 0.2 + n * 0.04, 0.84 - k * 0.16 + n * 0.04, 0.82 - k * 0.1, 0]; });
  group.add(new THREE.Mesh(water, wcMaterial({ vertexColors: true, worldAnchor: true, flat: 0.5, noiseScale: 0.35, bands: [0.45, 0.8], dens: [1.3, 0.95, 0.65], mottle: 1.0, grain: 0.25, dry: 0.15, line: 0.15, rim: 0 })));

  // 石の舞台：円い敷石（縁に一段）
  const stage = new THREE.CylinderGeometry(SENJU_R, SENJU_R + 0.6, STAGE_Y - WATER_Y + 0.3, 64, 1); stage.translate(0, (STAGE_Y + WATER_Y - 0.3) / 2, 0);
  colorize(stage, (x, _y, z) => { const n = vnoise(x * 0.3, z * 0.3), ring = Math.abs(Math.sin(Math.hypot(x, z) * 0.9)) < 0.08 ? -0.06 : 0; const v = 0.8 + n * 0.08 + ring; return [v * 1.0, v * 0.97, v * 0.92, 0]; });
  group.add(new THREE.Mesh(stage, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.7, bands: [0.42, 0.76], dens: [1.4, 1.0, 0.55], mottle: 0.9, grain: 0.6, dry: 0.45, line: 0.25, rim: 0.3 })));
  // 舞台の縁の低い石柱（等間隔）
  const posts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; if (Math.abs(a - Math.PI * 1.5) < 0.2) continue; const g = new THREE.CylinderGeometry(0.16, 0.2, 0.7, 8); g.translate(Math.cos(a) * (SENJU_R - 0.3), STAGE_Y + 0.35, Math.sin(a) * (SENJU_R - 0.3)); posts.push(g.toNonIndexed()); }
  { const pg = mergeGeometries(posts, false)!; pg.computeVertexNormals(); group.add(new THREE.Mesh(pg, wcMaterial({ tint: 0xc9c3b4, noiseScale: 2, dens: [1.4, 1.0, 0.55], mottle: 0.6, grain: 0.5, dry: 0.3, line: 0.8, rim: 0.4 }))); }

  // 堂：舞台の奥、池に浮かぶ朱の小堂（四本柱・反った屋根・欄干）。作ってから 1.45 倍にする
  const hall = new THREE.Group();
  const hallZ = -SENJU_R - 8.5, red = wcMaterial({ tint: 0xb5432e, noiseScale: 1.5, dens: [1.5, 1.0, 0.5], mottle: 0.6, grain: 0.3, dry: 0.2, line: 0.9, rim: 0.4 });
  const pillars: THREE.BufferGeometry[] = [];
  for (const [x, z] of [[-3.2, -2.4], [3.2, -2.4], [-3.2, 2.4], [3.2, 2.4]]) { const g = new THREE.CylinderGeometry(0.22, 0.24, 5, 10); g.translate(x, 2.5 + WATER_Y + 0.6, hallZ + z); pillars.push(g.toNonIndexed()); }
  for (const z of [-2.4, 2.4]) { const g = new THREE.BoxGeometry(7.4, 0.12, 0.12); g.translate(0, 1.4 + WATER_Y, hallZ + z); pillars.push(g.toNonIndexed()); }
  for (const x of [-3.2, 3.2]) { const g = new THREE.BoxGeometry(0.12, 0.12, 5.6); g.translate(x, 1.4 + WATER_Y, hallZ); pillars.push(g.toNonIndexed()); }
  { const pg = mergeGeometries(pillars, false)!; pg.computeVertexNormals(); hall.add(new THREE.Mesh(pg, red)); }
  const deck = new THREE.BoxGeometry(8, 0.4, 6.4); deck.translate(0, WATER_Y + 0.5, hallZ);
  hall.add(new THREE.Mesh(deck, wcMaterial({ tint: 0x8a6a52, noiseScale: 1.5, dens: [1.5, 1.0, 0.5], mottle: 0.7, grain: 0.5, dry: 0.3, line: 0.8 })));
  // 屋根：四方へ反る（四角錐を平たくし、軒先を持ち上げる）
  const roof = new THREE.ConeGeometry(6.4, 2.6, 4, 3, true).rotateY(Math.PI / 4);
  { const p = roof.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i), d = Math.hypot(x, z) / 6.4; p.setY(i, y + Math.pow(d, 3) * 0.9 - d * 0.2); p.setX(i, x * 1.15); } roof.computeVertexNormals(); }
  roof.translate(0, 6.2 + WATER_Y + 0.6, hallZ);
  hall.add(new THREE.Mesh(roof, wcMaterial({ tint: 0x4a4f5c, noiseScale: 1.2, dens: [1.55, 1.05, 0.5], mottle: 0.6, grain: 0.3, dry: 0.2, line: 1.0, rim: 0.5, side: THREE.DoubleSide })));
  const jewel = new THREE.SphereGeometry(0.35, 12, 8); jewel.translate(0, 7.8 + WATER_Y + 0.6, hallZ);
  hall.add(new THREE.Mesh(jewel, wcMaterial({ tint: 0xe6b75a, noiseScale: 3, dens: [1.4, 1.0, 0.4], rim: 0.9 })));
  for (const o of hall.children) { const m = o as THREE.Mesh; m.geometry.translate(0, -WATER_Y, -hallZ); m.geometry.scale(1.45, 1.45, 1.45); m.geometry.translate(0, WATER_Y, hallZ); }
  group.add(hall);
  // 堂への細い橋
  const bridge = new THREE.BoxGeometry(2.2, 0.18, 6.4); bridge.translate(0, STAGE_Y - 0.2, -SENJU_R - 3.2);
  group.add(new THREE.Mesh(bridge, wcMaterial({ tint: 0x8a6a52, noiseScale: 1.5, dens: [1.5, 1.0, 0.5], mottle: 0.7, grain: 0.5, dry: 0.3, line: 0.8 })));

  // 蓮：葉（平たい円）と花（淡紅の蕾と開いた花）を池じゅうに
  const leaves: THREE.BufferGeometry[] = [], flowers: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 150; i++) {
    const a = r() * Math.PI * 2, d = SENJU_R + 1.5 + Math.pow(r(), 0.7) * 34;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (Math.abs(x) < 3 && z < -SENJU_R && z > hallZ - 4) continue;   // 橋と堂のまわりはあける
    const s = 0.7 + r() * 1.1, leaf = new THREE.CircleGeometry(s, 14, 0.25, Math.PI * 2 - 0.25).rotateX(-Math.PI / 2);
    wobble(leaf, s * 0.06, 2); leaf.rotateY(r() * 6.28); leaf.translate(x, WATER_Y + 0.04 + r() * 0.05, z);
    colorize(leaf, () => { const g = 0.5 + r() * 0.12; return [g * 0.72, g * 1.0, g * 0.66, 0]; });
    leaves.push(leaf.toNonIndexed());
    if (r() < 0.32) {
      const fh = 0.5 + r() * 0.7, open = r() < 0.5;
      const f = open ? new THREE.SphereGeometry(0.55, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55) : new THREE.ConeGeometry(0.26, 0.66, 8).translate(0, 0.33, 0);
      if (open) f.scale(1, 0.9, 1).rotateX(Math.PI);
      f.translate(x + 0.3, WATER_Y + fh + (open ? 0.25 : 0), z + 0.2);
      colorize(f, (_x, y) => { const k = Math.min(1, Math.max(0, (y - WATER_Y - fh) * 1.5)); return [0.93, 0.74 + k * 0.12, 0.73 + k * 0.12, 0]; });
      flowers.push(f.toNonIndexed());
      const st = new THREE.CylinderGeometry(0.02, 0.02, fh, 4); st.translate(x + 0.3, WATER_Y + fh / 2, z + 0.2); colorize(st, () => [0.45, 0.58, 0.4, 0]); flowers.push(st.toNonIndexed());
    }
  }
  { const lg = mergeGeometries(leaves, false)!; lg.computeVertexNormals(); group.add(new THREE.Mesh(lg, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 1.2, bands: [0.42, 0.76], dens: [1.4, 1.0, 0.5], mottle: 0.8, grain: 0.3, dry: 0.3, line: 0.6, rim: 0.3, side: THREE.DoubleSide }))); }
  { const fg = mergeGeometries(flowers, false)!; fg.computeVertexNormals(); group.add(new THREE.Mesh(fg, wcMaterial({ vertexColors: true, noiseScale: 2.5, bands: [0.4, 0.75], dens: [1.3, 0.95, 0.5], mottle: 0.5, grain: 0.2, dry: 0.15, line: 0.5, rim: 0.6, side: THREE.DoubleSide }))); }

  // 遠景：柳の岸と、霧に溶ける低い山
  const hills: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 + r() * 0.2, d = 105 + r() * 30, h = 5 + r() * 9; const g = new THREE.SphereGeometry(1, 16, 5, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(40 + r() * 20, h, 8); wobble(g, 3.5, 0.12); g.rotateY(Math.PI / 2 - a); g.translate(Math.cos(a) * d, WATER_Y - 1.2, Math.sin(a) * d); colorize(g, (_x, y) => { const v = 0.62 + y * 0.008; return [v * 0.96, v * 1.04, v * 1.06, 0]; }); hills.push(g.toNonIndexed()); }
  // 岸の柳：幹から枝垂れる葉の房（縦に長い房を傘のように垂らす）。並びの乱数は前と同じ数だけ使う
  const rw = rng(404);
  for (let i = 0; i < 40; i++) { const a = r() * Math.PI * 2, d = 52 + r() * 12, w = 3 + r() * 3, hh = 1.6 + r() * 1.6, v = 0.42 + r() * 0.1; if (i % 2) continue;  // 半分に間引いて一本ずつ立たせる
    const cx = Math.cos(a) * d, cz = Math.sin(a) * d, H = 4.5 + hh * 1.4;
    const tr = new THREE.CylinderGeometry(0.22, 0.4, H, 6, 3); wobble(tr, 0.15, 0.6); tr.translate(cx, WATER_Y + H / 2, cz); colorize(tr, () => [0.3, 0.27, 0.24, 0]); hills.push(tr.toNonIndexed());
    const N = 18 + Math.floor(rw() * 6);
    for (let k = 0; k < N; k++) { const ang = (k / N) * 6.28 + rw() * 0.5, rr = w * (0.2 + rw() * 0.5), L = H * (0.45 + rw() * 0.45);
      const f = new THREE.SphereGeometry(1, 6, 6); f.scale(0.28 + rw() * 0.3, L / 2, 0.25 + rw() * 0.2); wobble(f, 0.08, 1.4);
      f.translate(cx + Math.cos(ang) * rr, WATER_Y + H + 0.6 - L / 2 - rr * 0.25, cz + Math.sin(ang) * rr);
      colorize(f, (_x, y) => { const t = Math.max(0, Math.min(1, (y - WATER_Y - H + L) / L)); const vv = v * (0.82 + 0.35 * t); return [vv * 0.92, vv * 1.15, vv * 0.82, 0]; }); hills.push(f.toNonIndexed()); }
    const top = new THREE.SphereGeometry(w * 0.55, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2); top.scale(1, 0.5, 1); wobble(top, 0.3, 0.6); top.translate(cx, WATER_Y + H - 0.2, cz); colorize(top, () => [v * 1.0, v * 1.22, v * 0.88, 0]); hills.push(top.toNonIndexed()); }
  { const hg = mergeGeometries(hills, false)!; hg.computeVertexNormals(); group.add(new THREE.Mesh(hg, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.25, bands: [0.45, 0.78], dens: [1.3, 0.95, 0.55], mottle: 1.0, grain: 0.2, dry: 0.2, line: 0.3, aerial: 0.7 }))); }

  // 迷いの灯籠：池に浮かぶ小さな紙の灯籠。施しの花びらで火がともる
  const NL = 12, lanterns: THREE.Vector3[] = [], litFlags: boolean[] = [], litK: number[] = [];
  const paper = wcMaterial({ tint: 0xf1e8d6, noiseScale: 3, dens: [1.2, 0.95, 0.6], mottle: 0.4, grain: 0.3, dry: 0.15, line: 0.8, rim: 0.4 });
  const lgeo: THREE.BufferGeometry[] = [];
  for (let i = 0; i < NL; i++) {
    const a = (i / NL) * Math.PI * 2 + 0.26, d = SENJU_R + 2.6 + (i % 3) * 1.4;
    const p = new THREE.Vector3(Math.cos(a) * d, WATER_Y, Math.sin(a) * d); lanterns.push(p); litFlags.push(false); litK.push(0);
    const base = new THREE.BoxGeometry(0.6, 0.08, 0.6); base.translate(p.x, WATER_Y + 0.05, p.z);
    const body = new THREE.BoxGeometry(0.42, 0.5, 0.42); body.translate(p.x, WATER_Y + 0.35, p.z);
    const top = new THREE.ConeGeometry(0.36, 0.2, 4).rotateY(Math.PI / 4); top.translate(p.x, WATER_Y + 0.7, p.z);
    lgeo.push(base.toNonIndexed(), body.toNonIndexed(), top.toNonIndexed());
  }
  { const g = mergeGeometries(lgeo, false)!; g.computeVertexNormals(); group.add(new THREE.Mesh(g, paper)); }
  const glowMat = blotMaterial({ color: 0xf2b84e, opacity: 0.85, soft: 0.8, edge: 0.3, billboard: true, white: 0.1 });
  const glow = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), glowMat, NL), gs = new Float32Array(NL * 4);
  for (let i = 0; i < NL; i++) gs.set([r(), r(), r(), 0.5], i * 4);
  glow.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(gs, 4)); glow.frustumCulled = false; glow.renderOrder = 8; group.add(glow);

  // 朝霧（低く水面を這う白）と、舞う花びら
  const mistMat = blotMaterial({ color: 0xf6f4ee, opacity: 0.55, soft: 0.9, edge: 0.05, billboard: true, drift: 1, white: 0.75 });
  const NM = 30, mist = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mistMat, NM), msd = new Float32Array(NM * 4), mp: number[] = [];
  for (let i = 0; i < NM; i++) { const a = r() * 6.28, d = SENJU_R + 4 + r() * 30; mp.push(Math.cos(a) * d, 0.3 + r() * 1.2, Math.sin(a) * d, 4 + r() * 6, r() * 6.28); msd.set([r(), r(), r(), 0.3 + r() * 0.2], i * 4); }
  mist.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(msd, 4)); mist.frustumCulled = false; mist.renderOrder = 7; group.add(mist);
  const petalMat = blotMaterial({ color: 0xe8b8b4, opacity: 0.8, soft: 0.5, edge: 0.4, billboard: true });
  const NP = 36, petals = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), petalMat, NP), ps = new Float32Array(NP * 4), pp: number[] = [];
  for (let i = 0; i < NP; i++) { pp.push((r() - 0.5) * 34, r(), (r() - 0.5) * 34, r() * 6.28, 0.6 + r() * 0.6); ps.set([r(), r(), r(), 0.3], i * 4); }
  petals.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(ps, 4)); petals.frustumCulled = false; petals.renderOrder = 9; group.add(petals);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), tr = new THREE.Vector3();
  const home = new THREE.Vector3(0, 0, -6);
  return {
    group, deityHome: home, lanterns,
    light(i, on) { if (i >= 0 && i < NL) litFlags[i] = on; },
    lit() { return litFlags.filter(Boolean).length; },
    update(dt, t) {
      for (let i = 0; i < NM; i++) { const o = i * 5, s = mp[o + 3] * (1 + Math.sin(t * 0.3 + mp[o + 4]) * 0.15); mist.setMatrixAt(i, m4.compose(tr.set(mp[o] + Math.sin(t * 0.15 + i) * 1.2, mp[o + 1], mp[o + 2]), q, sc.set(s, s * 0.35, 1))); }
      mist.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < NP; i++) { const o = i * 5, y = 6 - ((pp[o + 1] + t * 0.06 * pp[o + 4]) % 1) * 6.4; petals.setMatrixAt(i, m4.compose(tr.set(pp[o] + Math.sin(t * 0.5 + pp[o + 3]) * 1.5, Math.max(STAGE_Y + 0.02, y), pp[o + 2] + Math.cos(t * 0.4 + pp[o + 3]) * 1.2), q, sc.set(0.07, 0.05, 1))); }
      petals.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < NL; i++) {
        litK[i] += ((litFlags[i] ? 1 : 0) - litK[i]) * Math.min(1, dt * 2);
        const p = lanterns[i], bob = Math.sin(t * 0.8 + i) * 0.04, s = litK[i] * (1.1 + Math.sin(t * 5 + i * 1.7) * 0.1);
        glow.setMatrixAt(i, m4.compose(tr.set(p.x, WATER_Y + 0.4 + bob, p.z), q, sc.set(s, s, 1)));
      }
      glow.instanceMatrix.needsUpdate = true;
    },
  };
}
