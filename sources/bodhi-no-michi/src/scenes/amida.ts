// 第七章の舞台：西の果ての浄土。夕日の沈む宝池（ほうち）に、蓮の形の白い台が浮かぶ。
// 夕映えの金と池の翡翠、締め色は宝樹の幹の墨、差し色は七宝の瑠璃と珊瑚。夕日を観る「日想観」の構図で、師の背に日が沈む。
import * as THREE from 'three';
import { G, wcMaterial, makeSky, blotMaterial } from '../engine/watercolor';
import { rng, vnoise, wobble, colorize } from './prologue';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const AMIDA_PALETTE = { name: '夕映えの金と池の翡翠', colors: ['#f6efe0', '#f2dca8', '#e6a860', '#9cc2b4', '#4f5a5a', '#3e6fa8', '#d8685a'], names: ['紙の白', '夕映えの金', '入り日の橙', '池の翡翠', '宝樹の幹（締め色）', '瑠璃（差し色）', '珊瑚（差し色）'] };
export const AMIDA_R = 13;
/** 蓮の形の台（花びら八枚の縁）。外は池の水面 */
export function amidaRim(a: number): number { return AMIDA_R + 1.6 * Math.pow(Math.abs(Math.cos(a * 4)), 3); }
export function amidaGroundY(x: number, z: number): number {
  const r = Math.hypot(x, z), rim = amidaRim(Math.atan2(z, x));
  return r < rim ? 0 : -0.35;
}

export interface AmidaScene { group: THREE.Group; update(dt: number, t: number): void; home: THREE.Vector3; glow(k: number): void }

export async function buildAmida(): Promise<AmidaScene> {
  const group = new THREE.Group(), r = rng(707);
  // 西日：師の背（奥）から低く。手前の面は夕映えの金で照らす
  G.uLightDir.value.set(0.25, 0.45, 0.85).normalize();
  G.uShadowTint.value.setRGB(0.62, 0.58, 0.7);
  G.uWarm.value.setRGB(1.0, 0.88, 0.7);
  G.uAerial.value.setRGB(0.98, 0.86, 0.68);
  G.uAerialK.value = 0.014;
  group.add(makeSky({ top: 0x9a8fb4, mid: 0xf4d8b0, low: 0xfaecd4, cloud: 0xf6dcc0, cloudAmt: 0.35, sun: 0xfbe2a6, sunDir: new THREE.Vector3(0, 0.1, -1) }));

  // 池の水面：翡翠の色に、夕日の金が縦に映る
  const wg = new THREE.PlaneGeometry(200, 200, 100, 100).rotateX(-Math.PI / 2); wg.translate(0, -0.35, 0);
  colorize(wg, (x, _y, z) => {
    const n = vnoise(x * 0.08, z * 0.08), sun = Math.max(0, 1 - Math.abs(x) / (6 + Math.max(0, -z) * 0.12)) * (z < 0 ? 1 : 0.3);
    const b = [0.6 + n * 0.06, 0.76 + n * 0.05, 0.72 + n * 0.04];
    return [b[0] + sun * 0.36, b[1] + sun * 0.16, b[2] - sun * 0.04, 0];
  });
  group.add(new THREE.Mesh(wg, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.4, bands: [0.45, 0.8], dens: [1.2, 0.92, 0.6], mottle: 0.7, grain: 0.2, dry: 0.15, line: 0.1, rim: 0.2 })));
  // 蓮の台：花びら八枚の縁をもつ白い台。中心ほど淡い金
  const N = 192, shape = new THREE.Shape();
  for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI * 2, R = amidaRim(a); if (i === 0) shape.moveTo(Math.cos(a) * R, Math.sin(a) * R); else shape.lineTo(Math.cos(a) * R, Math.sin(a) * R); }
  const pg = new THREE.ExtrudeGeometry(shape, { depth: 0.6, bevelEnabled: true, bevelThickness: 0.15, bevelSize: 0.3, bevelSegments: 2, curveSegments: 1 });
  pg.rotateX(Math.PI / 2); pg.translate(0, -0.15, 0);   // 面取りの分だけ下げて、上面を y=0 に
  colorize(pg, (x, y, z) => {
    const d = Math.hypot(x, z), a = Math.atan2(z, x), vein = Math.abs(Math.sin(a * 8)) < 0.05 && d > 5 ? 0.06 : 0;
    const k = Math.min(1, d / AMIDA_R), side = y < -0.05 ? 0.1 : 0;
    return [0.95 - vein - side, 0.9 - k * 0.04 - vein - side, 0.8 + k * 0.06 - vein - side * 0.5, 0];
  });
  group.add(new THREE.Mesh(pg, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.7, bands: [0.42, 0.78], dens: [1.3, 0.95, 0.55], mottle: 0.7, grain: 0.4, dry: 0.3, line: 0.5, rim: 0.3 })));

  // 池の蓮：水面に浮かぶ葉と、桃色・白の花
  const leaves: THREE.BufferGeometry[] = [], blooms: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 46; i++) {
    const a = r() * Math.PI * 2, d = AMIDA_R + 3 + r() * 26, x = Math.cos(a) * d, z = Math.sin(a) * d, s = 0.8 + r() * 1.2;
    const l = new THREE.CylinderGeometry(s, s, 0.05, 16, 1, false, 0.3, Math.PI * 2 - 0.3); l.translate(x, -0.3, z); colorize(l, () => [0.42, 0.58, 0.4, 0]); leaves.push(l.toNonIndexed());
    if (r() < 0.45) {
      const pink = r() < 0.6;
      for (let k = 0; k < 8; k++) { const p = new THREE.SphereGeometry(0.28 * s, 6, 4, 0, Math.PI * 2, 0, Math.PI * 0.5); p.scale(0.6, 1.4, 0.35); const b = (k / 8) * Math.PI * 2; p.rotateX(0.5); p.rotateY(b); p.translate(x + Math.cos(b) * 0.18 * s, 0.05, z + Math.sin(b) * 0.18 * s); colorize(p, (_x, yy) => pink ? [0.94, 0.7 + yy * 0.1, 0.72, 0] : [0.97, 0.95, 0.9, 0]); blooms.push(p.toNonIndexed()); }
    }
  }
  { const g = mergeGeometries(leaves, false)!; g.computeVertexNormals(); group.add(new THREE.Mesh(g, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 1.0, bands: [0.42, 0.76], dens: [1.45, 1.0, 0.5], mottle: 0.8, grain: 0.4, dry: 0.3, line: 0.6, rim: 0.3 }))); }
  { const g = mergeGeometries(blooms, false)!; g.computeVertexNormals(); group.add(new THREE.Mesh(g, wcMaterial({ vertexColors: true, noiseScale: 1.4, bands: [0.42, 0.76], dens: [1.3, 0.95, 0.5], mottle: 0.5, grain: 0.3, dry: 0.2, line: 0.6, rim: 0.6, side: THREE.DoubleSide }))); }

  // 七重の宝樹：墨の幹に、瑠璃・珊瑚・金・玻璃のにじみの葉
  const trunks: THREE.BufferGeometry[] = [], crowns: THREE.BufferGeometry[] = [];
  const JEWEL: [number, number, number][] = [[0.42, 0.56, 0.78], [0.88, 0.5, 0.44], [0.9, 0.76, 0.42], [0.74, 0.86, 0.86]];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.13, d = AMIDA_R + 9 + (i % 2) * 5, x = Math.cos(a) * d, z = Math.sin(a) * d, s = 1 + (i % 3) * 0.2;
    if (Math.abs(x) < 7 && z < 0) continue;   // 夕日の正面はあける
    const t = new THREE.CylinderGeometry(0.22 * s, 0.34 * s, 7 * s, 8); t.translate(x, 3.2 * s, z); trunks.push(t.toNonIndexed());
    // 段ごとに葉の輪（小さなにじみの塊を輪に並べる）を重ね、上ほど小さく。段ごとに宝の色を替え、縁から宝珠を垂らす
    const TIERS = 4;
    for (let lv = 0; lv < TIERS; lv++) {
      const col = JEWEL[(i + lv) % 4], ty = (3.4 + lv * 1.35) * s, rr = (2.5 - lv * 0.5) * s, n = 9 - lv;
      for (let k = 0; k < n; k++) {
        const aa = (k / n) * Math.PI * 2 + lv * 0.4 + r() * 0.2;
        const c = wobble(new THREE.SphereGeometry((0.62 - lv * 0.06 + r() * 0.15) * s, 8, 6), 0.3, 1.4); c.scale(1.45, 0.5, 1.2);
        c.rotateY(-aa); c.translate(x + Math.cos(aa) * rr * 0.72, ty + r() * 0.15, z + Math.sin(aa) * rr * 0.72);
        colorize(c, (_x, yy) => { const t = Math.max(0, Math.min(1, (yy - ty + 0.3) / 0.6)); return [col[0] * (0.78 + 0.26 * t), col[1] * (0.78 + 0.26 * t), col[2] * (0.82 + 0.2 * t), 0]; });
        crowns.push(c.toNonIndexed());
        if (k % 2 === 0) { const j = new THREE.SphereGeometry(0.11 * s, 6, 4); j.translate(x + Math.cos(aa) * rr * 1.02, ty - 0.55 * s, z + Math.sin(aa) * rr * 1.02); const jc = JEWEL[(i + lv + 2) % 4]; colorize(j, () => [jc[0], jc[1], jc[2], 0]); crowns.push(j.toNonIndexed()); }
      }
      // 段の芯（輪の内側を埋める淡い葉）
      const core = wobble(new THREE.SphereGeometry(rr * 0.55, 10, 6), 0.25, 1.2); core.scale(1, 0.32, 1); core.translate(x, ty + 0.05, z);
      colorize(core, () => [col[0] * 0.85, col[1] * 0.85, col[2] * 0.88, 0]); crowns.push(core.toNonIndexed());
    }
    // 頂の宝珠
    { const tip = new THREE.SphereGeometry(0.26 * s, 8, 6); tip.translate(x, (3.4 + TIERS * 1.35) * s - 0.2, z); colorize(tip, () => [0.95, 0.82, 0.5, 0]); crowns.push(tip.toNonIndexed()); }
  }
  { const g = mergeGeometries(trunks, false)!; g.computeVertexNormals(); group.add(new THREE.Mesh(g, wcMaterial({ tint: 0x4f5a5a, noiseScale: 2, dens: [1.55, 1.05, 0.5], mottle: 0.8, grain: 0.5, dry: 0.4, line: 0.9, rim: 0.3 }))); }
  { const g = mergeGeometries(crowns, false)!; g.computeVertexNormals(); group.add(new THREE.Mesh(g, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.9, bands: [0.42, 0.74], dens: [1.4, 1.0, 0.55], mottle: 1.0, grain: 0.3, dry: 0.3, line: 0.5, rim: 0.5 }))); }

  // 奥の大きな蓮台（師の座）と、その背に沈む夕日
  const seat: THREE.BufferGeometry[] = [];
  for (let ring = 0; ring < 3; ring++) for (let k = 0; k < 16; k++) {
    const b = (k / 16) * Math.PI * 2 + ring * 0.2, p = new THREE.SphereGeometry(1.3 - ring * 0.25, 8, 5, 0, Math.PI * 2, 0, Math.PI * 0.5);
    p.scale(0.7, 1.5, 0.3); p.rotateX(0.7 - ring * 0.25); p.rotateY(-b + Math.PI / 2); p.translate(Math.cos(b) * (2.4 - ring * 0.6), 1.2 + ring * 0.5, -24 + Math.sin(b) * (2.4 - ring * 0.6));
    colorize(p, (_x, yy) => [0.95, 0.78 + (yy - 1) * 0.04, 0.6, 0]); seat.push(p.toNonIndexed());
  }
  { const g = mergeGeometries(seat, false)!; g.computeVertexNormals(); group.add(new THREE.Mesh(g, wcMaterial({ vertexColors: true, noiseScale: 1.4, bands: [0.42, 0.76], dens: [1.3, 0.95, 0.5], mottle: 0.5, grain: 0.3, dry: 0.2, line: 0.7, rim: 0.7, side: THREE.DoubleSide }))); }
  const sunMat = blotMaterial({ color: 0xfbd890, opacity: 0.95, soft: 0.4, edge: 0.3, billboard: true, white: 0.6 });
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), sunMat); sun.position.set(0, 7, -90); sun.scale.setScalar(9); sun.renderOrder = 1; group.add(sun);
  const haloMat = blotMaterial({ color: 0xf4c890, opacity: 0.4, soft: 0.9, edge: 0.1, billboard: true, white: 0.5 });
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), haloMat); halo.position.copy(sun.position); halo.scale.setScalar(26); halo.renderOrder = 0; group.add(halo);

  // 光の粒：池の上をゆっくり昇る（来迎の光が満ちるほど多く明るく）
  const motMat = blotMaterial({ color: 0xfbe6a8, opacity: 0.8, soft: 0.6, edge: 0.2, billboard: true, white: 0.4 });
  const NP = 36, mote = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), motMat, NP), ms = new Float32Array(NP * 4), mp: number[] = [];
  for (let i = 0; i < NP; i++) { mp.push((r() - 0.5) * 34, r() * 8, (r() - 0.5) * 34, r() * 6.28); ms.set([r(), r(), r(), 0.3], i * 4); }
  mote.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(ms, 4)); mote.frustumCulled = false; mote.renderOrder = 9; group.add(mote);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), tr = new THREE.Vector3();
  let gl = 0.3;
  return {
    group, home: new THREE.Vector3(0, 0, -6),
    glow(k) { gl = Math.max(0, Math.min(1, k)); },
    update(_dt, t) {
      (motMat.uniforms.uOpacity as THREE.IUniform<number>).value = 0.35 + gl * 0.55;
      for (let i = 0; i < NP; i++) {
        const o = i * 4, y = ((mp[o + 1] + t * 0.35) % 8 + 8) % 8, s = 0.05 + gl * 0.04;
        mote.setMatrixAt(i, m4.compose(tr.set(mp[o] + Math.sin(t * 0.3 + mp[o + 3]) * 0.8, y, mp[o + 2] + Math.cos(t * 0.25 + i) * 0.8), q, sc.set(s, s, 1)));
      }
      mote.instanceMatrix.needsUpdate = true;
    },
  };
}
