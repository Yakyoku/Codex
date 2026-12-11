// 菌根菌の菌糸（M2「菌糸を滑る」）。種の近くの土の中で眠っていた胞子が芽を出し、菌糸が粒のすき間を伸びて、種（根）のほうへ向かう。
//   ・菌糸は 1 本の長い管（仕切りがなく、中を油の粒や核が流れる）。粒を避けて、すき間を通る
//   ・種に近い先のほうは、根から出る合図（ストリゴラクトン）で、細かく枝分かれする
//   ・プレイヤーは、近くで「菌糸に乗る」を押すと、菌糸の表面に沿って高速で滑る（前後は移動の入力で。もう一度押すと降りる）
//   数値（太さ・色・流れの速さ）は Docs/REFERENCE/am-fungus.md と SPECIES.md の台帳から。単位は 1 = 10 µm。
import * as THREE from 'three/webgpu';
import { float, mix, normalView, positionViewDirection, dot, pow, oneMinus, saturate, smoothstep, vec3, uniform } from 'three/tsl';
import { pushOut } from './controls';
import type { World } from './world';
import { makeRng } from './rng';

export type HyphaOpts = { r: number; branchR: number; spore: number; color: [number, number, number]; sporeColor: [number, number, number]; flow: number; uFrom: number; uTo: number; side: number; seed: number; lite?: boolean };
export interface Hypha {
  group: THREE.Group; curve: THREE.CatmullRomCurve3; length: number; r: number; spore: THREE.Vector3;
  /** p から菌糸の表面までの距離と、いちばん近い位置（0〜1） */
  near(p: THREE.Vector3): { d: number; u: number };
  /** 菌糸の上（表面から少し離れた位置）と、その場所の進む向き */
  rideAt(u: number, up: THREE.Vector3, out: THREE.Vector3): THREE.Vector3;
  tangentAt(u: number, out: THREE.Vector3): THREE.Vector3;
  /** 乗っているときの速さの上限（単位/秒）：u から進む向き dir へ約 6 単位先までの、いちばん急な曲がりで、進む向きが 1 秒に turn ラジアンより速く変わらない速さ */
  bendSpeed(u: number, dir: number, turn: number): number;
  /** 0〜1：菌糸がどこまで伸びたか（土の活力で伸びる） */
  grow: number; highlight(on: boolean): void;
  /** root：種の根がどこまで出たか（0〜1）。根のしみ出しで、先の枝分かれが増える */
  update(dt: number, vit: number, root?: number): void;
  /** 糖のしずくを菌糸の近くに置いたとき：細菌が集まり、菌糸を道にして種のほうへ運ばれる（u＝置いた場所、秒数） */
  lure(u: number, sec: number): void;
  /** 運ばれた細菌が先に着いたとき（何個目か） */
  onArrive: ((n: number) => void) | null;
  /** 枝分かれが増え始めたとき（1 回だけ） */
  onBranch: (() => void) | null;
  /** 0〜1：管の中をのぞきこむ（乗っているときの視点を、菌糸の表面へ近づける） */
  peek: number;
  /** のぞいている場所（0〜1）。乗っている位置を入れる */
  focusU: number;
  /** 中身が引き上げられて空になった枝の位置 */
  emptyAt: THREE.Vector3[];
  /** 確認用：見えている枝の数、運ばれた細菌の数 */
  readonly branchesShown: number; readonly arrived: number;
  /** 画面を押した向き（光線）に近い、菌糸の上の細菌を 1 つ選び、その速さ（µm/秒）を返す。なければ null */
  pick(ray: THREE.Ray): { speed: number; fast: boolean; p: THREE.Vector3 } | null;
}

/** 粒のすき間を通る道筋：道ぞいの点を横へずらし、粒から押し出して、なめらかにする */
function route(world: World, o: HyphaOpts) {
  const rng = makeRng(o.seed); const pts: THREE.Vector3[] = []; const n = 26;
  const side = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), tan = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const u = o.uFrom + (o.uTo - o.uFrom) * (i / n); const p = world.path.getPointAt(u); world.path.getTangentAt(u, tan);
    side.crossVectors(tan, up).normalize();
    const wob = Math.sin(i * 0.7 + o.seed) * 1.2 + Math.sin(i * 2.3) * 0.45 + (rng.next() - 0.5) * 1.0;   // 写真（Richter 2024）：細く、ゆるく波打って伸びる
    p.addScaledVector(side, o.side + wob).addScaledVector(up, -1.2 + Math.sin(i * 0.45) * 0.9);
    for (let k = 0; k < 6; k++) pushOut(p, world.colliders, o.r + 0.25);
    pts.push(p);
  }
  // なめらかにしてから、もう一度粒を避ける
  for (let it = 0; it < 3; it++) for (let i = 1; i < pts.length - 1; i++) { pts[i].lerp(pts[i - 1].clone().add(pts[i + 1]).multiplyScalar(0.5), 0.5); pushOut(pts[i], world.colliders, o.r + 0.25); }
  return pts;
}

function hyphaMaterial(color: [number, number, number], glowU: { value: number }) {
  const glow = glowU as unknown as ReturnType<typeof float>;
  // 透明に近い管：縁が明るく、中はうっすら色づく。光の顕微鏡では、縁の線と、中を流れる粒で管だと分かる
  const m = new THREE.MeshPhysicalNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const fres = pow(oneMinus(saturate(dot(normalView, positionViewDirection).abs())), 2.2);
  m.colorNode = vec3(...color).mul(0.35); m.roughnessNode = float(0.2); m.metalnessNode = float(0);
  m.emissiveNode = vec3(...color).mul(pow(fres, float(2.0)).mul(0.45)).add(vec3(0.5, 0.8, 1.0).mul(glow).mul(fres.add(0.2)));
  m.opacityNode = mix(float(0.06), float(0.75), pow(fres, float(1.4))).add(glow.mul(0.2)).min(1);   // 生きた菌糸は無色で透明に近い。縁の線と中を流れる粒で、管だと分かる
  return m;
}

/** 油の粒：光を曲げるので、写真では明るい中心と、暗い輪郭の輪に見える */
function lipidMat(c: [number, number, number]) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  const f = pow(oneMinus(saturate(dot(normalView, positionViewDirection).abs())), 1.2);
  m.colorNode = mix(vec3(c[0] * 1.05, c[1] * 0.98, c[2] * 0.75), vec3(c[0] * 0.18, c[1] * 0.14, c[2] * 0.08), f);
  m.opacityNode = mix(float(0.45), float(0.95), f);
  return m;
}

export function buildHypha(world: World, seedPos: THREE.Vector3, o: HyphaOpts): Hypha {
  const group = new THREE.Group(); group.name = 'hypha';
  const pts = route(world, o); const curve = new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5); const length = curve.getLength();
  const glow = uniform(0) as unknown as { value: number }; const mat = hyphaMaterial(o.color, glow);
  const seg = o.lite ? 180 : 420, radial = o.lite ? 8 : 14;
  const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, seg, o.r, radial, false), mat); tube.renderOrder = 4; group.add(tube);
  // 伸びる：先端までを描く範囲で表す（インデックスの数で切る）
  const idx = tube.geometry.index!; const full = idx.count;
  // 先の丸み（伸びている先端）
  const tip = new THREE.Mesh(new THREE.SphereGeometry(o.r, radial, 8), mat); group.add(tip);
  // 胞子：道の始まりの横に、丸い大きな粒（菌糸の付け根）
  // 胞子は、道から離れた横に置く（道の上や近くだと、通り道と自動で巡るカメラの前をふさぐ）
  const away = new THREE.Vector3().crossVectors(world.path.getTangentAt(o.uFrom), new THREE.Vector3(0, 1, 0)).normalize().multiplyScalar(Math.sign(o.side) || 1);
  const spore = pts[0].clone().addScaledVector(away, o.spore * 1.15).addScaledVector(curve.getTangentAt(0), -o.spore * 0.25);
  for (let k = 0; k < 8 && world.distToPath(spore) < o.spore + 4; k++) spore.addScaledVector(away, 1.5);
  for (let k = 0; k < 4; k++) pushOut(spore, world.colliders, o.spore);
  // 胞子：淡黄〜黄褐色の厚い壁（3 層、合わせて 数 µm）。中に、油の粒（脂質）がぎっしり詰まって透けて見える
  const sc0 = o.sporeColor;
  const wallMat = new THREE.MeshPhysicalNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide });
  { const f = pow(oneMinus(saturate(dot(normalView, positionViewDirection).abs())), 1.6); wallMat.colorNode = mix(vec3(...sc0), vec3(sc0[0] * 0.25, sc0[1] * 0.2, sc0[2] * 0.12), smoothstep(float(0.35), float(0.8), f)); wallMat.roughnessNode = float(0.3); wallMat.metalnessNode = float(0);
    wallMat.emissiveNode = vec3(sc0[0] * 0.35, sc0[1] * 0.3, sc0[2] * 0.2).mul(f); wallMat.opacityNode = mix(float(0.18), float(0.95), pow(f, float(1.3))); }   // 写真：縁は暗く厚い壁の輪、中は油の粒が透けて見える
  const sporeG = new THREE.Group(); sporeG.position.copy(spore); sporeG.name = 'amSpore'; group.add(sporeG);
  const wall = new THREE.Mesh(new THREE.SphereGeometry(o.spore, 48, 32), wallMat); wall.scale.set(1, 0.94, 1.04); sporeG.add(wall);
  const inner = new THREE.Mesh(new THREE.SphereGeometry(o.spore * 0.9, 40, 28), new THREE.MeshBasicMaterial({ color: new THREE.Color(sc0[0] * 0.55, sc0[1] * 0.45, sc0[2] * 0.25), transparent: true, opacity: 0.25, depthWrite: false })); inner.scale.copy(wall.scale); sporeG.add(inner);
  { const nL = o.lite ? 260 : 700; const lip = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5), lipidMat(sc0), nL);
    const r2 = makeRng(o.seed + 3), m = new THREE.Matrix4(), v = new THREE.Vector3(), q0 = new THREE.Quaternion(), s0 = new THREE.Vector3();
    for (let i = 0; i < nL; i++) { do { v.set(r2.next() * 2 - 1, r2.next() * 2 - 1, r2.next() * 2 - 1); } while (v.lengthSq() > 1); v.multiplyScalar(o.spore * 0.8); lip.setMatrixAt(i, m.compose(v, q0, s0.setScalar(o.spore * (0.045 + r2.next() * 0.035)))); }
    sporeG.add(lip); }
  // 付着菌糸（胞子の柄、太さ 約 11 µm ○）：発芽管は、この柄の中の通り道から出る
  { const dir = pts[0].clone().sub(spore).normalize(); const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.6, o.spore * 0.5, 16, 1, true), wallMat); stub.position.copy(spore).addScaledVector(dir, o.spore * 1.05); stub.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir); group.add(stub); }
  // 種に近い先：根の合図で、細かく枝分かれする
  const rng = makeRng(o.seed + 7); const branches: THREE.Mesh[] = [];
  for (let b = 0; b < (o.lite ? 5 : 9); b++) {
    const u0 = 0.72 + 0.26 * (b / 9) + rng.next() * 0.02; const p0 = curve.getPointAt(u0), t0 = curve.getTangentAt(u0);
    const dir = new THREE.Vector3(rng.next() - 0.5, rng.next() - 0.5, rng.next() - 0.5).normalize().addScaledVector(t0, 0.4).addScaledVector(seedPos.clone().sub(p0).normalize(), 0.5).normalize();
    const L = 3 + rng.next() * 6; const bp = [p0.clone()]; const q = p0.clone();
    for (let k = 1; k <= 5; k++) { q.addScaledVector(dir, L / 5); dir.add(new THREE.Vector3(rng.next() - 0.5, rng.next() - 0.5, rng.next() - 0.5).multiplyScalar(0.35)).normalize(); const c = q.clone(); pushOut(c, world.colliders, o.branchR + 0.1); bp.push(c); }
    const bc = new THREE.CatmullRomCurve3(bp); const m = new THREE.Mesh(new THREE.TubeGeometry(bc, 24, o.branchR, Math.max(6, radial - 4), false), mat); m.userData.u0 = u0; m.userData.full = m.geometry.index!.count; m.userData.k = 0; m.geometry.setDrawRange(0, 0); group.add(m); branches.push(m);
  }
  const emptyAt: THREE.Vector3[] = [];
  // 根から遠い枝：中身が引き上げられて空になり、仕切り（隔壁）で切り離された透明な管（本種で確認 ○）
  { const emptyMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(o.color[0] * 0.5, o.color[1] * 0.5, o.color[2] * 0.45), transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
    const septMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(o.color[0] * 0.6, o.color[1] * 0.58, o.color[2] * 0.5), transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide });
    for (const u0 of [0.08, 0.22]) { const p0 = curve.getPointAt(u0); emptyAt.push(p0.clone()); const dir = new THREE.Vector3(rng.next() - 0.5, -0.3, rng.next() - 0.5).normalize(); const bp = [p0.clone()]; const q = p0.clone();
      for (let k = 1; k <= 4; k++) { q.addScaledVector(dir, 1.6); const c = q.clone(); pushOut(c, world.colliders, o.branchR * 1.6 + 0.1); bp.push(c); }
      const bc = new THREE.CatmullRomCurve3(bp); group.add(new THREE.Mesh(new THREE.TubeGeometry(bc, 20, o.branchR * 1.6, 8, false), emptyMat));
      for (const su of [0.25, 0.55, 0.85]) { const d = new THREE.Mesh(new THREE.CircleGeometry(o.branchR * 1.6, 12), septMat); d.position.copy(bc.getPointAt(su)); d.lookAt(d.position.clone().add(bc.getTangentAt(su))); group.add(d); } } }
  // 動画（Oyarte Galvez 2025）：管の中は細かい粒でいっぱいで、それが流れる。
  // 中を流れる粒（油の粒や核）：両方向に並んで流れる（ふだん 2〜10 µm/秒、ときどき速い流れ ○）。管の中を、ゆっくり両方向へ流れる
  const nDrop = o.lite ? 300 : 900; const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(o.color[0] * 0.2, o.color[1] * 0.19, o.color[2] * 0.17), transparent: true, opacity: 0.85, depthWrite: false, depthTest: true }), nDrop);
  drops.frustumCulled = false; drops.renderOrder = 5; group.add(drops);
  const dropU = Float32Array.from({ length: nDrop }, () => Math.random()), dropDir = Float32Array.from({ length: nDrop }, () => (Math.random() < 0.55 ? 1 : -1) * (Math.random() < 0.08 ? 4 + Math.random() * 2 : 0.4 + Math.random() * 1.4)), dropOff = Array.from({ length: nDrop }, () => new THREE.Vector2(Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(o.r * 1.3)), dropS = Float32Array.from({ length: nDrop }, () => o.r * (0.06 + Math.random() * 0.12));

  // 菌糸の道：菌糸の表面を、細菌が伝って動く（本種で根粒菌の移動を確認 ○。1 個ずつの速さは、別の菌糸の上のシュードモナスで 約 2 µm/秒と 約 24 µm/秒の 2 群 ○）
  const nB0 = o.lite ? 8 : 24, nB = nB0 + (o.lite ? 16 : 36); const bac = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.045, 0.16, 4, 8), new THREE.MeshStandardMaterial({ color: 0x5a5040, roughness: 0.6 }), nB); bac.frustumCulled = false; bac.name = 'hyphaBacteria'; group.add(bac);
  // 運ばれる細菌（nB0 番目から）：ふだんは隠しておき、糖のしずくで集まると現れて、種のほうへ速く進む
  const carry = new Uint8Array(nB); let lureU = -1, lureT = 0, arrived = 0, spawnT = 0, branchFired = false, shown = 0;
  const bU = Float32Array.from({ length: nB }, (_, i) => (i < nB0 ? 0.3 + Math.random() * 0.6 : -1)), bA = Float32Array.from({ length: nB }, () => Math.random() * Math.PI * 2), bV = Float32Array.from({ length: nB }, () => (Math.random() < 0.5 ? 1 : -1) * (Math.random() < 0.3 ? 2.4 : 0.2));
  // 近さを素早く調べるための、曲線上の点
  const N = 400; const samp = curve.getSpacedPoints(N);
  // 曲がりの強さ（曲率、1/単位）を、等間隔の点ごとに先に計算しておく
  const kap = new Float32Array(N + 1); { const a = new THREE.Vector3(), b = new THREE.Vector3(), ds = length / N;
    for (let i = 1; i < N; i++) { a.subVectors(samp[i], samp[i - 1]).normalize(); b.subVectors(samp[i + 1], samp[i]).normalize(); kap[i] = Math.acos(Math.min(1, a.dot(b))) / ds; } kap[0] = kap[1]; kap[N] = kap[N - 1]; }
  const tmp = new THREE.Vector3(), nrm = new THREE.Vector3(), bin = new THREE.Vector3(), m4 = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = new THREE.Vector3();
  const h: Hypha = {
    group, curve, length, r: o.r, spore, grow: 0.25, onArrive: null, onBranch: null, peek: 0, focusU: 0.5, emptyAt,
    get branchesShown() { return shown; }, get arrived() { return arrived; },
    lure(u, sec) { lureU = Math.min(u, h.grow); lureT = sec; },
    pick(ray) {
      let best = 0.6, bi = -1; const p = new THREE.Vector3();
      for (let i = 0; i < nB; i++) { if (i >= nB0 && !carry[i]) continue; bac.getMatrixAt(i, m4); p.setFromMatrixPosition(m4); if (p.distanceTo(ray.origin) > 25) continue; const d = ray.distanceToPoint(p); if (d < best) { best = d; bi = i; } }
      if (bi < 0) return null; bac.getMatrixAt(bi, m4); const sp = Math.abs(bV[bi]) * 10;
      return { speed: Math.round(sp), fast: sp > 10, p: new THREE.Vector3().setFromMatrixPosition(m4) };
    },
    near(p) { let best = 1e9, bi = 0; for (let i = 0; i <= N; i++) { const d = samp[i].distanceToSquared(p); if (d < best) { best = d; bi = i; } } const u = bi / N; return { d: Math.sqrt(best) - o.r, u: Math.min(u, h.grow) }; },
    tangentAt(u, out) { return out.copy(curve.getTangentAt(Math.min(1, Math.max(0, u)))); },
    // 2026-12-11（評価観点「動き」の 12 乗り物）：いちばん速い 180µm/秒のまま急な曲がりを通ると、進む向きが 1 秒に最大 約 440° 変わっていた（VR でも約 170°）。
    // 曲がりの手前から速さを落とす（6 単位先まで見て、その中でいちばん急な曲がりに合わせる）。ゆっくりすぎないよう、下限は 3 単位/秒
    bendSpeed(u, dir, turn) { const i0 = Math.round(Math.min(1, Math.max(0, u)) * N), n = Math.ceil(6 / (length / N)); let k = 0;
      for (let j = 0; j <= n; j++) { const i = i0 + (dir < 0 ? -j : j); if (i < 0 || i > N) break; k = Math.max(k, kap[i]); } return Math.max(3, turn / Math.max(k, 1e-6)); },
    rideAt(u, up, out) { const uu = Math.min(1, Math.max(0, u)); curve.getPointAt(uu, out); curve.getTangentAt(uu, tmp); nrm.copy(up).addScaledVector(tmp, -up.dot(tmp)).normalize(); return out.addScaledVector(nrm, o.r + 0.85 - h.peek * 0.55); },
    // 乗れる距離に来たら、ほのかに光る（強すぎるとゲームらしく見える）
    highlight(on) { glow.value = on ? 0.3 : 0; },
    update(dt, vit, root = 0) {
      // 伸びる：活力が上がると、先端が種のほうへ伸びる（本物はおよそ 1 日に数 mm 以下。ゲームでは時間を縮めている）
      h.grow = Math.min(1, h.grow + dt * (0.004 + vit * 0.03));
      const g = h.grow; tube.geometry.setDrawRange(0, Math.floor((full / 6) * g) * 6);
      curve.getPointAt(g, tmp); tip.position.copy(tmp);
      // 枝分かれ：根がないときは 2 本ほど（宿主なしでも横に枝を出す ○）。種の根が出ると、そのしみ出しで枝が増えていく
      // （本物ではストリゴラクトンへの反応で、目に見える変化に何日もかかる ○。ゲームでは早回し）
      const want = 2 + Math.floor(Math.min(1, root * 1.4) * (branches.length - 2)); shown = 0;
      branches.forEach((b, i) => { const ok = i < want && g > (b.userData.u0 as number) + 0.02; b.userData.k = Math.max(0, Math.min(1, (b.userData.k as number) + (ok ? dt / 6 : -dt / 20)));
        b.geometry.setDrawRange(0, Math.floor(((b.userData.full as number) / 6) * (b.userData.k as number)) * 6); b.visible = (b.userData.k as number) > 0.01; if (b.visible) shown++; });
      if (!branchFired && root > 0.05 && want > 2) { branchFired = true; h.onBranch?.(); }
      for (let i = 0; i < nDrop; i++) {
        dropU[i] += dropDir[i] * dt * o.flow / length; if (dropU[i] > g) dropU[i] = 0; if (dropU[i] < 0) dropU[i] = g;
        // のぞいている間は、粒の 4 割を、のぞいている場所のまわり（前後 約 2 単位）に集めて、流れが見えるようにする
        const local = h.peek > 0.2 && i < nDrop * 0.4; const u = local ? Math.min(g, Math.max(0, h.focusU + (dropU[i] * 37 % 1 - 0.5) * 4 / length)) : dropU[i];
        curve.getPointAt(u, tmp); curve.getTangentAt(u, nrm); bin.set(0, 1, 0).cross(nrm).normalize(); const up2 = nrm.clone().cross(bin);
        tmp.addScaledVector(bin, dropOff[i].x).addScaledVector(up2, dropOff[i].y);
        drops.setMatrixAt(i, m4.compose(tmp, qq, sc.setScalar(dropS[i] * (local ? 0.6 : 1))));
      }
      drops.instanceMatrix.needsUpdate = true;
      // 糖のしずくの近く：運ばれる細菌が、少しずつ現れる
      if (lureT > 0) { lureT -= dt; spawnT -= dt; if (spawnT <= 0) { spawnT = 0.5; const i = carry.indexOf(0, nB0); const free = i >= nB0 ? i : -1; if (free >= 0) { carry[free] = 1; bU[free] = Math.max(0.02, lureU - 0.02 + Math.random() * 0.04); bV[free] = 2.4 * (0.8 + Math.random() * 0.4); bA[free] = Math.random() * Math.PI * 2; } } }
      for (let i = 0; i < nB; i++) {
        if (i >= nB0) { if (!carry[i]) { bac.setMatrixAt(i, m4.makeScale(0, 0, 0)); continue; }
          if (bU[i] >= g - 0.01) { carry[i] = 0; arrived++; h.onArrive?.(arrived); bac.setMatrixAt(i, m4.makeScale(0, 0, 0)); continue; } }
        bU[i] += bV[i] * dt / length; if (bU[i] > g || bU[i] < 0.02) { bV[i] = -bV[i]; bU[i] = Math.min(g, Math.max(0.02, bU[i])); }
        const u = bU[i]; curve.getPointAt(u, tmp); curve.getTangentAt(u, nrm); bin.set(0, 1, 0).cross(nrm).normalize(); const up2 = nrm.clone().cross(bin);
        bA[i] += dt * 0.1; const off = o.r + 0.05; tmp.addScaledVector(bin, Math.cos(bA[i]) * off).addScaledVector(up2, Math.sin(bA[i]) * off);
        qq.setFromUnitVectors(new THREE.Vector3(0, 1, 0), nrm); bac.setMatrixAt(i, m4.compose(tmp, qq, sc.setScalar(1)));
      }
      bac.instanceMatrix.needsUpdate = true; qq.identity();
    },
  };
  h.update(0, 0);
  return h;
}
