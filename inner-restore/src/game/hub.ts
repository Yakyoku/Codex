// 全身マップ（ハブ）：患者・灯（あかり）の全身を、透ける立体の人体で見せる。治した器官から順に、色と脈動が戻る。
// 画面版：図鑑の3Dと同じく、画面のキャンバスに描き、ドラッグで回す・器官をタップで選ぶ。VR 版：目の前に浮かべてのぞき込む。
import * as THREE from 'three/webgpu';
import { tsl } from '../core/tsl';
import { loadGLB, makeEnvironment } from '../core/assets';
import { stageZones, stageProgress } from '../stages/zone';
import type { Save } from '../core/save';
const { uniform, color, float, mix, pow, saturate, dot, normalView, positionViewDirection, sin, positionWorld, uv, length, smoothstep, vertexColor, positionLocal, step, vec3, cos, vec2, abs, fract, attribute } = tsl;

/** 模型と同じ時刻の表情（眠り・反応・目覚め、まばたき、まぶたが少し開く一瞬）。画面版と VR 版の顔の窓で共通 */
export function faceState(m: { t: { value: unknown }; awake: unknown; react: unknown }) {
  const t = m.t.value as number, fr = (x: number) => x - Math.floor(x), b = fr(t * 0.21), p = fr(t * 0.13);
  return { st: (m.awake ? 'awake' : m.react ? 'peek' : 'sleep') as 'sleep' | 'peek' | 'awake', blink: !!m.awake && b < 0.06, peek: !!m.react && p > 0.02 && p < 0.11 };
}
export interface Organ { id: string; ja: string; stage: number; ready: boolean; at: THREE.Vector3; r: number; note: string }
type J = Record<string, number[]>;
/** 器官の位置（関節の位置から。患者の左は +x、正面は +z）。ステージの順はゲームの約束どおり */
export function organs(j: J): Organ[] {
  const v = (k: string) => new THREE.Vector3(...(j[k] as [number, number, number]));
  const eye = v('l-eye').add(v('r-eye')).multiplyScalar(0.5);
  const chest = v('spine-3').lerp(v('neck'), 0.55);
  return [
    { id: 'eye', ja: '目', stage: 1, ready: true, at: eye.clone().add(new THREE.Vector3(0, 0.004, 0.012)), r: 0.02, note: '水晶体の濁りを晴らし、網膜の血流と視細胞を治す' },
    { id: 'nose', ja: '鼻', stage: 2, ready: stageZones('nose').length > 0, at: eye.clone().add(new THREE.Vector3(0, -0.03, 0.03)), r: 0.012, note: '線毛の波と粘液の流れを取り戻す' },
    { id: 'lung', ja: '肺', stage: 3, ready: stageZones('lung').length > 0, at: chest.clone().add(new THREE.Vector3(0, 0.02, 0.02)), r: 0.11, note: '肺胞に沈着した粒子を取り除き、ガス交換を再開させる' },
    { id: 'gut', ja: '腸', stage: 4, ready: stageZones('gut').length > 0, at: v('spine-1').lerp(v('pelvis'), 0.3).add(new THREE.Vector3(0, 0, 0.05)), r: 0.09, note: '腸内細菌の勢力図を塗り替える' },
    { id: 'vessel', ja: '血管', stage: 5, ready: stageZones('vessel').length > 0, at: v('l-elbow').lerp(v('l-shoulder'), 0.4), r: 0.03, note: 'プラークと血栓を取り除く（器官どうしをつなぐ道）' },
    { id: 'heart', ja: '心臓', stage: 6, ready: stageZones('heart').length > 0, at: chest.clone().add(new THREE.Vector3(0.035, -0.03, 0.04)), r: 0.045, note: '乱れた電気信号を整える' },
    { id: 'brain', ja: '脳', stage: 7, ready: stageZones('brain').length > 0, at: v('head').add(new THREE.Vector3(0, 0.11, -0.02)), r: 0.06, note: '切れた回路をつなぎ、沈着物を取り除く' },
  ];
}
/** 目の進み具合（0〜1）：治しきった区域の数 */
export const eyeProgress = (s: Save) => stageProgress(s.done, 'eye');
export const noseProgress = (s: Save) => stageProgress(s.done, 'nose');

/** バイタル（ゲーム上の目安の数値。治した器官に応じて戻る）。目は視力の目安だけが変わる */
export function vitals(s: Save) {
  const e = eyeProgress(s), n = noseProgress(s);
  return [
    { k: '視力（目安）', v: (0.1 + 0.9 * e).toFixed(1), ok: e >= 1 },
    { k: '嗅覚（目安）', v: n >= 1 ? 'ほぼ正常' : n > 0 ? '少し戻った' : 'ほとんど感じない', ok: n >= 1 },
    { k: 'おなかの調子', v: stageProgress(s.done, 'gut') >= 1 ? '落ち着いている' : stageProgress(s.done, 'gut') > 0 ? '少し楽に' : '痛み・食欲がない', ok: stageProgress(s.done, 'gut') >= 1 },
    { k: '手足のあたたかさ', v: stageProgress(s.done, 'vessel') >= 1 ? 'あたたかい・足の脈がふれる' : stageProgress(s.done, 'vessel') > 0 ? '少し戻った' : '冷たく、足の脈が弱い', ok: stageProgress(s.done, 'vessel') >= 1 },
    { k: '心拍', v: stageProgress(s.done, 'heart') >= 1 ? '72 回/分・規則正しい' : `${Math.round(112 - 30 * stageProgress(s.done, 'heart'))} 回/分・${stageProgress(s.done, 'heart') > 0 ? '少し乱れ' : '乱れ'}`, ok: stageProgress(s.done, 'heart') >= 1 },
    { k: '意識', v: stageProgress(s.done, 'brain') >= 1 ? '戻った（目を開けた）' : stageProgress(s.done, 'brain') > 0 ? '呼びかけに、かすかに反応' : '戻っていない', ok: stageProgress(s.done, 'brain') >= 1 },
    { k: '血中の酸素', v: `${Math.round(91 + 7 * stageProgress(s.done, 'lung'))} %`, ok: stageProgress(s.done, 'lung') >= 1 },
    { k: '呼吸', v: `${Math.round(22 - 7 * stageProgress(s.done, 'lung'))} 回/分`, ok: stageProgress(s.done, 'lung') >= 1 },
  ];
}

/** 人体と器官の目印（画面版・VR 版で共用） */
export async function buildHubModel(save: Save) {
  const [g, j] = await Promise.all([loadGLB('/static/models/hub_body.glb'), fetch('/static/data/hub.json').then((r) => r.json() as Promise<{ joints: J }>)]);
  const grp = new THREE.Group(); const t = uniform(0);
  let geo: THREE.BufferGeometry | null = null;
  g.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.updateWorldMatrix(true, false); geo = m.geometry.clone().applyMatrix4(m.matrixWorld); } });
  // 透ける体：縁ほど光る（X 線写真のような）。病のあいだは青白く、治るほど温かい色が差す
  const e = eyeProgress(save);
  // 体は、いちばん手前の面だけを光らせる（先に奥行きだけを描く）。裏の面や、口の中・眼球の裏などの内側の形が透けて、顔が崩れて見えるのを防ぐ
  // 姿勢（キャラクター④）：病のあいだは背中が丸まり、うつむいている。治した器官が増えるほど背筋が伸び、顔が上がる。
  //   腰（y≈0.98）を中心に、上ほど大きく前へ曲げる（頭はさらに少しうつむく）。呼吸で胸がゆっくりふくらむ（治るほど深く、ゆったり）
  const ids = ['eye', 'nose', 'lung', 'gut', 'vessel', 'heart', 'brain'] as const;
  const health = ids.reduce((a, id) => a + stageProgress(save.done, id), 0) / ids.length, slump = 1 - health;
  const bendAt = (y: number) => slump * (0.2 * THREE.MathUtils.smoothstep(y, 0.95, 1.45) + 0.24 * THREE.MathUtils.smoothstep(y, 1.42, 1.56));
  const P0 = positionLocal, yy = P0.y.sub(0.98);
  const ang = smoothstep(0.95, 1.45, P0.y).mul(0.2 * slump).add(smoothstep(1.42, 1.56, P0.y).mul(0.24 * slump));
  const breath = sin(t.mul(1.1 + 0.5 * slump)).mul(0.5).add(0.5).mul(smoothstep(1.05, 1.3, P0.y).mul(smoothstep(1.5, 1.35, P0.y))).mul(0.004 + 0.004 * health);
  const posed = vec3(P0.x, yy.mul(cos(ang)).sub(P0.z.mul(sin(ang))).add(0.98), yy.mul(sin(ang)).add(P0.z.mul(cos(ang))).add(breath));
  const pre = new THREE.MeshBasicNodeMaterial({ colorWrite: false, side: THREE.FrontSide }); pre.positionNode = posed;
  const bm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: THREE.FrontSide, blending: THREE.AdditiveBlending });
  const rim = pow(float(1).sub(saturate(dot(normalView, positionViewDirection).abs())), float(2.2));
  const scan = smoothstep(0.02, 0.0, positionWorld.y.sub(sin(t.mul(0.6)).mul(0.9).add(0.85)).abs());   // 上下に行き来する走査の線
  // 部品ごとの色（頂点の色の R：体 0／患者衣 0.5／髪 0.8／眼鏡 1.0。tools/blender/make_hub_body.py）
  //   患者衣は青みのある白に、縦のやわらかなひだ。髪は銀色に明るく、眼鏡のふちはいちばん明るく
  const part = vertexColor().r;
  const isGown = step(0.3, part).mul(float(1).sub(step(0.65, part))), isHair = step(0.65, part).mul(float(1).sub(step(0.9, part))), isGlass = step(0.9, part);
  const skin = mix(color(0x5c8cff), color(0xffb07a), float(0.1 + 0.4 * e));
  const pleat = sin(positionLocal.x.mul(55).add(sin(positionLocal.y.mul(7).add(positionLocal.x.mul(13))).mul(2.2))).mul(0.5).add(0.5).pow(2).mul(0.14);
  const gown = mix(color(0x6fb8d8), color(0xd8eef2), float(0.25 + 0.35 * e)).mul(float(0.85).add(pleat));
  const tint = mix(mix(mix(skin, gown, isGown), color(0xdfe6ff), isHair), color(0xffffff), isGlass);
  const glow = rim.mul(0.95).add(0.07).add(isHair.mul(0.08)).add(isGlass.mul(0.6)).add(isGown.mul(0.05));
  // 顔の表情（キャラクター⑩）：眠っている間は、まぶたを閉じた下向きの弧と、まっすぐ結んだ口。
  //   脳の治療が進むと、ときどきまぶたがかすかに開く（呼びかけへの反応）。脳を治しきると目を開け、ときどきまばたきし、口もとがほほえむ。
  //   眼鏡の丸の中に、体と同じ光の線で描く（顔の正面だけ。模型の目の位置は hub.json の l-eye／r-eye）
  const brain = stageProgress(save.done, 'brain'), awake = brain >= 1 ? 1 : 0, react = brain > 0 && brain < 1 ? 1 : 0;
  //   第2版（キャラクター㉑）：顔の位置は、姿勢で曲げる前の元の座標（頂点の属性）で測る。positionLocal は positionNode で曲げた後の座標になり、
  //   うつむいている間は口の線が額に、まぶたが髪の中に出ていた
  const F0 = attribute('position', 'vec3');
  const eyeJ = j.joints['l-eye'] ?? [0.0296, 1.5881, 0.1349];
  const front = smoothstep(eyeJ[2] - 0.022, eyeJ[2] - 0.008, F0.z);
  const q = vec2(abs(F0.x).sub(Math.abs(eyeJ[0])), F0.y.sub(eyeJ[1] + 0.0005));
  const lid = smoothstep(0.0017, 0.0006, abs(length(q.sub(vec2(0, 0.0045))).sub(0.0078))).mul(step(q.y, 0.0022)).mul(step(abs(q.x), 0.0072));   // 閉じたまぶた（∪ の弧）
  const eyeLen = length(vec2(q.x.div(0.0056), q.y.div(0.0046)));
  const openEye = smoothstep(1.0, 0.82, eyeLen).mul(0.55).add(smoothstep(0.42, 0.25, eyeLen).mul(0.9)).add(smoothstep(0.12, 0.25, abs(eyeLen.sub(1.0))).oneMinus().mul(0.5));   // ひとみ・きらめき・ふち
  const bph = fract(t.mul(0.21)), blink = smoothstep(0.0, 0.02, bph).mul(smoothstep(0.06, 0.04, bph));
  const peek = smoothstep(0.0, 0.03, fract(t.mul(0.13))).mul(smoothstep(0.12, 0.08, fract(t.mul(0.13))));   // 反応：ときどき少しだけ開く
  const open = float(awake).mul(float(1).sub(blink)).add(float(react).mul(peek).mul(0.6));
  const eyes = mix(lid, openEye, open);
  const mq = vec2(F0.x, F0.y.sub(eyeJ[1] - 0.073));
  const line = smoothstep(0.0013, 0.0005, abs(mq.y)).mul(step(abs(mq.x), 0.0085));
  const smile = smoothstep(0.0014, 0.0005, abs(length(mq.sub(vec2(0, 0.017))).sub(0.017))).mul(step(mq.y, 0.004)).mul(step(abs(mq.x), 0.011));
  // 第2版（キャラクター㉑）：記号の線だけでなく、年を重ねた顔の手がかり。銀のまゆ（眠りは下がって平ら、目覚めると少し上がる）・
  //   目じりの小じわ（かすかに）・目覚めると頬に灯の色の赤み
  const bq = q.sub(vec2(0.001, 0.0235 + 0.0025 * awake)), brow = smoothstep(0.0016, 0.0007, abs(length(bq.sub(vec2(0, -0.016))).sub(0.016))).mul(step(-0.0005, bq.y)).mul(step(abs(bq.x), 0.0105));
  const cx = q.x.sub(0.0205), crow = smoothstep(0.0007, 0.0002, abs(q.y.sub(cx.mul(0.55)))).add(smoothstep(0.0007, 0.0002, abs(q.y.add(cx.mul(0.6))))).mul(step(0.0, cx)).mul(step(cx, 0.0045));
  const cheek = smoothstep(0.013, 0.0, length(q.sub(vec2(0.006, -0.024)))).mul(float(0.08 + 0.55 * awake));
  const face = eyes.add(mix(line.mul(0.7), smile, float(awake))).add(brow.mul(0.75)).add(crow.mul(0.35)).mul(front).mul(float(1).sub(isGown).mul(float(1).sub(isHair)).mul(float(1).sub(isGlass)));
  const blush = cheek.mul(front).mul(float(1).sub(isGown).mul(float(1).sub(isHair)).mul(float(1).sub(isGlass)));
  bm.positionNode = posed;
  bm.colorNode = tint.mul(glow).add(color(0x9fe8ff).mul(scan.mul(0.25))).add(mix(color(0xa8d8ff), color(0xffe2bf), float(0.3 + 0.7 * awake)).mul(face.mul(1.2))).add(color(0xff9a70).mul(blush.mul(0.45)));
  const bodyDepth = new THREE.Mesh(geo!, pre); bodyDepth.renderOrder = 4; grp.add(bodyDepth);
  const body = new THREE.Mesh(geo!, bm); body.renderOrder = 5; grp.add(body);
  const list = organs(j.joints);
  for (const o of list) { const a = bendAt(o.at.y), y = o.at.y - 0.98, z = o.at.z; o.at.y = 0.98 + y * Math.cos(a) - z * Math.sin(a); o.at.z = y * Math.sin(a) + z * Math.cos(a); }   // 目印も姿勢に合わせて動かす
  const marks: { o: Organ; mesh: THREE.Mesh; state: 'done' | 'active' | 'locked' }[] = [];
  for (const o of list) {
    const pr = o.id === 'eye' ? e : o.id === 'nose' ? noseProgress(save) : o.id === 'lung' ? stageProgress(save.done, 'lung') : o.id === 'gut' ? stageProgress(save.done, 'gut') : o.id === 'vessel' ? stageProgress(save.done, 'vessel') : o.id === 'heart' ? stageProgress(save.done, 'heart') : o.id === 'brain' ? stageProgress(save.done, 'brain') : 0;
    const state = !o.ready ? 'locked' : pr >= 1 ? 'done' : 'active';
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending });
    const d = length(uv().sub(0.5)).mul(2);
    const col = state === 'done' ? color(0xffc890) : state === 'active' ? color(0x7fe0d2) : color(0x56606a);
    const beat = state === 'locked' ? float(0.55) : sin(t.mul(state === 'done' ? 5.2 : 3)).mul(0.25).add(0.85);   // 治った器官は脈打つ
    m.colorNode = col.mul(pow(saturate(float(1).sub(d)), float(1.6))).mul(beat);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(o.r * 2.6, o.r * 2.6), m); mesh.position.copy(o.at); mesh.renderOrder = 10; mesh.userData.organ = o.id;
    grp.add(mesh); marks.push({ o, mesh, state });
  }
  return { group: grp, marks, t, list, head: new THREE.Vector3(0, eyeJ[1] + 0.02, eyeJ[2]), awake, react };
}

export class HubView {
  scene = new THREE.Scene(); camera = new THREE.PerspectiveCamera(32, 1, 0.01, 50);
  active = false; private yaw = 0.35; private pitch = 0.08; private dist = 3.6; private target = new THREE.Vector3(0, 0.95, 0);
  private model: Awaited<ReturnType<typeof buildHubModel>> | null = null; private ray = new THREE.Raycaster();
  onPick: (id: string) => void = () => {};
  constructor(renderer: THREE.WebGPURenderer, private el: HTMLElement) {
    this.scene.background = new THREE.Color(0x05080b);
    this.scene.environment = makeEnvironment(renderer, new THREE.Color(0.5, 0.6, 0.8));
    // 床の目盛りの輪
    const rm = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const d = length(uv().sub(0.5)).mul(2);
    rm.colorNode = color(0x2a6a78).mul(smoothstep(0.98, 0.94, d).mul(smoothstep(0.9, 0.94, d)).add(smoothstep(1.0, 0.0, d).mul(0.08)));
    const ring = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6).rotateX(-Math.PI / 2), rm); this.scene.add(ring);
    let drag = false, lx = 0, ly = 0, moved = 0;
    el.addEventListener('pointerdown', (e) => { if (!this.active) return; drag = true; lx = e.clientX; ly = e.clientY; moved = 0; });
    addEventListener('pointerup', (e) => { if (!this.active || !drag) return; drag = false; if (moved < 6) this.pick(e.clientX, e.clientY); });
    addEventListener('pointermove', (e) => { if (!drag || !this.active) return; moved += Math.abs(e.clientX - lx) + Math.abs(e.clientY - ly); this.yaw -= (e.clientX - lx) * 0.008; this.pitch = Math.max(-0.5, Math.min(0.8, this.pitch + (e.clientY - ly) * 0.005)); lx = e.clientX; ly = e.clientY; });
    el.addEventListener('wheel', (e) => { if (this.active) this.dist = Math.max(1.2, Math.min(6, this.dist * Math.exp(e.deltaY * 0.001))); }, { passive: true });
  }
  async open(save: Save) {
    if (this.model) this.scene.remove(this.model.group);
    this.model = await buildHubModel(save); this.scene.add(this.model.group); this.active = true;
  }
  close() { this.active = false; }
  focus(id: string) { const m = this.model?.marks.find((x) => x.o.id === id); if (m) { this.target.copy(m.o.at); this.dist = id === 'eye' || id === 'nose' ? 1.1 : id === 'brain' ? 1.25 : 2.0; } }   // 脳は顔（表情）が見える近さで
  reset() { this.target.set(0, 0.95, 0); this.dist = 3.6; }
  private pick(x: number, y: number) {
    if (!this.model) return;
    const r = this.el.getBoundingClientRect(); this.ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1), this.camera);
    // 目印は小さいので、光線からの近さで選ぶ
    let best: string | null = null, bd = 1e9;
    for (const m of this.model.marks) { const d = this.ray.ray.distanceToPoint(m.o.at) / Math.max(0.04, m.o.r); if (d < 2.2 && d < bd) { bd = d; best = m.o.id; } }
    if (best) this.onPick(best);
  }
  private cur = new THREE.Vector3(0, 0.95, 0); private hv = new THREE.Vector3();
  /** 顔の窓（キャラクター⑯）のための、頭の画面上の位置と、模型と同じ時刻のまばたき・まぶたの動き */
  face() {
    const m = this.model; if (!m) return null; const r = this.el.getBoundingClientRect();
    this.hv.copy(m.head).project(this.camera);
    return { x: r.left + (this.hv.x * 0.5 + 0.5) * r.width, y: r.top + (0.5 - this.hv.y * 0.5) * r.height, front: this.hv.z < 1, ...faceState(m) };
  }
  render(renderer: THREE.WebGPURenderer, dt: number) {
    if (this.model) { this.model.t.value += dt; for (const m of this.model.marks) m.mesh.quaternion.copy(this.camera.quaternion); }
    this.yaw += dt * 0.08;
    this.cur.lerp(this.target, Math.min(1, dt * 3));
    this.camera.position.set(this.cur.x + Math.sin(this.yaw) * Math.cos(this.pitch) * this.dist, this.cur.y + Math.sin(this.pitch) * this.dist, this.cur.z + Math.cos(this.yaw) * Math.cos(this.pitch) * this.dist);
    this.camera.lookAt(this.cur);
    const s = renderer.getSize(new THREE.Vector2()); this.camera.aspect = s.x / s.y; this.camera.updateProjectionMatrix();
    renderer.render(this.scene, this.camera);
  }
}
