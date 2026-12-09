// 第六章の舞台：雲の海に浮かぶ兜率天（とそつてん）の宮殿。弥勒が遠い未来を待ちながら思惟する、夕映えの高み。
// 雲の白と夕映えの杏色、締め色は宮殿の朱と墨の屋根、差し色は天の花の淡い金。動かずに観る章なので、景色はゆっくりとしか動かない。
import * as THREE from 'three';
import { G, wcMaterial, makeSky, blotMaterial } from '../engine/watercolor';
import { rng, vnoise, wobble, colorize } from './prologue';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const MIROKU_PALETTE = { name: '雲の白と夕映えの杏', colors: ['#f6f0e4', '#efe2d2', '#e8b98e', '#b79ab4', '#5a4f6a', '#b8463a', '#d9b45a'], names: ['紙の白', '雲の白', '夕映えの杏', '藤の雲影', '墨の屋根（締め色）', '宮殿の朱', '天の花の金（差し色）'] };
export const MIROKU_R = 13;
/** 浮かぶ石の台。縁の外は雲の海（低く沈む） */
export function mirokuGroundY(x: number, z: number): number {
  const r = Math.hypot(x, z);
  return r < MIROKU_R + 1.5 ? 0 : -2.5 - Math.min(6, (r - MIROKU_R - 1.5) * 0.4);
}

export interface MirokuScene { group: THREE.Group; update(dt: number, t: number): void; home: THREE.Vector3; calm(k: number): void }

export async function buildMiroku(): Promise<MirokuScene> {
  const group = new THREE.Group(), r = rng(606);
  // 夕映え：低い西日が右奥から。影は藤色
  G.uLightDir.value.set(0.55, 0.5, 0.62).normalize();   // 夕日は右手前の低い位置（師の顔が見えるように）
  G.uShadowTint.value.setRGB(0.66, 0.56, 0.74);
  G.uWarm.value.setRGB(1.0, 0.9, 0.78);
  G.uAerial.value.setRGB(0.95, 0.86, 0.8);
  G.uAerialK.value = 0.012;
  group.add(makeSky({ top: 0xa79fc4, mid: 0xead0c6, low: 0xf6e9da, cloud: 0xf8f0e8, cloudAmt: 0.45, sun: 0xf8e2bc, sunDir: new THREE.Vector3(0.45, 0.12, -0.9) }));

  // 浮かぶ石の台：淡い白玉の敷石（同心の目地）
  const tg = new THREE.CircleGeometry(MIROKU_R + 1.5, 96, 0, Math.PI * 2).rotateX(-Math.PI / 2);
  colorize(tg, (x, _y, z) => {
    const d = Math.hypot(x, z), n = vnoise(x * 0.3, z * 0.3);
    const joint = Math.abs(Math.sin(d * 1.4)) < 0.06 || Math.abs(Math.sin(Math.atan2(z, x) * 12)) < 0.03 && d > 4 ? 0.08 : 0;
    const v = 0.9 - joint + n * 0.03 - (d < 3 ? 0.03 : 0);
    return [v * 1.0, v * 0.96, v * 0.92, 0];
  });
  group.add(new THREE.Mesh(tg, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.7, bands: [0.42, 0.78], dens: [1.3, 0.95, 0.55], mottle: 0.7, grain: 0.4, dry: 0.3, line: 0.4, rim: 0.2 })));
  // 台の厚み（下へすぼまる岩）と、縁の低い欄干
  const parts: THREE.BufferGeometry[] = [];
  { const g = wobble(new THREE.CylinderGeometry(MIROKU_R + 1.5, 4, 7, 48, 4, true), 0.6, 0.4); g.translate(0, -3.55, 0); colorize(g, (_x, y) => [0.74 + y * 0.02, 0.66 + y * 0.02, 0.7 + y * 0.02, 0]); parts.push(g.toNonIndexed()); }
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2, R = MIROKU_R + 1.2;
    const post = new THREE.CylinderGeometry(0.09, 0.1, 0.9, 6); post.translate(Math.cos(a) * R, 0.45, Math.sin(a) * R); colorize(post, () => [0.72, 0.28, 0.24, 0]); parts.push(post.toNonIndexed());
    const rail = new THREE.BoxGeometry(R * 2 * Math.sin(Math.PI / 48) + 0.05, 0.08, 0.1); rail.rotateY(-a - Math.PI / 48 + Math.PI / 2); rail.translate(Math.cos(a + Math.PI / 48) * R, 0.82, Math.sin(a + Math.PI / 48) * R); colorize(rail, () => [0.76, 0.32, 0.26, 0]); parts.push(rail.toNonIndexed());
  }
  { const g = mergeGeometries(parts, false)!; g.computeVertexNormals(); group.add(new THREE.Mesh(g, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 1.0, bands: [0.42, 0.74], dens: [1.5, 1.0, 0.5], mottle: 0.8, grain: 0.5, dry: 0.35, line: 0.8, rim: 0.4 }))); }

  // 宮殿：奥に、朱の柱と二重の墨の屋根（金の棟飾り）
  const hz = -MIROKU_R - 7;
  const pal: THREE.BufferGeometry[] = [];
  for (const x of [-6, -2, 2, 6]) for (const z of [-3.5, 3.5]) { const g = new THREE.CylinderGeometry(0.3, 0.32, 6.4, 10); g.translate(x, 3.2 + 0.6, hz + z); colorize(g, () => [0.74, 0.26, 0.22, 0]); pal.push(g.toNonIndexed()); }
  { const f = new THREE.BoxGeometry(14.5, 1.2, 9); f.translate(0, 0.0, hz); colorize(f, () => [0.86, 0.84, 0.82, 0]); pal.push(f.toNonIndexed()); }
  { const s = new THREE.BoxGeometry(5, 0.6, 3); s.translate(0, 0.3, hz + 5.6); colorize(s, () => [0.86, 0.84, 0.82, 0]); pal.push(s.toNonIndexed()); }
  { const w = new THREE.BoxGeometry(12, 4.6, 0.25); w.translate(0, 3.0, hz - 3.2); colorize(w, () => [0.95, 0.9, 0.82, 0]); pal.push(w.toNonIndexed()); }
  { const b = new THREE.BoxGeometry(13.6, 0.5, 8); b.translate(0, 7.1, hz); colorize(b, () => [0.72, 0.28, 0.24, 0]); pal.push(b.toNonIndexed()); }
  { const g = mergeGeometries(pal, false)!; g.computeVertexNormals(); group.add(new THREE.Mesh(g, wcMaterial({ vertexColors: true, noiseScale: 1.4, bands: [0.42, 0.74], dens: [1.5, 1.0, 0.5], mottle: 0.7, grain: 0.45, dry: 0.3, line: 0.9, rim: 0.35 }))); }
  const roofMat = wcMaterial({ tint: 0x4e4660, noiseScale: 1.2, dens: [1.55, 1.05, 0.5], mottle: 0.6, grain: 0.3, dry: 0.2, line: 1.0, rim: 0.5, side: THREE.DoubleSide });
  for (const [rad, h, y, sx] of [[11, 3.2, 9.0, 1.3], [7, 2.6, 11.6, 1.2]] as [number, number, number, number][]) {
    const roof = new THREE.ConeGeometry(rad, h, 4, 3, true).rotateY(Math.PI / 4);
    const p = roof.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), yy = p.getY(i), d = Math.hypot(x, z) / rad; p.setY(i, yy + Math.pow(d, 3) * 1.4 - d * 0.3); p.setX(i, x * sx); p.setZ(i, z * 0.85); }
    roof.computeVertexNormals(); roof.translate(0, y, hz); group.add(new THREE.Mesh(roof, roofMat));
  }
  const goldMat = wcMaterial({ tint: 0xd9b45a, noiseScale: 2, dens: [1.5, 1.0, 0.4], mottle: 0.5, grain: 0.3, dry: 0.2, line: 0.7, rim: 0.8 });
  { const sp = new THREE.CylinderGeometry(0.12, 0.2, 2.2, 8); sp.translate(0, 13.6, hz); group.add(new THREE.Mesh(sp, goldMat)); const ball = new THREE.SphereGeometry(0.42, 10, 8); ball.translate(0, 14.9, hz); group.add(new THREE.Mesh(ball, goldMat)); }
  // 宮殿の内の灯（壁越しの淡い金）
  const lampMat = blotMaterial({ color: 0xf0d08a, opacity: 0.5, soft: 0.85, edge: 0.2, billboard: true, white: 0.1 });
  for (const x of [-4, 0, 4]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lampMat); m.position.set(x, 3.4, hz - 2.8); m.scale.set(1.5, 1.2, 1); m.renderOrder = 6; group.add(m); }

  // 雲の海：台のまわりに、ふくらんだ雲の塊（下の方ほど藤色）
  const clouds: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 70; i++) {
    const a = r() * Math.PI * 2, d = MIROKU_R + 4 + Math.pow(r(), 0.7) * 70, s = 3 + r() * 5 + d * 0.05;
    const c = wobble(new THREE.IcosahedronGeometry(s, 3), s * 0.16, 0.5); c.scale(1.6, 0.5, 1.3);
    const y = -3.2 - r() * 2.5 + (d > 50 ? (d - 50) * 0.1 : 0);
    c.translate(Math.cos(a) * d, y, Math.sin(a) * d);
    colorize(c, (_x, yy) => { const k = Math.min(1, Math.max(0, (yy - y + s * 0.3) / (s * 0.8))); return [0.84 + k * 0.13, 0.8 + k * 0.15, 0.88 + k * 0.08, 0]; });
    clouds.push(c.toNonIndexed());
  }
  { const g = mergeGeometries(clouds, false)!; g.computeVertexNormals(); group.add(new THREE.Mesh(g, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.4, bands: [0.5, 0.82], dens: [1.15, 0.92, 0.6], mottle: 0.6, grain: 0.15, dry: 0.1, line: 0.15, rim: 0.6, aerial: 0.6 }))); }

  // 遠くの宮殿群：兜率天は七宝の宮殿が幾重にも連なる天。雲の上に、淡い藤色の楼閣のかげを遠近に置く（色は空気に溶かし、主役の宮殿より目立たせない）
  { const rr = rng(606), far: THREE.BufferGeometry[] = [];
    const roofG = (rad: number, h: number, y: number, x0: number, z0: number, c: number) => { const roof = new THREE.ConeGeometry(rad, h, 4, 2).rotateY(Math.PI / 4); const p = roof.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z) / rad; p.setY(i, p.getY(i) + Math.pow(d, 3) * h * 0.45); p.setX(i, x * 1.3); p.setZ(i, z * 0.85); }
      roof.translate(x0, y, z0); colorize(roof, () => [c * 0.62, c * 0.58, c * 0.72, 0]); far.push(roof.toNonIndexed()); };
    const spots: [number, number][] = [[-0.62, 70], [-0.35, 98], [0.42, 88], [0.7, 64], [-0.9, 110], [1.0, 104], [0.12, 125]];
    for (const [ang, d] of spots) { const a = -Math.PI / 2 + ang + (rr() - 0.5) * 0.08, x0 = Math.cos(a) * d, z0 = Math.sin(a) * d + hz * 0.3, sc = 0.55 + rr() * 0.35, y0 = -4.5 + (d > 50 ? (d - 50) * 0.1 : 0), c = 1 + (d - 60) / 140;
      const base = new THREE.BoxGeometry(12 * sc, 1.2 * sc, 7 * sc); base.translate(x0, y0 + 0.6 * sc, z0); colorize(base, () => [0.86 * c, 0.82 * c, 0.86 * c, 0]); far.push(base.toNonIndexed());
      const body = new THREE.BoxGeometry(9 * sc, 4.6 * sc, 5 * sc); body.translate(x0, y0 + 3.5 * sc, z0); colorize(body, () => [0.72 * c, 0.42 * c, 0.42 * c, 0]); far.push(body.toNonIndexed());
      const tiers = 2 + Math.floor(rr() * 3);   // 重なる屋根（二〜四重）
      for (let t = 0; t < tiers; t++) { const k = 1 - t * 0.22; roofG(9 * sc * k, 2.2 * sc * k, y0 + (6.6 + t * 2.6) * sc, x0, z0, c); if (t < tiers - 1) { const b2 = new THREE.BoxGeometry(6 * sc * k, 2.4 * sc, 4 * sc * k); b2.translate(x0, y0 + (7.8 + t * 2.6) * sc, z0); colorize(b2, () => [0.74 * c, 0.46 * c, 0.46 * c, 0]); far.push(b2.toNonIndexed()); } }
      const sp = new THREE.CylinderGeometry(0.1 * sc, 0.25 * sc, 2.4 * sc, 6); sp.translate(x0, y0 + (6.6 + (tiers - 1) * 2.6 + 1.6) * sc, z0);
      // 裾を雲に沈める（宙に浮いた台の底を見せない）
      for (let n = 0; n < 3; n++) { const s0 = (5 + rr() * 3) * sc, cl = wobble(new THREE.IcosahedronGeometry(s0, 2), s0 * 0.15, 0.6); cl.scale(1.7, 0.45, 1.1); cl.translate(x0 + (n - 1) * 6 * sc, y0 + 0.6 * sc, z0 + 3 * sc); colorize(cl, (_x, yy) => { const k = Math.min(1, Math.max(0, (yy - y0) / (s0 * 0.5))); return [0.86 + k * 0.11, 0.82 + k * 0.13, 0.88 + k * 0.08, 0]; }); far.push(cl.toNonIndexed()); } colorize(sp, () => [0.9, 0.78, 0.5, 0]); far.push(sp.toNonIndexed()); }
    const g = mergeGeometries(far, false)!; g.computeVertexNormals();
    group.add(new THREE.Mesh(g, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.6, flat: 0.6, bands: [0.45, 0.78], dens: [1.2, 1.0, 0.7], mottle: 0.6, grain: 0.2, dry: 0.2, line: 0.35, aerial: 0.75 }))); }

  // 夕日：宮殿の右後ろ、雲の上に沈みかける大きなにじみ
  const sun = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blotMaterial({ color: 0xf8dca0, opacity: 0.9, soft: 0.45, edge: 0.3, billboard: true, white: 0.6 }));
  sun.position.set(34, 9, hz - 50); sun.scale.setScalar(7); sun.renderOrder = 1; group.add(sun);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blotMaterial({ color: 0xf2c6a0, opacity: 0.4, soft: 0.9, edge: 0.1, billboard: true, white: 0.5 }));
  halo.position.copy(sun.position); halo.scale.setScalar(22); halo.renderOrder = 0; group.add(halo);

  // 天の花（散華）：ゆっくり舞い落ちる淡い金と桃色の花びら。心が静まるほど、ゆっくりに
  const petalMat = blotMaterial({ color: 0xf0d0b8, opacity: 0.85, soft: 0.5, edge: 0.4, billboard: true, white: 0.2 });
  const NP = 40, pet = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), petalMat, NP), ps = new Float32Array(NP * 4), pp: number[] = [];
  for (let i = 0; i < NP; i++) { pp.push((r() - 0.5) * 30, r() * 12, (r() - 0.5) * 30, r() * 6.28); ps.set([r(), r(), r(), 0.3], i * 4); }
  pet.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(ps, 4)); pet.frustumCulled = false; pet.renderOrder = 9; group.add(pet);
  // 雲の流れ（台の縁をかすめる薄い霞）
  const mistMat = blotMaterial({ color: 0xf6ece4, opacity: 0.5, soft: 0.9, edge: 0.05, billboard: true, drift: 1, white: 0.6 });
  const NM = 20, mist = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mistMat, NM), msd = new Float32Array(NM * 4), mp: number[] = [];
  for (let i = 0; i < NM; i++) { const a = r() * 6.28, d = MIROKU_R + 3 + r() * 20; mp.push(Math.cos(a) * d, -0.8 + r() * 1.5, Math.sin(a) * d, 5 + r() * 6); msd.set([r(), r(), r(), 0.3], i * 4); }
  mist.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(msd, 4)); mist.frustumCulled = false; mist.renderOrder = 7; group.add(mist);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), tr = new THREE.Vector3();
  let slow = 1, fall = 0;
  return {
    group, home: new THREE.Vector3(0, 0, -6),
    calm(k) { slow = 1 - 0.7 * Math.max(0, Math.min(1, k)); },
    update(dt, t) {
      fall += dt * slow;
      for (let i = 0; i < NP; i++) {
        const o = i * 4, y = ((pp[o + 1] - fall * 0.6) % 12 + 12) % 12, s = 0.07;
        pet.setMatrixAt(i, m4.compose(tr.set(pp[o] + Math.sin(fall * 0.5 + pp[o + 3]) * 1.2, y, pp[o + 2] + Math.cos(fall * 0.4 + i) * 1.2), q, sc.set(s, s * 0.7, 1)));
      }
      pet.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < NM; i++) { const o = i * 4, s = mp[o + 3]; mist.setMatrixAt(i, m4.compose(tr.set(mp[o] + Math.sin(t * 0.08 + i) * 2, mp[o + 1], mp[o + 2]), q, sc.set(s, s * 0.3, 1))); }
      mist.instanceMatrix.needsUpdate = true;
    },
  };
}
