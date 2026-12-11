// トウキョウチョウメイムシ（Paramacrobiotus metropolitanus）。モデルは assets/blender/creatures/tardigrade.py。
// GLB は −Z が前、+Y が上、1 単位 = 10 µm（体長 約 56）。シェイプキー：tun（乾眠の樽）、walk_a〜f（歩き）。
// 見た目（写真で確認）：乳白色がかった青白い半透明の体（#B6BED4）に、腸の中身の橙褐色（#DDC8C0）が透け、丸い貯蔵細胞がたくさん見える。眼はない。
import * as THREE from 'three/webgpu';
import { attribute, dot, float, mix, mx_noise_float, normalView, oneMinus, positionLocal, positionViewDirection, pow, saturate, sin, smoothstep, vec3 } from 'three/tsl';
import { loadGLB, loadTexture } from '../core/assets';
import type { World } from './world';

export interface Tardigrade { group: THREE.Group; update(dt: number, t: number): void; active(): boolean; target(): { p: THREE.Vector3; r: number } | null; }

export async function buildTardigrade(base: string, world: World, lod: 0 | 1): Promise<Tardigrade> {
  const [gltf] = await Promise.all([loadGLB(base, 'models/creatures/tardigrade.glb'), loadTexture(base, 'models/creatures/tardigrade_na.webp')]);
  const L = `_LOD${lod}`;
  const vc = attribute('color', 'vec4');
  // 体：半透明。縁ほど白く濃く、中央は透ける。中に丸い貯蔵細胞の模様
  const body = new THREE.MeshPhysicalNodeMaterial({ transparent: true, depthWrite: false });
  // 持ち主の資料と顕微鏡写真：黄褐色がかった半透明の体（#A5926C）。体節ごとのしわが細い線で見え、
  // 中に黄褐色の粒々の貯蔵細胞のかたまりが透ける。脚は短く太く、先に灰白色の鉤爪
  { const rim = pow(oneMinus(saturate(dot(normalView, positionViewDirection))), 1.6);
    const claw = vc.g;
    const clump = smoothstep(0.1, 0.45, mx_noise_float(positionLocal.mul(3.0)).add(0.2));
    const grain = smoothstep(0.55, 0.85, mx_noise_float(positionLocal.mul(60.0)).add(0.5));
    const fold = smoothstep(0.75, 0.98, sin(positionLocal.z.mul(14.0)).abs());   // 体節の境の細いしわ
    // 2026-11-26：本物の写真と並べると、中の粒のかたまりがもっと濃く（暗い黄褐色〜こげ茶）、体じゅうにぎっしり見える
    let col = mix(vec3(0.44, 0.37, 0.22), vec3(0.22, 0.16, 0.06), clump.mul(0.9));
    col = mix(col, vec3(0.10, 0.075, 0.03), grain.mul(clump.mul(0.7).add(0.3)).mul(0.75));
    col = mix(col, vec3(0.16, 0.13, 0.08), fold.mul(0.45).add(smoothstep(0.55, 0.9, rim).mul(0.7)).min(0.85));
    body.colorNode = mix(col, vec3(0.14, 0.12, 0.09), claw);   // 鉤爪：写真では細く暗い（灰褐色の硬いクチクラ）
    body.roughnessNode = float(0.4); body.metalnessNode = float(0); body.clearcoat = 0.3; body.clearcoatRoughness = 0.3;
    body.opacityNode = mix(mix(float(0.6), float(0.95), rim).max(clump.mul(0.55)).max(clump.mul(grain).mul(0.9)), float(0.9), claw);
    body.emissiveNode = col.mul(0.18).mul(oneMinus(claw)); }
  // 中身：口の管と咽頭（硬い部分）は明るい灰、腸は橙褐色
  const inner = new THREE.MeshStandardNodeMaterial();
  { const hard = vc.g; inner.colorNode = mix(vec3(0.20, 0.17, 0.07), vec3(0.42, 0.40, 0.34), smoothstep(0.5, 0.9, hard)); inner.roughnessNode = float(0.6); }   // 腸は食べたもので暗い緑褐色
  const meshes: THREE.Mesh[] = [];
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh; if (!m.isMesh) return;
    if (!m.name.endsWith(L)) { m.visible = false; return; }
    m.material = m.name.startsWith('tardigrade_body') ? body : inner; m.renderOrder = m.name.startsWith('tardigrade_body') ? 7 : 6; m.frustumCulled = false; meshes.push(m);
  });
  const group = new THREE.Group(); group.add(gltf.scene); group.name = 'tardigrade';
  // 空洞の底に置く
  const C = world.cavern.center.clone(); const floorY = C.y - world.cavern.radius * 0.78;   // 空洞の底（まわりの粒の上）
  group.position.set(C.x, floorY, C.z);
  const cellIdx = world.cellAt(C);
  let wake = 0, walkPh = 0, ang = 0, feedT = 0, nextFeed = 7, feedW = 0;
  // 歩きのコマ。2026-12-11 に 4 つ→6 つ（脚どうしの 1/3 周期のずれを表すため。assets/blender/creatures/tardigrade.py）
  const KEYS = ['walk_a', 'walk_b', 'walk_c', 'walk_d', 'walk_e', 'walk_f'];
  const NK = KEYS.length;
  // 口（体の前の端の腹寄り。GLB は −Z が前）から、いちばん近い粒（当たり判定の球）の表面までの距離
  const bodyMesh = meshes.find((m) => m.name.startsWith('tardigrade_body')) ?? meshes[0];
  bodyMesh.geometry.computeBoundingBox(); const mbb = bodyMesh.geometry.boundingBox!;
  const mouthL = new THREE.Vector3((mbb.min.x + mbb.max.x) / 2, mbb.min.y + (mbb.max.y - mbb.min.y) * 0.3, mbb.min.z), mw = new THREE.Vector3();
  const mouthToGrain = () => { group.updateMatrixWorld(true); bodyMesh.localToWorld(mw.copy(mouthL)); let d = Infinity; for (const c of world.colliders) d = Math.min(d, Math.hypot(mw.x - c.x, mw.y - c.y, mw.z - c.z) - c.r); return d; };
  const setKeys = (tun: number, ph: number) => {
    for (const m of meshes) {
      const d = m.morphTargetDictionary!, inf = m.morphTargetInfluences!; inf.fill(0);
      const x = ((ph % NK) + NK) % NK, i = Math.floor(x), f = x - i, w = 1 - tun;
      inf[d[KEYS[i]]] = (1 - f) * w; inf[d[KEYS[(i + 1) % NK]]] = f * w; inf[d['tun']] = tun;
    }
  };
  setKeys(1, 0);
  return {
    group,
    active: () => wake > 0.8,
    // 見せる位置：空洞の中、道の側の少し上から見下ろす
    // 2026-11-26：前は空洞の端から見下ろしていたので、お尻と腹ばかりが見えていた。本物の写真と同じく、横から（少し上から）見る
    target: () => { const head = new THREE.Vector3(0, 0, -1).applyQuaternion(group.quaternion).setY(0).normalize(); const side = new THREE.Vector3(-head.z, 0, head.x);
      const toPath = world.path.getPointAt(0.5).sub(C).setY(0).normalize(); if (side.dot(toPath) < 0) side.negate();   // 道の側の横から
      // 2026-12-05：48 先からだと、体長 56 の体が画面の幅いっぱいになり、紹介の板に頭が隠れていた。78 先（少し上）から、体全体が左半分に入るように見る
      return { p: group.position.clone().add(new THREE.Vector3(0, 7, 0)), r: 24, view: group.position.clone().addScaledVector(side, 78).add(new THREE.Vector3(0, 20, 0)) }; },
    update(dt) {
      const c = world.grid.cells[cellIdx];
      // 水が戻ると、乾眠の樽から元の姿に戻る（実際は数十分〜数時間。ゲームでは早回し）
      const target = c.water > 0.45 ? 1 : 0; wake += Math.sign(target - wake) * Math.min(Math.abs(target - wake), dt * 0.12);
      const ss = (a: number, b: number, x: number) => { const k = Math.max(0, Math.min(1, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
      const tun = 1 - ss(0.1, 0.9, wake);
      if (wake > 0.9) {
        // ゆっくり歩く：1 周期（約 1.6 秒）で約 9.4 単位進む。空洞の底を大きな円を描いて歩く
        // ときどき立ち止まり、頭を下げて口を粒の表面に当て、食べる（口の管と咽頭で吸い込む。本物の動画でよく見られるしぐさ）
        // 2026-12-11（評価観点「動き」の 23 物とのやりとり）：食べるとき、口からいちばん近い粒の表面まで中央値 約 100µm、遠いと 900µm もあり、何もない所で食べていた（scripts/check-feed.mjs）。
        // 食べる時刻になっても、口が粒の表面から 30µm（3 単位）以内に来るまで歩き続け、来たら止まって食べる
        nextFeed -= dt; if (nextFeed <= 0 && feedT <= 0 && mouthToGrain() < 3) { feedT = 3.5 + Math.random() * 2; nextFeed = 8 + Math.random() * 6; }
        if (feedT > 0) feedT -= dt;
        feedW += ((feedT > 0 ? 1 : 0) - feedW) * (1 - Math.exp(-dt * 3));
        // 確かめ用（scripts/check-feed.mjs）：食べているかどうかの重み
        group.userData.feedW = feedW;
        // 2026-12-09（評価観点「動き」の 1 歩き）：脚は 1.6 秒で 1 歩、接地中の脚先は体に対して約 70µm 後ろへ動くのに、体は 1 歩で約 13µm しか進まず、脚先が地面の上を滑っていた（scripts/check-motion.mjs）。
        // 1 歩を約 4.5 秒にし、体の速さ（約 22µm/秒）を接地中の脚先の動きに合わせる。円は空洞の底に収まる範囲で少し大きくする（半径の 1.2 割→1.6 割。3 割にすると粒の中に入った）
        // 2026-12-11（評価観点「動き」）：体の速さが体長の 0.05 倍/秒で、本物のゆっくり歩き（体長の 約 0.1〜0.5 倍/秒。Nirody et al. 2021）より遅かった。脚の 1 歩の速さと体の速さを同じ割合（2 倍）で上げ、脚先が滑らないまま体長の 約 0.1 倍/秒にする
        const R = world.cavern.radius * 0.16, vWalk = 4.4;
        // 1 周期 約 2.3 秒のまま（コマが 6 つになったので、1 秒に進むコマの数を 1.76×6/4 にする）
        walkPh += dt * 2.64 * (1 - feedW); ang += dt * (vWalk / R) * (1 - feedW);
        const pump = Math.sin(performance.now() / 1000 * 2 * Math.PI * 2.2) * 0.35 * feedW;   // 咽頭のポンプ（毎秒 約 2 回）に合わせて、頭が小さく前後する
        group.position.set(C.x + Math.cos(ang) * R, floorY - feedW * 0.8, C.z + Math.sin(ang) * R);
        group.rotation.set(0, -ang + Math.PI, 0);   // 進む向き（円の接線）へ頭を向ける
        group.rotateX(-0.16 * feedW); group.translateZ(-pump);
      }
      setKeys(tun, walkPh);
    },
  };
}
