// ステージ2 の細菌 2 つ：ニトロソスピラ（ばね形の小さな細胞の集まり。動かない）と、ストレプトマイセス（粒の表面をはう、枝分かれした糸の網と胞子の数珠）。
// 形は Docs/REFERENCE/species/nitrosospira.md・streptomyces.md の「モデルの推奨値」（△ は仮の値）。1 単位 = 10 µm。
// どちらも無色・半透明（色素はつけない。仕様書）。形はここで式から作る（Blender は使わない）。
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { World } from '../game/world';
import { clearMat } from './dwellers';

export interface Microbes2 { group: THREE.Group; counts: { nitrosospira: number; streptomyces: number; spores: number }; spots(): number[][]; /** スキャン表示の濃さ（0〜1）。胞子の数珠のまわりに、土の匂い（ゲオスミン）の粒を出す */ update(dt: number, scan: number): void; readonly smell: number }

/** ばね形の細胞：帯を外径 0.8µm で固く巻いた、長さ約 2µm の細胞。
 *  2026-12-05：前は 5 回巻き（約 1.5µm）で、紹介カード（約 2µm）より短かった。資料では巻いた全体の長さ 1.5〜2.5µm（N. briensis）、町田の株の写真で巻きが 6〜8 本 */
function springGeo() {
  // 2026-12-08：図鑑と同じ形にそろえる。固く巻いたらせんの細胞は、写真では「しわのある、少し曲がった短い棒」に見えるので、太い棒をゆるく曲げ、表面にしわをつける（長さ 約 2µm、太さ 約 0.8µm）
  const len = 0.19, R = 0.04, turns = 1.5, pts: THREE.Vector3[] = [];
  for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * turns * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * R * 0.22 + R * 0.45 * Math.sin(t * Math.PI), Math.sin(a) * R * 0.22, t * len - len / 2)); }
  const curve = new THREE.CatmullRomCurve3(pts), SEG = 48, RAD = 14, geo = new THREE.TubeGeometry(curve, SEG, R, RAD, false);
  const pa = geo.attributes.position as THREE.BufferAttribute, na = geo.attributes.normal as THREE.BufferAttribute, P = new THREE.Vector3(), n = new THREE.Vector3(), L = curve.getLength();
  for (let i = 0; i <= SEG; i++) { const u = i / SEG; curve.getPointAt(u, P); const e = Math.min(1, (Math.min(u, 1 - u) * L) / R), prof = Math.sqrt(Math.max(0, 1 - (1 - e) * (1 - e)));
    for (let j = 0; j <= RAD; j++) { const k = i * (RAD + 1) + j; n.fromBufferAttribute(na, k); const ang = (j / RAD) * Math.PI * 2, w = R * (0.045 * Math.sin(u * 60 + ang * 3) + 0.03 * Math.sin(u * 110 - ang * 5 + 1.3));
      pa.setXYZ(k, P.x + n.x * (R + w) * prof, P.y + n.y * (R + w) * prof, P.z + n.z * (R + w) * prof); } }
  geo.computeVertexNormals();
  return geo;
}

export function buildMicrobes2(world: World, opts: { colonies: number; nets: number }): Microbes2 {
  const group = new THREE.Group(); group.name = 'microbes2';
  let seed = 31; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const near = world.colliders.filter((c) => c.r > 2.5 && world.distToPath(new THREE.Vector3(c.x, c.y, c.z)) < 16);
  // 当たり判定の球は、見た目の粒の 9 割の大きさ（world.ts）。粒の見た目の表面（形のゆがみ ±12% の上側）に置く
  const SURF = 1.08 / 0.9;
  const onSurface = (c: { x: number; y: number; z: number; r: number }, n: THREE.Vector3, lift: number) => new THREE.Vector3(c.x, c.y, c.z).addScaledVector(n, c.r * SURF + lift);
  const spots: number[][] = [];
  // ---- ニトロソスピラ：10〜30 個がぎっしり寄り集まったかたまり（さしわたし 3〜5µm）を、粒の表面に置く ----
  const spring = springGeo();
  const cells: THREE.Matrix4[] = []; const films: THREE.Matrix4[] = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(1, 1, 1);
  for (let k = 0; k < opts.colonies && near.length; k++) {
    const c = near[Math.floor(rnd() * near.length)];
    const n = new THREE.Vector3(rnd() - 0.5, rnd() * 0.8 + 0.2, rnd() - 0.5).normalize();
    const center = onSurface(c, n, 0.12); spots.push([...center.toArray(), ...n.toArray()]);
    const count = 10 + Math.floor(rnd() * 21), rad = 0.17 + rnd() * 0.08;
    // 写真（町田の株の走査型、シベリアの集まりの薄切り）では、細胞は重ならずに横に並んでくっつく。粒の表面に寝かせ、向きをだいたいそろえて、外径 0.8µm より近づけずに詰める（入らなければ数を減らす）
    const t1 = new THREE.Vector3(1, 0, 0).cross(n); if (t1.lengthSq() < 0.01) t1.set(0, 0, 1).cross(n); t1.normalize(); const t2 = n.clone().cross(t1);
    // 細胞を詰める試行は、何回くり返すかで乱数の使う数が変わる。あとの放線菌の配置までずれないよう、集まりごとの別の乱数を使う（2026-12-05）
    let cs = 1000 + k * 7919; const crnd = () => ((cs = (cs * 16807) % 2147483647) / 2147483647);
    const base = rnd() * Math.PI, placed: THREE.Vector3[] = [], Z = new THREE.Vector3(0, 0, 1);
    for (let tries = 0; placed.length < count && tries < count * 80; tries++) {
      const a = crnd() * Math.PI * 2, r = rad * Math.sqrt(crnd()), layer = placed.length > count * 0.6 ? 1 : 0;
      const p = t1.clone().multiplyScalar(Math.cos(a) * r).addScaledVector(t2, Math.sin(a) * r).addScaledVector(n, layer * 0.075 - 0.05);
      // 細胞は長さ約 2µm・外径 0.8µm。向きをだいたいそろえて並べるので、長さの向きと横の向きで別々に、重ならないかを調べる
      const ax = t1.clone().multiplyScalar(Math.cos(base)).addScaledVector(t2, Math.sin(base));
      if (placed.some((o) => { const d = p.clone().sub(o), al = Math.abs(d.dot(ax)), pe = d.addScaledVector(ax, -d.dot(ax)).length(); return al < 0.19 && pe < 0.082; })) continue;
      placed.push(p);
      const ang = base + (crnd() - 0.5) * 0.9, dir = t1.clone().multiplyScalar(Math.cos(ang)).addScaledVector(t2, Math.sin(ang)).addScaledVector(n, (crnd() - 0.5) * 0.35).normalize();
      q.setFromUnitVectors(Z, dir); e.set(0, 0, crnd() * 6.28); q.multiply(new THREE.Quaternion().setFromEuler(e));
      cells.push(m4.compose(center.clone().add(p), q, sc).clone());
    }
    // 集まりを包む薄い膜（粘り気のある物質。不透明度 10%）
    q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    films.push(m4.compose(center, q, new THREE.Vector3(rad * 1.35, rad * 0.9, rad * 1.35)).clone());
  }
  // 2026-12-07：ほかの生き物と同じ灰白色で見分けにくかったので、図鑑と同じ水色にする
  const nMat = clearMat([0.66, 0.80, 0.88], 0.45, 0.85, { wideRim: true });
  const nMesh = new THREE.InstancedMesh(spring, nMat, Math.max(1, cells.length)); cells.forEach((m, i) => nMesh.setMatrixAt(i, m)); nMesh.count = cells.length; nMesh.name = 'nitrosospira_cells'; nMesh.renderOrder = 7; nMesh.frustumCulled = false;
  const fMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 10), clearMat([0.8, 0.8, 0.78], 0.06, 0.18), Math.max(1, films.length)); films.forEach((m, i) => fMesh.setMatrixAt(i, m)); fMesh.count = films.length; fMesh.renderOrder = 8; fMesh.frustumCulled = false;
  group.add(nMesh, fMesh);
  // ---- ストレプトマイセス：1 個の胞子から放射状にのびる、枝分かれした糸（太さ 0.7µm）。粒の表面に沿ってはう ----
  const hyphae: THREE.BufferGeometry[] = []; const spores: THREE.Matrix4[] = []; let nets = 0;
  const HR = 0.035;
  for (let k = 0; k < opts.nets && near.length; k++) {
    const c = near.filter((g) => g.r > 4)[Math.floor(rnd() * near.filter((g) => g.r > 4).length)] ?? near[0];
    const C = new THREE.Vector3(c.x, c.y, c.z);
    const n0 = new THREE.Vector3(rnd() - 0.5, rnd() * 0.6 + 0.4, rnd() - 0.5).normalize(); nets++;
    spots.push([...onSurface(c, n0, 0.05).toArray(), ...n0.toArray()]);
    const proj = (p: THREE.Vector3) => p.sub(C).normalize().multiplyScalar(c.r * SURF + HR * 1.2).add(C);
    // 枝：[出発点, 向き, 残りの長さ, 深さ]。枝の間隔は平均 1 単位（10µm △）、角度 60〜90 度
    const stack: [THREE.Vector3, THREE.Vector3, number, number][] = [];
    const t0 = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(n0).normalize();
    for (let a = 0; a < 5; a++) stack.push([proj(onSurface(c, n0, 0)), t0.clone().applyAxisAngle(n0, (a / 5) * Math.PI * 2 + rnd() * 0.5), 3 + rnd() * 3, 0]);
    let segs = 0;
    while (stack.length && segs < 90) {
      const [start, dir, len, depth] = stack.pop()!; segs++;
      const pts = [start.clone()]; const p = start.clone(); const d = dir.clone();
      const steps = Math.max(2, Math.round(len / 0.25));
      // 向きを毎回ばらばらに振るとぎざぎざになる。曲がり具合を少しずつ変えて、本物の糸のようなゆるい弧にする
      let bend = (rnd() - 0.5) * 0.08;
      for (let s = 0; s < steps; s++) {
        const nrm = p.clone().sub(C).normalize();
        bend = Math.max(-0.1, Math.min(0.1, bend + (rnd() - 0.5) * 0.04));
        d.addScaledVector(nrm, -d.dot(nrm)).applyAxisAngle(nrm, bend).normalize();
        p.addScaledVector(d, len / steps); proj(p); pts.push(p.clone());
        if (depth < 3 && rnd() < (0.25 * len) / steps && s > 1) {
          const side = rnd() < 0.5 ? 1 : -1; const ang = (Math.PI / 180) * (60 + rnd() * 30) * side;
          stack.push([p.clone(), d.clone().applyAxisAngle(nrm, ang), len * (0.45 + rnd() * 0.35), depth + 1]);
        }
      }
      hyphae.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 2, HR, 4, false));
      // 糸の先のいくつかは、すき間へ立ち上がって胞子の数珠になる（直径 0.8µm の粒を 20〜40 個、まっすぐ〜ゆるいらせん）
      if (depth >= 1 && rnd() < 0.35) {
        const nrm = p.clone().sub(C).normalize(); const up = nrm.clone().addScaledVector(d, 0.6).normalize();
        const cnt = 20 + Math.floor(rnd() * 21), tw = rnd() < 0.5 ? 0 : 0.35;
        const side = new THREE.Vector3().crossVectors(up, nrm).normalize();
        for (let i = 0; i < cnt; i++) {
          const sp = p.clone().addScaledVector(up, 0.06 + i * 0.082).addScaledVector(side, Math.sin(i * tw) * 0.06).addScaledVector(nrm.clone().cross(side), (Math.cos(i * tw) - 1) * 0.06 * Math.sign(tw));
          spores.push(m4.compose(sp, q.identity(), new THREE.Vector3(0.04, 0.04, 0.04)).clone());
        }
      }
    }
  }
  if (hyphae.length) {
    const hMesh = new THREE.Mesh(mergeGeometries(hyphae), clearMat([0.88, 0.88, 0.84], 0.35, 0.8)); hMesh.renderOrder = 7; hMesh.frustumCulled = false; hMesh.name = 'streptomyces_hyphae'; hMesh.userData.radius = HR; group.add(hMesh);
    hyphae.forEach((g) => g.dispose());
  }
  const sMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), clearMat([0.78, 0.78, 0.75], 0.65, 0.9), Math.max(1, spores.length)); spores.forEach((m, i) => sMesh.setMatrixAt(i, m)); sMesh.count = spores.length; sMesh.renderOrder = 7; sMesh.frustumCulled = false; group.add(sMesh);
  // 土の匂い（ゲオスミン。2026-12-05、自己評価「キャラクター」）：胞子を作っている集まりが出す（Becher et al. 2020）。本物は色のない気体で見えないので、
  // 仕様書の「必要な状態 4」のとおり、スキャン表示としてだけ、胞子の数珠のまわりから、うすい緑がかった灰色の粒がゆっくり漂い出て消える形で見せる（体が光るのではない）
  const N = 140, src: THREE.Vector3[] = []; const tmpM = new THREE.Matrix4(), tp = new THREE.Vector3(), tq = new THREE.Quaternion(), ts = new THREE.Vector3();
  for (let i = 0; i < spores.length && src.length < 40; i += Math.max(1, Math.floor(spores.length / 40))) { spores[i].decompose(tp, tq, ts); src.push(tp.clone()); }
  const smellMat = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }); smellMat.color = new THREE.Color(0.36, 0.5, 0.38);
  const smellMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), smellMat, N); smellMesh.frustumCulled = false; smellMesh.renderOrder = 10; smellMesh.count = 0; group.add(smellMesh);
  const parts = Array.from({ length: N }, () => ({ o: src[Math.floor(rnd() * Math.max(1, src.length))] ?? new THREE.Vector3(), d: new THREE.Vector3(rnd() - 0.5, rnd() * 0.6 + 0.2, rnd() - 0.5).normalize(), age: rnd() * 8, life: 6 + rnd() * 4 }));
  let smell = 0;
  const update = (dt: number, scan: number) => {
    smell += Math.sign(scan - smell) * Math.min(Math.abs(scan - smell), dt * 1.5);
    smellMesh.visible = smell > 0.01 && src.length > 0; if (!smellMesh.visible) return;
    smellMat.opacity = 0.6 * smell; smellMesh.count = N;
    for (let i = 0; i < N; i++) { const p = parts[i]; p.age += dt; if (p.age > p.life) { p.age = 0; p.o = src[Math.floor(rnd() * src.length)]; p.d.set(rnd() - 0.5, rnd() * 0.6 + 0.2, rnd() - 0.5).normalize(); }
      const k = p.age / p.life, r = 0.05 + 0.12 * k, fade = Math.sin(Math.PI * Math.min(1, k));
      tp.copy(p.o).addScaledVector(p.d, 0.2 + k * 2.5); tp.x += Math.sin(p.age * 0.9 + i) * 0.2; tp.z += Math.cos(p.age * 0.7 + i) * 0.2;
      ts.setScalar(r * fade); smellMesh.setMatrixAt(i, tmpM.compose(tp, tq.identity(), ts)); }
    smellMesh.instanceMatrix.needsUpdate = true;
  };
  return { group, counts: { nitrosospira: cells.length, streptomyces: nets, spores: spores.length }, spots: () => spots, update, get smell() { return smell; } };
}
