// シロツメクサの芽生えの主根と根毛（ステージ2）。1 単位 = 10 µm。
// 根拠：Docs/REFERENCE/rhizosphere.md（実験室育ちの芽生えの図からの目測 △）
//   ・根の太さ 約 0.35 mm（半径 17.5 単位）。白〜ごく淡い黄。表皮の細胞は縦に長い長方形（幅 約 15〜20 µm、長さ 約 100〜150 µm）が、れんがのように並ぶ
//   ・根毛：表皮の細胞 1 個から 1 本。太さ 約 13 µm（半径 0.65）、長さ 0.2〜0.45 mm、30〜40 µm おきに、根の表面から直角に出る。透明に近く、先は丸い
//   ・痩せた状態（固い土）では根毛が短い。豊かな状態で長く伸びる → uGrow（0〜1）で長さを変える
//   ・根の先（B の端）：根冠（丸い帽子）→ 根毛のない部分（分裂・伸びる部分）→ 根毛の部分。根毛は根元側ほど長い。
//     本物は根冠 約 0.5mm、根毛のない部分 2mm 以上（ダイズ・コムギ）だが、画面に入る長さに縮めている（根毛のない部分 約 0.8mm）
//   ・根の先は粘液（厚さ 2〜30µm、土の中のコムギ。ここでは 30µm）に包まれ、はがれたボーダー細胞（丸い型 25〜30µm・中間の型 60〜100µm・細長い型 150µm 以上、ダイズ）が散る
import * as THREE from 'three/webgpu';
import { abs, attribute, cameraPosition, dot, normalLocal, float, fract, instancedBufferAttribute, mix, mx_noise_float, normalView, oneMinus, positionLocal, positionViewDirection, pow, saturate, smoothstep, uniform, uv, vec3 } from 'three/tsl';
import { makeRng } from '../game/rng';
import type { Collider } from '../game/world';

export function buildRoot(spec: { a: number[]; b: number[]; radius: number }, colliders: Collider[], opts: { hairs: number }) {
  const group = new THREE.Group(); group.name = 'root';
  const A = new THREE.Vector3(...(spec.a as [number, number, number])), B = new THREE.Vector3(...(spec.b as [number, number, number])), R = spec.radius;
  const axis = B.clone().sub(A), L = axis.length(); axis.normalize();
  // ゆるく波打つ中心線（根は粒をよけて少し曲がる）
  const up = new THREE.Vector3(0, 1, 0), side = new THREE.Vector3().crossVectors(axis, up).normalize(), up2 = new THREE.Vector3().crossVectors(side, axis);
  const center = (t: number) => A.clone().addScaledVector(axis, t * L).addScaledVector(up2, Math.sin(t * 5.2) * 2.2).addScaledVector(side, Math.sin(t * 3.1 + 1) * 1.6);
  const curve = new THREE.CatmullRomCurve3(Array.from({ length: 15 }, (_, i) => center(i / 14)));
  const uGrow = uniform(0);

  // 根の本体
  const geo = new THREE.TubeGeometry(curve, 160, R, 40, false);
  // 根冠：先の 1.6R（約 0.28mm）を、先の丸い弾丸の形に細める
  const uTip = 1 - (1.6 * R) / L;
  const taper = (u: number) => (u <= uTip ? 1 : Math.sqrt(Math.max(0, 1 - ((u - uTip) / (1 - uTip)) ** 2)));
  const shapeTube = (g: THREE.BufferGeometry, rad: (u: number) => number) => {
    const P = g.attributes.position, U = g.attributes.uv, c = new THREE.Vector3(), v = new THREE.Vector3();
    for (let i = 0; i < P.count; i++) { const u = U.getX(i); curve.getPointAt(u, c); v.fromBufferAttribute(P, i).sub(c); const len = v.length() || 1; v.multiplyScalar(rad(u) / len).add(c); P.setXYZ(i, v.x, v.y, v.z); }
    P.needsUpdate = true; g.computeVertexNormals();
  };
  shapeTube(geo, (u) => Math.max(0.05, R * taper(u)));
  const m = new THREE.MeshPhysicalNodeMaterial();
  { const u = uv();   // u.x：長さ方向（0〜1）、u.y：まわり
    // 表皮の細胞：長さ方向 約 12 単位 × まわり 約 1.8 単位のれんが積み。境目がわずかに暗くくぼむ
    // 2026-12-03：タイルのように見えないよう、列ごとに細胞の長さ（10〜15 単位）とずれを変え、境目を細く・浅くした
    const row = u.y.mul((2 * Math.PI * R) / 1.8), rid = row.floor();
    const rlen = fract(rid.mul(0.618).add(0.13)).mul(5.0).add(10.0);
    // 2026-12-05：根の先（根冠と分裂組織）は細胞が小さく、ほぼ正方形（約 15〜20 µm）。伸長帯で縦に伸びて、根毛の出る所では 100 µm 以上になる。
    // 先へ行くほど細胞の数を 5.5 倍まで増やす（細胞の数＝細胞の長さの逆数を u で積分した値。こうしないと境目がゆがむ）
    const ta = 0.84, tw = 0.13, tk = 4.5, tt = saturate(u.x.sub(ta).div(tw));
    const dens = u.x.add(float(tk).mul(tt.pow(3).sub(tt.pow(4).mul(0.5)).mul(tw).add(u.x.sub(ta + tw).max(0.0))));
    const cl = dens.mul(L).div(rlen).add(fract(rid.mul(0.37)).add(mx_noise_float(vec3(u.x.mul(6.0), rid, 0)).mul(0.25)));
    const cx = fract(cl), cy = fract(row.add(mx_noise_float(vec3(u.x.mul(18.0), u.y.mul(4.0), 1)).mul(0.12)));
    const wall = smoothstep(0.035, 0.0, cx.min(oneMinus(cx))).max(smoothstep(0.08, 0.0, cy.min(oneMinus(cy))));
    const tone = mx_noise_float(vec3(u.x.mul(40.0), u.y.mul(9.0), 0)).mul(0.5).add(0.5);
    const base = mix(vec3(0.62, 0.59, 0.47), vec3(0.72, 0.70, 0.60), tone);      // 白〜ごく淡い黄（土の中の若い根）
    // 2026-12-05：細胞ごとに明るさを少し変える（写真でも 1 個ずつ透け方がちがう）。同じ色の線だけだと、れんがの壁のように見えていた
    const cellTone = mx_noise_float(vec3(cl.floor().mul(1.7), rid.mul(2.3), 3)).mul(0.14).add(1.0);
    m.colorNode = base.mul(mix(float(1.0), float(0.88), wall)).mul(cellTone);
    // 2026-12-05：若い根は半ば透けていて、写真（明視野）では中心の柱（中心柱：道管と師管の束）が、まん中の暗い帯に見える。
    // 中心柱の太さは根の約 3 分の 1。見かけの幅の中央 3 分の 1（面の向きが視線と cos 0.94 以上）を少し暗く黄みに。先の約 0.4 mm（分裂組織と根冠）はまだ中心柱ができていないので帯を出さない
    const face0 = saturate(dot(normalView, positionViewDirection));
    const stele = smoothstep(0.88, 0.96, face0).mul(oneMinus(smoothstep(0.86, 0.95, u.x))).mul(0.22);
    m.colorNode = (m.colorNode as ReturnType<typeof vec3>).mul(mix(vec3(1, 1, 1), vec3(0.66, 0.64, 0.5), stele.mul(4.0)));
    m.roughnessNode = mix(float(0.55), float(0.4), uGrow); m.metalnessNode = float(0);
    const rim = pow(oneMinus(saturate(dot(normalView, positionViewDirection))), 2.0);
    m.emissiveNode = vec3(0.30, 0.28, 0.20).mul(rim).mul(0.25);                   // 若い根は少し透ける：縁がほんのり明るい
    m.clearcoatNode = uGrow.mul(0.35); m.clearcoatRoughnessNode = float(0.3);     // 豊かなときは粘液でしっとり
  }
  const body = new THREE.Mesh(geo, m); body.name = 'root_body'; body.castShadow = true; body.receiveShadow = true; group.add(body);

  // 根毛：先の丸い細い管。長さ 1・半径 1 を基準に、置くときに伸ばす（+Y が先）
  // 形：y=0〜1 が管の本体、y=1〜2 が丸い先（先の丸みは、長さではなく太さの倍率で伸ばす）
  const prof: THREE.Vector2[] = []; for (let i = 0; i <= 8; i++) prof.push(new THREE.Vector2(1, i / 8)); for (let i = 1; i <= 6; i++) { const a2 = (i / 6) * Math.PI / 2; prof.push(new THREE.Vector2(Math.max(0.001, Math.cos(a2)), 1 + Math.sin(a2))); }
  const hg = new THREE.LatheGeometry(prof, 14);
  const n = opts.hairs, rng = makeRng(2828);
  const pos = new Float32Array(n * 3), dir = new Float32Array(n * 3), len = new Float32Array(n), ph = new Float32Array(n), hu = new Float32Array(n);
  // 根毛の生える所の先の端（u）。養分がとどいて根が伸びると、先へ進み、新しい根毛が生える（ステージ2 のスキャンの遊び）
  const ZONE0 = 0.62, ZONE1 = 0.7, uZone = uniform(ZONE0);
  let k = 0;
  // 根毛は粒のすき間へ伸びる。伸びる先がすぐ粒でふさがる向きは選び直し（最大 8 回）、それでも短い所には生やさない（短く切れた棒が「破片」に見えないように）
  const reach = (p: THREE.Vector3, nrm: THREE.Vector3, want: number, k = 1.15) => {
    // 当たり判定の球は見た目の粒の 9 割（world.ts）。見た目の粒（ゆがみ込み）に刺さらないよう k 倍で調べる
    let maxLen = want;
    for (const o of colliders) { const v = new THREE.Vector3(o.x, o.y, o.z).sub(p), tt = v.dot(nrm); if (tt < 0 || tt > maxLen + o.r) continue; const off2 = v.lengthSq() - tt * tt; const rr = o.r * k; if (off2 < rr * rr) maxLen = Math.min(maxLen, Math.max(0, tt - Math.sqrt(rr * rr - off2))); }
    return maxLen;
  };
  for (let t = 0; t < n * 6 && k < n; t++) {
    // 根毛は根元側（u 0〜0.62、根が伸びたあとは 0.7 まで）だけ。先に近いほど若くて短い
    const u = rng.next() * ZONE1, want = (20 + 25 * rng.next() ** 1.5) * THREE.MathUtils.lerp(1, 0.3, THREE.MathUtils.smoothstep(u, 0.42, ZONE1));
    const c = curve.getPointAt(u), tan = curve.getTangentAt(u), s1 = new THREE.Vector3().crossVectors(tan, up).normalize(), s2 = new THREE.Vector3().crossVectors(s1, tan);
    let best = 0, bp: THREE.Vector3 | null = null, bn: THREE.Vector3 | null = null;
    for (let tr = 0; tr < 8 && best < want * 0.7; tr++) {
      const ang = rng.range(0, Math.PI * 2);
      const nrm = s1.clone().multiplyScalar(Math.cos(ang)).addScaledVector(s2, Math.sin(ang)).normalize();
      const p = c.clone().addScaledVector(nrm, R * 0.98), l = reach(p, nrm, want);
      if (l > best) { best = l; bp = p; bn = nrm; }
    }
    if (!bp || !bn || best < Math.min(9, want * 0.6)) continue;
    pos.set([bp.x, bp.y, bp.z], k * 3); dir.set([bn.x, bn.y, bn.z], k * 3); len[k] = best; ph[k] = rng.next(); hu[k] = u; k++;
  }
  type F = ReturnType<typeof float>; type V = ReturnType<typeof vec3>;
  const aP = instancedBufferAttribute(new THREE.InstancedBufferAttribute(pos, 3)) as unknown as V, aD = instancedBufferAttribute(new THREE.InstancedBufferAttribute(dir, 3)) as unknown as V;
  const aL = instancedBufferAttribute(new THREE.InstancedBufferAttribute(len, 1)) as unknown as F, aPh = instancedBufferAttribute(new THREE.InstancedBufferAttribute(ph, 1)) as unknown as F;
  const aU = instancedBufferAttribute(new THREE.InstancedBufferAttribute(hu, 1)) as unknown as F;
  const hm = new THREE.MeshPhysicalNodeMaterial({ transparent: true });   // 奥行きは書く（重なりが破れて見えないように）
  { // 長さ：痩せた状態では 3 割、豊かな状態で全長。少し曲がる
    // 生える所より先の根毛は、まだ出ていない（大きさ 0）。端のそばほど若くて短い
    const born = oneMinus(smoothstep(uZone.sub(0.025), uZone, aU));
    const lenNow = aL.mul(mix(float(0.3), float(1.0), smoothstep(aPh.mul(0.5), aPh.mul(0.5).add(0.5), uGrow))).mul(born);
    const bx = aD.cross(vec3(0.21, 0.93, 0.3)).normalize(), bz = aD.cross(bx);
    const y = positionLocal.y;   // 0〜1（先の丸みを含めると少し超える）
    const yy = y.min(1.0); const bend = bx.mul(yy.mul(yy).mul(aPh.sub(0.5).mul(6.0))).add(bz.mul(yy.mul(yy).mul(fract(aPh.mul(7.0)).sub(0.5).mul(6.0))));
    const yb = y.min(1.0), yt = y.sub(1.0).max(0.0);   // 本体と、丸い先
    hm.positionNode = aP.add(aD.mul(yb.mul(lenNow).add(yt.mul(0.65)))).add(bx.mul(positionLocal.x.mul(0.65))).add(bz.mul(positionLocal.z.mul(0.65))).add(bend).sub(aP).mul(born).add(aP);
    const rim = pow(oneMinus(saturate(dot(normalView, positionViewDirection))), 1.6);
    // 写真（明視野）：根毛は透明に近い管で、輪郭の線がはっきりし、中に細かい粒（細胞質）が流れて見える
    const gran = smoothstep(0.55, 0.85, mx_noise_float(vec3(positionLocal.x.mul(3.0), y.mul(lenNow).mul(1.2), positionLocal.z.mul(3.0)).add(aPh.mul(50.0))).add(0.5));
    hm.colorNode = mix(vec3(0.60, 0.59, 0.52), vec3(0.42, 0.40, 0.32), gran.mul(0.6)); hm.roughnessNode = float(0.35);
    hm.emissiveNode = vec3(0.30, 0.29, 0.24).mul(rim).mul(0.25);
    // 2026-12-05：カメラの方へまっすぐ伸びる根毛は、端から見ると短い切れ端（破片）に見えていた。
    // 顕微鏡の写真はピントの合う薄い面だけが写り、こちらへ伸びる根毛はぼけて消える。それにならって、カメラを向く根毛ほど薄くする
    const facing = abs(dot(aD, cameraPosition.sub(aP).normalize()));
    const inFocus = oneMinus(smoothstep(0.55, 0.85, facing).mul(0.9));
    hm.opacityNode = mix(float(0.42), float(0.95), smoothstep(0.25, 0.85, rim)).max(gran.mul(0.5)).mul(inFocus);
    void attribute;
  }
  const hairs = new THREE.InstancedMesh(hg, hm, k); hairs.name = 'root_hairs'; hairs.frustumCulled = false; hairs.renderOrder = 4; group.add(hairs);
  // 粘液：根の先を包む、ほぼ透明なゼリーの層（厚さ 3 単位＝30µm）。豊かな状態でふくらみ、痩せた状態ではちぢんで光らない
  const MU = 3.0, uMu = uTip - 0.12;
  const mg = new THREE.TubeGeometry(curve, 160, R, 32, false);
  shapeTube(mg, (u) => (u < uMu ? R * 0.9 : R * taper(u) + MU * THREE.MathUtils.smoothstep(u, uMu, uMu + 0.06)));
  const mm = new THREE.MeshPhysicalNodeMaterial({ transparent: true, depthWrite: false });
  {
    mm.positionNode = positionLocal.add(normalLocal.mul(mix(float(-1.6), float(0.6), uGrow)));
    const rim = pow(oneMinus(saturate(dot(normalView, positionViewDirection))), 1.5);
    mm.colorNode = vec3(0.82, 0.84, 0.80); mm.roughnessNode = mix(float(0.7), float(0.15), uGrow);
    mm.opacityNode = rim.mul(mix(float(0.12), float(0.38), uGrow)).add(mix(float(0.02), float(0.05), uGrow)).mul(smoothstep(uMu, uMu + 0.05, uv().x));
  }
  const muc = new THREE.Mesh(mg, mm); muc.name = 'root_mucilage'; muc.renderOrder = 6; group.add(muc);
  const tipP = curve.getPointAt(1), tipT = curve.getTangentAt(1);
  const capS = new THREE.Mesh(new THREE.SphereGeometry(MU + 0.6, 16, 12), mm); capS.position.copy(tipP); capS.renderOrder = 6; group.add(capS);
  // ボーダー細胞：根冠の先に丸い型、その後ろに中間の型、根毛のない部分のわきに細長い型（ダイズの割合 18%・49%・33%）
  const bc: THREE.Matrix4[] = []; const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), brng = makeRng(919);
  for (let i = 0; i < 46; i++) {
    const kind = brng.next(); const round = kind < 0.18, mid = kind < 0.67;
    const u = round ? 1 - brng.next() * (1 - uTip) * 0.8 : mid ? uTip - brng.next() * 0.05 + 0.03 : uMu + brng.next() * (uTip - uMu);
    const c = curve.getPointAt(Math.min(1, u)), tan = curve.getTangentAt(Math.min(1, u));
    const s1 = new THREE.Vector3().crossVectors(tan, up).normalize(), s2 = new THREE.Vector3().crossVectors(s1, tan);
    const a = brng.range(0, Math.PI * 2), nrm = s1.clone().multiplyScalar(Math.cos(a)).addScaledVector(s2, Math.sin(a));
    const out = round && u > 0.995 ? tipT.clone().multiplyScalar(R * 0.1) : nrm.clone().multiplyScalar(R * taper(u));
    const pos = c.clone().add(out).addScaledVector(nrm, brng.range(0.6, 2.4)).addScaledVector(tan, round ? brng.range(0, 3) : 0);
    const len = round ? brng.range(2.5, 3) : mid ? brng.range(6, 10) : brng.range(15, 18), wid = round ? len * 0.92 : mid ? brng.range(2.6, 3.2) : brng.range(2.2, 2.8);
    // 細長いものは根の向きにほぼ沿って寝る
    const ax = tan.clone().applyAxisAngle(nrm, brng.range(-0.6, 0.6)).normalize();
    q.setFromUnitVectors(new THREE.Vector3(0, 1, 0), ax);
    bc.push(m4.compose(pos, q, new THREE.Vector3(wid / 2, len / 2, wid / 2)).clone());
  }
  const bm = new THREE.MeshPhysicalNodeMaterial({ transparent: true });
  {
    const rim = pow(oneMinus(saturate(dot(normalView, positionViewDirection))), 1.4);
    const gran = smoothstep(0.5, 0.8, mx_noise_float(positionLocal.mul(5.0)).add(0.5));
    bm.colorNode = mix(vec3(0.70, 0.69, 0.60), vec3(0.50, 0.48, 0.40), gran.mul(0.6)); bm.roughnessNode = float(0.4);
    bm.opacityNode = mix(float(0.35), float(0.9), smoothstep(0.2, 0.8, rim)).max(gran.mul(0.4));
  }
  const border = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10), bm, bc.length); bc.forEach((mx, i) => border.setMatrixAt(i, mx)); border.name = 'root_border_cells'; border.renderOrder = 5; border.frustumCulled = false; group.add(border);
  // 墨汁：粘液はそのままでは見えない。墨汁を入れると、墨の粒が粘液の中に入れず、透明な層として浮かび上がる（ダイズ、Ropitaux 2020 図4）。
  // ボーダー細胞のまわりにも、細胞の 2〜7 倍の面積の透明な粘液がつく（同）。墨の粒は本物では 1µm より小さいが、見えるように大きくしている
  const uInk = uniform(0);
  // 顕微鏡で見るのは、ピントの合った薄い面だけ。墨の粒は、見る向きに垂直で根の中心を通る、厚さ 6 単位（60µm）の層にだけ置く（初めて入れるときに作る）
  let ink: THREE.InstancedMesh | null = null, inkN = 0;
  const buildInk = (viewDir: THREE.Vector3) => {
  const inkPts: THREE.Matrix4[] = []; const irng = makeRng(4242);
  const cells = bc.map((mx) => { const p = new THREE.Vector3(), qq = new THREE.Quaternion(), sc = new THREE.Vector3(); mx.decompose(p, qq, sc); return { p, r: Math.max(sc.x, sc.y) * 1.9 + 0.5 }; });
  const nearCols = colliders.filter((o) => new THREE.Vector3(o.x, o.y, o.z).distanceTo(tipP) < L * 0.4 + o.r);
  const wantInk = Math.min(6000, opts.hairs * 6);
  for (let t = 0; t < wantInk * 60 && inkPts.length < wantInk; t++) {
    const u = (uMu - 0.1) + irng.next() * (1.12 - (uMu - 0.1));
    const c = u <= 1 ? curve.getPointAt(u) : tipP.clone().addScaledVector(tipT, (u - 1) * L), tan = u <= 1 ? curve.getTangentAt(u) : tipT;
    const s1 = new THREE.Vector3().crossVectors(tan, up).normalize(), s2 = new THREE.Vector3().crossVectors(s1, tan);
    const a = irng.range(0, Math.PI * 2), rr = Math.sqrt(irng.next()) * (R + 24);
    const p = c.clone().addScaledVector(s1, Math.cos(a) * rr).addScaledVector(s2, Math.sin(a) * rr);
    if (Math.abs(p.clone().sub(c).dot(viewDir)) > 3) continue;
    const lim = u > 1 ? -1 : u >= uMu ? R * taper(u) + MU + 0.9 : R + 0.4;
    if (u <= 1 && rr < lim) continue;
    if (p.distanceTo(tipP) < MU + 1.5) continue;
    if (cells.some((cc) => cc.p.distanceTo(p) < cc.r)) continue;
    if (nearCols.some((o) => p.distanceTo(new THREE.Vector3(o.x, o.y, o.z)) < o.r * 1.12)) continue;
    inkPts.push(new THREE.Matrix4().makeTranslation(p.x, p.y, p.z));
  }
  const im = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  im.colorNode = vec3(0.10, 0.095, 0.09); im.opacityNode = uInk.mul(0.9);
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.6, 0), im, Math.max(1, inkPts.length)); inkPts.forEach((mx, i) => mesh.setMatrixAt(i, mx)); mesh.count = inkPts.length; mesh.name = 'india_ink'; mesh.frustumCulled = false; mesh.renderOrder = 3; group.add(mesh); ink = mesh; inkN = inkPts.length;
  };
  /** 根を横から見られる、すき間の多い向き（紹介カードのカメラ用） */
  // 2026-12-03：光線の先が空いているだけでなく、カメラのまわり（視野の横）も粒から離れている所を選ぶ。目標の位置の前後も探す
  const clearance = (p: THREE.Vector3) => { let m = Infinity; for (const o of colliders) m = Math.min(m, p.distanceTo(new THREE.Vector3(o.x, o.y, o.z)) - o.r * 1.2); return m; };
  const viewFrom = (u0: number, dist: number) => {
    let best = -Infinity, out = curve.getPointAt(u0), look = out.clone();
    for (let du = -3; du <= 3; du++) {
      const u = THREE.MathUtils.clamp(u0 + du * 0.04, 0.05, 0.97);
      const c = curve.getPointAt(u), tan = curve.getTangentAt(u), s1 = new THREE.Vector3().crossVectors(tan, up).normalize(), s2 = new THREE.Vector3().crossVectors(s1, tan);
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2, nrm = s1.clone().multiplyScalar(Math.cos(a)).addScaledVector(s2, Math.sin(a));
        const l = Math.min(reach(c.clone().addScaledVector(nrm, R), nrm, dist, 1.35), dist);
        // カメラは常に dist だけ離す。あいだの粒は、紹介カードを開いている間だけ隠す（world.hideAlong）。すき間の多い向きを選ぶのは、隠す粒を少なくするため
        const p = c.clone().addScaledVector(nrm, R + dist).addScaledVector(tan, dist * 0.25);
        const sc = l * 2 + Math.min(clearance(c.clone().addScaledVector(nrm, R + l * 0.6)), 10) - Math.abs(du) * 2;
        if (sc > best) { best = sc; out = p; look = c.clone().addScaledVector(nrm, R * 0.6); }
      }
    }
    return { pos: out, look };
  };
  return { group, curve, radius: R, hairCount: k, viewFrom, /** 根毛の [根元 x,y,z, 向き x,y,z, 長さ]（カメラが根毛にさえぎられない向きを選ぶため） */ hairSegs: () => Array.from({ length: k }, (_, i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], dir[i * 3], dir[i * 3 + 1], dir[i * 3 + 2], len[i]]).filter((_, i) => hu[i] <= uZone.value - 0.01), get inkCount() { return inkN; }, /** 墨汁（0〜1）。view はカメラの位置と見る点（ピントの面の向きを決める） */ setInk(v: number, view?: { pos: THREE.Vector3; look: THREE.Vector3 }) { if (v > 0 && !ink && view) buildInk(view.pos.clone().sub(view.look).normalize()); uInk.value = v; if (ink) ink.visible = v > 0.001; }, /** 0＝痩せた状態（根毛が短い）〜 1＝豊かな状態 */ setGrow(v: number) { uGrow.value = v; }, /** 根毛の生える所（0＝はじめ 〜 1＝根が伸びたあと） */ setZone(v: number) { uZone.value = THREE.MathUtils.lerp(ZONE0, ZONE1, v); }, zoneU: (v: number) => THREE.MathUtils.lerp(ZONE0, ZONE1, v) };
}
