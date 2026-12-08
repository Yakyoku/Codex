// ステージ2 の生き物：アカントアメーバ（粒の表面をはう）と、アクロベロイデス（細菌を食べる線虫。くねって進む）。
// モデルは assets/blender/creatures/acanthamoeba.py・acrobeloides.py。GLB は +Y が上、−Z が前、1 単位 = 10 µm（世界と同じ）。
// 形・色・動きの根拠は Docs/REFERENCE/species/acanthamoeba.md・acrobeloides.md（△ は仮の値）。
import * as THREE from 'three/webgpu';
import { vec3, float, mix, pow, oneMinus, saturate, dot, normalView, positionViewDirection, smoothstep, positionLocal, sin, uniform, vertexColor, mx_noise_float } from 'three/tsl';
import { loadGLB } from '../core/assets';
import type { World } from '../game/world';

export interface Dwellers { group: THREE.Group; update(dt: number, t: number): void; spots(): number[][]; counts: { amoeba: number; nematode: number; cysts: number; stalled: number }; /** 線虫の行き先（道の上の位置 0〜1）。null なら持ち場を往復 */ goal: number | null; /** 線虫の道の上の位置 */ wormU(): number[] }

const rimOf = () => pow(oneMinus(saturate(dot(normalView, positionViewDirection).abs())), 1.6);

/** 無色で半透明。輪郭だけがはっきり暗い（明視野の顕微鏡の見え方） */
export function clearMat(col: [number, number, number], face: number, edge: number, opts: { hyaline?: boolean; speck?: number; bend?: ReturnType<typeof makeBend>; pump?: boolean; wideRim?: boolean } = {}) {
  const m = new THREE.MeshPhysicalNodeMaterial({ transparent: true, depthWrite: false, side: THREE.FrontSide });
  const rim = rimOf();
  // ライトに強く照らされるので、色は暗めに置く（無色で、背景がすけて見える）
  const k0 = 0.42; let c = mix(vec3(col[0] * k0, col[1] * k0, col[2] * k0), vec3(col[0] * 0.14, col[1] * 0.14, col[2] * 0.13), smoothstep(0.45, 0.95, rim));
  // wideRim：細い管（線虫）は、ふちの帯が画面で細くなりすぎるので、暗いふちの幅を広げる
  if (opts.wideRim) c = mix(vec3(col[0] * k0, col[1] * k0, col[2] * k0), vec3(col[0] * 0.08, col[1] * 0.08, col[2] * 0.075), smoothstep(0.15, 0.7, rim));
  let op = opts.wideRim ? mix(float(face), float(edge), smoothstep(0.1, 0.65, rim)) : mix(float(face), float(edge), smoothstep(0.35, 0.95, rim));
  if (opts.speck) { const s = smoothstep(0.55, 0.9, mx_noise_float(positionLocal.mul(22.0)).add(0.5)); c = c.mul(oneMinus(s.mul(0.25))); op = op.add(s.mul(opts.speck)); }
  // 進む側の透明な仮足（頂点色 G）は、さらに薄い
  if (opts.hyaline) op = op.mul(oneMinus(vertexColor().g.mul(0.55)));
  // 2026-12-07：半透明の土粒の中で生き物が背景にとけていたので、位相差の顕微鏡で見える「明るい光の輪（ハロー）」のように、暗いふちのすぐ内側を少し光らせる
  // 2026-12-08：細い線虫と小さなニトロソスピラは、それでも背景にとけると言われたので、wideRim のものは光の輪を強める
  const halo = smoothstep(0.15, 0.4, rim).mul(smoothstep(0.75, 0.45, rim)).mul(opts.wideRim ? 1.25 : 0.7);
  m.colorNode = c; m.opacityNode = op; m.roughnessNode = float(0.5); m.metalnessNode = float(0); m.emissiveNode = vec3(...col).mul(0.02).add(vec3(...col).mul(halo)); m.specularIntensityNode = float(0.4);
  if (opts.bend) m.positionNode = opts.pump ? opts.bend.pumpNode : opts.bend.node;
  return m;
}

/** 線虫のくねり：頭（−Z）から尾（+Z）へ送る波。体の長さは変えない（仕様書）。
 *  波の長さは体長の 0.65 倍、振れ幅は体長の 12%（全体で ±2.4 単位）、1 秒に 0.4 回（いずれも仮の値 △。C. elegans の値を体長で縮めた） */
function makeBend() {
  const t = uniform(0), amp = uniform(1);
  const k = (2 * Math.PI) / (0.65 * 40);
  const z = positionLocal.z;
  const head = smoothstep(-20.0, -14.0, z).mul(0.6).add(0.4);
  const x = sin(z.mul(k).sub(t.mul(2 * Math.PI * 0.4))).mul(2.4).mul(amp).mul(head);
  // 食べるときは、食道の終わりの球（前から約 112µm、模型の z = −8.8）が脈打つ。1 秒に 2 回は仮の値（△。本種の値は未確認）
  const pump = uniform(1);
  const bulb = sin(t.mul(2 * Math.PI * 2)).max(0).mul(0.22).mul(pump).mul(z.add(8.8).div(0.7).pow(2).negate().exp()).add(1);
  return { t, amp, pump, node: positionLocal.add(vec3(x, 0, 0)), pumpNode: vec3(positionLocal.x.mul(bulb), positionLocal.y.mul(bulb), positionLocal.z).add(vec3(x, 0, 0)) };
}

export async function buildDwellers(base: string, world: World, opts: { lod: 0 | 1; amoebae: number; nematodes: number }): Promise<Dwellers> {
  const group = new THREE.Group(); group.name = 'dwellers';
  const [ga, gn] = await Promise.all([loadGLB(base, 'models/creatures/acanthamoeba.glb'), loadGLB(base, 'models/creatures/acrobeloides.glb')]);
  const other = `_LOD${1 - opts.lod}`;
  // 2026-12-04：GLB は容量を減らすため座標を -1〜1 の整数に縮め、部品ごとの拡大・移動で元の大きさに戻している（meshopt の量子化）。
  // 線虫のくねり（makeBend）は体の座標（頭 z=-20 〜 尾 z=+20）で計算するので、読み込み時に小数の座標へ戻し、部品の拡大・移動を形に焼きこむ
  // （これをしないと、横の振れ幅が約 20 倍になり、体がのこぎりの歯のように折れて見えた）
  gn.scene.updateMatrixWorld(true);
  gn.scene.traverse((o) => {
    const me = o as THREE.Mesh; if (!me.isMesh) return;
    const g = me.geometry.clone();
    for (const name of Object.keys(g.attributes)) { const a = g.attributes[name]; if (!a.normalized && a.array instanceof Float32Array) continue; const f = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) f[i * a.itemSize + c] = a.getComponent(i, c); g.setAttribute(name, new THREE.BufferAttribute(f, a.itemSize)); }
    g.applyMatrix4(me.matrix); me.geometry = g; me.position.set(0, 0, 0); me.quaternion.identity(); me.scale.set(1, 1, 1); me.updateMatrix();
  });
  // ---- アカントアメーバ ----
  // 2026-12-07：アメーバと線虫が同じ灰白色だったので、図鑑と同じ色味を少しだけつける（アメーバ＝あたたかい灰色、線虫＝うすいクリーム色）
  const aBody = clearMat([0.84, 0.81, 0.70], 0.1, 0.75, { hyaline: true, speck: 0.12 });
  const aSpine = clearMat([0.62, 0.62, 0.6], 0.3, 0.6);
  const aVac = clearMat([0.67, 0.66, 0.61], 0.3, 0.75);
  const aGran = clearMat([0.5, 0.5, 0.47], 0.55, 0.85);
  const aCv = clearMat([0.95, 0.95, 0.95], 0.05, 0.55);
  // 核：明視野では、うす明るい丸いすき間に輪郭が見える。そのまん中に濃く大きな核小体（アカントアメーバの見分けどころ。Khan 2006 ほか）
  const aNuc = clearMat([0.9, 0.9, 0.88], 0.1, 0.6);
  // 核小体は光をよく吸う濃い粒。照明のつやで白く飛ばないよう、光を受けない材質で濃い色のまま置く
  const aNucleolus = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }); aNucleolus.colorNode = vec3(0.16, 0.15, 0.13); aNucleolus.opacityNode = mix(float(0.8), float(0.95), rimOf());
  const nucleolusGeo = new THREE.SphereGeometry(1, 14, 10);
  const cWall = clearMat([0.85, 0.85, 0.82], 0.04, 0.7);
  const cInner = clearMat([0.37, 0.37, 0.35], 0.12, 0.95);
  const cCell = clearMat([0.72, 0.72, 0.69], 0.45, 0.85, { speck: 0.2 });
  const bacGeo = new THREE.CapsuleGeometry(0.045, 0.22, 3, 8).rotateX(Math.PI / 2); const bacMat = clearMat([0.58, 0.52, 0.40], 0.6, 0.95);
  const fvGeo = new THREE.SphereGeometry(1, 16, 12); const fvMat = clearMat([0.92, 0.92, 0.9], 0.04, 0.7);
  const near = world.colliders.filter((c) => c.r > 3 && world.distToPath(new THREE.Vector3(c.x, c.y, c.z)) < 14);
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  type Amoeba = { root: THREE.Object3D; active: THREE.Mesh[]; cyst: THREE.Object3D[]; morph: THREE.Mesh[]; cv: THREE.Object3D | null; c: { x: number; y: number; z: number; r: number }; n: THREE.Vector3; head: THREE.Vector3; ph: number; enc: number; cell: number; bac: THREE.Mesh };
  const amoebae: Amoeba[] = [];
  for (let k = 0; k < opts.amoebae && near.length; k++) {
    const c = near[Math.floor(rnd() * near.length)];
    const n = new THREE.Vector3(rnd() - 0.5, 0.6 + rnd() * 0.6, rnd() - 0.5).normalize();
    const head = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(n).normalize();
    const root = ga.scene.clone(true); const active: THREE.Mesh[] = [], cyst: THREE.Object3D[] = [], morph: THREE.Mesh[] = []; let cv: THREE.Object3D | null = null;
    root.traverse((o) => {
      const me = o as THREE.Mesh; if (!me.isMesh) return; const nm = me.name;
      // 下で核に足す核小体は、この見回りの途中で子として現れるので、ほかの部品と取りちがえないよう、何も変えずに飛ばす
      if (nm === 'acanthamoeba_nucleolus') return;
      me.frustumCulled = false; me.renderOrder = 7;
      if (nm.endsWith(other)) { me.visible = false; return; }
      if (nm.startsWith('acanthamoeba_body')) { me.material = aBody; me.renderOrder = 9; active.push(me); morph.push(me); }
      else if (nm === 'acanthamoeba_spines') { me.material = aSpine; active.push(me); morph.push(me); }
      else if (nm === 'acanthamoeba_vacuoles') { me.material = aVac; active.push(me); }
      else if (nm === 'acanthamoeba_granules') { me.material = aGran; active.push(me); }
      else if (nm === 'acanthamoeba_cv') { me.material = aCv; active.push(me); cv = me; }
      else if (nm === 'acanthamoeba_nucleus') {
        me.material = aNuc; me.renderOrder = 10; active.push(me);
        const bb = new THREE.Box3().setFromBufferAttribute(me.geometry.attributes.position as THREE.BufferAttribute), sz = bb.getSize(new THREE.Vector3());
        const nl = new THREE.Mesh(nucleolusGeo, aNucleolus); nl.name = 'acanthamoeba_nucleolus'; nl.position.copy(bb.getCenter(new THREE.Vector3())); nl.scale.copy(sz).multiplyScalar(0.24); nl.renderOrder = 11; nl.frustumCulled = false; me.add(nl);
      }
      else if (nm === 'acanthamoeba_cyst_outer') { me.material = cWall; me.renderOrder = 9; cyst.push(me); }
      else if (nm === 'acanthamoeba_cyst_inner') { me.material = cInner; cyst.push(me); }
      else { me.material = cCell; cyst.push(me); }
    });
    // 食べる細菌（棒の形、太さ約 0.9µm × 長さ約 3µm）。進む先にいる細菌に仮足をかぶせ、包みこんで食胞にし、体の奥で消化する（仕様書）
    const bac = new THREE.Mesh(bacGeo, bacMat); bac.renderOrder = 8; bac.frustumCulled = false; root.add(bac);
    // 食胞：包みこまれた細菌のまわりにできる、水を含んだ透明な袋（食作用。Khan 2006）。包みはじめにふくらみ、奥へ運ばれながら小さくなる
    const fv = new THREE.Mesh(fvGeo, fvMat); fv.renderOrder = 8; fv.frustumCulled = false; fv.visible = false; bac.add(fv);
    group.add(root);
    amoebae.push({ bac, root, active, cyst, morph, cv, c, n, head, ph: rnd() * 10, enc: 0, cell: world.cellAt(new THREE.Vector3(c.x, c.y, c.z).addScaledVector(n, c.r)) });
  }
  // ---- アクロベロイデス ----
  type Worm = { root: THREE.Object3D; bend: ReturnType<typeof makeBend>; u0: number; span: number; u: number; dir: number; ph: number; wt: number; stalled: boolean; off: THREE.Vector3 };
  const worms: Worm[] = [];
  for (let k = 0; k < opts.nematodes; k++) {
    const bend = makeBend();
    // 明視野で見る線虫は、体のふちがくっきり暗い 2 本の線になる（本物の写真）。ふちを濃く、体もわずかに濃くして、まわりの粒から浮かせる
    const body = clearMat([0.90, 0.87, 0.76], 0.12, 0.97, { bend, wideRim: true });
    const ph = clearMat([0.76, 0.76, 0.73], 0.25, 0.75, { bend, pump: true });
    const gut = clearMat([0.62, 0.58, 0.50], 0.45, 0.85, { bend, speck: 0.15 });
    const gr = clearMat([0.52, 0.48, 0.40], 0.7, 0.9, { bend });
    const egg = clearMat([0.80, 0.79, 0.74], 0.25, 0.8, { bend });
    const root = gn.scene.clone(true);
    root.traverse((o) => {
      const me = o as THREE.Mesh; if (!me.isMesh) return; const nm = me.name;
      // 下で核に足す核小体は、この見回りの途中で子として現れるので、ほかの部品と取りちがえないよう、何も変えずに飛ばす
      if (nm === 'acanthamoeba_nucleolus') return;
      me.frustumCulled = false; me.renderOrder = 7;
      if (nm.endsWith(other)) { me.visible = false; return; }
      if (nm.startsWith('acrobeloides_body') || nm === 'acrobeloides_lips') { me.material = body; me.renderOrder = 9; }
      else if (nm === 'acrobeloides_pharynx') me.material = ph;
      else if (nm === 'acrobeloides_intestine') me.material = gut;
      else if (nm === 'acrobeloides_gut') me.material = gr;
      else me.material = egg;
    });
    const u0 = 0.2 + 0.55 * (k + 0.5) / Math.max(1, opts.nematodes);
    group.add(root); worms.push({ root, bend, u0, span: 0.12, u: u0 + 0.12 * (rnd() - 0.5), dir: 1, ph: rnd() * 5, wt: 0, stalled: false, off: new THREE.Vector3(rnd() - 0.5, -1.2, rnd() - 0.5).multiplyScalar(1.5) });
  }
  const counts = { amoeba: amoebae.length, nematode: worms.length, cysts: 0, stalled: 0 };
  const probe = new THREE.Vector3(), DRY = 0.3; let goal: number | null = null;
  const fwd = new THREE.Vector3(0, 0, -1), xA = new THREE.Vector3(), zA = new THREE.Vector3(), basis = new THREE.Matrix4();
  return {
    group, counts,
    get goal() { return goal; }, set goal(v: number | null) { goal = v; }, wormU: () => worms.map((w) => +w.u.toFixed(3)),
    spots: () => [...amoebae.map((a) => [...a.root.position.toArray(), ...a.n.toArray()]), ...worms.map((w) => [...w.root.position.toArray(), ...new THREE.Vector3(0, 0, -1).applyQuaternion(w.root.quaternion).toArray()])],
    update(dt, t) {
      let cysts = 0;
      for (const a of amoebae) {
        // 区画が乾くと、はうのをやめて丸くなり、殻（シスト）にこもる。水が戻ると殻を出る（かかる時間は未確認。ゲームでは数秒）
        const wet = world.grid.cells[a.cell]?.water ?? 1;
        a.enc += ((wet < 0.3 ? 1 : 0) - a.enc) * (1 - Math.exp(-dt * 0.8));
        const isCyst = a.enc > 0.5; if (isCyst) cysts++;
        for (const m of a.active) m.visible = !isCyst; for (const m of a.cyst) m.visible = isCyst; if (isCyst) a.bac.visible = false;
        // はう：毎秒約 0.8µm（0.08 単位。実際の速さの上のほう）で、粒の表面に沿って進む。仮足を流し出しては体が追いつく（周期 8 秒。△）
        if (!isCyst) {
          a.n.addScaledVector(a.head, (0.08 * dt) / (a.c.r * (1.08 / 0.9))).normalize(); a.head.addScaledVector(a.n, -a.head.dot(a.n)).normalize();
          a.head.applyAxisAngle(a.n, Math.sin(t * 0.13 + a.ph) * 0.02 * dt * 10);
          const f = 0.5 - 0.5 * Math.cos(t * ((2 * Math.PI) / 8) + a.ph);
          for (const m of a.morph) if (m.morphTargetInfluences) m.morphTargetInfluences[0] = f;
          // 16 秒で 1 回：進む先で待つ → 仮足がかぶさる → 食胞になって奥へ運ばれ、小さくなって消える（消化の時間は早回し）
          const p = (t / 16 + a.ph / 6.28) % 1, sm = (x: number) => x * x * (3 - 2 * x);
          const z = p < 0.45 ? -2.15 : p < 0.6 ? -2.15 + 0.75 * sm((p - 0.45) / 0.15) : -1.4 + 1.0 * sm((p - 0.6) / 0.4);
          a.bac.position.set(p < 0.6 ? 0.05 * Math.sin(t * 3 + a.ph) : 0.25 * sm((p - 0.6) / 0.4), 0.05, z);
          a.bac.rotation.y = 0.4 * Math.sin(a.ph + p * 2); a.bac.scale.setScalar(p < 0.6 ? 1 : 1 - 0.65 * sm((p - 0.6) / 0.4)); a.bac.visible = p < 0.96;
          { const fvK = p < 0.5 ? 0 : p < 0.6 ? sm((p - 0.5) / 0.1) : 1; const fv = a.bac.children[0]; fv.visible = fvK > 0.02; fv.scale.set(0.11, 0.11, 0.2).multiplyScalar(fvK); }
          // 収縮胞（2026-12-05、自己評価「キャラクター」）：水をためてゆっくりふくらみ、いっぱいになると 1.5 秒ほどで一気にしぼんで水を外へ出す（Siddiqui & Khan 2012 はくり返すことのみ。
          // 周期は未確認なので、仕様書のモデル値 20〜60 秒 △ を個体ごとに変える）。いちばん小さい時もわずかに残す
          if (a.cv) { const P = 20 + 40 * ((a.ph * 7.31) % 1), q = ((t + a.ph * 3) % P) / P, out = 1.5 / P;
            const k = q < 1 - out ? Math.pow(q / (1 - out), 0.8) : 1 - sm((q - (1 - out)) / out); a.cv.scale.setScalar(0.12 + 0.88 * k); }
        }
        // 2026-12-04：当たり判定の球は見た目の粒の 9 割（world.ts）。見た目の表面（ゆがみ ±12% の上側）に置かないと、粒の中に埋まって見えない（microbes2.ts と同じ）
        a.root.position.set(a.c.x, a.c.y, a.c.z).addScaledVector(a.n, a.c.r * (1.08 / 0.9) + (isCyst ? 0.8 : 0.1));
        // 体の上（+Y）を粒の外向き、前（−Z）を進む向きに
        zA.copy(a.head).negate(); xA.crossVectors(a.n, zA); basis.makeBasis(xA, a.n, zA); a.root.quaternion.setFromRotationMatrix(basis);
      }
      counts.cysts = cysts;
      counts.stalled = worms.filter((w) => w.stalled).length;
      for (const w of worms) {
        // 進む：毎秒約 5 単位（50µm。仮の値 △）で、ひらけた通り道（水の膜のつながる所）に沿って進み、端で向きを変える
        // 区域 2（GDD 10.3.1 の 4）：線虫は水の膜の中しか泳げない。いる所が乾いていれば止まり（くねりも止める）、
        // 先が乾いていれば引き返す。水をまいて道がつながると、その先へ進める
        // 区域 2（GDD 10.3.1 の 2）：goal があると、細菌の集まりのある所（道の上の位置 goal）へ向かう（細菌を食べる線虫は、細菌の出す物質に寄っていく）。
        // 乾いた所にぶつかったら、その手前で待つ。着いたら、そのまわりを往復する
        const wetAt = (u: number) => world.grid.cells[world.cellAt(world.path.getPointAt(Math.min(0.99, Math.max(0.01, u)), probe).add(w.off))].water >= DRY;
        if (!wetAt(w.u)) {
          w.stalled = true; world.path.getPointAt(w.u, w.root.position).add(w.off); w.root.quaternion.setFromUnitVectors(fwd, world.path.getTangentAt(w.u).multiplyScalar(w.dir)); continue;
        }
        w.stalled = false; w.wt += dt; w.bend.t.value = w.wt + w.ph;
        const lo = goal !== null ? goal - 0.03 : w.u0 - w.span / 2, hi = goal !== null ? goal + 0.03 : w.u0 + w.span / 2, inside = w.u >= lo && w.u <= hi;
        if (w.u < lo) w.dir = 1; else if (w.u > hi) w.dir = -1;
        const u1 = Math.min(0.99, Math.max(0.01, w.u + (dt * 5 * w.dir) / world.path.getLength()));
        if (!wetAt(u1)) { if (inside) w.dir = -w.dir; } else w.u = u1;
        if (inside) { if (w.u > hi) { w.u = hi; w.dir = -1; } else if (w.u < lo) { w.u = lo; w.dir = 1; } }
        const u = w.u;
        world.path.getPointAt(u, w.root.position).add(w.off);
        const hd = world.path.getTangentAt(u).multiplyScalar(w.dir);
        w.root.quaternion.setFromUnitVectors(fwd, hd);
      }
    },
  };
}
