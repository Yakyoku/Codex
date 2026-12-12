import * as THREE from 'three/webgpu';
import { loadGLB } from '../core/assets';
import { tsl } from '../core/tsl';
const { positionLocal, vertexColor, color, float, pow, saturate, dot, normalView, positionViewDirection, mix, vec3, positionView, viewZToPerspectiveDepth, cameraNear, cameraFar, uv, sin, abs, fract, smoothstep, bumpMap, time, min, uniform, vec2, length, step } = tsl;

/** 主人公（ナノスーツの潜行士）。継ぎ目のない体を、ボーン（骨）で曲げて動かす。
 *  ボーンの向き（ねじれ）に左右されないよう、「体の向きを基準にした軸」で回す：
 *    bone.quaternion = R(親の空間に直した軸, 角度) × 安静時の回転
 *  動きはすべて「ばね」で目標へ追従させ、急に切り替わらないようにする（なめらかさ・遅れて付いてくる動き）。 */
const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
interface BoneRig { bone: THREE.Object3D; rest: THREE.Quaternion; ax: THREE.Vector3; ay: THREE.Vector3; az: THREE.Vector3; }
/** 2次のばね（少しだけ行き過ぎて戻る、やわらかい追従） */
class Spring {
  v = 0; vel = 0;
  constructor(public k = 90, public damp = 0.8) {}
  step(target: number, dt: number) {
    const c = 2 * Math.sqrt(this.k) * this.damp; const n = Math.max(1, Math.ceil(dt / 0.008)); const h = dt / n;
    for (let i = 0; i < n; i++) { this.vel += (this.k * (target - this.v) - c * this.vel) * h; this.v += this.vel * h; }
    return this.v;
  }
}
const JOINTS = ['pelvis', 'chest', 'head', 'upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'fingersL', 'fingersR', 'toeL', 'toeR', 'thumbL', 'thumbR', 'indexL', 'indexR'];   // fingers：人さし指〜小指をまとめた骨（2026-12-09 動き⑱）、toe：足の指（付け根で曲がる。2026-12-10 動き⑲）
export class Diver {
  root = new THREE.Group();
  // 泳ぐときは、腰を中心に体を前へ倒す（root＝足もと → pivot＝腰の高さ → holder＝模型）
  private pivot = new THREE.Group(); private holder = new THREE.Group(); static HIP = 1.0;
  private swimOn = 0; private swimPitch = 0; private swimRoll = 0; private swimWant = 0; private pitchWant = 0; private rollWant = 0;
  private b: Record<string, BoneRig> = {};
  /** 骨のワールドの位置（泡などの効果で使う） */
  boneWorld(n: string, out: THREE.Vector3) { const r = this.b[n]; return r ? r.bone.getWorldPosition(out) : null; }
  /** いま泳いでいる重み（0〜1） */
  get swimW() { return this.swimOn; }
  private sp: Record<string, [Spring, Spring, Spring]> = {};
  private phase = 0; private t = 0; private speedS = new Spring(30, 1); private aimS = new Spring(120, 0.9); private leanS = new Spring(40, 0.9); private bankS = new Spring(35, 0.85);
  private lastSpeed = 0; private startArm = true; private startStill = 1; private startT = 9; private startK = 0; starts = 0; private brakeArm = true; private brakeT = 9; private brakeK = 0; private brakeDrop = 0;
  static BRAKE_DROP = 0.09; static BRAKE_T = 0.45; static BRAKE_LEAN = 0.2; static START_DROP = 0.07; static START_T = 0.3;
  /** オペレーターが話している間 1（ヘルメットの耳の通信の灯りがやわらかく脈打つ。キャラクター②） */
  static comm = uniform(0); get comm() { return Diver.comm; }
  /** 1 でにっこり（バイザーの目の光が弧になる）。区切りよく治したときに少しの間（キャラクター⑤） */
  static mood = uniform(0); moodT = 0;
  /** 目の光のずれ（UV の -1〜1 の空間、x：右・y：上）と、視線を大きく移すときのまばたき（0〜1） */
  static eyeOff = uniform(new THREE.Vector2()); static eyeBlink = uniform(0); static EYE_X = 0.28; static EYE_Y = 0.2; static EYE_SIGN = 1;
  private eyeX = 0; private eyeY = 0; private eyeBT = 9; private gzPrev = 0;
  lamp = new THREE.SpotLight(0xfff2dc, 0, 46, 0.62, 0.7, 1.4);
  hand: THREE.Object3D = new THREE.Object3D();
  xray: THREE.Mesh[] = [];
  static async load(rich = true) {
    const d = new Diver();
    const g = await loadGLB('/static/models/diver.glb', true);
    const model = g.scene; d.root.add(d.pivot); d.pivot.position.y = Diver.HIP; d.pivot.add(d.holder); d.holder.position.y = -Diver.HIP; d.holder.add(model);
    model.updateMatrixWorld(true);
    const nodes: Record<string, THREE.Object3D> = {};
    model.traverse((o) => {
      nodes[o.name] = o;
      const m = o as THREE.Mesh; m.frustumCulled = false;
      if (!m.isMesh) return;
      const mats = (Array.isArray(m.material) ? m.material : [m.material]) as THREE.MeshPhysicalMaterial[];
      const out = mats.map((mt) => Diver.restyle(mt, rich, m.name));
      m.material = Array.isArray(m.material) ? out : out[0];
    });
    const q = new THREE.Quaternion();
    for (const n of JOINTS) {
      const bone = nodes[n]; if (!bone) continue;
      bone.parent!.getWorldQuaternion(q); const inv = q.clone().invert();
      d.b[n] = { bone, rest: bone.quaternion.clone(), ax: X.clone().applyQuaternion(inv), ay: Y.clone().applyQuaternion(inv), az: Z.clone().applyQuaternion(inv) };
      const soft = n.startsWith('upperArm') || n.startsWith('foreArm') || n === 'chest' || n === 'head' || n.startsWith('hand');
      d.sp[n] = [new Spring(soft ? 70 : 140, soft ? 0.62 : 0.85), new Spring(soft ? 70 : 140, soft ? 0.62 : 0.85), new Spring(soft ? 70 : 140, soft ? 0.62 : 0.85)];
    }
    // 透けて見える輪郭：主人公が細胞や柱の陰に入っても、隠れた部分だけ淡い青緑の影として見える（どこにいるかを見失わない）
    const xm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthFunc: THREE.GreaterDepth });
    // 深さを 0.5µm 手前にずらして比べる：主人公の体どうしの重なり（腕が胴の陰に入る など）では出さず、物の陰に入ったときだけ出す
    xm.depthNode = viewZToPerspectiveDepth(positionView.z.add(0.5), cameraNear, cameraFar);
    xm.colorNode = color(0xc4a6ff);   // 判断（2026-12-01）：青緑は画面の目印（照準・道しるべ）と同じ色で、主人公だと気づきにくい。スーツと同じ紫に xm.opacityNode = pow(float(1).sub(saturate(dot(normalView, positionViewDirection))), float(1.2)).mul(0.6).add(0.28);
    const meshes: THREE.Mesh[] = []; model.traverse((o) => { if ((o as THREE.Mesh).isMesh) meshes.push(o as THREE.Mesh); });
    // 動き⑱（2026-12-12）：中指・薬指・小指は形は分かれているのに、1本の骨（fingers）で一緒に曲がっていた。読み込むときに、
    //   薬指・小指の骨（ring・little）を fingers と同じ位置に足し、頂点の重みを横の位置で分け直す（Blender を使わずに骨を分ける）
    for (const m of meshes) if ((m as THREE.SkinnedMesh).isSkinnedMesh) Diver.splitFingers(m as THREE.SkinnedMesh);
    for (const S of ['L', 'R']) for (const n of ['ring', 'little']) { const bone = model.getObjectByName(n + S) as THREE.Bone | undefined; if (!bone) continue;
      bone.parent!.getWorldQuaternion(q); const inv = q.clone().invert();
      d.b[n + S] = { bone, rest: bone.quaternion.clone(), ax: X.clone().applyQuaternion(inv), ay: Y.clone().applyQuaternion(inv), az: Z.clone().applyQuaternion(inv) };
      d.sp[n + S] = [new Spring(140, 0.85), new Spring(140, 0.85), new Spring(140, 0.85)]; }
    for (const m of meshes) {
      let x: THREE.Mesh;
      if ((m as THREE.SkinnedMesh).isSkinnedMesh) { const sm = m as THREE.SkinnedMesh; const s = new THREE.SkinnedMesh(sm.geometry, xm); s.bind(sm.skeleton, sm.bindMatrix); s.bindMode = sm.bindMode; s.position.copy(sm.position); s.quaternion.copy(sm.quaternion); s.scale.copy(sm.scale); sm.parent!.add(s); x = s; }
      else { x = new THREE.Mesh(m.geometry, xm); m.add(x); }
      x.renderOrder = 60; x.frustumCulled = false; x.castShadow = false; x.receiveShadow = false; d.xray.push(x);
    }
    // 動き⑱（2026-12-11）：握ると、人さし指・指の骨だけに重みのある頂点が、親指・手の甲の頂点と直接つながっている所（親指と人さし指の間の水かき）で
    //   辺が最大9倍に伸び、とがって見えていた（scripts/measure-grip.mjs）。その境目の頂点だけ、指の骨の重みの半分を手の骨へ移してなめらかにする
    for (const m of meshes) if ((m as THREE.SkinnedMesh).isSkinnedMesh) Diver.softenFingerSeams(m as THREE.SkinnedMesh);
    if (nodes.emitterTip) d.hand = nodes.emitterTip;
    d.initAnimations(g.animations, model);
    const mount = nodes.lampMount ?? nodes.head ?? model;
    mount.add(d.lamp); mount.add(d.lamp.target);
    d.lamp.target.position.set(0, 0, 6).applyQuaternion(mount.getWorldQuaternion(new THREE.Quaternion()).invert());
    return d;
  }
  /** 透明感のある色合い：真珠のような光の干渉、つやの層、縁がほんのり光る（内側から光が透けて見える） */
  private static restyle(src: THREE.MeshPhysicalMaterial, rich: boolean, mesh = ''): THREE.Material {
    const name = src.name;
    if (name === 'glow') { src.emissiveIntensity = 1.8; return src; }
    if (name === 'lamp') {
      // 研究室のしるし（灯の炎）：胸と後頭部。後頭部の灯りは、オペレーターの声が届いている間だけ明るく脈打つ（後ろからのカメラでも通信が分かる）
      if (!mesh.startsWith('helmet')) {
        // 胸のしるし（キャラクター⑲）：遠くでも分かるよう、自分で光る材質にして、呼吸のようにゆっくり明滅（声が届いている間は少し明るく）
        const c = new THREE.MeshBasicNodeMaterial(); c.name = name;
        c.colorNode = color(0xffb070).mul(float(1.45).add(sin(time.mul(1.6)).mul(0.25)).add(Diver.comm.mul(0.35)));
        return c;
      }
      const l = new THREE.MeshBasicNodeMaterial(); l.name = name;
      l.colorNode = color(0xffb070).mul(float(1.1).add(Diver.comm.mul(sin(time.mul(7)).mul(0.5).add(1.1))));
      return l;
    }
    if (name === 'eyes') {
      // バイザーの目の光（キャラクター⑤）：やわらかなだ円の目が、4 秒あまりごとにまばたきする。治したときは弧（にっこり）になる
      const e = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false }); e.name = name;
      const q = uv().mul(2).sub(1), p = vec2(q.x, q.y.negate());   // glTF の UV は上下が逆
      const b = fract(time.mul(0.23)), blink = smoothstep(0.0, 0.025, b).mul(smoothstep(0.075, 0.045, b)).add(Diver.eyeBlink);
      const open = float(1).sub(saturate(blink).mul(0.88));
      // 視線（動き⑭ 2026-12-09）：目の光が見る先へずれる（頭より先に動く）。ずれた分だけ少し小さく
      const eo = Diver.eyeOff, ep = p.sub(eo), es = float(1).add(length(eo).mul(0.6));
      const eye = smoothstep(0.7, 0.52, length(vec2(ep.x.mul(1.05), ep.y.div(open))).mul(es));
      const arc = smoothstep(0.17, 0.07, abs(length(vec2(p.x, p.y.add(0.5))).sub(0.72))).mul(step(-0.2, p.y));
      const mask = mix(eye, arc, Diver.mood);
      e.colorNode = color(0xa8f0ff).mul(mask.mul(1.7)); e.opacityNode = mask.mul(0.95);
      return e;
    }
    const m = new THREE.MeshPhysicalNodeMaterial(); m.name = name;
    const facing = saturate(dot(normalView, positionViewDirection));
    const rim = pow(float(1).sub(facing), float(2.4));
    const vc = vertexColor().rgb;
    if (name === 'armor') {
      m.colorNode = vc.mul(color(0xf4eeff)).mul(1.12);
      m.roughness = 0.16; m.metalness = 0.05; m.clearcoat = 1; m.clearcoatRoughness = 0.04;
      m.sheen = 0.5; m.sheenColor = new THREE.Color(0xe6d8ff); m.sheenRoughness = 0.4;
      if (rich) { m.iridescence = 0.75; m.iridescenceIOR = 1.35; m.iridescenceThicknessRange = [180, 520]; }
      m.emissiveNode = mix(color(0xb994ff), color(0xffffff), rim).mul(rim.mul(0.55).add(0.04));
    } else if (name === 'suit') {
      m.colorNode = mix(vc.mul(color(0xe4d8ff)).mul(1.5), color(0x9c86e0), float(0.25));
      m.roughness = 0.4; m.metalness = 0.0; m.clearcoat = 0.4; m.clearcoatRoughness = 0.22;   // キャラクター③：ゴムのようなてかりを抑え、しっとりした布の光に
      m.sheen = 0.7; m.sheenColor = new THREE.Color(0xc8b0ff); m.sheenRoughness = 0.35;
      m.emissiveNode = mix(color(0x9a6cff), color(0xe8dcff), rim).mul(rim.mul(0.6).add(0.04));
    } else if (name === 'visor') {
      m.colorNode = color(0x050308); m.roughness = 0.03; m.clearcoat = 1;
      if (rich) { m.iridescence = 1; m.iridescenceIOR = 1.6; m.iridescenceThicknessRange = [300, 800]; }
      m.emissiveNode = color(0x6a3cff).mul(rim.mul(0.45));
    } else {
      m.colorNode = vc.mul(color(0xd0c0ff)).mul(1.2); m.roughness = 0.25; m.clearcoat = 0.6;
      m.emissiveNode = color(0x7b4dff).mul(rim.mul(0.45));
      // ヘルメットの耳（通信機）：オペレーターの声が届いている間、灯（ともしび）の色でやわらかく脈打つ
      if (mesh.startsWith('helmet')) m.emissiveNode = (m.emissiveNode as never as ReturnType<typeof color>).add(color(0xffb070).mul(Diver.comm.mul(sin(time.mul(7)).mul(0.3).add(0.9)).mul(2.2)));
    }
    // 細部（映像の第2ラウンド⑬）：近くで見たときの作り込み。形は変えず、表面の起伏と光だけで足す
    //   スーツ：細かな斜めのキルティング（布の縫い目）で、つるつるのゴムのように見えないように
    //   装甲：板の継ぎ目の細い溝と、継ぎ目の一部がゆっくり明滅する青白い光（道具の動いている感じ）
    //   遠くでは画素より細かくなってちらつくので、近いときだけ（カメラから 7µm 以内）効かせる
    const near = smoothstep(7, 2.5, positionView.z.negate());
    if (name === 'suit') {
      const u = uv().mul(150); const q = abs(sin(u.x.add(u.y))).mul(abs(sin(u.x.sub(u.y)))).pow(0.5);
      m.normalNode = bumpMap(q.mul(near), float(0.9));
    } else if (name === 'armor' && mesh.startsWith('helmet')) {
      // ヘルメット（固い1つの部品）：後頭部をめぐる細い溝と、その中をゆっくり流れる青白い光の帯
      const y = positionLocal.y, ring = float(1).sub(smoothstep(0.0, 0.012, abs(y.sub(0.852))));
      m.normalNode = bumpMap(float(1).sub(ring.mul(near)), float(0.8));
      const flow = sin(time.mul(1.2).add(positionLocal.x.mul(30))).mul(0.5).add(0.5).pow(2);
      m.emissiveNode = (m.emissiveNode as never as ReturnType<typeof color>).add(color(0xb8f4ff).mul(ring.mul(flow).mul(0.8)));
    } else if (name === 'armor') {
      const u = uv().mul(18), gx = fract(u.x), gy = fract(u.y);
      const seam = float(1).sub(smoothstep(0.0, 0.035, min(min(gx, float(1).sub(gx)), min(gy, float(1).sub(gy)))));   // 継ぎ目ほど 1
      m.normalNode = bumpMap(float(1).sub(seam.mul(near)), float(0.6));
      const pulse = sin(time.mul(1.6).add(uv().y.mul(40))).mul(0.5).add(0.5).pow(3);
      const accent = seam.mul(smoothstep(0.55, 0.9, fract(uv().x.mul(5.0)))).mul(pulse).mul(near);   // 継ぎ目のうち、とびとびの所だけ光る
      m.emissiveNode = (m.emissiveNode as never as ReturnType<typeof color>).add(color(0xb8f4ff).mul(accent.mul(0.9)));
      m.colorNode = (m.colorNode as never as ReturnType<typeof color>).mul(float(1).sub(seam.mul(near).mul(0.35)));
    }
    m.envMapIntensity = 2.0;
    // 見た目の案の見比べ用（?suit=grey／?suit=matte）。指定がなければ、これまでどおりの紫
    const look = new URLSearchParams(location.search).get('suit');
    if (look === 'grey') {
      // 案B：つや消しの灰色の硬いスーツ。縁の光は弱く、差し色は青緑
      const g = dot(vc, vec3(0.3, 0.5, 0.2));
      m.sheen = 0; m.iridescence = 0; m.envMapIntensity = 0.9;
      if (name === 'armor') { m.colorNode = mix(color(0x6e747a), color(0xb9c0c6), g); m.roughness = 0.55; m.metalness = 0.25; m.clearcoat = 0.15; m.clearcoatRoughness = 0.5; m.emissiveNode = color(0x7fe0d2).mul(rim.mul(0.12)); }
      else if (name === 'suit') { m.colorNode = mix(color(0x3a4046), color(0x7c848c), g); m.roughness = 0.75; m.clearcoat = 0; m.emissiveNode = color(0x7fe0d2).mul(rim.mul(0.1)); }
      else if (name === 'visor') { m.colorNode = color(0x04080a); m.emissiveNode = color(0x7fe0d2).mul(rim.mul(0.35)); }
      else { m.colorNode = mix(color(0x4a5258), color(0x9aa2a8), g); m.roughness = 0.6; m.clearcoat = 0.1; m.emissiveNode = color(0x7fe0d2).mul(rim.mul(0.12)); }
    } else if (look === 'matte') {
      // 案C：色は紫のまま、つやと虹色の光を抑えた、落ち着いた質感
      m.iridescence = 0; m.sheen = 0.2; m.envMapIntensity = 1.0;
      if (name === 'armor') { m.roughness = 0.45; m.clearcoat = 0.25; m.clearcoatRoughness = 0.4; m.colorNode = vc.mul(color(0xd8d0ea)).mul(0.95); m.emissiveNode = color(0xb994ff).mul(rim.mul(0.18)); }
      else if (name === 'suit') { m.roughness = 0.65; m.clearcoat = 0.05; m.colorNode = mix(vc.mul(color(0xe4d8ff)).mul(1.1), color(0x6c5cae), float(0.45)); m.emissiveNode = color(0x9a6cff).mul(rim.mul(0.15)); }
      else if (name !== 'visor') { m.roughness = 0.55; m.clearcoat = 0.1; m.emissiveNode = color(0x7b4dff).mul(rim.mul(0.15)); }
    }
    return m;
  }
  private qa = new THREE.Quaternion(); private qb = new THREE.Quaternion(); private qc = new THREE.Quaternion();
  /** 体の向きを基準に、x（前後に曲げる）・y（ねじる）・z（横に開く）の目標角へ、ばねで追従させる */
  private set(n: string, x: number, y: number, z: number, dt: number) {
    const r = this.b[n]; if (!r) return; const s = this.sp[n];
    const ax = s[0].step(x, dt), ay = s[1].step(y, dt), az = s[2].step(z, dt);
    this.qa.setFromAxisAngle(r.ax, ax); this.qb.setFromAxisAngle(r.ay, ay); this.qc.setFromAxisAngle(r.az, az);
    r.bone.quaternion.copy(this.qa).multiply(this.qb).multiply(this.qc).multiply(r.rest);
  }
  // 安静の姿勢（MakeHuman の標準の姿勢）は腕を斜め下に開いている。構えの補正に使う
  static ARM_DOWN = 0.62;
  static SIDE_YAW = 0.9; static SIDE_T = 0.6; static SIDE_SIGN = 1; sideY = 0;
  /** 走りの切り返し（動き③）：外側の脚を開いて踏んばる量・腰を落とす量・上体を起こす量 */ static CUT_ABD = 0.3; static CUT_DROP = 0.045; static CUT_BACK = 0.12; static CUT_SIGN = 1; cutS = 0; private cutSide = 1; private abdS = 0; private static tmpV = new THREE.Vector3();
  static TWIST_WALK = 0.25; static TWIST_RUN = 0.8; static TWIST_SIGN = 1; private twA = new THREE.Vector3(); private twB = new THREE.Vector3(); private hipM = NaN;
  static SLIDE_DROP = 0.05; static SLIDE_LEAN = 0.1; static SLIDE_ARM = 0.5;
  /** つるつるの床で滑っている度合い（0〜1、main.ts が決める） */ slide = 0; private slideS = 0;
  /** いまの滑りの度合い（なめらかにしたもの）。測定用 */ sliding() { return this.slideS; }
  /** 手を振るときの左腕の目標（確かめて決める） */
  static WAVE_X = -0.3; static WAVE_Z = -2.4; static WAVE_F = -0.6;
  /** 伸び（動き⑦）：腕を上げ足す量・胸を反らす量・見上げる量・左右へ倒す量 */ static ST_UP = 0.7; static ST_ARCH = 0.15; static ST_HEAD = 0.25; static ST_SIDE = 0.12; private stS = 0; stretch() { return this.stS; }
  /** 頭・胸を『体の向きが増える側』へ回すときの、骨の y 軸の回転の符号（確かめて決める） */
  static YAW = 1;
  /** ひるむときの、胸の前後・左右の倒れ（押された向きの成分に掛ける）と腕の跳ね上がり（確かめて決める） */
  static HIT_X = 0.55; static HIT_Z = -0.55; static HIT_ARM = 1.1; static HIT_ARM_R = -2.0; static HIT_ARM_RX = -0.3;
  // ---- Blender で作ったアニメーション（idle・walk・run・squat・crouch）を、重みで滑らかに混ぜる ----
  mixer?: THREE.AnimationMixer; private act: Record<string, THREE.AnimationAction> = {};
  private w: Record<string, number> = { idle: 1, walk: 0, run: 0, squat: 0, crouch: 0, swim: 0, float: 0 };
  static WALK_SPEED = 0.82; static RUN_SPEED = 3.17; static STRIDE_UP = 0.26; static RUN_FROM = 1.4; static RUN_TO = 2.6; static WALK_K_MAX = 2.4; strideK = 1; private legMean = [0, 0];   // それぞれの動きが、足が滑らずに見える速さ（µm/s）
  private animQ: Record<string, THREE.Quaternion> = {};
  private idAct = 0; private idAt = 9; private idEnd = 0; private idT0 = 0; private idPrev: number[] = [0, 0]; private lookS = 0;
  /** 待機の動きの記録（[1＝しゃがむ・2＝見回す, 始まった時の立ち止まり秒]）。測定用 */
  idLog: number[][] = [];
  /** 走りの重み（歩き＋走りのうち走りの割合、0〜1）。足音を足の着く位相に合わせるのに使う */
  get runShare() { const t = this.w.walk + this.w.run; return t > 0.01 ? this.w.run / t : 0; }
  private still = 0; gait = 0; private twistS = 0; private turnStepS = 0; private settle = true; private headLeadS = 0;
  static SEAM_K = 0.5;
  /** 指の骨 fingers を、中指（fingers のまま）・薬指（ring）・小指（little）の3本に分ける。
   *  横の向き＝人さし指の重心から fingers の重心への向き。その向きの位置で、範囲の RING_AT・LITTLE_AT の割合を境に分ける（模型を測ると、指の形のすき間がこの位置にある） */
  static RING_AT = 0.37; static LITTLE_AT = 0.78; static SPLIT_BAND = 0.28;
  static splitFingers(sm: THREE.SkinnedMesh) {
    const sk = sm.skeleton, g = sm.geometry, si = g.attributes.skinIndex as THREE.BufferAttribute, sw = g.attributes.skinWeight as THREE.BufferAttribute, pa = g.attributes.position as THREE.BufferAttribute;
    if (!si || !sw) return 0;
    let bones = sk.bones.slice(), invs = sk.boneInverses.slice(), changed = 0; const v = new THREE.Vector3();
    for (const S of ['L', 'R']) {
      const fi = bones.findIndex((b) => b.name.endsWith('fingers' + S)), ii = bones.findIndex((b) => b.name.endsWith('index' + S)); if (fi < 0 || ii < 0) continue;
      let ri = bones.findIndex((b) => b.name === 'ring' + S), li = bones.findIndex((b) => b.name === 'little' + S);
      if (ri < 0) { const F = bones[fi], mk = (n: string) => { const ex = F.parent!.children.find((c) => c.name === n + S) as THREE.Bone | undefined; if (ex) return ex; const b = new THREE.Bone(); b.name = n + S; b.position.copy(F.position); b.quaternion.copy(F.quaternion); b.scale.copy(F.scale); F.parent!.add(b); b.updateMatrixWorld(true); return b; };
        bones.push(mk('ring'), mk('little')); invs.push(invs[fi].clone(), invs[fi].clone()); ri = bones.length - 2; li = bones.length - 1; }
      const toB = (i: number) => v.fromBufferAttribute(pa, i).applyMatrix4(sm.bindMatrix).applyMatrix4(invs[fi]);
      const cF = new THREE.Vector3(), cI = new THREE.Vector3(); let nF = 0, nI = 0;
      const wOf = (i: number, b: number) => { let w = 0; for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === b) w += sw.getComponent(i, k); return w; };
      for (let i = 0; i < pa.count; i++) { if (wOf(i, fi) > 0.5) { cF.add(toB(i)); nF++; } if (wOf(i, ii) > 0.5) { cI.add(toB(i)); nI++; } }
      if (!nF || !nI) continue; cF.divideScalar(nF); cI.divideScalar(nI); const lat = cF.clone().sub(cI).normalize();
      let mn = 9, mx = -9; for (let i = 0; i < pa.count; i++) if (wOf(i, fi) > 0.9) { const l = toB(i).dot(lat); mn = Math.min(mn, l); mx = Math.max(mx, l); }
      const r0 = mn + (mx - mn) * Diver.RING_AT, l0 = mn + (mx - mn) * Diver.LITTLE_AT;
      // 指の間の水かきは形がつながっているので、境目の前後 SPLIT_BAND の幅で重みをなめらかに分ける（くっきり分けると水かきの辺が最大7倍に伸びた）
      const B = (mx - mn) * Diver.SPLIT_BAND, ss = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
      for (let i = 0; i < pa.count; i++) for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (si.getComponent(i, k) !== fi || w <= 0) continue;
        const l = toB(i).dot(lat), tr = ss(r0 - B, r0 + B, l), tl = ss(l0 - B, l0 + B, l), parts: [number, number][] = [[fi, w * (1 - tr)], [ri, w * (tr - tl)], [li, w * tl]];
        const main = parts.reduce((a, b) => (b[1] > a[1] ? b : a));
        si.setComponent(i, k, main[0]); sw.setComponent(i, k, main[1]); let lost = 0;
        for (const pt of parts) { if (pt === main || pt[1] < 1e-4) continue; let fr = -1; for (let q = 0; q < 4; q++) if (sw.getComponent(i, q) === 0 && q !== k) { fr = q; break; }
          if (fr < 0) { lost += pt[1]; continue; } si.setComponent(i, fr, pt[0]); sw.setComponent(i, fr, pt[1]); }
        if (lost) sw.setComponent(i, k, main[1] + lost); changed++; break; }
    }
    if (bones.length !== sk.bones.length) { sm.skeleton = new THREE.Skeleton(bones, invs); }
    if (changed) { si.needsUpdate = true; sw.needsUpdate = true; }
    return changed;
  }
  /** 指の骨（fingers・index）と、手・親指の骨の重みの境目をなめらかにする（境目の頂点の指の重みを SEAM_K 倍にし、残りを手の骨へ） */
  static softenFingerSeams(sm: THREE.SkinnedMesh) {
    const g = sm.geometry, si = g.attributes.skinIndex as THREE.BufferAttribute, sw = g.attributes.skinWeight as THREE.BufferAttribute, idx = g.index; if (!si || !sw || !idx) return 0;
    const names = sm.skeleton.bones.map((b) => b.name); let changed = 0;
    for (const [S, grp, other, th] of [['L', ['fingers', 'index', 'ring', 'little'], 'thumb', 0.9], ['R', ['fingers', 'index', 'ring', 'little'], 'thumb', 0.9], ['L', ['thumb'], '', 0.8], ['R', ['thumb'], '', 0.8]] as const) {   // 親指と手の甲の境目も同じように（親指の重み 0.8 超の頂点）
      const fi = new Set(grp.map((n) => names.findIndex((b) => b.endsWith(n + S))).filter((i) => i >= 0)), hi = names.findIndex((b) => b.endsWith('hand' + S)), ti = other ? names.findIndex((b) => b.endsWith(other + S)) : -2;
      if (!fi.size || hi < 0) continue;
      const fw = (v: number) => { let w = 0; for (let k = 0; k < 4; k++) if (fi.has(si.getComponent(v, k))) w += sw.getComponent(v, k); return w; };
      const palm = (v: number) => { let w = 0; for (let k = 0; k < 4; k++) { const b = si.getComponent(v, k); if (b === hi || b === ti) w += sw.getComponent(v, k); } return w; };
      const seam = new Set<number>(); const a = idx.array;
      for (let t = 0; t < a.length; t += 3) for (let e = 0; e < 3; e++) { const p = a[t + e], q = a[t + (e + 1) % 3];
        if (fw(p) > th && palm(q) > 0.5) seam.add(p); if (fw(q) > th && palm(p) > 0.5) seam.add(q); }
      for (const v of seam) { let moved = 0, hk = -1, free = -1;
        for (let k = 0; k < 4; k++) { const b = si.getComponent(v, k), w = sw.getComponent(v, k); if (fi.has(b)) { moved += w * (1 - Diver.SEAM_K); sw.setComponent(v, k, w * Diver.SEAM_K); } else if (b === hi && w > 0) hk = k; else if (w === 0 && free < 0) free = k; }
        if (hk < 0) { if (free < 0) continue; hk = free; si.setComponent(v, hk, hi); sw.setComponent(v, hk, 0); }
        sw.setComponent(v, hk, sw.getComponent(v, hk) + moved); changed++; }
    }
    // 2026-12-12：手のひら側へ1段広げる。指の重みが大きい頂点（0.5超）ととなり合う、手の骨だけの頂点に、となりの指の重みの平均の SEAM_OUT 倍を分ける
    //   （指の重み 0.87 → 0 の段差が1本の辺にあり、握ると最大4倍に伸びていた）
    if (Diver.SEAM_OUT > 0) for (const S of ['L', 'R']) {
      const fset = new Set(['fingers', 'index', 'ring', 'little'].map((n) => names.findIndex((b) => b.endsWith(n + S))).filter((i) => i >= 0)), hi = names.findIndex((b) => b.endsWith('hand' + S)); if (!fset.size || hi < 0) continue;
      const tot = (v: number) => { let w = 0; for (let k = 0; k < 4; k++) if (fset.has(si.getComponent(v, k))) w += sw.getComponent(v, k); return w; };
      const handOnly = (v: number) => { for (let k = 0; k < 4; k++) if (si.getComponent(v, k) === hi && sw.getComponent(v, k) > 0.97) return k; return -1; };
      const acc = new Map<number, Map<number, number>>(), cnt = new Map<number, number>(); const a = idx.array;
      for (let t = 0; t < a.length; t += 3) for (let e = 0; e < 3; e++) { for (const [p, q] of [[a[t + e], a[t + (e + 1) % 3]], [a[t + (e + 1) % 3], a[t + e]]]) {
        if (handOnly(p) < 0 || tot(q) <= 0.5) continue; const m = acc.get(p) ?? new Map<number, number>(); for (let k = 0; k < 4; k++) { const b = si.getComponent(q, k); if (fset.has(b)) m.set(b, (m.get(b) ?? 0) + sw.getComponent(q, k)); } acc.set(p, m); cnt.set(p, (cnt.get(p) ?? 0) + 1); } }
      for (const [v, m] of acc) { const hk = handOnly(v), n = cnt.get(v)!; let used = 0; const free = [0, 1, 2, 3].filter((k) => k !== hk && sw.getComponent(v, k) === 0);
        for (const [b, w] of [...m].sort((x, y) => y[1] - x[1])) { const k = free.shift(); if (k === undefined) break; const ww = (w / n) * Diver.SEAM_OUT; si.setComponent(v, k, b); sw.setComponent(v, k, ww); used += ww; }
        sw.setComponent(v, hk, sw.getComponent(v, hk) - used); changed++; }
    }
    if (changed) { si.needsUpdate = true; sw.needsUpdate = true; }
    return changed;
  }
  static SEAM_OUT = 0.35;
  initAnimations(clips: THREE.AnimationClip[], model: THREE.Object3D) {
    this.mixer = new THREE.AnimationMixer(model);
    // 動き⑦（2026-12-09）：待機・しゃがみの動きのキーに、1コマで足首が最大 57° 回る飛びがあり、立っているだけで足と腕が 1 コマに最大 33cm 相当動いていた。
    //   回転のキーを前後のキーとならす（輪のようにつなげて 4 回）。全体の動きの形は変えずに、飛びだけを消す
    for (const c of clips) if (c.name === 'idle' || c.name === 'squat' || c.name === 'crouch') for (const tr of c.tracks) {
      if (tr.getValueSize() !== 4) continue; const v = tr.values, n = tr.times.length; if (n < 4) continue;
      const q = (i: number) => new THREE.Quaternion(v[i * 4], v[i * 4 + 1], v[i * 4 + 2], v[i * 4 + 3]);
      for (let it = 0; it < 4; it++) { const src = Array.from({ length: n }, (_, i) => q(i));
        for (let i = 0; i < n; i++) { const a0 = src[(i - 1 + n) % n], a1 = src[(i + 1) % n]; const mid = a0.clone().slerp(a1, 0.5); const out = src[i].clone().slerp(mid, 0.5); v[i * 4] = out.x; v[i * 4 + 1] = out.y; v[i * 4 + 2] = out.z; v[i * 4 + 3] = out.w; } }
    }
    for (const c of clips) { const a = this.mixer.clipAction(c); a.play(); if (c.name === 'idle') a.timeScale = 0.55;   // 待機の足の踏みかえが4秒ごと・速すぎたので、約7秒ごとのゆっくりした動きに（動き⑦）
      a.setEffectiveWeight(c.name === 'idle' ? 1 : 0); this.act[c.name] = a; }
  }
  /** 泳ぎの状態。on: 体液の中か、pitch: 体の前への倒れ（0＝立ち、1.4＝ほぼ水平）、roll: 曲がるときの体の傾き */
  // 動き⑤⑨（2026-12-09）：泳いで床へ降りるとき、床に着くまで泳ぐ姿（腕は頭の上・ひざを曲げる）のままで、着いた瞬間に陸の姿へ移っていた。
  //   床が近づくと（main.ts が 0〜1 で渡す）、先に脚を下へのばし、腕を下ろして迎えにいく
  static LAND_HOLD = 0.3; static LAND_REL = 6;
  private lpWant = 0; private lpS = 0;
  /** 泳いで降りるとき、床の近さ（0：遠い〜1：もう着く）。着地の前から陸の姿へ寄せる */
  landPrep(v: number) { this.lpWant = Math.max(0, Math.min(1, v)); }
  setSwim(on: boolean, pitch: number, roll: number) { this.swimWant = on ? 1 : 0; if (!on) this.lpWant = 0; this.pitchWant = on ? pitch : 0; this.rollWant = on ? roll : 0; }
  get swimming() { return this.swimOn > 0.5; }
  // 泳ぎ始めのけり出しと、着地のひざの曲げ（操作の第2ラウンド㉘）。しゃがむ動きを短く重ねて、床をけって離れる・床に降りて受け止める感じを出す
  private pulseT = 1; private pulseLen = 0.3; private pulseAmp = 0;
  /** 床をけって泳ぎ始めた瞬間に呼ぶ（入力は遅らせない。体が浮き始めるのと同時に、ひざを曲げてのばす） */
  // けり出し（動き⑤）：体の位置は入力と同時に上がり始める（遅らせない）が、見た目の体は最初の KICK_T1 秒だけ足を床に残してしゃがみ（予備動作）、
  //   そのあと脚をのばしながら KICK_T2 秒までに本来の位置へ追いつく
  static KICK_T1 = 0.13; static KICK_T2 = 0.45; static FOOT_H = 0.083;   // 立っているときの足首の骨の床からの高さ（7cm 相当）
  private kickT = 9; private kickY0 = 0;
  /** けり出しの強さ（0〜1、押しつづけた長さ。main.ts が決める）。強いほど、けり切るときに足先までのばす */ kickPow = 0; static KICK_POINT = 0.6; static KICK_PSIGN = 1;
  kick() { this.pulseT = 0; this.pulseLen = 0.26; this.pulseAmp = 0.75; this.kickT = 0; this.kickY0 = this.root.position.y; this.kickPow = 0; this.pulseSm = false; }
  /** けり出しの見た目の遅れ（体の位置から見た高さ）。足を床に残す分だけ下げ、のびる間に 0 へ戻す */
  private kickOff() { const t = this.kickT, T1 = Diver.KICK_T1, T2 = Diver.KICK_T2; if (t >= T2) return 0;
    const rise = Math.max(0, this.root.position.y - this.kickY0); if (t < T1) return -rise;
    const u = (t - T1) / (T2 - T1); return -rise * (1 - u * u * (3 - 2 * u)); }
  /** 泳ぎから床に降りた瞬間に呼ぶ。v：降りる速さ（速いほど深く受け止める） */
  // 着地のしゃがみ（動き⑨ 2026-12-10）：重みの山を sin² にして、始まりと終わりの傾きを 0 にする（sin の山は終わりで急に止まり、着地 0.4 秒後に足が1コマ跳ねていた）。
  //   山の面積を前とそろえるため、長さを LAND_STRETCH 倍にする
  static LAND_STRETCH = 1.27; private pulseSm = false;
  landHit(v: number) { this.pulseT = 0; this.pulseLen = (0.28 + 0.12 * Math.min(1, v)) * Diver.LAND_STRETCH; this.pulseAmp = Math.min(0.9, 0.3 + 0.45 * v); this.pulseSm = Diver.LAND_STRETCH !== 1; }
  // キャラクター①：ふだんは後ろ姿しか見えないので、少し立ち止まると肩ごしにこちら（カメラ）を振り返る。閉塞点をほぐすと手を振る
  /** 正面のカメラでこちらを見ているとき（治しきった場面）：肩ごしに振り返らず、前を向いたまま */
  faceCam = false;
  private lbS = 0; private lbSide = 1; private waveT = 9; private waveWait = -1;
  /** 閉塞点をほぐしたときなどに呼ぶ：左手を上げて、こちらへ手を振る（約1.8秒） */
  wave() { this.waveWait = 0; }   // 光を当てている間は、離してから振る（4秒まで待つ）
  // 動き⑮（2026-12-09）：光の波に当たっても、画面がゆれるだけで体はひるまなかった。
  //   当たると、押された向きへ上半身がのけぞり（0.08 秒で最大、0.9 秒で戻る）、両腕が跳ね上がり、ひざが沈む。強さで大きさが変わる
  private hitT = 9; private hitF = 0; private hitS = 0; private hitK = 1;
  /** 押された向き（ワールドの x・z、長さは問わない）と強さ（0〜1）で、ひるむ動きを始める */
  // 動き⑮（2026-12-12）：強さ BR_K 以上の当たり（光の波の最も強いもの）は3段目の反応：のけぞったあと 0.25 秒から、押された側へ深くしゃがみ、
  //   押された側の手を床へのばして体を支え（手をつく）、1.25 秒で立ち直る。動けなくはしない（入力はそのまま効く）。泳いでいる間と、真後ろへ押されたときは出さない
  static BR_K = 0.85; static BR_T0 = 0.25; static BR_LEN = 1.0; static BR_LEAN = 1.3; static BR_SIDE = 0.35; static BR_ARM: [number, number, number] = [-0.8, 0, 0.5]; static BR_FORE = 0; static BR_ARM_SIGN = 1; static BR_AMP = 0.9;
  private brOn = false;
  /** 3段目（手をつく）の重み 0〜1（確認用） */
  braceW() { if (!this.brOn) return 0; const u = (this.hitT - Diver.BR_T0) / Diver.BR_LEN; return u <= 0 || u >= 1 ? 0 : Math.min(1, u / 0.3, (1 - u) / 0.4); }
  hit(dx: number, dz: number, k = 1) {
    const l = Math.hypot(dx, dz) || 1, f = this.root.rotation.y, fx = Math.sin(f), fz = Math.cos(f);
    this.hitF = (dx * fx + dz * fz) / l; this.hitS = (dx * fz - dz * fx) / l; this.hitK = Math.max(0.2, Math.min(1, k)); this.hitT = 0; this.brOn = k >= Diver.BR_K && !this.swimming && this.hitF > -0.6;   // 真後ろへ押されたときは後ろへ下がる足運びとぶつかる（つま先の加速 10.8cm）ので、手はつかない
    if (this.brOn) { this.pulseT = 0; this.pulseLen = Diver.BR_T0 + Diver.BR_LEN; this.pulseAmp = Diver.BR_AMP; this.pulseSm = true; } else this.landHit(0.6 * this.hitK);
  }
  // 動き⑱（2026-12-09）：指の骨が無く、手の仕草は「手を振る」「道具を構える」の2つだけだった。
  //   腕と胸・頭で見せる仕草を足す：閉塞点を左手で指さす（胸と頭もそちらへ向く、約1.6秒）、治しきったら両手を上げて喜ぶ（約1.6秒）
  // 反動（動き㉕）：浄化の光が閉塞点に当たり始めた瞬間（弱く）と、治しきった瞬間（強く）、道具を持つ右腕がはね上がり、胸が少し後ろへ引く。
  //   いちばん強い形から始まり、REC_LEN 秒で戻る（ヒットストップの間は時間がゆっくりなので、強い形のまま一瞬止まって見える）
  static REC_LEN = 0.35; static REC_ARM = -0.5; static REC_FORE = 0.4; static REC_X = -0.12;
  private recT = 9; private recK = 0;
  recoil(k: number) { this.recT = 0; this.recK = Math.max(0, Math.min(1, k)); }
  private gateS = 0;   // 泳ぎへのつなぎの切りかえ量（ならした値。着地の一瞬で飛ばないように）
  private ptT = 9; private ptYaw = 0; private chT = 9;
  /** 通信を聞く（動き⑭ 2026-12-10）：オペレーターが話し始めると、左手をヘルメットの横へ当て、頭を少し左へかしげて聞く。続けて話すときは LS_GAP 秒あける */
  static LS_LEN = 1.8; static LS_GAP = 9; static LS_UA = [1.24, -2.7, -3.48]; static LS_FA = -3.56; static LS_TILT = 0.18; private lsT = 9; private lsLast = -99; private commWas = 0; listens = 0; static PT_LEN = 1.9; static PT_IN = 0.6; static PT_OUT = 0.55;
  /** その場所（ワールドの x・z）を左手で指さす */
  point(x: number, z: number) { this.ptYaw = Math.atan2(x - this.root.position.x, z - this.root.position.z); this.ptT = 0; }
  /** 両手を上げて喜ぶ */
  cheer() { this.chT = 0; }
  // 動き⑩（2026-12-11）：細胞や柱に押し当たっている間、体は押し戻されるだけで、手を出さなかった。
  //   柱の側の手を柱へのばして手のひらで触れる（入り 0.18 秒・離して 0.45 秒で戻る）。前なら前へ、横なら横へ腕を開く。ひじは少し曲げ、指は開く
  private wlW = 0; private wlYaw = 0; private wlOn = 0;
  /** 柱など、いま触れている物の向き（潜行士から見たワールドの x・z）。触れていないときは呼ばない。毎コマ update の前に呼ぶ */
  touchWall(dx: number, dz: number) { this.wlYaw = Math.atan2(dx, dz); this.wlOn = 0.35; }
  /** 壁に手をつく量（0〜1）。測定用 */
  wallTouch() { return this.wlW; }
  static WL_IN = 0.18; static WL_OUT = 0.45; static WL_FORE = 0.45;
  /** 動き⑩（2026-12-11 22:22）：手を壁の面に合わせる。当たりは体の中心から 約0.45µm 先に壁を置くので、手首をその手前（手のひらの分）WL_REACH に持ってくる。
   *  前の回の手首の位置（壁の向きの距離）との差で、腕ののばし具合 wlS（＋：ひじをのばし、横の壁なら腕をさらに横へ開く／−：ひじを曲げる）を毎コマ少しずつ直す */
  static WL_REACH = 0.36; static WL_GAIN = 6; private wlS = 0; private wlAlong = NaN; private static wlV = new THREE.Vector3();
  // 動き⑭（2026-12-09 14:22）：視線。近くの閉塞点・助けを求める住人の方へ、頭（7割）と胸（2割5分）を向ける。左右は ±1.1rad、上下は ±0.5rad まで。
  //   光を当てている・指さしている・泳いでいる間は使わない。見ている間は肩ごしの振り返りをしない
  private gzP = new THREE.Vector3(); private gzW = 0; private gzY = 0; private gzX = 0; private gzA = 0;
  /** 見る先（ワールド座標）。w=0 で見ない。毎コマ update の前に呼ぶ */
  gaze(x: number, y: number, z: number, w: number) { this.gzP.set(x, y, z); this.gzW = w; }
  /** いまの視線の向き（体から見た左右・上下 rad と、効き 0〜1）。測定用 */
  gazeNow() { return { yaw: this.gzY, pitch: this.gzX, w: this.gzA }; }
  // 動き⑱（2026-12-09 14:xx）：拍手とうなずきを足す。指の骨は無いので、両手首を内へ返して手のひらを合わせ、当たる瞬間に手首が少しはね返る
  private clT = 9; private clWait = -1; private ndT = 9; private ndK = 1;
  /** 胸の前で3回手をたたく（光を当てている間は、離すまで3秒まで待つ） */
  clap() { this.clWait = 0; }
  /** 小さく2回うなずく（k：強さ 0〜1） */
  nod(k = 1) { if (this.ndT > 0.9) { this.ndT = 0; this.ndK = k; } }
  static CL_L = [-1.16, -1.24, -1.21, -0.02, -0.58, 0.23]; static CL_R = [0.3, -1.73, 0.95, -0.1, 0.93, 1.69]; static CO_L = [-0.45, -1.08, -0.37, 0.13, -0.75, 0.44]; static CO_R = [0.73, -2.32, 1.26, 0.47, 0.97, 1.61]; static CL_LEN = 1.5; static CL_HZ = 2.6; static ND_X = 0.28; static ND_LEN = 0.85;   // CL・CO は実測で探した値（閉じ：両手首が胸の前でふれる / 開き：約28cm、ひじは外）
  /** 拍手の、いまの手の開き（0：合わさっている〜1：開いている）。測定用 */
  clapOpen() { return this.clT < Diver.CL_LEN ? this.clO : -1; }
  private clO = 1;
  static SWIM_GATE = 0.25; static PT = [-1.2, 0, -1.4]; static PT_SIDE = [-1.4, 0, -0.6]; static PT_R = [-1.2, 0, 0.1]; static PT_RSIDE = [-1.2, 0, -0.75]; static CH_L = [-0.2, 0, -2.5]; static CH_R = [-0.2, 0, 2.5];   // 右腕は骨の向きが左と対称でないので、PT_R は実測で決めた値
  private qa2 = new THREE.Quaternion(); private qt = new THREE.Quaternion();
  /** speed: 進む速さ（µm/s）, aiming: 道具を構えているか, pitch: 視点の上下, turn: 向きの変わる速さ（rad/s）, scanning: スキャン中か */
  update(dt: number, speed: number, aiming: boolean, pitch: number, turn = 0, scanning = false, aimTwist = 0) {
    if (dt <= 0 || !this.mixer) return;
    this.t += dt;
    // 手を壁に合わせるための、前のコマで仕上がった姿勢での手首の位置（壁の向きの距離）。骨を組み直す前に測る
    if (this.wlW > 0.6) { const rl = Math.atan2(Math.sin(this.wlYaw - this.root.rotation.y), Math.cos(this.wlYaw - this.root.rotation.y)), hb = this.b[rl >= 0 ? 'handL' : 'handR'];
      if (hb) { const w = hb.bone.getWorldPosition(Diver.wlV), rp = this.root.position; this.wlAlong = (w.x - rp.x) * Math.sin(this.wlYaw) + (w.z - rp.z) * Math.cos(this.wlYaw); } } else this.wlAlong = NaN;
    const sp = this.speedS.step(speed, dt);
    this.still = sp < 0.15 && !aiming ? this.still + dt : 0;
    // 目標の重み：止まっていれば立ち、ゆっくりなら歩き、速ければ走り。止まってスキャンすると片ひざ
    const k = (x: number, a: number, b: number) => Math.min(1, Math.max(0, (x - a) / (b - a)));
    const crouch = scanning && sp < 0.6 ? 1 : 0;
    // 長く立ち止まると、ときどき「しゃがむ」か「あたりを見回す」（動き⑦ 2026-12-09）。前は 14 秒ごとに 4 秒しゃがむ決まった周期だった。
    //   最初は 8〜14 秒後、そのあとは 6〜14 秒あけて、しゃがむ（55%・3〜5 秒）か見回す（45%・3.5〜5 秒）を選ぶ。同じものが3回続かない
    if (this.still < 0.2) { this.idAct = 0; this.idAt = 8 + Math.random() * 6; }
    else if (this.idAct === 0 && this.still > this.idAt) {
      // 1 しゃがむ・2 見回す・3 伸びをする（2026-12-10 追加）。同じものが3回続かない
      const wts = [0, 0.4, 0.35, 0.25]; if (this.idPrev[0] && this.idPrev[0] === this.idPrev[1]) wts[this.idPrev[0]] = 0;
      let r = Math.random() * (wts[1] + wts[2] + wts[3]); this.idAct = r < wts[1] ? 1 : (r -= wts[1]) < wts[2] ? 2 : 3;
      this.idPrev = [this.idPrev[1], this.idAct]; this.idEnd = this.still + (this.idAct === 1 ? 3 : 3.5) + Math.random() * (this.idAct === 1 ? 2 : this.idAct === 2 ? 1.5 : 1); this.idT0 = this.still; this.idLog.push([this.idAct, +this.still.toFixed(2)]); if (this.idLog.length > 40) this.idLog.shift(); }
    else if (this.idAct && this.still > this.idEnd) { this.idAct = 0; this.idAt = this.still + 6 + Math.random() * 8; }
    const squat = !crouch && this.idAct === 1 && this.ptT > Diver.PT_LEN && this.chT > 1.6 && this.waveT > 1.8 ? 1 : 0;   // 仕草の間はしゃがまない
    // その場で向きを変えるとき：足を小さく踏みかえる（体だけが回って、足が床の上を滑って見えるのを防ぐ。操作の第2ラウンド⑪）
    const turnStep = sp < 0.4 && !this.swimming ? k(Math.abs(turn), 1.2, 4.5) : 0;
    this.turnStepS += (turnStep - this.turnStepS) * Math.min(1, dt * 8);
    const move = Math.max(k(sp, 0.08, 0.5), this.turnStepS * 0.45), run = k(sp, Diver.RUN_FROM, Diver.RUN_TO);   // 動き②（2026-12-11）：本物は秒速約2m まで歩く。前は 0.94〜2.54µm/s で混ぜていて、秒速1.3m で小走りの足運びになっていた
    // 泳ぎ：地上の動きから、体液の中の動き（かき進む／ただよう）へ移る
    this.lpS += (this.lpWant - this.lpS) * Math.min(1, dt * 8);
    // 着地でしゃがむ間（landHit の山）は、泳ぐ姿の残りを速く消す（動き⑨㉘、2026-12-09）。しゃがむ重みが泳ぐ姿の残りを一時的に押しのけ、
    //   しゃがみ終わると「ただよう」の腕（頭の上）が戻ってきて、着地の0.4秒後に手が一度はね上がっていた
    const landing = this.swimWant === 0 && this.pulseT < this.pulseLen ? 9 : 0;
    this.swimOn += (this.swimWant * (1 - 0.85 * this.lpS) - this.swimOn) * Math.min(1, dt * (4 + landing));
    const sw = this.swimOn, land = 1 - sw, stroke = k(sp, 0.25, 1.3) * (1 - Math.min(1, this.lpS * 2.5));   // 着地を迎えにいくときは、かく動きを先にやめてただよう姿へ（かく姿と陸の姿を直接混ぜると腕が反対側へ回りこむ）
    const target = { idle: land * (1 - move) * (1 - crouch) * (1 - squat), walk: land * move * (1 - run) * (1 - crouch), run: land * move * run * (1 - crouch), squat: land * squat * (1 - crouch), crouch: land * crouch,
      swim: sw * stroke, float: sw * (1 - stroke) };
    // 体の倒れと傾き（水の抵抗で、ゆっくり追いつく）
    this.swimPitch += (this.pitchWant * (1 - this.lpS) - this.swimPitch) * Math.min(1, dt * (2.6 + 5 * this.lpS));
    this.swimRoll += (this.rollWant - this.swimRoll) * Math.min(1, dt * 3);
    this.pivot.rotation.set(this.swimPitch, 0, this.swimRoll);
    // かく速さは進む速さに合わせる（速いほど、こまめにかく）
    if (this.act.swim) this.act.swim.timeScale = 0.55 + 0.45 * Math.min(1.6, sp / 1.6);
    // けり出し・着地：しゃがむ重みを山なりに一瞬だけ重ね、ほかの動きをその分だけ弱める
    this.kickT += dt;
    this.pulseT += dt; const pu = this.pulseT < this.pulseLen ? this.pulseAmp * (this.pulseSm ? Math.sin(Math.PI * this.pulseT / this.pulseLen) ** 2 : Math.sin(Math.PI * this.pulseT / this.pulseLen)) : 0;
    for (const n of Object.keys(target) as (keyof typeof target)[]) {
      this.w[n] += (target[n] - this.w[n]) * Math.min(1, dt * (n === 'crouch' || n === 'squat' ? 3.5 : n === 'swim' || n === 'float' ? 3 : 7));
      this.act[n]?.setEffectiveWeight(n === 'squat' ? Math.max(this.w[n], pu) : this.w[n] * (1 - pu));
    }
    // 泳ぎへのつなぎ（動き⑨）：かく動き（腕が頭の上）と陸の動き（腕が下）は向きがほぼ正反対で、直接混ぜると途中の1コマで腕が反対側へ
    //   回りこむ（測ると手が1コマで69〜78cm飛んでいた）。陸の重みが十分減るまでは、かく分を「ただよう」で埋め、水の中の重みの合計を
    //   「1 − 陸の重み」にそろえる（足りない分が骨の基本姿勢で埋まらないように）
    if (this.w.swim + this.w.float > 0.001) {
      const L = Math.min(1, (this.w.idle + this.w.walk + this.w.run + this.w.crouch) * (1 - pu) + Math.max(this.w.squat, pu)), water = 1 - L;
      this.gateS += (Math.max(0, Math.min(1, 1 - L / Diver.SWIM_GATE)) - this.gateS) * Math.min(1, dt * 4); const g = this.gateS, tot = this.w.swim + this.w.float;
      const swE = water * (this.w.swim / tot) * g;
      this.act.swim?.setEffectiveWeight(swE); this.act.float?.setEffectiveWeight(water - swE);
    }
    // 歩きと走りの足運びをそろえる：進んだ距離から「歩の位相」を進め、両方の動きを同じ位相で再生する
    //（別々の速さで再生すると、混ざる間に足がもつれて見える）
    const wd = this.act.walk?.getClip().duration ?? 1.1, rd = this.act.run?.getClip().duration ?? 0.7;
    // 動き⑰：走りの速さ（RUN_SPEED）より速い（ダッシュ）ときは、歩数を増やすより歩幅を広げる。本物の人も速く走るときは主に歩幅が伸びる。
    //   太もも・すねの振りを最大 STRIDE_UP 倍に広げ、そのぶん1周期で進む距離も伸ばす（足は滑らない）
    const over = Math.max(0, Math.min(1, (sp - Diver.RUN_SPEED * 1.02) / (Diver.RUN_SPEED * 0.3))) * run * (1 - this.swimOn);
    // 歩きの歩幅（動き②）：歩きの動きは秒速0.7m の短い歩幅（1歩 0.38m）なので、速く歩くほど本物の歩幅（1歩 ≒ 0.26＋0.33×速さ m）まで脚の振りをのばす
    //   歩きと走りが混ざる間は、ほしい1周期の距離（歩きの本物の歩幅と、走りの歩幅の混ぜ）を、混ぜた動きの1周期の距離で割った倍率にする（歩数が途中で落ちこまない）
    const vms = sp * 0.85, base = (1 - run) * Diver.WALK_SPEED * wd + run * Diver.RUN_SPEED * rd;
    const desired = (1 - run) * Math.max(Diver.WALK_SPEED * wd, (0.26 + 0.33 * vms) * 2 / 0.85) + run * Diver.RUN_SPEED * rd * (1 + Diver.STRIDE_UP * over);
    const wantK = Math.max(1, Math.min(Diver.WALK_K_MAX, desired / base));
    this.strideK += (wantK - this.strideK) * Math.min(1, dt * 12);   // 速さにすぐ合わせる（dt*4 では歩幅の伸びが遅れ、加速の間だけ歩数が 190歩/分まで上がっていた）
    const stride = ((1 - run) * Diver.WALK_SPEED * wd + run * Diver.RUN_SPEED * rd) * this.strideK;      // 1周期（2歩）で進む距離
    const cadence = Math.max(0.55 / wd * 0.0 + 0.4, sp / stride);                       // 1秒あたりの周期
    // 止まるとき：足が宙に浮いたまま止まらないよう、次に足が床に着く所（周期の 0 か 0.5）まで歩を進めてから止める
    const moving = k(sp, 0.08, 0.5) > 0.05 || this.turnStepS > 0.05;
    // よろけ（動き㉗）：後ろへ押されたときは、歩の位相を逆に進めて「後ろへ一歩下がる」足運びにする（前歩きのまま後ろへ滑らない）
    const back = this.hitT < 0.6 && this.hitF < -0.3 ? -1 : 1;
    // すべる（動き⑪ 2026-12-10）：つるつるの床で手を離して止まる間は、足を運ばずに体ごと滑る（歩の位相を進めない）
    this.slideS += (this.slide - this.slideS) * Math.min(1, dt * 8); const slK = 1 - 0.9 * this.slideS;
    // 足のころがり（動き⑲ 2026-12-10）：歩いて・走って前へ進んでいる間だけ効かせる（止まる・後ろへ下がる・すべる・泳ぐ間は 0）
    this.rollW += ((k(sp, 0.15, 0.6) * (back > 0 ? 1 : 0) * (1 - this.slideS) * (1 - this.swimOn)) - this.rollW) * Math.min(1, dt * 6);
    if (moving) { this.settle = false; this.gait = (this.gait + 1 + back * slK * dt * (this.turnStepS > 0.05 && sp < 0.4 ? Math.max(cadence, 0.9 + Math.abs(turn) * 0.15) : cadence)) % 1; }
    else if (move > 0.001 || this.w.walk + this.w.run > 0.02) {
      const next = this.gait < 0.5 ? 0.5 : 1, step = dt * Math.max(0.9, cadence);
      if (!this.settle) { if (next - this.gait <= step) { this.gait = next % 1; this.settle = true; } else this.gait += step; }
    }
    if (this.act.walk) { this.act.walk.timeScale = 0; this.act.walk.time = this.gait * wd; }
    if (this.act.run) { this.act.run.timeScale = 0; this.act.run.time = this.gait * rd; }
    // three.js の合成は「前のコマと同じ値なら骨に書かない」。待機のように動かない骨（頭など）では、下で重ねた回転が毎コマ積み重なり、
    //   振り返りの 1.25rad が毎コマ足されて頭が回り続けていた（2026-12-09 に発見）。前のコマのアニメーションの姿勢へ戻してから合成する
    for (const n in this.animQ) this.b[n].bone.quaternion.copy(this.animQ[n]);
    this.mixer.update(dt);
    for (const n in this.b) (this.animQ[n] ??= new THREE.Quaternion()).copy(this.b[n].bone.quaternion);
    // 待機の呼吸と重心移動（動き⑦）：立っている重みに応じて、3.2〜4.4 秒ごと（毎回少し変える）に胸がふくらんで少し反り、
    //   6〜9 秒ごとに腰を左右へ 3cm 相当ずつ移す（足は footIK で床に着いたまま）
    const idleW = this.w.idle * (1 - this.swimOn);
    this.brPh += dt / this.brLen; if (this.brPh >= 1) { this.brPh -= 1; this.brLen = 3.2 + Math.random() * 1.2; }
    this.swPh += dt / this.swLen; if (this.swPh >= 1) { this.swPh -= 1; this.swLen = 6 + Math.random() * 3; }
    const br = (1 - Math.cos(this.brPh * Math.PI * 2)) / 2;
    this.breathY = 0.007 * br * idleW; this.swayX = 0.035 * Math.sin(this.swPh * Math.PI * 2) * idleW;
    this.addRot('chest', -0.04 * br * idleW, 0, -this.swayX * 1.2); this.addRot('head', 0.025 * br * idleW, 0, this.swayX * 0.8);
    if (this.kickT < 0.9 && this.kickPow > 0.01) { const u = this.kickT < Diver.KICK_T1 ? 0 : Math.sin(Math.PI * Math.min(1, (this.kickT - Diver.KICK_T1) / (0.9 - Diver.KICK_T1))); const a = Diver.KICK_PSIGN * Diver.KICK_POINT * this.kickPow * u;
      this.addRot('footL', a, 0, 0); this.addRot('footR', a, 0, 0); }   // 強くけるほど、足首をのばして足先で床を押し切る（動き⑤）
    if (this.abdS > 0.01) { const a = Diver.CUT_SIGN * Diver.CUT_ABD * this.abdS; if (this.cutSide < 0) this.addRot('thighL', 0, 0, a); else this.addRot('thighR', 0, 0, -a); }   // 外側の脚を開く
    if (this.slideS > 0.01) { const a = Diver.SLIDE_ARM * this.slideS; this.addRot('upperArmL', 0, 0, a); this.addRot('upperArmR', 0, 0, -a); }   // 滑る間は両腕を少し広げて釣り合いをとる
    // 上乗せ：加速で前に傾き、曲がるときは内側へ傾く
    const accel = (sp - this.lastSpeed) / dt;
    // 止まり際の踏ん張り（動き②、2026-12-09）：走っていて急に止まると、体が少し後ろへ反って、最後の一歩でひざを深く曲げて勢いを受け止める。
    //   止まりはじめ（速さが走りの 6 割より上から、毎秒 4 より強く減る）で一度だけ、0.45 秒の山なりで腰を下げる（足は footIK で床に残すので、ひざが曲がる）。
    //   しゃがむ動き（着地の山）は上半身が前へ倒れるので使わない。速さに応じて深さを変える
    if (!this.swimming && this.brakeArm && this.lastSpeed > Diver.RUN_SPEED * 0.6 && accel < -4) { this.brakeArm = false; this.brakeK = Math.min(1, this.lastSpeed / Diver.RUN_SPEED); this.brakeT = 0; }
    if (sp < 0.3 || accel > 1) this.brakeArm = true;
    // 走り出しの「ため」（動き㉘、2026-12-10）：止まっている所から動き出す瞬間に、0.3 秒の山なりで腰を少し沈めて（ひざが曲がる。足は footIK で床に残す）、
    //   けり出すように前へ出る。動き出しそのものは遅らせない（入力から 0 コマで進み始めるまま、体だけ先に沈む）。強く倒すほど深く（歩き 1.7cm〜走り 3.8cm）
    if (!this.swimming && this.startArm && this.lastSpeed < 0.3 && accel > 1) { this.startArm = false; this.startK = Math.min(1, 0.35 + accel / 14); this.startT = 0; this.startStill = 0; this.starts++; }
    this.startStill = sp < 0.12 && this.startT > Diver.START_T ? this.startStill + dt : sp < 0.12 ? this.startStill : 0; if (this.startStill > 0.35) this.startArm = true;   // 0.35 秒止まってから、また使えるようにする（動き出しの最初の数コマで2回起きないように）
    this.startT += dt;
    this.brakeT += dt; this.lastSpeed = sp;
    const brakeLean = this.brakeT < 0.6 ? -Diver.BRAKE_LEAN * this.brakeK * Math.sin(Math.PI * this.brakeT / 0.6) : 0;
    this.brakeDrop = this.brakeT < Diver.BRAKE_T ? Diver.BRAKE_DROP * this.brakeK * Math.sin(Math.PI * this.brakeT / Diver.BRAKE_T) : 0;
    if (this.startT < Diver.START_T) this.brakeDrop += Diver.START_DROP * this.startK * Math.sin(Math.PI * this.startT / Diver.START_T);
    this.brakeDrop += Diver.SLIDE_DROP * this.slideS;   // 滑る間はひざを曲げて腰を落とす
    // 走りの切り返し（動き③ 2026-12-10）：走りながら大きく向きを変える（毎秒 3〜5 ラジアンより速く回る）間は、腰を落として上体を少し起こし、
    //   曲がる外側の脚を開いて床を踏んばる（前は足を体の真下に運んだまま、体だけがくるりと回っていた）。足の高さは footIK で床に残す
    const cutW = this.swimming ? 0 : k(Math.abs(turn), 3, 5) * k(sp, Diver.WALK_SPEED * 1.1, Diver.RUN_SPEED * 0.7);
    // 外側の足が床に着いている間は開いたまま保つ（着いた足を横へ引きずらない）。開くのも戻すのも、その足が浮いている間に
    this.cutS += (cutW - this.cutS) * Math.min(1, dt * (cutW > this.cutS ? 12 : 6));
    if (this.abdS < 0.01) this.cutSide = turn < 0 ? -1 : 1;
    let planted = false; { const f = this.b[this.cutSide < 0 ? 'footL' : 'footR']; if (f) { f.bone.getWorldPosition(Diver.tmpV); planted = Diver.tmpV.y - this.root.position.y < 0.12; } }
    if (!planted) this.abdS += (this.cutS - this.abdS) * Math.min(1, dt * 12);
    this.brakeDrop += Diver.CUT_DROP * this.cutS;
    const lean = this.leanS.step(Math.max(-0.1, Math.min(0.14, accel * 0.02)) * (1 - this.slideS) + brakeLean * (1 - this.slideS) - Diver.SLIDE_LEAN * this.slideS - Diver.CUT_BACK * this.cutS, dt);
    const bank = this.bankS.step(Math.max(-0.22, Math.min(0.22, -turn * 0.07 * Math.min(1, sp / 2))), dt);
    // 傾きは胸から上だけに掛ける（骨盤に掛けると脚ごと傾き、足が地面から浮く・横へずれる）
    // 振り向き：曲がる方へ、頭が先に向き、胸が少し遅れてついていく（人は目で先を見てから体を回す）
    this.headLeadS += (Math.max(-0.35, Math.min(0.35, turn * 0.09)) - this.headLeadS) * Math.min(1, dt * 10);
    this.addRot('chest', lean * 0.6, this.headLeadS * 0.35 * Diver.YAW, bank * 0.8); this.addRot('head', -lean * 0.3, this.headLeadS * Diver.YAW, -bank * 0.3);
    // 振り返り：止まって 2.2 秒たつと、頭が大きく・胸が少し、肩ごしに後ろへ回る（止まるたびに左右を入れかえる）
    if (this.still < dt * 1.5 && this.lbS < 0.05) this.lbSide = -this.lbSide;
    const wantLB = this.faceCam || this.clT < Diver.CL_LEN || this.gzA > 0.3 || this.idAct >= 2 ? 0 : this.still > 2.2 && !this.swimming && !scanning ? 1 : this.waveT < 1.8 ? 0.6 : 0;
    this.lbS += (wantLB - this.lbS) * Math.min(1, dt * (wantLB > this.lbS ? 2.2 : 5));
    const LB = this.lbS * this.lbS * (3 - 2 * this.lbS);
    if (LB > 0.001) { this.addRot('chest', 0, 0.62 * LB * this.lbSide * Diver.YAW, 0); this.addRot('head', -0.12 * LB, 1.25 * LB * this.lbSide * Diver.YAW, 0.12 * LB * this.lbSide); }
    // 手を振る：左腕を高く上げ、前腕を左右にふる
    this.waveT += dt;
    if (this.waveWait >= 0) { this.waveWait += dt; if (!aiming) { this.waveT = 0; this.waveWait = -1; } else if (this.waveWait > 4) this.waveWait = -1; }
    if (this.waveT < 1.8 && !aiming) {
      const Wv = Math.min(1, this.waveT / 0.25, (1.8 - this.waveT) / 0.3);
      this.blendTo('upperArmL', Diver.WAVE_X, 0, Diver.WAVE_Z, Wv);
      this.blendTo('foreArmL', 0, 0, Diver.WAVE_F + Math.sin(this.waveT * 13) * 0.45, Wv);
    }
    // ひるむ：押された向きへ胸と頭が倒れ、両腕が跳ねる（のけぞり）
    this.hitT += dt;
    if (this.hitT < 0.9) { const e = Math.min(1, this.hitT / 0.08) * Math.pow(1 - (this.hitT - Math.min(this.hitT, 0.08)) / 0.82, 2) * this.hitK;
      this.addRot('chest', Diver.HIT_X * this.hitF * e, 0, Diver.HIT_Z * this.hitS * e); this.addRot('head', Diver.HIT_X * 0.6 * this.hitF * e, 0, Diver.HIT_Z * 0.5 * this.hitS * e);
      // 横へ押されたとき（動き㉗ 2026-12-10）：腰から下を押された向きへ回して、その向きへ足を運ぶ（前歩きの足運びのまま横へ滑っていた）。
      //   胸は逆へ回して、上半身と顔は前を向いたまま。押された向きの横の割合に応じて、0.6 秒の山なりで
      const side = Math.max(0, Math.min(1, (Math.abs(this.hitS) - 0.3) / 0.5));
      if (side > 0 && this.hitT < Diver.SIDE_T) { const y = Diver.SIDE_SIGN * Math.sign(this.hitS) * Diver.SIDE_YAW * side * Math.sin(Math.PI * this.hitT / Diver.SIDE_T) * (1 - this.swimOn);
        this.addRot('pelvis', 0, y, 0); this.addRot('chest', 0, -y, 0); this.sideY = y; } else this.sideY = 0;
      this.blendTo('upperArmL', -0.3, 0, Diver.HIT_ARM, 0.85 * e); this.blendTo('upperArmR', Diver.HIT_ARM_RX, 0, Diver.HIT_ARM_R, 0.85 * e); }
    // 3段目：手をつく（しゃがみは着地と同じ山を長く深く使う）
    if (this.brOn) { if (this.swimming) this.brOn = false;
      else {
        const w = this.braceW();
        if (w > 0.001) { const sd = Math.sign(this.hitS || 1) * Diver.BR_ARM_SIGN, A = Diver.BR_ARM, E = w * w * (3 - 2 * w);
          const both = Math.abs(this.hitS) < 0.4;   // 前・後ろから押されたときは両手、横からは押された側の手
          this.addRot('chest', Diver.BR_LEAN * E, 0, both ? 0 : -sd * Diver.BR_SIDE * E);
          if (both) { this.blendTo('upperArmL', A[0], A[1], A[2], E); this.blendTo('foreArmL', 0, 0, -Diver.BR_FORE, E); this.blendTo('upperArmR', A[0], -A[1], -A[2], E); this.blendTo('foreArmR', 0, 0, Diver.BR_FORE, E); }
          else if (sd > 0) { this.blendTo('upperArmL', A[0], A[1], A[2], E); this.blendTo('foreArmL', 0, 0, -Diver.BR_FORE, E); }
          else { this.blendTo('upperArmR', A[0], -A[1], -A[2], E); this.blendTo('foreArmR', 0, 0, Diver.BR_FORE, E); } }
        if (this.hitT > Diver.BR_T0 + Diver.BR_LEN) this.brOn = false; } }
    // 見回す（動き⑦）：頭と胸をゆっくり左→右→正面へ（最大 頭 50°・胸 15°）、少し上も見る
    { const on = this.idAct === 2 && !aiming && this.gzA < 0.3 && !this.swimming && !this.faceCam; this.lookS += ((on ? 1 : 0) - this.lookS) * Math.min(1, dt * 2.5);
      if (this.lookS > 0.001) { const u = Math.max(0, this.still - this.idT0), yw = Math.sin(u * 1.6) * 0.85 * Math.min(1, u / 0.8), E = this.lookS * this.lookS * (3 - 2 * this.lookS);
        this.addRot('head', -0.12 * E, yw * 0.75 * E * Diver.YAW, 0); this.addRot('chest', 0, yw * 0.25 * E * Diver.YAW, 0); } }
    // 視線（動き⑭）
    { const on = this.gzW > 0 && !aiming && this.ptT > Diver.PT_LEN && !this.swimming && !this.faceCam;
      if (on) { const r = this.root.position, dx = this.gzP.x - r.x, dz = this.gzP.z - r.z;
        let rel = Math.atan2(dx, dz) - this.root.rotation.y; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
        const ty = Math.max(-1.1, Math.min(1.1, rel)), tx = Math.max(-0.5, Math.min(0.5, -Math.atan2(this.gzP.y - (r.y + 1.75), Math.hypot(dx, dz))));
        const k = Math.min(1, dt * 6); this.gzY += (ty - this.gzY) * k; this.gzX += (tx - this.gzX) * k; }
      this.gzA += ((on ? Math.min(1, this.gzW) : 0) - this.gzA) * Math.min(1, dt * (on ? 5 : 3));
      // 目（動き⑭）：見る先と、いま頭が向いている向きの差だけ、目の光を先に動かす（頭が追いつくと正面へ戻る。首が回りきらない分は目で見る）。
      //   見る先が 35°以上いちどに変わったら、まばたきを1回
      { let ex = 0, ey = 0; if (on) { const r = this.root.position; let rel = Math.atan2(this.gzP.x - r.x, this.gzP.z - r.z) - this.root.rotation.y; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
          const tx = -Math.atan2(this.gzP.y - (r.y + 1.75), Math.hypot(this.gzP.x - r.x, this.gzP.z - r.z));
          ex = Math.max(-1, Math.min(1, (rel - this.gzY * 0.95 * this.gzA) / 0.5)); ey = Math.max(-1, Math.min(1, -(tx - this.gzX * 1.1 * this.gzA) / 0.4));
          if (Math.abs(rel - this.gzPrev) > 0.6) this.eyeBT = 0; this.gzPrev = rel; }
        else if (this.lookS > 0.05) { const u = Math.max(0, this.still - this.idT0); ex = (Math.sin((u + 0.35) * 1.6) - Math.sin(u * 1.6)) * 1.6 * this.lookS; }
        const k = Math.min(1, dt * 18); this.eyeX += (ex - this.eyeX) * k; this.eyeY += (ey - this.eyeY) * k;
        Diver.eyeOff.value.set(this.eyeX * Diver.EYE_X * Diver.EYE_SIGN, this.eyeY * Diver.EYE_Y);
        this.eyeBT += dt; Diver.eyeBlink.value = this.eyeBT < 0.14 ? Math.sin(Math.PI * this.eyeBT / 0.14) : 0; }
      if (this.gzA > 0.001) { const A = this.gzA * this.gzA * (3 - 2 * this.gzA);
        this.addRot('chest', 0, this.gzY * 0.25 * A * Diver.YAW, 0); this.addRot('head', this.gzX * 1.1 * A, this.gzY * 0.7 * A * Diver.YAW, 0); } }
    // 指さす・喜ぶ（動き⑱）
    this.ptT += dt; this.chT += dt; this.recT += dt;
    if (this.ptT < Diver.PT_LEN && !aiming) { const e0 = Math.min(1, this.ptT / Diver.PT_IN, (Diver.PT_LEN - this.ptT) / Diver.PT_OUT), e = e0 * e0 * (3 - 2 * e0);   // 上げ下げは山なり（動き⑦ 2026-12-10。前は 0.25 秒の一直線で、腕が1コマ 8.5° 跳ねていた）
      let rel = this.ptYaw - this.root.rotation.y; rel = Math.atan2(Math.sin(rel), Math.cos(rel)); const tw = Math.max(-0.9, Math.min(0.9, rel));
      this.addRot('chest', 0, tw * 0.55 * e * Diver.YAW, 0); this.addRot('head', 0, tw * 0.45 * e * Diver.YAW, 0);
      // 目標が横にあるほど腕を外へ開く。右側なら右腕で指す
      const k = Math.abs(tw) / 0.9, px = Diver.PT[0] + (Diver.PT_SIDE[0] - Diver.PT[0]) * k, pz = Diver.PT[2] + (Diver.PT_SIDE[2] - Diver.PT[2]) * k;
      if (tw >= 0) { this.blendTo('upperArmL', px, 0, pz, e); this.blendTo('foreArmL', 0, 0, 0, e); }
      else { const R = Diver.PT_R, RS = Diver.PT_RSIDE; this.blendTo('upperArmR', R[0] + (RS[0] - R[0]) * k, 0, R[2] + (RS[2] - R[2]) * k, e); this.blendTo('foreArmR', 0, 0, 0, e); } }
    { this.wlOn -= dt; let rel = this.wlYaw - this.root.rotation.y; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      const want = this.wlOn > 0 && !this.swimming && Math.abs(rel) < 2.0 && this.ptT > Diver.PT_LEN && this.chT > 1.6 && !(aiming && rel < 0) ? 1 : 0;
      this.wlW += (want - this.wlW) * Math.min(1, dt / (want ? Diver.WL_IN : Diver.WL_OUT) * 2.2);
      if (this.wlW > 0.002) {
        // 手を壁の面に合わせる（前の回の手首の位置で直す。入りの途中は直さない）
        if (want && this.wlAlong === this.wlAlong) { const along = this.wlAlong; this.wlS = Math.max(-1, Math.min(1, this.wlS + (Diver.WL_REACH - along) * Diver.WL_GAIN * dt)); }
        else if (!want) this.wlS *= Math.max(0, 1 - dt * 2);
        const s = this.wlS, e = this.wlW * this.wlW * (3 - 2 * this.wlW), k = Math.min(1, Math.abs(rel) / 1.2) * (1 + 0.35 * Math.max(0, s)), fo = s >= 0 ? Diver.WL_FORE * (1 - s) : Diver.WL_FORE - s;
        if (rel >= 0) { this.blendTo('upperArmL', Diver.PT[0] + (Diver.PT_SIDE[0] - Diver.PT[0]) * k, 0, Diver.PT[2] + (Diver.PT_SIDE[2] - Diver.PT[2]) * k, e); this.blendTo('foreArmL', 0, 0, -fo, e); }
        else { const R = Diver.PT_R, RS = Diver.PT_RSIDE; this.blendTo('upperArmR', R[0] + (RS[0] - R[0]) * k, 0, R[2] + (RS[2] - R[2]) * k, e); this.blendTo('foreArmR', 0, 0, fo, e); }
        this.addRot('chest', 0, Math.max(-0.5, Math.min(0.5, rel)) * 0.25 * e * Diver.YAW, 0); } }
    if (this.chT < 1.6 && !aiming) { const e = Math.min(1, this.chT / 0.2, (1.6 - this.chT) / 0.4), bob = Math.sin(this.chT * 9) * 0.25;
      this.blendTo('upperArmL', Diver.CH_L[0], Diver.CH_L[1], Diver.CH_L[2] + bob, e); this.blendTo('upperArmR', Diver.CH_R[0], Diver.CH_R[1], Diver.CH_R[2] - bob, e);
      this.blendTo('foreArmL', 0, 0, -0.5, e); this.blendTo('foreArmR', 0, 0, 0.5, e); this.addRot('chest', -0.12 * e, 0, 0); }
    // 通信を聞く（動き⑭ 2026-12-10）：話し始め（通信の灯りが半分を超えた瞬間）に、歩き以下の速さで、ほかの仕草・構え・泳ぎをしていなければ
    { const cv = Diver.comm.value; this.lsT += dt;
      if (cv > 0.5 && this.commWas <= 0.5 && this.t - this.lsLast > Diver.LS_GAP && !aiming && !this.swimming && sp < Diver.WALK_SPEED * 1.2 && this.waveT > 1.8 && this.chT > 1.6 && this.clT > Diver.CL_LEN && this.ptT > Diver.PT_LEN && this.idAct !== 3) { this.lsT = 0; this.lsLast = this.t; this.listens++; }
      this.commWas = cv;
      if (this.lsT < Diver.LS_LEN && !aiming && !this.swimming) { const e0 = Math.min(1, this.lsT / 0.45, (Diver.LS_LEN - this.lsT) / 0.5), e = e0 * e0 * (3 - 2 * e0);
        this.blendTo('upperArmL', Diver.LS_UA[0], Diver.LS_UA[1], Diver.LS_UA[2], e); this.blendTo('foreArmL', 0, 0, Diver.LS_FA, e);
        this.addRot('head', 0.06 * e, 0, Diver.LS_TILT * e); } }
    // 伸び（動き⑦ 2026-12-10）：長く立ち止まると、ときどき両腕を頭の上へまっすぐのばし、胸を反らせて上を見上げ、のびきったまま左右へゆっくり体を倒す。
    //   ほかの仕草（手を振る・喜ぶ・拍手・指さす）や構え・泳ぎの間はしない。ゆっくり上げて（約0.8秒）ゆっくり下ろす
    { const on = this.idAct === 3 && !aiming && !this.swimming && this.waveT > 1.8 && this.chT > 1.6 && this.clT > Diver.CL_LEN && this.ptT > Diver.PT_LEN && !this.faceCam;
      this.stS += ((on ? 1 : 0) - this.stS) * Math.min(1, dt * (on ? 1.8 : 2.4));
      if (this.stS > 0.001) { const e = this.stS * this.stS * (3 - 2 * this.stS), u = Math.max(0, this.still - this.idT0 - 0.8), side = Diver.ST_SIDE * Math.sin(u * 1.6) * e;
        this.blendTo('upperArmL', Diver.CH_L[0], 0, Diver.CH_L[2] - Diver.ST_UP, e); this.blendTo('upperArmR', Diver.CH_R[0], 0, Diver.CH_R[2] + Diver.ST_UP, e);
        this.blendTo('foreArmL', 0, 0, 0, e); this.blendTo('foreArmR', 0, 0, 0, e);
        this.addRot('chest', -Diver.ST_ARCH * e, 0, side); this.addRot('head', -Diver.ST_HEAD * e, 0, 0); } }
    // 拍手（動き⑱）：腕を胸の前へ出し、ひじを曲げて両手を寄せ、開いては合わせる。合わさる瞬間に手首が外へはね返る
    this.clT += dt; this.ndT += dt;
    if (this.clWait >= 0) { this.clWait += dt; if (!aiming) { this.clT = 0; this.clWait = -1; } else if (this.clWait > 3) this.clWait = -1; }
    if (this.clT < Diver.CL_LEN && !aiming) { const e = Math.min(1, this.clT / 0.22, (Diver.CL_LEN - this.clT) / 0.3);
      const ph = Math.max(0, this.clT - 0.22) * Diver.CL_HZ, o = 0.5 + 0.5 * Math.cos(ph * Math.PI * 2);   // 開いた形から入り、0 で合わさる（寄せる途中で手が交差しない）
      const hp = (ph + 0.5) % 1, hit = Math.exp(-hp * hp * 60) * (this.clT > 0.22 ? 1 : 0);   // 合わさった直後の手首のはね返り
      this.clO = o; const k = e * (1 - o);   // 開いた形へ寄せてから、閉じた形へ (1-o) だけ寄せる（四元数で補間するので、途中で腕がねじれない）
      for (const [S, P, Q] of [['L', Diver.CO_L, Diver.CL_L], ['R', Diver.CO_R, Diver.CL_R]] as const) {
        this.blendTo('upperArm' + S, P[0], P[1], P[2], e); this.blendTo('foreArm' + S, P[3], P[4], P[5], e);
        this.blendTo('upperArm' + S, Q[0], Q[1], Q[2], k); this.blendTo('foreArm' + S, Q[3], Q[4], Q[5], k); }
      this.addRot('handL', 0, 0, -0.35 * hit * e); this.addRot('handR', 0, 0, 0.35 * hit * e);
      this.addRot('head', 0.1 * e, 0, 0); this.addRot('chest', -0.05 * e - 0.03 * hit * e, 0, 0); }
    // うなずき（動き⑱）：頭を2回、小さく前へ倒す（1回目が深い）
    if (this.ndT < Diver.ND_LEN) { const u = this.ndT / Diver.ND_LEN, w = Math.sin(u * Math.PI * 2) ** 2 * (u < 0.5 ? 1 : 0.6) * this.ndK;
      this.addRot('head', Diver.ND_X * w, 0, 0); this.addRot('chest', Diver.ND_X * 0.15 * w, 0, 0); }
    // 上乗せ：構えると右腕を前へ伸ばし、胴と頭を道具の方へ向ける（アニメーションの上に重ねる）
    const A = this.aimS.step(aiming ? 1 : 0, dt);
    // 肩と腰のねじれ（動き⑧ 2026-12-10）：歩く・走るとき、肩は腰と逆へねじれる（本物：腰に対して 歩き約5割・走り約9割）。
    //   測ると腰は ±10.5° ねじれるのに、肩は ±1° だった（上半身が固まって見える）。腰の左右の線の向き（体の向きから見た）を毎コマ測り、その逆へ胸をねじる
    { const wv = (this.w.walk + this.w.run) * (1 - this.swimOn) * (1 - A) * (1 - Math.min(1, Math.abs(this.sideY) / Diver.SIDE_YAW));   // 横へよろける間は、腰を回しているのでねじれは足さない
      if (wv > 0.01 && this.b.thighL && this.b.thighR) {
        this.root.updateMatrixWorld(true); this.b.thighL.bone.getWorldPosition(this.twA); this.b.thighR.bone.getWorldPosition(this.twB); this.twA.sub(this.twB);
        const ry = this.root.rotation.y, h = Math.atan2(this.twA.x * Math.sin(ry) + this.twA.z * Math.cos(ry), this.twA.x * Math.cos(ry) - this.twA.z * Math.sin(ry));
        if (!Number.isFinite(this.hipM)) this.hipM = h; this.hipM += (h - this.hipM) * Math.min(1, dt * 1.5);
        const kk = Diver.TWIST_WALK + (Diver.TWIST_RUN - Diver.TWIST_WALK) * this.runShare;
        this.addRot('chest', 0, Diver.TWIST_SIGN * kk * (h - this.hipM) * wv, 0); } }
    if (A > 0.001) {
      const re = this.recT < Diver.REC_LEN ? this.recK * Math.pow(1 - this.recT / Diver.REC_LEN, 2) : 0;   // 反動（動き㉕）
      this.blendTo('upperArmR', -1.42 + pitch * 0.85 + Diver.REC_ARM * re, 0, Diver.ARM_DOWN + 0.05, A);
      this.blendTo('foreArmR', 0.3 + Diver.REC_FORE * re, 0, 0, A); if (re > 0.001) this.addRot('chest', Diver.REC_X * re * A, 0, 0);
      this.blendTo('handR', 0, 0, 0, A);
      this.twistS = this.twistS + (aimTwist - this.twistS) * Math.min(1, dt * 10);
      this.addRot('chest', 0, (0.2 + this.twistS * 0.7) * A, 0); this.addRot('head', -pitch * 0.35 * A, (-0.15 + this.twistS * 0.3) * A, 0);
    }
    // 指（動き⑱ 2026-12-09）：人さし指〜小指の骨を、付け根の関節で曲げる（0＝ふだんの軽く曲げた形、正で握る、負で開く）。
    //   右手は構えると道具を握る。手を振る・喜ぶ・拍手・泳ぐ・ひるむときは開く。指さす手は軽く握る
    { const open = Diver.FG_OPEN, wv = this.waveT < 1.8 && !aiming, ch = this.chT < 1.6 && !aiming, cl = this.clT < Diver.CL_LEN && !aiming, sw = this.swimOn > 0.5, hit = this.hitT < 0.5;
      const pt = this.ptT < Diver.PT_LEN && !aiming; let rel = this.ptYaw - this.root.rotation.y; rel = Math.atan2(Math.sin(rel), Math.cos(rel));
      const pL = !(wv || ch || hit || cl || sw) && pt && rel >= 0, pR = !(ch || hit || cl || A > 0.3 || sw) && pt && rel < 0;   // 指さす手
      const st = this.stS > 0.3, wlL = this.wlW > 0.3 && Math.atan2(Math.sin(this.wlYaw - this.root.rotation.y), Math.cos(this.wlYaw - this.root.rotation.y)) >= 0, wlR = this.wlW > 0.3 && !wlL; const tL = wv || ch || hit || st || wlL ? open : cl ? open * 0.8 : sw ? open * 0.7 : pL ? Diver.FG_GRIP : 0;
      const tR = ch || hit || st || (wlR && A <= 0.3) ? open : cl ? open * 0.8 : A > 0.3 ? Diver.FG_GRIP : sw ? open * 0.7 : pR ? Diver.FG_GRIP : 0;
      const k = Math.min(1, dt * 12); this.fgL += (tL - this.fgL) * k; this.fgR += (tR - this.fgR) * k;
      // 人さし指（2026-12-10）：ふだんはほかの指と同じだけ曲げ、指さす手だけ伸ばす（ほかの指は握る）
      this.ixL += ((pL ? Diver.IX_POINT : tL) - this.ixL) * k; this.ixR += ((pR ? Diver.IX_POINT : tR) - this.ixR) * k;
      for (const [S, c] of [['L', this.fgL], ['R', this.fgR]] as const) { const r = this.b['fingers' + S]; if (!r) continue;
        this.qa.setFromAxisAngle(S === 'L' ? Diver.FG_AX_L : Diver.FG_AX_R, c); r.bone.quaternion.copy(r.rest).multiply(this.qa);
        // 薬指・小指（2026-12-12）：ふだんは小指ほど少し深く曲げ（手の自然な形）、握るときは少し遅れて深く、開くときはそろって開く
        for (const [n, off, gain, lag] of [['ring', Diver.RING_OFF, 1.08, 10], ['little', Diver.LITTLE_OFF, 1.18, 7.5]] as const) { const rb = this.b[n + S]; if (!rb) continue;
          const key = n + S, want = c * gain + off * Math.max(0, Math.min(1, 1 + c / 0.3)); const cur = (this.fx[key] ??= want); this.fx[key] = cur + (want - cur) * Math.min(1, dt * lag);
          this.qa.setFromAxisAngle(S === 'L' ? Diver.FG_AX_L : Diver.FG_AX_R, this.fx[key]); rb.bone.quaternion.copy(rb.rest).multiply(this.qa); }
        // 親指（2026-12-10）：握ると人さし指の方へ寄り、開くと外へ広がる
        const ix = this.b['index' + S]; if (ix) { this.qa.setFromAxisAngle(S === 'L' ? Diver.IX_AX_L : Diver.IX_AX_R, S === 'L' ? this.ixL : this.ixR); ix.bone.quaternion.copy(ix.rest).multiply(this.qa); }
        const t = this.b['thumb' + S]; if (t) { this.qa.setFromAxisAngle(S === 'L' ? Diver.TH_AX_L : Diver.TH_AX_R, c * Diver.TH_K); t.bone.quaternion.copy(t.rest).multiply(this.qa); } } }
    // 動き㉘（2026-12-09）：けり出しと着地の間だけ、腕は前のコマの形から ARM_FOLLOW/秒 の速さで追う（タメと余韻）。
    //   陸と泳ぎの動きが急に入れかわる瞬間に、前腕が1コマで走りより大きく飛んでいた（⑨の残り）。追従を少し遅らせ、腕があとから付いてくる
    // 着地は、ぶつかる最初の 0.3 秒だけ追わせ、少し速めに離す（しゃがんだ姿の腕が残ったまま体が起き上がり、着地の0.4秒後に手が25cm
    //   はね上がっていた：動き⑨、2026-12-09）。けり出しは今までどおり
    const tw = this.kickT < 0.55 || this.pulseT < Diver.LAND_HOLD ? 1 : 0;
    this.armF = tw ? 1 : this.armF * Math.max(0, 1 - dt * (this.kickT < 0.9 ? 4 : Diver.LAND_REL));   // 入るときはすぐ（前のコマの形を保つだけなので飛ばない）、抜けるときはゆっくり
    const fk = 1 - this.armF * Math.exp(-dt * Diver.ARM_FOLLOW);   // 1：そのまま、小さいほど前のコマに近い
    for (const n of Diver.ARM_BONES) { const r = this.b[n]; if (!r) continue; const pq = (this.armPrev[n] ??= r.bone.quaternion.clone());
      if (this.armF > 0.001) r.bone.quaternion.copy(pq.slerp(r.bone.quaternion, fk)); pq.copy(r.bone.quaternion); }
  }
  static FG_OPEN = -0.45; static FG_GRIP = 0.5;
  // 指を握る向きに曲げる軸（骨の中の向き）。指の骨に重みの付いた頂点の重心（指先が曲がっている手のひら側）へ、骨の向きを倒す軸を実測で求めた
  static FG_AX_L = new THREE.Vector3(-0.787, 0, 0.617).normalize(); static FG_AX_R = new THREE.Vector3(-0.787, 0, -0.617).normalize();
  // 親指を人さし指の先へ寄せる軸（骨の中の向き）。指を握った形で、骨に直角な軸を30°おきに回して、親指の先が人さし指〜小指の先へいちばん近づく向き（左240°・右120°）
  static TH_AX_L = new THREE.Vector3(-0.5, 0, -0.866); static TH_AX_R = new THREE.Vector3(-0.5, 0, 0.866); static TH_K = 0.9;
  // 人さし指を握る向きに曲げる軸（骨の中の向き）。骨に直角な軸を30°おきに試し、指先が手首へいちばん近づく向き（左45°・右315°）
  static IX_AX_L = new THREE.Vector3(0.707, 0, 0.707); static IX_AX_R = new THREE.Vector3(0.707, 0, -0.707); static IX_POINT = -0.35;
  private ixL = 0; private ixR = 0;
  /** いまの人さし指の曲げ（左・右）。測定用 */
  index() { return [this.ixL, this.ixR]; }
  private fgL = 0; private fgR = 0; private fx: Record<string, number> = {}; static RING_OFF = 0.1; static LITTLE_OFF = 0.22;
  /** いまの指の曲げ（左・右）。測定用 */
  fingers() { return [this.fgL, this.fgR]; }
  /** 足の指先の位置（ワールド、0＝左・1＝右）。粘液の糸（strands.ts）用 */
  toeTip(i: number, out: THREE.Vector3) { const r = this.b[i ? 'toeR' : 'toeL']; if (!r) return false; out.set(0, Diver.TOE_LEN, 0); r.bone.localToWorld(out); return true; }
  static ARM_FOLLOW = 10; static ARM_BONES = ['upperArmL', 'foreArmL', 'handL', 'upperArmR', 'foreArmR', 'handR'];
  private armF = 0; private armPrev: Record<string, THREE.Quaternion> = {};
  // ---- 動き④（2026-12-09）：坂の足のIK ----
  //   アニメーションは平らな床で作ってあるので、プラークの山のような坂では、上り側の足が床にめり込み（最大 15.6cm 相当）、下り側の足が浮いていた（17.5cm）。
  //   片足ずつ、足の真下の床の高さと体の位置の床の高さの差だけ足首を上げ下げし（ひざを曲げのばす 2 本の骨の IK）、届かない分は腰を下げる。
  //   足首は元の向きを保ち、着いている足は床の傾きに合わせる。泳いでいるときは使わない
  static TOE = 0.18; static TOE_GAP = 0.012; static TOE_LEN = 0.065; static TOE_MAX = 0.9; toeA = [0, 0]; toeMax = 0; static UP = new THREE.Vector3(0, 1, 0);   // 足首からつま先の付け根まで（15cm 相当）、床とのすき間（1cm 相当）
  // ---- 動き⑲（2026-12-10）：足のころがり（かかと着地とけり出し） ----
  //   本物の歩き（健康な成人 292 人、足の甲の慣性センサー：Fang ら 2018）では、かかとが着く瞬間の足と床の角度が約 24°（つま先が上）、
  //   足が床を離れる瞬間が約 70°（20〜59歳 68〜71°）。潜行士は歩きで 約 -5°（ほぼ平ら）と 42°、走りで 52°、ダッシュで 57° だった。
  //   歩の位相（左足は 0 でかかとが着く。右足は 0.5 ずらす）に合わせて、
  //   ・かかと着地：着く少し前（位相 0.88）からつま先を上げ、着いて足裏が床に着く（歩き 0.14・走り 0.08）までに戻す（足首のまわりに回す）
  //   ・けり出し：かかとが上がり始める（歩き 0.32・走り 0.24）から、つま先が離れる（歩き 0.62・走り 0.40）まで、母趾球（足首から TOE 先）を軸に
  //     足を前へ倒してかかとを持ち上げ、離れたあと 0.12 で戻す。指は前からの指の関節の IK で床に沿う
  static HS_WALK = 0.42; static HS_RUN = 0.16; static PO_WALK = 0.8; static PO_RUN = 0.22; static ROLL_SIGN = 1;
  rollW = 0; rollA = [0, 0]; rollB = [0, 0];
  private rollEnv(g: number, rs: number) {   // g：その足の位相（0＝かかとが着く）。戻り値 [かかと着地の重み, けり出しの重み]
    const sm = (x: number) => { const c = Math.max(0, Math.min(1, x)); return c * c * (3 - 2 * c); };
    const flat = 0.14 - 0.06 * rs, hOn = 0.32 - 0.08 * rs, off = 0.62 - 0.22 * rs, back = 0.12;
    const hs = g > 0.88 ? sm((g - 0.88) / 0.12) : g < flat ? 1 - sm(g / flat) : 0;
    const po = g >= hOn && g < off ? sm((g - hOn) / (off - hOn)) : g >= off && g < off + back ? 1 - sm((g - off) / back) : 0;
    return [hs, po];
  }
  static IK_RATE = 8; private ikOff = 0; private prevRootY = NaN; static STEP_JUMP = 0.05; private preY = [0, 0]; private ikD = [0, 0]; private ikF = [NaN, NaN]; private ikW = 0;   // ikF：足の下の床の高さ（なめらかにした世界の高さ。体の上下は遅らせない）
  private brPh = 0; private brLen = 3.7; private swPh = 0.3; private swLen = 7.5; private swayX = 0; private breathY = 0;
  private iv = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  private iq = [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()];
  /** 足もとを床に合わせる。update のあとに呼ぶ。floor：その場所の床の高さ */
  footIK(floor: (x: number, z: number) => number, dt: number) {
    const L = this.b.thighL, R = this.b.thighR; if (!L || !R || !this.b.shinL || !this.b.footL) return;
    const rootY = this.root.position.y, air = rootY - floor(this.root.position.x, this.root.position.z);
    this.ikW += ((this.swimOn < 0.2 && air < 0.25 ? 1 : 0) - this.ikW) * Math.min(1, dt * 6);
    if (this.kickT < Diver.KICK_T2) this.ikW = 0;   // けり出しの間は使わない（体の位置が先に上がるので、床が下にあると取りちがえて足を下げてしまう）
    let kOff = this.kickOff(); this.holder.position.set(0, -Diver.HIP + kOff, 0); this.root.updateMatrixWorld(true);
    if (this.kickT < Diver.KICK_T2) {   // しゃがむ間に足が床より下へ行かないよう、見た目の体を持ち上げる
      const fv = this.iv[0], fy = Math.min(this.b.footL.bone.getWorldPosition(fv).y, this.b.footR.bone.getWorldPosition(fv).y);
      kOff += Math.max(0, this.kickY0 + Diver.FOOT_H - fy); this.holder.position.y = -Diver.HIP + kOff; this.root.updateMatrixWorld(true); }
    // 歩幅を広げる（動き⑰）：腰から足首への脚の前後の角度を、走っている間の平均（1.5秒ほどでならす）を中心に strideK 倍にのばす。
    //   脚全体を腰のまわりに回すので、足の前後の動きがそのまま strideK 倍になり、1周期で進む距離を strideK 倍にしても足は滑らない
    //   （太ももの回転だけをのばすと、ひざの曲がりのせいで足の動きが比例せず、着いている間に足が前後へ動いた）
    // 脚の振りをのばすと、脚が腰のまわりに回るぶん足首が上がる（歩きで 2倍にのばすと、着いているはずの足が浮いた）。高さはのばす前のまま使う
    this.preY[0] = this.b.footL.bone.getWorldPosition(this.iv[0]).y; this.preY[1] = this.b.footR.bone.getWorldPosition(this.iv[0]).y;
    if (this.ikW > 0.01) { const lat = this.iv[3].set(1, 0, 0).applyQuaternion(this.root.quaternion), fw = this.iv[4].set(0, 0, 1).applyQuaternion(this.root.quaternion);
      (['L', 'R'] as const).forEach((s, i) => { const th = this.b['thigh' + s].bone, hp = th.getWorldPosition(this.iv[0]), d = this.b['foot' + s].bone.getWorldPosition(this.iv[1]).sub(hp);
        const phi = Math.atan2(d.dot(fw), -d.y); if (this.w.run + this.w.walk < 0.5 || this.swimOn > 0.2) this.legMean[i] = phi; else this.legMean[i] += (phi - this.legMean[i]) * Math.min(1, dt * 0.7);
        const ex = (this.strideK - 1) * (phi - this.legMean[i]) * this.ikW; if (Math.abs(ex) < 1e-4) return;
        this.iq[0].setFromAxisAngle(lat, -ex); th.getWorldQuaternion(this.iq[1]).premultiply(this.iq[0]); th.parent!.getWorldQuaternion(this.iq[2]); th.quaternion.copy(this.iq[2].invert().multiply(this.iq[1])); th.updateMatrixWorld(true); }); }
    if (this.ikW < 0.01) { this.ikOff = 0; this.prevRootY = NaN; this.ikD[0] = this.ikD[1] = 0; this.ikF[0] = this.ikF[1] = NaN; return; }
    const [hip, knee, ank, tgt, tmp] = this.iv; const [qa, qb, qc, qf] = this.iq;
    const sides = ['L', 'R'] as const; const ankY = [0, 0], ankP: THREE.Vector3[] = [new THREE.Vector3(), new THREE.Vector3()];
    sides.forEach((s, i) => { this.b['foot' + s].bone.getWorldPosition(ankP[i]); ankP[i].y = this.preY[i]; ankY[i] = ankP[i].y;
      // 動き④：なめらかにするのは床の高さだけで、それも1秒に IK_RATE までの速さ制限（坂なら遅れず、急な段差だけゆっくり）。体の高さとの差をなめらかにすると、坂を下る間は体が下がるぶん遅れて、着いた足首が床へ沈む（下り 2.7cm／平ら 5.8cm だった）
      const fh = floor(ankP[i].x, ankP[i].z); this.ikF[i] = Number.isNaN(this.ikF[i]) || fh > this.ikF[i] ? fh : this.ikF[i] + Math.max(-dt * Diver.IK_RATE, fh - this.ikF[i]);   // 上りの段は遅らせない（遅らせると、段の角に足がめりこんだ：17cm の段で -4.8cm）
      this.ikD[i] = Math.max(-0.7, Math.min(0.7, this.ikF[i] - rootY));
      // 足のころがり（動き⑲）：けり出しは母趾球を軸に足を前へ倒す（足首の目標が上がって前へ出る）。かかと着地は足首を軸につま先を上げる（下で向きだけ回す）
      const rs = this.runShare, [hs, po] = this.rollEnv(((this.gait - (i ? 0.5 : 0)) % 1 + 1) % 1, rs), rw = this.rollW * this.ikW;
      this.rollA[i] = hs * (Diver.HS_WALK + (Diver.HS_RUN - Diver.HS_WALK) * rs) * rw; this.rollB[i] = po * (Diver.PO_WALK + (Diver.PO_RUN - Diver.PO_WALK) * rs) * rw;
      if (this.rollB[i] > 1e-4) { this.b['foot' + s].bone.getWorldQuaternion(this.iq[3]); const d = this.iv[2].set(0, 1, 0).applyQuaternion(this.iq[3]), ax = this.iv[3].crossVectors(d, Diver.UP);
        if (ax.lengthSq() > 1e-8) { const ball = this.iv[4].copy(ankP[i]).addScaledVector(d, Diver.TOE); this.iq[0].setFromAxisAngle(ax.normalize(), -this.rollB[i] * Diver.ROLL_SIGN);
          ankP[i].sub(ball).applyQuaternion(this.iq[0]).add(ball); ankY[i] = ankP[i].y; } } });
    const want = Math.min(0, this.ikD[0], this.ikD[1]) * this.ikW;
    // 段差（動き④ 2026-12-11）：体の位置（root）は床の高さへ1コマで跳ぶので、段に乗った瞬間に腰が 14cm 跳ね上がっていた。
    //   1コマに 4cm を超える上下の跳びは ikOff で打ち消して、見た目の腰を続けて動かし、そこから ikOff を want へゆっくり戻す
    if (!Number.isNaN(this.prevRootY)) { const jump = rootY - this.prevRootY; if (Math.abs(jump) > Diver.STEP_JUMP && this.ikW > 0.5) this.ikOff = Math.max(-0.7, Math.min(0.7, this.ikOff - jump)); }
    this.prevRootY = rootY;
    this.ikOff += (want - this.ikOff) * Math.min(1, dt * (this.ikOff > want ? 6 : 10));
    this.holder.position.set(this.swayX * this.ikW, -Diver.HIP + this.ikOff + (this.breathY - this.brakeDrop) * this.ikW + kOff, 0); this.root.updateMatrixWorld(true);   // 待機の重心移動・呼吸（足は下の IK で元の場所に残す）
    sides.forEach((s, i) => {
      const th = this.b['thigh' + s].bone, sh = this.b['shin' + s].bone, ft = this.b['foot' + s].bone;
      const ty = ankY[i] + this.ikD[i] * this.ikW;   // 足首の目標の高さ（腰を下げる前のアニメーションの高さ＋床の差）
      ft.getWorldQuaternion(qf);   // 足首の向きは IK の前のまま保つ
      { const ra = this.rollA[i] - this.rollB[i]; if (Math.abs(ra) > 1e-4) { const d = tmp.set(0, 1, 0).applyQuaternion(qf), ax = tgt.crossVectors(d, Diver.UP); if (ax.lengthSq() > 1e-8) { qb.setFromAxisAngle(ax.normalize(), ra * Diver.ROLL_SIGN); qf.premultiply(qb); } } }   // 足のころがり（動き⑲）：向き
      th.getWorldPosition(hip); sh.getWorldPosition(knee); ft.getWorldPosition(ank);
      tgt.set(ankP[i].x, ty, ankP[i].z);   // 体を横へずらしても、足は元の場所に着いたまま
      const a = hip.distanceTo(knee), bl = knee.distanceTo(ank), c = Math.max(0.05, Math.min(a + bl - 0.01, hip.distanceTo(tgt)));
      // ひざ：曲げる軸（太もも→すね と すね→足首 の外積）のまわりに、3 辺の長さに合う角度まで回す
      const u = tmp.copy(knee).sub(hip), v = new THREE.Vector3().copy(ank).sub(knee); const axis = new THREE.Vector3().crossVectors(u, v);
      if (axis.lengthSq() < 1e-8) { axis.set(1, 0, 0).applyQuaternion(this.root.quaternion); } axis.normalize();
      const cur = Math.acos(Math.max(-1, Math.min(1, -u.dot(v) / (a * bl)))), des = Math.acos(Math.max(-1, Math.min(1, (a * a + bl * bl - c * c) / (2 * a * bl))));
      sh.getWorldQuaternion(qa); qb.setFromAxisAngle(axis, cur - des); qa.premultiply(qb);
      th.getWorldQuaternion(qc); sh.quaternion.copy(qc.invert().multiply(qa)); sh.updateMatrixWorld(true);
      // 太もも：腰から足首への向きを、腰から目標への向きに合わせる
      ft.getWorldPosition(ank); const from = new THREE.Vector3().copy(ank).sub(hip).normalize(), to = new THREE.Vector3().copy(tgt).sub(hip).normalize();
      qb.setFromUnitVectors(from, to); th.getWorldQuaternion(qa); qa.premultiply(qb); th.parent!.getWorldQuaternion(qc); th.quaternion.copy(qc.invert().multiply(qa)); th.updateMatrixWorld(true);
      // 足首：元の向きに戻し、床に近い（着いている）ほど床の傾きに合わせる
      ft.getWorldPosition(ank); const e = 0.25, nx = floor(ank.x - e, ank.z) - floor(ank.x + e, ank.z), nz = floor(ank.x, ank.z - e) - floor(ank.x, ank.z + e);
      const n = new THREE.Vector3(nx, 2 * e, nz).normalize(); const near = Math.max(0, 1 - (ank.y - floor(ank.x, ank.z)) / 0.25) * this.ikW;
      qb.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); qa.identity().slerp(qb, near); qf.premultiply(qa);
      sh.getWorldQuaternion(qc); ft.quaternion.copy(qc.invert().multiply(qf)); ft.updateMatrixWorld(true);
      // つま先（動き⑲）：足の骨の先 TOE 先がつま先の付け根。坂の上り側などでつま先が床より下になるときは、足首を軸につま先を持ち上げる
      for (let it = 0; it < 3; it++) { const d = tmp.set(0, 1, 0).applyQuaternion(qf), toe = tgt.copy(ank).addScaledVector(d, Diver.TOE), fl = floor(toe.x, toe.z) + Diver.TOE_GAP;
        if (toe.y < fl) { const ang = Math.min(0.8, Math.asin(Math.min(1, (fl - toe.y) / Diver.TOE))) * this.ikW, ax = hip.crossVectors(d, Diver.UP);
          if (ax.lengthSq() > 1e-8) { qb.setFromAxisAngle(ax.normalize(), ang); qf.premultiply(qb); sh.getWorldQuaternion(qc); ft.quaternion.copy(qc.invert().multiply(qf)); ft.updateMatrixWorld(true); } } else break; }   // 持ち上げた先の床がまた高いこともあるので3回まで
      // 足の指（動き⑲ 2026-12-10）：付け根から先（TOE_LEN）が床より下に入るときは、足の指の関節だけを上へ曲げて床に沿わせる（けり出しでかかとが上がっても、指先は床に残る）
      const tb = this.b['toe' + s]?.bone; if (tb) { tb.quaternion.copy(this.b['toe' + s].rest); tb.updateMatrixWorld(true); this.toeA[i] = 0;
        for (let it = 0; it < 2; it++) { tb.getWorldPosition(tmp); tb.getWorldQuaternion(qa); const d = knee.set(0, 1, 0).applyQuaternion(qa), tip = ank.copy(tmp).addScaledVector(d, Diver.TOE_LEN), fl = floor(tip.x, tip.z) + Diver.TOE_GAP * 0.5;
          if (tip.y >= fl) break; const ang = Math.min(Diver.TOE_MAX - this.toeA[i] * (it ? 1 : 0), Math.asin(Math.min(1, (fl - tip.y) / Diver.TOE_LEN))) * this.ikW, ax = hip.crossVectors(d, Diver.UP);
          if (ax.lengthSq() < 1e-8 || ang <= 0) break; qb.setFromAxisAngle(ax.normalize(), ang); qa.premultiply(qb); tb.parent!.getWorldQuaternion(qc); tb.quaternion.copy(qc.invert().multiply(qa)); tb.updateMatrixWorld(true); this.toeA[i] += ang; }
        if (this.toeA[i] > this.toeMax) this.toeMax = this.toeA[i]; }
    });
  }
  /** アニメーションの姿勢に、体の向きを基準にした回転を上乗せする */
  private addRot(n: string, x: number, y: number, z: number) {
    const r = this.b[n]; if (!r) return;
    this.qa.setFromAxisAngle(r.ax, x); this.qb.setFromAxisAngle(r.ay, y); this.qc.setFromAxisAngle(r.az, z);
    this.qa2.copy(this.qa).multiply(this.qb).multiply(this.qc); r.bone.quaternion.premultiply(this.qa2);
  }
  /** アニメーションの姿勢から、体の向きを基準にした目標の姿勢へ、割合 t だけ寄せる */
  private blendTo(n: string, x: number, y: number, z: number, t: number) {
    const r = this.b[n]; if (!r) return;
    this.qa.setFromAxisAngle(r.ax, x); this.qb.setFromAxisAngle(r.ay, y); this.qc.setFromAxisAngle(r.az, z);
    this.qt.copy(this.qa).multiply(this.qb).multiply(this.qc).multiply(r.rest);
    r.bone.quaternion.slerp(this.qt, t);
  }
}
