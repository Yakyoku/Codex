// 第八章の舞台：曼荼羅そのものの宇宙。藍の夜空に浮かぶ円い壇。中央に八枚の蓮弁（中台八葉）、外に五色の輪と四方の門。
// 八枚の花弁には、これまでの師たちの光が眠っている。見事に応えるたびに一枚ずつ灯り、八枚そろうと一つの光になる（一如）。
// 色は藍の夜と金、差し色は五色（青・黄・赤・白・黒）。
import * as THREE from 'three';
import { G, wcMaterial, makeSky, blotMaterial } from '../engine/watercolor';
import { rng, colorize } from './prologue';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const DAINICHI_R = 14;
export function dainichiGroundY(x: number, z: number): number { return Math.hypot(x, z) < DAINICHI_R + 0.6 ? 0 : -0.6; }
/** 八枚の花弁に眠る、これまでの師たち（序章から第七章）の光の色と名 */
export const PETAL_TEACHERS: { name: string; virtue: string; color: number }[] = [
  { name: '金剛力士', virtue: '呼吸', color: 0xd8685a },
  { name: '阿修羅', virtue: '忍辱', color: 0xe08a4a },
  { name: '四天王', virtue: '持戒', color: 0x6a9a6a },
  { name: '不動明王', virtue: '精進', color: 0x4a6aa8 },
  { name: '千手観音', virtue: '布施', color: 0xe6b8c0 },
  { name: '文殊・普賢', virtue: '智慧', color: 0x8ab8d0 },
  { name: '弥勒菩薩', virtue: '禅定', color: 0xb6a0d0 },
  { name: '阿弥陀如来', virtue: '委ねる', color: 0xf0c060 },
];

export interface DainichiScene { group: THREE.Group; update(dt: number, t: number): void; home: THREE.Vector3; glow(k: number): void; light(i: number): THREE.Vector3; lit(): number }

export async function buildDainichi(): Promise<DainichiScene> {
  const group = new THREE.Group(), r = rng(808);
  G.uLightDir.value.set(-0.2, 0.8, 0.5).normalize();
  G.uShadowTint.value.setRGB(0.52, 0.54, 0.74);
  G.uWarm.value.setRGB(1.0, 0.93, 0.8);
  G.uAerial.value.setRGB(0.78, 0.78, 0.9);
  G.uAerialK.value = 0.01;
  group.add(makeSky({ top: 0x3e4478, mid: 0x8e8cb8, low: 0xe8e0d8, cloud: 0xd8d0e6, cloudAmt: 0.18, sun: 0xeee8f2, sunDir: new THREE.Vector3(0, 0.9, -0.4) }));

  // 壇：外から 黒・白・赤・黄・青 の五色の輪、その内に金の地。上面は y=0
  const rings: THREE.BufferGeometry[] = [];
  const FIVE: [number, number, number][] = [[0.36, 0.36, 0.42], [0.95, 0.93, 0.88], [0.86, 0.44, 0.38], [0.92, 0.78, 0.4], [0.36, 0.5, 0.74]];
  FIVE.forEach((c, i) => {
    const r0 = DAINICHI_R - i * 0.7, g = new THREE.CylinderGeometry(r0, r0 + 0.12, 0.5 + i * 0.02, 96); g.translate(0, -0.25 + i * 0.002, 0);
    colorize(g, () => [c[0], c[1], c[2], 0]); rings.push(g.toNonIndexed());
  });
  const core = new THREE.CylinderGeometry(DAINICHI_R - 3.5, DAINICHI_R - 3.5, 0.5, 96); core.translate(0, -0.19, 0);   // 五色の輪より少し高く（上面 y≈0.06）
  colorize(core, (x, _y, z) => { const d = Math.hypot(x, z) / (DAINICHI_R - 3.5); return [0.96 - d * 0.04, 0.9 - d * 0.06, 0.74 - d * 0.04, 0]; });
  rings.push(core.toNonIndexed());
  { const g = mergeGeometries(rings, false)!; g.computeVertexNormals(); group.add(new THREE.Mesh(g, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.7, bands: [0.42, 0.78], dens: [1.3, 0.95, 0.55], mottle: 0.7, grain: 0.4, dry: 0.3, line: 0.6, rim: 0.3 }))); }

  // 四方の門：壇の縁に、低い柱二本と横木（曼荼羅の四門）
  const gates: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI / 2 + Math.PI / 4, cx = Math.cos(a) * (DAINICHI_R - 0.4), cz = Math.sin(a) * (DAINICHI_R - 0.4), tx = -Math.sin(a), tz = Math.cos(a);
    for (const s of [-1, 1]) { const p = new THREE.BoxGeometry(0.35, 3.2, 0.35); p.translate(cx + tx * s * 1.4, 1.6, cz + tz * s * 1.4); gates.push(p.toNonIndexed()); }
    const b = new THREE.BoxGeometry(3.8, 0.28, 0.42); b.rotateY(-a + Math.PI / 2); b.translate(cx, 3.25, cz); gates.push(b.toNonIndexed());
  }
  gates.forEach(g => colorize(g, (_x, y) => y > 3 ? [0.86, 0.44, 0.38, 0] : [0.9, 0.84, 0.72, 0]));
  { const g = mergeGeometries(gates, false)!; g.computeVertexNormals(); group.add(new THREE.Mesh(g, wcMaterial({ vertexColors: true, noiseScale: 1.2, bands: [0.42, 0.76], dens: [1.4, 1.0, 0.5], mottle: 0.6, grain: 0.4, dry: 0.3, line: 0.9, rim: 0.4 }))); }

  // 中台八葉：中央の八枚の蓮弁。平たく伏せた花弁で、灯るとその師の色に染まる
  const petals: THREE.Mesh[] = [], petalMats: THREE.ShaderMaterial[] = [];
  for (let i = 0; i < 8; i++) {
    const a = -Math.PI / 2 + (i / 8) * Math.PI * 2;
    const g = new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.5); g.scale(1.25, 0.14, 2.6); g.rotateY(-a + Math.PI / 2); g.translate(Math.cos(a) * 4.6, 0.07, Math.sin(a) * 4.6);
    const m = wcMaterial({ tint: 0xefe6d6, noiseScale: 1.4, bands: [0.42, 0.76], dens: [1.3, 0.95, 0.5], mottle: 0.5, grain: 0.3, dry: 0.2, line: 0.7, rim: 0.5 });
    const p = new THREE.Mesh(g, m); group.add(p); petals.push(p); petalMats.push(m as THREE.ShaderMaterial);
  }
  // 花弁の先に眠る師の光（灯るまで小さく淡い）
  const lights = PETAL_TEACHERS.map((t, i) => {
    const a = -Math.PI / 2 + (i / 8) * Math.PI * 2, mat = blotMaterial({ color: t.color, opacity: 0.25, soft: 0.6, edge: 0.3, billboard: true, white: 0.3 });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat); m.position.set(Math.cos(a) * 7.4, 0.35, Math.sin(a) * 7.4); m.scale.setScalar(0.35); m.renderOrder = 8; group.add(m);
    return { m, mat, on: 0, at: 0 };
  });

  // 遠くの星と、ゆっくり回る外の輪（金剛界の円を思わせる、宙に浮く大きな輪）
  const orbitMat = wcMaterial({ tint: 0xe0c070, noiseScale: 3, dens: [1.4, 1.0, 0.4], mottle: 0.4, grain: 0.3, dry: 0.2, rim: 0.8, emph: 1, side: THREE.DoubleSide });
  const orbits = new THREE.Group();
  for (let k = 0; k < 3; k++) { const o = new THREE.Mesh(new THREE.TorusGeometry(40 + k * 14, 0.25, 6, 160), orbitMat); o.rotation.x = Math.PI / 2 + 0.12 * (k - 1); o.position.y = -6 - k * 3; orbits.add(o); }
  group.add(orbits);
  // 曼荼羅の諸尊：壇を遠巻きに、蓮台に坐す小さな仏のかげが二重の輪に並ぶ（光背は淡い金）。
  // 「出会った師たちは、みな、この光の一つの顔」――無数の顔が一つの曼荼羅をつくる。空気に溶かし、中央の師より目立たせない
  const hosts = new THREE.Group();
  { const rh = rng(888), parts: THREE.BufferGeometry[] = [];
    const BODY: [number, number, number][] = [[0.5, 0.56, 0.76], [0.7, 0.62, 0.72], [0.86, 0.76, 0.56]];   // 明王の藍・菩薩の淡紅・如来の金
    const ring = (n: number, d: number, y: number, s0: number, c: number) => {
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + (rh() - 0.5) * 0.02, x0 = Math.cos(a) * d, z0 = Math.sin(a) * d, sc = s0 * (0.9 + rh() * 0.2), face = Math.PI / 2 - a;  // 中心を向く
        const kind = i % 4 === 0 ? 2 : i % 4 === 2 ? 0 : 1;   // 0 明王・1 菩薩・2 如来（曼荼羅の三つの部をゆるく混ぜる）
        const ph = rh() * 6.283;
        const add = (g: THREE.BufferGeometry, col: [number, number, number], glow = 0) => { g.rotateY(face); g.translate(x0, y, z0); colorize(g, () => [col[0] * c, col[1] * c, col[2] * c, 0]); const ng = g.index ? g.toNonIndexed() : g, n = ng.getAttribute('position').count, B = new Float32Array(n * 4); for (let v = 0; v < n; v++) B.set([ph + glow * 50, y, sc, a + Math.PI], v * 4); ng.setAttribute('aBreath', new THREE.BufferAttribute(B, 4)); parts.push(ng); };   // 像ごとに息の位相を変える
        const lotus = new THREE.CylinderGeometry(1.4 * sc, 0.6 * sc, 0.5 * sc, 10); lotus.translate(0, 0.45 * sc, 0); add(lotus, [0.92, 0.78, 0.8]);
        const legs = new THREE.SphereGeometry(1.25 * sc, 10, 6); legs.scale(1, 0.38, 0.75); legs.translate(0, 1.05 * sc, 0); add(legs, [0.58, 0.56, 0.72]);
        const body = new THREE.CylinderGeometry(0.36 * sc, 0.7 * sc, 2.0 * sc, 8); body.translate(0, 2.05 * sc, 0); add(body, BODY[kind]);
        const head = new THREE.SphereGeometry(0.42 * sc, 8, 6); head.translate(0, 3.35 * sc, 0); add(head, BODY[kind]);
        if (kind === 1) { const cr = new THREE.CylinderGeometry(0.34 * sc, 0.46 * sc, 0.4 * sc, 8); cr.translate(0, 3.8 * sc, 0); add(cr, [0.94, 0.82, 0.52]); }   // 菩薩は宝冠
        if (kind === 2) { const us = new THREE.SphereGeometry(0.22 * sc, 6, 5); us.translate(0, 3.85 * sc, 0); add(us, BODY[kind]); }   // 如来は肉髻
        const halo = new THREE.CircleGeometry(1.15 * sc, 18); if (kind === 0) { const hp = halo.getAttribute('position') as THREE.BufferAttribute; for (let v = 0; v < hp.count; v++) { const y = hp.getY(v); if (y > 0) hp.setXY(v, hp.getX(v) * (1 - 0.35 * y / (1.15 * sc)), y * 1.35); } }   // 明王は火焔の尖った光背
        halo.translate(0, 3.0 * sc, -0.35 * sc); add(halo, [0.93, 0.86, 0.7], 1); } };
    ring(24, 60, -2.5, 1.4, 1.12); ring(36, 80, 2.5, 1.6, 1.18);
    const g = mergeGeometries(parts, false)!; g.computeVertexNormals();
    const hm = wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.9, flat: 0.6, bands: [0.45, 0.78], dens: [1.2, 1.0, 0.7], mottle: 0.5, grain: 0.2, dry: 0.2, line: 0.2, rim: 0.5, aerial: 0.8, side: THREE.DoubleSide }); hm.defines = { ...(hm.defines ?? {}), USE_BREATH: '' }; hosts.add(new THREE.Mesh(g, hm)); }
  group.add(hosts);
  const starMat = blotMaterial({ color: 0xfbf0d0, opacity: 0.85, soft: 0.5, edge: 0.3, billboard: true, white: 0.5 });
  const NS = 60, stars = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), starMat, NS), ss = new Float32Array(NS * 4), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), tr = new THREE.Vector3();
  for (let i = 0; i < NS; i++) {
    const a = r() * Math.PI * 2, e = 0.15 + r() * 0.9, d = 70 + r() * 30, s = 0.25 + r() * 0.5;
    stars.setMatrixAt(i, m4.compose(tr.set(Math.cos(a) * Math.cos(e) * d, Math.sin(e) * d * 0.7 + 4, Math.sin(a) * Math.cos(e) * d), q, sc.set(s, s, 1)));
    ss.set([r(), r(), r(), 0.3], i * 4);
  }
  stars.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(ss, 4)); stars.frustumCulled = false; stars.renderOrder = 1; group.add(stars);

  // 中央の光（八枚そろうほど大きく）
  const coreMat = blotMaterial({ color: 0xfbe6a8, opacity: 0.5, soft: 0.8, edge: 0.2, billboard: true, white: 0.5 });
  const coreGlow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), coreMat); coreGlow.position.set(0, 10, -4); coreGlow.renderOrder = 7; group.add(coreGlow);

  let gl = 0.3, nLit = 0;
  const tint = new THREE.Color();
  return {
    group, home: new THREE.Vector3(0, 0, -1),
    glow(k) { gl = Math.max(0, Math.min(1, k)); },
    lit: () => nLit,
    light(i) {
      const L = lights[i % 8];
      if (!L.on) { L.on = 1; L.at = 0; nLit++; tint.setHex(PETAL_TEACHERS[i % 8].color).lerp(new THREE.Color(0xffffff), 0.35); (petalMats[i % 8].uniforms.uTint?.value as THREE.Color | undefined)?.copy(tint); }
      return L.m.position;
    },
    update(dt, t) {
      orbits.rotation.y = t * 0.02; hosts.rotation.y = -t * 0.006;
      for (let i = 0; i < 8; i++) {
        const L = lights[i]; L.at += dt;
        const pulse = L.on ? 1 + Math.sin(t * 2 + i) * 0.08 + Math.max(0, 1 - L.at) * 1.5 : 0.35 + Math.sin(t * 1.3 + i) * 0.05;
        L.m.scale.setScalar(L.on ? 0.6 * pulse : pulse);
        (L.mat.uniforms.uOpacity as THREE.IUniform<number>).value = L.on ? 0.85 : 0.22;
        L.m.position.y = 0.35 + (L.on ? Math.sin(t * 1.1 + i) * 0.08 : 0);
      }
      const k = nLit / 8;
      coreGlow.scale.setScalar(2.4 + k * 5 + Math.sin(t * 1.4) * 0.2 + gl * 0.6);
      (coreMat.uniforms.uOpacity as THREE.IUniform<number>).value = 0.25 + k * 0.45;
    },
  };
}
