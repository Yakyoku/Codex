// 第三章の舞台：深い谷の奥、滝の岩屋。夕暮れから夜へ。岩の藍墨と水の白、差し色は火焔の朱と金。
import * as THREE from 'three';
import { G, wcMaterial, makeSky, blotMaterial } from '../engine/watercolor';
import { rng, vnoise, wobble, colorize } from './prologue';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const FUDO_PALETTE = { name: '岩の藍墨と水の白', colors: ['#f4efe4', '#dfe4e6', '#8c97a8', '#4a5269', '#2c3046', '#c8452e', '#e0b25a'], names: ['紙の白', '滝の白', '濡れた岩', '谷の藍', '夜の墨（締め色）', '火焔の朱（差し色）', '灯の金'] };
export const FUDO_R = 14;                   // 闘いの場（滝壺の手前の岩棚）の半径
const fbm = (x: number, z: number) => vnoise(x, z) * 0.55 + vnoise(x * 2.1 + 5, z * 2.1) * 0.3 + vnoise(x * 4.3, z * 4.3 + 9) * 0.15;
/** 岩棚はほぼ平ら。奥（-z）は滝壺へ下がり、まわりは岩壁へ上がる */
export function fudoGroundY(x: number, z: number): number {
  const r = Math.hypot(x, z * 0.9);
  let y = (fbm(x * 0.15, z * 0.15) - 0.5) * 0.3;
  if (r > FUDO_R) y += (r - FUDO_R) * 0.9 * (0.6 + fbm(x * 0.05, z * 0.05));
  return y;
}

export interface FudoScene { group: THREE.Group; update(dt: number, t: number): void; deityHome: THREE.Vector3; flame(k: number): void }

export async function buildFudo(): Promise<FudoScene> {
  const group = new THREE.Group(), r = rng(303);
  // 谷の夕暮れ：西の低い光、冷たい藍の影
  G.uLightDir.value.set(-0.6, 0.45, 0.65).normalize();
  G.uShadowTint.value.setRGB(0.5, 0.56, 0.8);
  G.uWarm.value.setRGB(1.0, 0.92, 0.82);
  G.uAerial.value.setRGB(0.78, 0.82, 0.88);
  G.uAerialK.value = 0.016;
  group.add(makeSky({ top: 0x4f5878, mid: 0xb8b4c0, low: 0xeed2b2, cloud: 0xd8cfd6, cloudAmt: 0.3, sun: 0xffe2b8, sunDir: new THREE.Vector3(-0.7, 0.08, 0.7) }));

  // 岩棚と谷底
  const gg = new THREE.PlaneGeometry(160, 160, 120, 120).rotateX(-Math.PI / 2);
  { const p = gg.getAttribute('position') as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) p.setY(i, fudoGroundY(p.getX(i), p.getZ(i))); gg.computeVertexNormals(); }
  colorize(gg, (x, y, z) => { const n = fbm(x * 0.1, z * 0.1), wet = Math.max(0, 1 - Math.hypot(x, z + 13) / 9); const v = 0.6 + n * 0.1 - wet * 0.12 - Math.min(0.2, y * 0.02);
    return [v * 0.95, v * 0.98, v * 1.04, 0]; });
  group.add(new THREE.Mesh(gg, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.55, bands: [0.42, 0.76], dens: [1.5, 1.0, 0.6], mottle: 1.2, grain: 0.7, dry: 0.5, line: 0.4, rim: 0.3 })));

  // 岩壁：谷を馬蹄形に囲む高い崖（奥が滝の落ち口）
  const rock: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) {
    const a = -Math.PI / 2 + (i / 25 - 0.5) * Math.PI * 1.15;      // 奥（-z）を中心に左右へ
    if (Math.abs(a + Math.PI / 2) < 0.12) continue;                // 滝の落ち口は開ける
    const rad = FUDO_R + 10 + r() * 5, h = 18 + r() * 14 + (Math.abs(a + Math.PI / 2) < 0.6 ? 10 : 0), w = 5 + r() * 3;
    const g = new THREE.CylinderGeometry(w * 0.55, w, h, 12, 14);
    wobble(g, 1.6, 0.32);
    // 岩の層（棚）：高さごとに少しずつ張り出しを変え、輪郭に段をつける
    { const P = g.attributes.position as THREE.BufferAttribute, ph = r() * 6;
      for (let k = 0; k < P.count; k++) { const y = P.getY(k) + h / 2, step = Math.floor(y / 2.8); const kx = 1 + 0.07 * Math.sin(step * 2.3 + ph) - (y % 2.8 < 0.35 ? 0.05 : 0); P.setX(k, P.getX(k) * kx); P.setZ(k, P.getZ(k) * kx); } }
    g.translate(Math.cos(a) * rad, h / 2 - 1, Math.sin(a) * rad);
    // 墨の濃淡：根もとは濡れて濃く、上へ淡く。層の上面にはうっすら苔の緑
    colorize(g, (_x, y) => { const v = 0.36 + Math.min(0.2, Math.max(0, y) * 0.007), band = (Math.floor((y + 1) / 2.8) % 2) * 0.035, moss = ((y + 1) % 2.8) > 2.35 ? 0.06 : 0;
      return [(v + band) * 0.9, (v + band) * 0.95 + moss, (v + band) * 1.08, 0]; });
    rock.push(g.toNonIndexed());
  }
  const rockG = mergeGeometries(rock, false)!; rockG.computeVertexNormals();
  group.add(new THREE.Mesh(rockG, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.3, bands: [0.4, 0.72], dens: [1.6, 1.05, 0.55], mottle: 1.1, grain: 0.25, dry: 0.3, rim: 0.5, line: 0.8, aerial: 0.6 })));
  // 岩棚の縁の大岩（いくつか）
  const boulders: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 9; i++) { const a = r() * Math.PI * 2, rad = FUDO_R - 0.5 + r() * 2; if (Math.sin(a) < -0.6) continue; const s = 0.8 + r() * 1.6; const b = wobble(new THREE.IcosahedronGeometry(s, 2), s * 0.25, 0.8); b.scale(1.3, 0.8, 1.1); b.translate(Math.cos(a) * rad, s * 0.3, Math.sin(a) * rad); colorize(b, () => [0.55, 0.57, 0.63, 0]); boulders.push(b.toNonIndexed()); }
  const bg = mergeGeometries(boulders, false)!; bg.computeVertexNormals();
  group.add(new THREE.Mesh(bg, wcMaterial({ vertexColors: true, worldAnchor: true, noiseScale: 0.9, bands: [0.42, 0.74], dens: [1.6, 1.05, 0.5], mottle: 1.0, grain: 0.7, dry: 0.5, rim: 0.6, line: 1.0 })));

  // 滝：岩壁の落ち口から、白い流れの帯（重ねた染みを流す）
  const fallZ = -(FUDO_R + 10), fallTop = 34;
  const fallMat = blotMaterial({ color: 0xf4f5f2, opacity: 1.0, soft: 0.7, edge: 0.1, streak: 0, white: 0.85 });
  const NF = 140, fall = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), fallMat, NF), fs = new Float32Array(NF * 4), fp: number[] = [];
  for (let i = 0; i < NF; i++) { fp.push((r() - 0.5) * 6, r(), 0.5 + r() * 0.8); fs.set([r(), r(), r(), 0.3 + r() * 0.25], i * 4); }
  fall.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(fs, 4)); fall.frustumCulled = false; fall.renderOrder = 6; group.add(fall);
  // 滝の奥の暗い岩肌（流れが白く浮くように）
  const back = new THREE.PlaneGeometry(10, fallTop + 4); back.translate(0, fallTop / 2 - 2, fallZ - 0.8);
  group.add(new THREE.Mesh(back, wcMaterial({ tint: 0x2e3348, worldAnchor: true, flat: 0.6, noiseScale: 0.5, dens: [1.6, 1.1, 0.8], mottle: 1.1, grain: 0.5, dry: 0.4, line: 0.3 })));
  // 滝壺：濃い藍の水面と、湧き上がるしぶき
  const pool = new THREE.CircleGeometry(8, 48).rotateX(-Math.PI / 2); pool.scale(1.3, 1, 0.8); pool.translate(0, -0.25, fallZ + 3);
  group.add(new THREE.Mesh(pool, wcMaterial({ tint: 0x3e4a66, worldAnchor: true, flat: 0.7, noiseScale: 0.8, dens: [1.4, 1.0, 0.7], mottle: 1.2, grain: 0.3, dry: 0.2, line: 0.2, rim: 0 })));
  const mistMat = blotMaterial({ color: 0xf4f2ec, opacity: 0.6, soft: 0.85, edge: 0.05, billboard: true, drift: 1, white: 0.7 });
  const NM = 24, mist = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mistMat, NM), msd = new Float32Array(NM * 4), mp: number[] = [];
  for (let i = 0; i < NM; i++) { mp.push((r() - 0.5) * 14, r() * 5, fallZ + 2 + r() * 5, 3 + r() * 5, r() * 6.28); msd.set([r(), r(), r(), 0.3 + r() * 0.2], i * 4); }
  mist.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(msd, 4)); mist.frustumCulled = false; mist.renderOrder = 7; group.add(mist);

  // 岩屋：滝の左の岩壁に穿たれた浅い洞と、注連縄（しめなわ）
  const caveX = -8, caveZ = -FUDO_R - 6;
  const cave = new THREE.SphereGeometry(4.2, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2); cave.scale(1.1, 1.2, 0.7); cave.translate(caveX, 0, caveZ - 2.6);
  group.add(new THREE.Mesh(cave, wcMaterial({ tint: 0x262a3c, worldAnchor: true, noiseScale: 0.7, dens: [1.6, 1.1, 0.8], mottle: 1.1, grain: 0.6, dry: 0.5, line: 0.6, side: THREE.BackSide })));
  const rope = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(caveX - 4.2, 4.6, caveZ - 0.8), new THREE.Vector3(caveX, 3.7, caveZ - 0.3), new THREE.Vector3(caveX + 4.2, 4.6, caveZ - 0.8)]), 24, 0.12, 8);
  group.add(new THREE.Mesh(rope, wcMaterial({ tint: 0xd9c49a, noiseScale: 2, dens: [1.4, 1.0, 0.5], mottle: 0.6, grain: 0.5, dry: 0.3, line: 0.6, rim: 0.4 })));
  for (let k = 0; k < 4; k++) { const sh = new THREE.PlaneGeometry(0.28, 0.9); sh.translate(caveX - 2.4 + k * 1.6, 3.4 - Math.abs(k - 1.5) * 0.1, caveZ - 0.35); group.add(new THREE.Mesh(sh, wcMaterial({ tint: 0xf4efe4, flat: 0.8, dens: [1.0, 0.9, 0.7], side: THREE.DoubleSide, line: 0.6 }))); }

  // 火焔の気配：不動明王の背で燃え上がる朱の染み（強さは章から flame(k) で）
  const fireMat = blotMaterial({ color: 0xd2552e, opacity: 0, soft: 0.85, edge: 0.4, billboard: true, white: 0.05 });
  const NFi = 18, fire = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), fireMat, NFi), fis = new Float32Array(NFi * 4);
  for (let i = 0; i < NFi; i++) fis.set([r(), r(), r(), 0.35 + r() * 0.3], i * 4);
  fire.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(fis, 4)); fire.frustumCulled = false; fire.renderOrder = 8; group.add(fire);
  let flameK = 0;

  // 夕暮れの谷を舞う飛沫と、遠い灯（金の小さな染み）
  const sprayMat = blotMaterial({ color: 0xe8ecef, opacity: 0.5, soft: 0.8, edge: 0.2, billboard: true });
  const NS = 50, spray = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), sprayMat, NS), ss = new Float32Array(NS * 4), sp: number[] = [];
  for (let i = 0; i < NS; i++) { sp.push((r() - 0.5) * 30, r() * 8, fallZ + 4 + r() * 24, r() * 6.28); ss.set([r(), r(), r(), 0.25], i * 4); }
  spray.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(ss, 4)); spray.frustumCulled = false; spray.renderOrder = 7; group.add(spray);

  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), tr = new THREE.Vector3();
  const home = new THREE.Vector3(0, 0, -6.5);
  return {
    group, deityHome: home,
    flame(k) { flameK = k; },
    update(_dt, t) {
      for (let i = 0; i < NF; i++) { const o = i * 3, y = fallTop - ((fp[o + 1] + t * 0.45 * fp[o + 2]) % 1) * (fallTop + 1); fall.setMatrixAt(i, m4.compose(tr.set(fp[o], y, fallZ - 0.2 + Math.sin(i) * 0.3), q, sc.set(1.3 + (i % 3) * 0.4, 7, 1))); }
      fall.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < NM; i++) { const o = i * 5, s = mp[o + 3] * (1 + Math.sin(t * 0.4 + mp[o + 4]) * 0.15); mist.setMatrixAt(i, m4.compose(tr.set(mp[o] + Math.sin(t * 0.2 + i) * 0.8, mp[o + 1] + Math.sin(t * 0.3 + i) * 0.5, mp[o + 2]), q, sc.set(s, s * 0.6, 1))); }
      mist.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < NS; i++) { const o = i * 4, s = 0.04 + (i % 4) * 0.02; spray.setMatrixAt(i, m4.compose(tr.set(sp[o] + Math.sin(t * 0.3 + sp[o + 3]) * 1.2, sp[o + 1] + Math.sin(t * 0.6 + i) * 0.5, sp[o + 2]), q, sc.set(s, s, 1))); }
      spray.instanceMatrix.needsUpdate = true;
      // 火焔：不動明王の背（home の少し後ろ・上）で、ゆらめきながら立ち上る
      (fireMat.uniforms.uOpacity.value as number) = flameK * 0.85;
      fire.visible = flameK > 0.01;
      if (fire.visible) for (let i = 0; i < NFi; i++) { const a = (i / NFi) * Math.PI * 2, ph = (t * 1.6 + i * 0.37) % 1; const rr = 2.2 + Math.sin(t * 3 + i) * 0.2; fire.setMatrixAt(i, m4.compose(tr.set(home.x + Math.cos(a) * rr * 0.9, 4.4 + Math.sin(a) * rr + ph * 1.2, home.z - 1.2), q, sc.set(1.8 * (1 - ph * 0.6) * (0.6 + flameK * 0.6), 2.6 * (1 - ph * 0.5) * (0.6 + flameK * 0.6), 1))); }
      fire.instanceMatrix.needsUpdate = true;
    },
  };
}
