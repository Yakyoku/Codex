// 序章「山門」― 金剛力士の試練。学び：呼吸（阿吽）。
// 観る → 受ける（吽＝閉じる）→ 返す（阿＝開く）。尊格の構えに合わせて輪が縮み、重なった瞬間に受けると隙が生まれる。
import * as THREE from 'three';
import type { Stage } from '../engine/stage';
import { G, blotMaterial } from '../engine/watercolor';
import { Humanoid, type Pose } from '../engine/humanoid';
import { buildPrologue, groundY, pathX, COURT_R, GATE_Z, STEP_Z0, STEP_Z1, type PrologueScene } from '../scenes/prologue';
import { createMonk, createNio, MONK_IDLE, NIO_A_STAND, NIO_UN_STAND, NIO_SCALE, type NioKind } from './actors';
import type { GameAudio } from './audio';
import type { InputState, UI, HudState, Difficulty, Vec3 } from './contracts';

type Nio = Humanoid & { kind: NioKind; vajra?: THREE.Mesh };
type Monk = Humanoid & { staff: THREE.Mesh };
type PState = 'free' | 'light' | 'heavy' | 'guard' | 'dodge' | 'breathe' | 'hurt' | 'sit' | 'pray';
type DState = 'acknowledge' | 'rest' | 'approach' | 'windup' | 'strike' | 'wave' | 'open' | 'recover' | 'receive' | 'calm';
type Mode = 'explore' | 'cutscene' | 'trial' | 'done';

interface Deity {
  h: Nio; st: DState; t: number; active: boolean; home: THREE.Vector3; homeYaw: number;
  move: 'smash' | 'palm' | 'stomp' | 'sweep'; impactIn: number; surpT?: number; sadT?: number; missT?: number; struck: boolean; ring: THREE.Mesh; ringMat: THREE.ShaderMaterial; lastCycle: number;
  big: boolean; bigOpen: boolean; chargeT: number; pincer: boolean;
  wind: number; cool: number; combo: number; feint: number; grace: number; waveR: number; waveHit: boolean; pat: number; spam: number; push: number; recv?: number; peerT?: number; pst?: DState; pv?: THREE.Vector3;
}
type Judge = { text: string; sub: string; kind: 'great' | 'good' | 'bad' | 'counter' };

const DIFF: Record<Difficulty, { dmg: number; perfect: number; inka: number; open: number; wind: number }> = {
  story: { dmg: 0.5, perfect: 0.36, inka: 1.5, open: 2.0, wind: 1.3 },
  standard: { dmg: 1, perfect: 0.26, inka: 1, open: 1.5, wind: 1 },
  ascetic: { dmg: 1.5, perfect: 0.16, inka: 0.8, open: 1.0, wind: 0.78 },
};
const _occA = new THREE.Vector3(), _occB = new THREE.Vector3();
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion(), _q5 = new THREE.Quaternion(), _qI = new THREE.Quaternion(), _v5 = new THREE.Vector3();
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const angDiff = (a: number, b: number) => { let d = (b - a) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const sm = (t: number) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

// 錫杖を握る位置（右手の骨の空間。手首から指先へ 7cm、手のひらの下 4.5cm）
const GRIP = new THREE.Vector3(-0.07, -0.045, 0.01);
// ── 蓮の姿勢 ──
const ARM_PH = 0;
const P_RUN = (ph: number, rk = 0): Pose => ({ chest: [0.16, Math.sin(ph) * 0.12 * (1 + 0.7 * rk), 0], head: [-0.08, 0, 0], armL: [Math.sin(ph) * 0.5 * (1 + 0.5 * rk), 0, -1.25 + 0.1 * rk], foreL: [0, -0.5, 0], armR: [0.1, 0.3, 1.05], foreR: [0, 1.2, 0] });
// 受け：両手で錫杖を胸の前に横たえる
const P_GUARD: Pose = { chest: [0.12, 0, 0], spine: [0.08, 0, 0], head: [-0.05, 0, 0], armL: [-0.55, -1.0, -0.55], foreL: [0, -1.35, 0], armR: [-0.55, 1.0, 0.55], foreR: [0, 1.35, 0] };
const P_BREATHE: Pose = { chest: [0.05, 0, 0], head: [0.18, 0, 0], armL: [0, -0.75, -1.05], foreL: [0, -1.7, 0], handL: [0, 0, 0.5], armR: [0.1, 0.3, 1.05], foreR: [0, 1.25, 0] };
const P_PRAY: Pose = { chest: [0.2, 0, 0], head: [0.3, 0, 0], armL: [-0.3, -1.2, -1.1], foreL: [0, -2.2, 0], handL: [0, 0, 0.5], armR: [0.1, 0.25, 1.05], foreR: [0, 1.25, 0], handR: [0, 0, 0] };   // 片手合掌：右手は錫杖を立てたまま、左手だけを胸の前（体の中心・高さ1.18m・前へ0.21m）に立てる（tools/objects.mjs で探した）
const P_HURT: Pose = { chest: [-0.3, 0.2, 0], spine: [-0.15, 0, 0], head: [-0.2, 0, 0], armL: [0, 0.2, -0.8], armR: [0, -0.2, 0.8] };
const P_SIT: Pose = { chest: [0.3, 0, 0], spine: [0.2, 0, 0], head: [0.35, 0, 0], armL: [0.2, -0.3, -1.2], foreL: [0, -0.8, 0], armR: [0.2, 0.3, 1.2], foreR: [0, 0.8, 0] };
/** 見本（?view=monkpose）用 */
export const MONK_POSES = { run: (t: number): Pose => P_RUN(t), guard: (): Pose => P_GUARD, breathe: (): Pose => P_BREATHE, pray: (): Pose => P_PRAY, sit: (): Pose => P_SIT };
const atkPose = (t: number, heavy: boolean): Pose => {
  // 振りかぶり → 一振り → 残心
  const w = heavy ? sm(t / 0.5) : sm(t / 0.16), s = heavy ? sm((t - 0.5) / 0.14) : sm((t - 0.16) / 0.1);
  const tw = -0.7 * w + 1.3 * s, up = heavy ? 1 : 0.6;
  return { spine: [0.1 * s, tw * 0.4, 0], chest: [0.12 * s - 0.1 * w * up, tw * 0.6, 0], head: [0, -tw * 0.5, 0],
    armR: [-0.4 * w * up + 0.5 * s, 0.9 * s + 0.2, 1.05 - 1.5 * w * up + 0.9 * s], foreR: [0, 1.3 - 0.9 * s, 0],
    armL: [0.2, -0.5 - 0.3 * s, -1.0 + 0.5 * w * up - 0.2 * s], foreL: [0, -1.0, 0] };
};
// ── 金剛力士の姿勢 ──
export const N_CALM: Pose = { armL: [0.1, 0, -1.15], foreL: [0, -0.3, 0], armR: [0.1, 0, 1.15], foreR: [0, 0.3, 0], head: [0.2, 0, 0], chest: [0.05, 0, 0] };
const N_RECEIVE_A: Pose = { chest: [0.05, -0.3, 0], armR: [0, 1.1, 0.3], foreR: [0, 1.2, 0], armL: [0.2, -0.2, -0.9], foreL: [0, -0.9, 0], head: [0.15, 0, 0] };
export const N_RECEIVE_U: Pose = { chest: [0.05, 0.3, 0], armL: [0, -1.1, -0.3], foreL: [0, -1.2, 0], handL: [0, 0, 0.6], armR: [0.3, 0.3, 0.95], foreR: [0, 0.7, 0], head: [0.15, 0, 0] };
export const N_SMASH = (w: number, s: number): Pose => ({ hips: [0, 0.2 - 0.5 * s, 0], spine: [-0.15 * w + 0.35 * s, -0.25 * w + 0.3 * s, 0], chest: [-0.25 * w + 0.4 * s, -0.4 * w + 0.5 * s, 0], head: [0.25, 0.2 - 0.2 * s, 0],
  armR: [-0.9 * w + 0.5 * s, 0.3 + 0.9 * s, -0.75 * w + 0.5 * s], foreR: [0, 0.2 + 0.3 * s, -1.5 + 1.3 * s], armL: [0.3, -0.6 + 0.5 * s, -0.7 - 0.3 * s], foreL: [0, -0.8, 0], handL: [0, 0, 0.5] });
export const N_PALM = (w: number, s: number): Pose => ({ hips: [0, -0.5 * w + 0.6 * s, 0], spine: [0.1 * s, -0.3 * w + 0.3 * s, 0], chest: [0.15 * s, -0.4 * w + 0.5 * s, 0], head: [0.2, 0.5 * w - 0.4 * s, 0],
  armL: [0, 0.6 * w - 1.5 * s, -1.0 * w - 0.05 * s], foreL: [0, -1.6 * w + 1.5 * s, 0], handL: [0, 0, 1.2], armR: [0.3, 0.5, 1.0], foreR: [0, 1.0, 0] });
/** 薙ぎ払い：腰をひねって金剛杵を背中側へ大きく引き、水平に払う（受けでは止まらない。躱して見切る） */
export const N_SWEEP = (w: number, s: number): Pose => ({ hips: [0, -0.5 * w + 0.9 * s, 0], spine: [0.05, -0.4 * w + 0.5 * s, 0], chest: [0.08, -0.6 * w + 0.9 * s, 0], head: [0.2, 0.7 * w - 0.6 * s, 0],
  armR: [0.1, -1.1 * w + 1.9 * s, 0.25 - 0.1 * s], foreR: [0, -0.4 * w + 0.2 * s, -0.3], armL: [0.2, -0.3, -0.7], foreL: [0, -0.9, 0], handL: [0, 0, 0.5] });
export const N_STOMP = (w: number, s: number): Pose => ({ spine: [-0.2 * w + 0.4 * s, 0, 0], chest: [-0.3 * w + 0.45 * s, 0, 0], head: [0.3, 0, 0],
  armL: [0, -0.2, 0.9 * w - 1.6 * s], foreL: [0, 0, 1.2 * w - 0.9 * s], armR: [0, 0.2, -0.9 * w + 1.6 * s], foreR: [0, 0, -1.2 * w + 0.9 * s] });

export interface PrologueHooks { onHowto(): Promise<void>; onCheckpoint(id: string): void; onZukan(id: string): Promise<void>; onInka(): Promise<void>; onDone(): void; difficulty(): Difficulty; vr(): boolean; virtues?(): string[] }

export class Prologue {
  scene!: PrologueScene; monk!: Monk; nio: Deity[] = [];
  mode: Mode = 'explore'; phase = 0;
  // 蓮
  ps: PState = 'free'; pt = 0; mind = 1; body = 1; inka = 0; lastAtkEnd = -9; hitDone = false; runPh = 0;
  staffEuler = new THREE.Euler(0, 0, 0); staffQ = new THREE.Quaternion(); protected staffSlide = 0; protected staffTipY: number | null = null; protected staffTap = 0; protected staffClr = 1; protected staffHold = 0; protected staffDown = false; protected staffPin: THREE.Vector3 | null = null; protected staffRot = new THREE.Quaternion(); protected staffExt = 0;
  camYaw = 0; camPitch = 0.22; protected camSlope = 0; camPos = new THREE.Vector3(); camLook = new THREE.Vector3(); camInit = false; camOff = 0; protected camFromCine = false; protected cineBlend = 0;
  cine: { from: THREE.Vector3; to: THREE.Vector3; lf: THREE.Vector3; lt: THREE.Vector3; t: number; dur: number } | null = null;
  time = 0; cycleT = 2.2; beatPhase = 0; cycleN = 0; lastPhase = 0;
  checkpointDone = false; hintT = 0; hint = ''; guardPressT = -9; breathHold = 0; busy = false; photo = false;
  flash: THREE.Mesh; flashMat: THREE.ShaderMaterial; flashT = 9;
  bot = false; protected botAtk = 0;
  /** 見せ場のあいだに蓮を歩かせる（章ごとの演出用）。true のあいだは速度を消さない */
  protected cineWalk = false;
  /** VR：頭の向き（移動の基準）と外部入力 */
  vrYaw: number | null = null;
  stats = { perfect: 0, guard: 0, hits: 0, hurt: 0, sat: 0, counter: 0, evade: 0, twin: 0 };
  // 手応え：時間の止め・遅回し・揺れ・判定の文字・墨しぶき
  hitstop = 0; slow = 0; shake = 0; punch = 0; chain = 0; judgeQ: Judge[] = [];
  /** 最初の一回だけ時間を止めて教える */
  tut: null | 'parry' | 'counter' | 'dodge' | 'bigparry' | 'breathe' | 'watch' = null; protected tutT = 0; tutDodgeSw = false; tutDodgeWv = false; tutBigP = false; tutWhy = ''; tutParry = false; tutCounter = false; tutWave = false; tutFeint = false; tutSweep = false; tutBig = false; tutPincer = false; tutPincerDw = false; protected pincerN = 0; protected lastImpactT = -9; protected lateFrom = 0;
  protected burst!: { mesh: THREE.InstancedMesh; mat: THREE.ShaderMaterial; p: Float32Array; seed: Float32Array; n: number }[];

  constructor(protected stage: Stage, protected ui: UI, protected audio: GameAudio, protected hooks: PrologueHooks) {
    this.flashMat = blotMaterial({ color: 0xfffaf0, opacity: 0, soft: 0.7, edge: 0.6, billboard: true, white: 0.7 });
    this.flash = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.flashMat); this.flash.renderOrder = 20; this.flash.frustumCulled = false;
  }

  async load(progress: (p: number, label: string) => void): Promise<void> {
    progress(0.1, '紙を湿らせています');
    this.scene = await buildPrologue();
    progress(0.45, '人の形を起こしています');
    this.monk = await createMonk();
    progress(0.65, '金剛力士を彫っています');
    const [a, u] = await Promise.all([createNio('a'), createNio('un')]);
    const root = this.stage.scene; root.add(this.scene.group, this.flash);
    this.monk.groundY = groundY; root.add(this.monk.root, this.monk.shadow);
    this.monk.onStep = () => this.audio.sfx('step', { pos: this.p3(this.monk.pos), surface: this.monk.pos.z > STEP_Z0 || Math.hypot(this.monk.pos.x, this.monk.pos.z) < COURT_R ? 'stone' : 'earth', ...this.monk.stepSound(), gain: 0.6 * this.monk.stepSound().gain });
    [a, u].forEach((h, i) => {
      h.groundY = groundY; root.add(h.root, h.shadow);
      const ringMat = blotMaterial({ color: 0x3f4a66, opacity: 0, soft: 0.25, edge: 0.9 });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), ringMat); ring.renderOrder = 3; ring.visible = false; root.add(ring);
      const home = this.scene.nioHome[i];
      const d: Deity = { h, st: 'rest', t: 0, active: false, home, homeYaw: i === 0 ? -0.12 : 0.12, move: 'smash', impactIn: 0, struck: false, ring, ringMat, lastCycle: -1, big: false, bigOpen: false, chargeT: 0, pincer: false, wind: 1, cool: 2, combo: 1, feint: 0, grace: 0, waveR: 0, waveHit: false, pat: 0, spam: 0, push: 0, recv: 0 };
      h.place(home.x, home.z, d.homeYaw); h.target = i === 0 ? NIO_A_STAND : NIO_UN_STAND; h.rate = 5;
      this.nio.push(d);
    });
    this.burst = [0x2b3350, 0xb5432e, 0xd9a441].map(col => {
      const n = 36, mat = blotMaterial({ color: col, opacity: 0.9, soft: 0.45, edge: 0.6, billboard: true });
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mat, n);
      const seed = new Float32Array(n * 4); for (let i = 0; i < n; i++) seed.set([Math.random(), Math.random(), Math.random(), 0], i * 4);
      mesh.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
      mesh.frustumCulled = false; mesh.renderOrder = 21; root.add(mesh);
      return { mesh, mat, p: new Float32Array(n * 8), seed, n };
    });
    this.monk.place(1.0, 2.5, Math.PI); this.monk.target = MONK_IDLE;
    progress(1, '筆を執ります');
  }

  protected p3(v: THREE.Vector3): Vec3 { return [v.x, v.y + 1, v.z]; }

  start(from: 'begin' | 'jizo' | 'court'): void {
    this.mode = 'explore'; this.phase = 0; this.mind = 1; this.body = 1; this.inka = 0; this.ps = 'free'; this.camInit = false;
    if (from === 'begin') { this.monk.place(pathX(STEP_Z1 - 3), STEP_Z1 - 3, Math.PI); this.camYaw = 0; }
    else if (from === 'jizo') { const z = this.scene.jizoPos.z - 1; this.monk.place(pathX(z), z, Math.PI); this.checkpointDone = true; }
    else { this.monk.place(0, COURT_R - 0.5, Math.PI); this.checkpointDone = true; }
    this.camYaw = 0; this.camPitch = 0.16;
    this.audio.playChapter('prologue'); this.audio.setPhase(0);
    this.setHint(from === 'begin' ? '石段を上り、山門へ' : '');
  }
  /** 授かった徳（これまでの章の印可）。徳はこの先の章の戦い方に少しずつ効く */
  protected has(v: string): boolean { return this.hooks.virtues?.().includes(v) ?? false; }
  private virtueShown = false;
  private static readonly VIRTUE_FX: [string, string][] = [['kokyu', '呼吸'], ['ninniku', '忍辱'], ['jikai', '持戒'], ['shojin', '精進'], ['fuse', '布施'], ['chie', '智慧'], ['zenjo', '禅定'], ['yudaneru', '委ねる'], ['ichinyo', '一如']];
  protected setHint(h: string, sec = 7): void { this.hint = h; this.hintT = sec; }

  // ───────── 毎フレーム ─────────
  update(rdt: number, inp: InputState): void {
    if (this.bot) inp = this.botInput(inp);
    // 教える一時停止：求める一手が押されるまで、世界の時間を止める
    if (this.tut) {
      if (this.tut === 'watch') this.tutT -= rdt;   // 「何もしない」を教える止め：押さずに見ているあいだ、時間をかけて読ませる
      const ok = this.tut === 'watch' ? this.tutT <= 0 : this.tut === 'parry' || this.tut === 'bigparry' ? (inp.pressed.guard || inp.held.guard) : this.tut === 'dodge' ? inp.pressed.dodge : this.tut === 'breathe' ? (inp.pressed.breathe || inp.held.breathe) : (inp.pressed.light || inp.pressed.heavy);
      if (!ok) { this.updateBursts(rdt); if (!this.hooks.vr()) this.camAndCut(rdt, inp); return; }
      if (this.tut === 'parry') this.tutParry = true; else if (this.tut === 'counter') this.tutCounter = true;
      if (this.tut === 'dodge') { this.ps = 'free'; this.pt = 0; }
      if (this.tut === 'watch') inp = { ...inp, pressed: Object.fromEntries(Object.keys(inp.pressed).map(k => [k, false])) as InputState['pressed'] };
      this.tut = null; this.slow = 0.5;
    }
    if (this.lateFrom && inp.pressed.guard) {
      const late = this.time - this.lateFrom; this.lateFrom = 0;
      if (late > 0 && late < 1) this.setHint(`あと ${late.toFixed(2)} 秒早ければ見事だった`, 4);
    }
    let dt = rdt;
    if (this.hitstop > 0) { this.hitstop -= rdt; dt = rdt * 0.03; }
    else if (this.slow > 0) { this.slow -= rdt; dt = rdt * 0.35; }
    this.updateBursts(dt);
    this.shake = Math.max(0, this.shake - rdt * 2.2); this.punch = Math.max(0, this.punch - rdt * 3);
    this.time += dt;
    G.uTime.value = this.time;
    // 拍（阿吽の息）：音楽に合わせる
    const b = this.audio.getBeat();
    if (b.bpm > 0 && this.mode === 'trial') { this.cycleT = 120 / b.bpm; this.beatPhase = b.phase; }
    else { this.cycleT = 2.2; this.beatPhase = (this.beatPhase + dt / this.cycleT) % 1; }
    if (this.beatPhase < this.lastPhase - 0.5) this.cycleN++;
    this.lastPhase = this.beatPhase;

    if (this.mode === 'explore') this.updateExplore(dt, inp);
    if (this.mode !== 'cutscene' || this.ps === 'pray') this.updatePlayer(dt, inp);
    else { if (!this.cineWalk) this.monk.vel.set(0, 0, 0); this.monk.target = this.ps === 'sit' ? P_SIT : MONK_IDLE; }
    if (this.mode === 'trial') this.updateTrial(dt);
    for (const d of this.nio) this.updateDeity(d, dt);
    this.monk.update(dt);
    this.updateStaff(dt);
    for (const d of this.nio) { d.h.fidget = d.st === 'calm' || d.st === 'rest' || d.st === 'acknowledge' ? 0.8 : 0; const mt = this.time - (d.missT ?? -9); d.h.mood = this.time - (d.surpT ?? -9) < 0.6 || mt < 0.4 ? 'surprise' : mt < 1.7 && d.st !== 'windup' && d.st !== 'strike' && d.st !== 'wave' ? 'smile' : this.time - (d.sadT ?? -9) > 0.35 && this.time - (d.sadT ?? -9) < 2.2 && d.st !== 'windup' ? 'sad' : d.st === 'windup' || d.st === 'strike' || d.st === 'wave' ? 'stern' : d.st === 'receive' && d.t < -0.2 ? 'pain' : d.st === 'acknowledge' || d.st === 'receive' ? 'smile' : 'calm'; d.h.update(dt); }   // 跳んで見切られた尊格は、一瞬目を見開き、それから「見切ったな」と口もとを緩める。返しで打たれた瞬間だけ顔をしかめ、すぐ受け止めて微笑む
    this.scene.update(dt, this.time, this.stage.camera);
    // 心の澄み具合 → 絵と音
    G.uClarity.value = damp(G.uClarity.value, 0.25 + this.mind * 0.75, 3, dt);
    this.audio.setMind(this.mind);
    // 主役の強調：蓮と尊格のあいだ
    const foc = this.focusPoint(_v);
    (G.uFocus.value as THREE.Vector4).set(foc.x, foc.y, foc.z, this.mode === 'explore' ? 9 : 12);
    // 受けの閃き（紙の白の染み）
    this.flashT += dt; this.flashMat.uniforms.uOpacity.value = Math.max(0, 0.9 - this.flashT * 3.2);
    this.flash.scale.setScalar(0.5 + this.flashT * 4);
    if (!this.hooks.vr()) this.camAndCut(rdt, inp);
    this.hintT -= rdt;
  }

  /** 題字や静止構図のとき：人物と背景だけを生かしておく */
  idle(dt: number): void {
    G.uTime.value += dt; this.time = G.uTime.value;
    this.monk.target = MONK_IDLE; this.staffEuler.set(0.06, 0, 0);
    this.monk.update(dt); this.updateStaff(dt);
    for (const d of this.nio) d.h.update(dt);
    this.scene.update(dt, this.time, this.stage.camera);
  }

  protected focusPoint(out: THREE.Vector3): THREE.Vector3 {
    const act = this.nio.filter(d => d.active);
    if (!act.length) return out.copy(this.monk.pos).setY(this.monk.pos.y + 1.2);
    out.set(0, 0, 0); for (const d of act) out.add(d.h.pos); out.multiplyScalar(1 / act.length);
    return out.lerp(this.monk.pos, 0.45).setY(2.4);
  }

  protected nearestActive(): Deity | null {
    let best: Deity | null = null, bd = 1e9;
    for (const d of this.nio) { if (!d.active) continue; const dist = d.h.pos.distanceTo(this.monk.pos); if (dist < bd) { bd = dist; best = d; } }
    return best;
  }

  // ───────── 探索 ─────────
  protected updateExplore(_dt: number, inp: InputState): void {
    const m = this.monk.pos;
    const dj = Math.hypot(m.x - this.scene.jizoPos.x, m.z - this.scene.jizoPos.z);
    this.nearJizo = dj < 3.4 && !this.busy;
    if (this.nearJizo && !this.checkpointDone && this.hintT <= 0) this.setHint('お地蔵さまに手を合わせる', 0.5);
    if (this.nearJizo && inp.pressed.interact && this.ps === 'free') void this.prayAtJizo();
    if (Math.hypot(m.x, m.z) < COURT_R - 2.5 && !this.busy) void this.introCutscene();
  }
  nearJizo = false;

  protected async prayAtJizo(): Promise<void> {
    this.busy = true; this.ps = 'pray'; this.pt = 0;
    this.monk.yaw = Math.atan2(this.scene.jizoPos.x - this.monk.pos.x, this.scene.jizoPos.z - this.monk.pos.z);
    this.audio.sfx('rin', { pos: this.p3(this.scene.jizoPos) });
    await this.wait(1.6);
    const first = !this.checkpointDone; this.checkpointDone = true;
    this.hooks.onCheckpoint('jizo'); this.mind = 1; this.body = 1;
    if (first) { await this.hooks.onZukan('jizo'); await this.ui.subtitle('息を、ゆっくり吐く。それだけで、心は澄んでいく。', '地蔵菩薩', 4200); await this.ui.subtitle('この道は、時も土地も越えて続く。<br>行き着く先は、川辺の一本の<ruby>菩提樹<rt>ぼだいじゅ</rt></ruby>の下。', '地蔵菩薩', 5200); this.setHint('「息」を長押し ― 心と体が整う', 9); }
    this.ui.toast('ここまでの歩みを記しました');
    this.ps = 'free'; this.busy = false;
  }

  protected wait(sec: number): Promise<void> { const end = this.time + sec; return new Promise(res => { const tick = () => (this.time >= end ? res() : requestAnimationFrame(tick)); tick(); }); }

  /** 場面のカメラが尊格の体の中に入らないように、体の外（半径 4、腰布の広がりも含めて）へ押し出す。蓮が尊格のすぐ脇で試練を終えたときなど */
  protected clearOfDeities(v: THREE.Vector3): THREE.Vector3 {
    for (const d of this.nio) {
      const ex = v.x - d.h.pos.x, ez = v.z - d.h.pos.z, e = Math.hypot(ex, ez), R = 4.0;
      if (e >= R || v.y > d.h.pos.y + 6) continue;
      const ux = e > 1e-3 ? ex / e : 1, uz = e > 1e-3 ? ez / e : 0;
      v.x = d.h.pos.x + ux * R; v.z = d.h.pos.z + uz * R;
    }
    return v;
  }
  protected cineTo(from: [number, number, number], to: [number, number, number], lf: [number, number, number], lt: [number, number, number], dur: number): Promise<void> {
    this.cine = { from: this.clearOfDeities(new THREE.Vector3(...from)), to: this.clearOfDeities(new THREE.Vector3(...to)), lf: new THREE.Vector3(...lf), lt: new THREE.Vector3(...lt), t: 0, dur };
    return this.wait(dur);
  }

  protected async introCutscene(): Promise<void> {
    this.busy = true; this.mode = 'cutscene'; this.setHint('');
    this.audio.sfx('bell');
    // 見せ場の構図：山門と二尊を見上げる
    await this.cineTo([0.9, 1.75, 14.5], [0.6, 2.0, 8.5], [0, 4.6, -16], [0, 4.4, -17], 5.5);
    await this.hooks.onZukan('kongorikishi');
    this.audio.sfx('voiceA', { pos: this.p3(this.nio[0].h.pos) });
    void this.cineTo([1.5, 2.2, -5.5], [2.5, 2.4, -7.5], [6.3, 4.4, -18], [6.3, 4.9, -18], 9);
    await this.ui.subtitle('来たか、修行の者。', '阿形', 3000);
    await this.ui.subtitle('力を比べるのではない。息を見よ。<br>阿（あ）で開き、吽（うん）で閉じる。', '阿形', 5200);
    this.cine = null;
    if (!this.bot) await this.hooks.onHowto();
    await this.beginPhase(1);
    this.busy = false;
  }

  protected async beginPhase(n: number): Promise<void> {
    (globalThis as unknown as { __pro: unknown }).__pro = this;   // 確認用（自動の撮影で状態を読む）
    this.phase = n; this.mode = 'trial'; this.inka = 0;
    this.audio.setPhase(n); this.scene.setPhaseLook(n);
    const [a, u] = this.nio;
    a.active = n === 1 || n === 3; u.active = n === 2 || n === 3;
    for (const d of this.nio) { d.st = d.active ? 'approach' : 'rest'; d.t = 0; d.cool = n === 1 ? 1.6 : 1.2 + (d.h.kind === 'un' && n === 3 ? 1.6 : 0); d.pat = 0; d.spam = 0; }
    const names = ['', '第一段　阿 ― 受けて、返す', '第二段　吽 ― 間を観る', '第三段　阿吽 ― ひとつの息'];
    this.phaseName = names[n];
    if (n === 1) this.setHint('輪が重なったら「受」→ 隙に「攻」', 9);
    if (n === 2) this.setHint('吽形は間を外す ― 輪だけを観る', 9);
    if (n === 3) this.setHint('二尊が交互に ― 波は「躱」で跳ぶ', 9);
  }
  phaseName = '';

  // ───────── 蓮 ─────────
  private lookM = new THREE.Vector3(); private lookD = new THREE.Vector3();
  /** 目で追う：試練の間、修行者はいちばん近い師の顔を、師は修行者を見る */
  protected updateGaze(dt = 0): void {
    const mk = this.monk, t = this.mode === 'trial' ? this.nearestActive() : null;
    // 技の溜め・打ち込みの間は、技に応じて見る所を変える：振り下ろしは金剛杵の手、掌打は打ってくる左手、地を踏む波と薙ぎ払いは足もと
    if (t && (t.st === 'windup' || t.st === 'strike' || t.st === 'wave')) {
      if (t.move === 'smash') t.h.boneWorld('handR', this.lookD); else if (t.move === 'palm') t.h.boneWorld('handL', this.lookD);
      else this.lookD.set(t.h.pos.x * 0.6 + mk.pos.x * 0.4, t.h.pos.y + 0.2, t.h.pos.z * 0.6 + mk.pos.z * 0.4);
      mk.look = this.lookD;
    } else if (t) { t.h.boneWorld('head', this.lookD); mk.look = this.lookD; }
    else if (this.touchD && this.contact > 0.3) { this.touchD.h.boneWorld('head', this.lookD); mk.look = this.lookD; }   // 尊格に行き当たったら、その顔を見上げる
    else mk.look = null;
    mk.boneWorld('head', this.lookM);
    // 二尊の目のやりとり：相方が溜めに入ったら、待つ側はちらりと相方を見て息を合わせ、相方が返しを受けたら、そちらを見て案じる
    const [na, nu] = this.nio;
    for (const d of this.nio) {
      const o = d === na ? nu : na;
      if (o.st !== o.pst) {
        const busy = d.st === 'windup' || d.st === 'strike' || d.st === 'wave' || d.st === 'receive';
        if (o.st === 'receive' && !busy) d.peerT = 1.1;
        else if (o.st === 'windup' && !busy && o.active) d.peerT = d.active ? 0.85 : 1.4;
        o.pst = o.st;
      }
    }
    for (const d of this.nio) {
      const o = d === na ? nu : na;
      d.peerT = Math.max(0, (d.peerT ?? 0) - dt);
      if (d.st === 'windup' || d.st === 'strike' || d.st === 'wave') d.peerT = 0;
      if (this.mode === 'trial' && d.peerT > 0) { d.pv ??= new THREE.Vector3(); o.h.boneWorld('head', d.pv); d.h.look = d.pv; }
      else d.h.look = this.mode === 'trial' && d.active ? this.lookM : null;
    }
    (window as any).__peer = this.nio.map(d => +(d.peerT ?? 0).toFixed(2));
  }
  protected updatePlayer(dt: number, inp: InputState): void {
    this.updateGaze(dt);
    const mk = this.monk, tgt = this.mode === 'trial' ? this.nearestActive() : null;
    this.pt += dt;
    const baseYaw = this.vrYaw ?? this.camYaw;
    // 入力 → 移動方向（カメラ基準）
    let mx = inp.moveX, my = inp.moveY; const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
    const fwdX = -Math.sin(baseYaw), fwdZ = -Math.cos(baseYaw);
    let wx = fwdX * my + -fwdZ * mx, wz = fwdZ * my + fwdX * mx;
    if (this.botDir) { wx = this.botDir.x; wz = this.botDir.z; }
    const wl = Math.hypot(wx, wz);
    let speed = 0;
    const face = (yaw: number, k: number) => { mk.yaw += angDiff(mk.yaw, yaw) * (1 - Math.exp(-k * dt)); };
    const faceTgt = () => { if (tgt) face(Math.atan2(tgt.h.pos.x - mk.pos.x, tgt.h.pos.z - mk.pos.z), 14); };
    mk.lift = 0; mk.hipLean = 0;
    const can = this.ps === 'free' || this.ps === 'guard' || this.ps === 'breathe';

    if (can) {
      if (inp.pressed.light || inp.pressed.heavy) {
        const heavy = inp.pressed.heavy;
        // 焦り：間を置かずに打ち続けると心が乱れる
        if (this.time - this.lastAtkEnd < 0.45) this.mind = Math.max(0, this.mind - (heavy ? 0.12 : 0.085));
        this.ps = heavy ? 'heavy' : 'light'; this.pt = 0; this.hitDone = false;
        { const t = this.nearestActive(); const dur = heavy ? 0.58 : 0.22;
          this.lungeV = t && this.mode === 'trial' ? Math.min(10, Math.max(0, t.h.pos.distanceTo(mk.pos) - 3.3) / dur) : 0; }
        this.audio.sfx(heavy ? 'swingHeavy' : 'swingLight', { pos: this.p3(mk.pos) });
        mk.kick(Math.sin(mk.yaw) * 1.5, 0.3, Math.cos(mk.yaw) * 1.5);
      } else if (inp.pressed.dodge) {
        this.ps = 'dodge'; this.pt = 0; this.audio.sfx('dodge', { pos: this.p3(mk.pos) });
        const dx = wl > 0.2 ? wx / wl : -Math.sin(mk.yaw), dz = wl > 0.2 ? wz / wl : -Math.cos(mk.yaw);
        this.dodgeDir.set(dx, 0, dz);
      } else if (inp.held.guard) {
        if (this.ps !== 'guard') { this.ps = 'guard'; this.guardPressT = this.time; }
      } else if (inp.held.breathe && wl < 0.2) {
        if (this.ps !== 'breathe') { this.ps = 'breathe'; this.pt = 0; this.audio.sfx('breathIn', { gain: 0.7 }); this.breathHold = 0; }
      } else this.ps = 'free';
    }
    if (this.ps !== 'free') mk.fidget = 0;
    // 蓮の顔：崩されると眉を寄せ、見事に受けるとほほえみ、坐る・祈るときは目を閉じる
    mk.mood = this.ps === 'hurt' ? (this.pt < 0.5 ? 'pain' : 'stern') : this.time - this.smileT < 1.6 ? 'smile' : 'calm';
    mk.eyesShut = this.ps === 'sit' || this.ps === 'pray' || this.ps === 'breathe';
    // 指：祈りでは左手を伸ばして合わせ、打つ瞬間は錫杖を握り込み左手もこぶしに、受けでは握りを固める。強く崩されると手が開く
    { const ps = this.ps, heavy = ps === 'heavy', hitAt = heavy ? 0.58 : 0.22, near = (ps === 'light' || heavy) && this.pt > hitAt - (heavy ? 0.3 : 0.12) && this.pt < hitAt + 0.25;
      mk.hand = ps === 'pray' ? [1, 0, 0] : near ? [0, 1, 1] : ps === 'guard' ? [0, 0.55, 0.7] : ps === 'hurt' && this.hurtKind === 'heavy' ? [0.8, 0, 0] : [0, 0, 0]; }
    switch (this.ps) {
      case 'free': {
        speed = wl > 0.12 ? 4.4 * Math.min(1, wl) : 0;
        if (speed > 0) { const l0 = Math.hypot(wx, wz) || 1, ux = wx / l0, uz = wz / l0, gr = (mk.groundY(mk.pos.x + ux * 0.9, mk.pos.z + uz * 0.9) - mk.groundY(mk.pos.x - ux * 0.9, mk.pos.z - uz * 0.9)) / 1.8;
          speed *= 1 - Math.min(0.22, Math.abs(gr) * (gr > 0 ? 1.3 : 0.6)); }   // 石段の上りは一段ずつ踏みしめて遅く、下りも少しだけ慎重に
        if (speed > 0) face(Math.atan2(wx, wz), 10); else if (tgt && this.mode === 'trial') face(Math.atan2(tgt.h.pos.x - mk.pos.x, tgt.h.pos.z - mk.pos.z), 3);
        this.runPh += dt * speed * 2.3;
        mk.target = speed > 0.3 ? P_RUN(mk.gait + ARM_PH, sm((speed - 2.8) / 1.2)) : MONK_IDLE;   // 全速に近いほど胸のひねりと腕の振りを大きく   // 腕振りは足の踏み出しに合わせる（右足と左手が同じ向き）
        // 行き当たったら：体を少し引き、左手を前へかざす（尊格なら、見上げて手を合わせかける）
        if (this.contact > 0.05) { const c = this.contact, tq = this.touchD ? 1 : 0;
          mk.target = { ...MONK_IDLE, chest: [0.05 - 0.22 * c, 0, 0], spine: [-0.08 * c, 0, 0], armL: [0.05 - (0.9 + 0.3 * tq) * c, -0.8 + 0.5 * c, -1.05 + 0.55 * c], foreL: [0, -1.75 + (0.9 - 0.5 * tq) * c, 0], handL: [0, 0, 0.55 - 0.3 * c] }; }
        // 物に手を添える：左手の側の近くに石灯籠があれば、通りがかりに手を伸ばして笠に触れる（右手は錫杖でふさがっているので、右側の灯籠からは肩を少しすぼめて避ける）
        { let best = 9, bl = 0, bf = 0; for (const [lx, lz] of this.scene.lanterns ?? []) { const dx = lx - mk.pos.x, dz = lz - mk.pos.z, d = Math.hypot(dx, dz); if (d < best) { best = d; bl = dx * Math.cos(mk.yaw) - dz * Math.sin(mk.yaw); bf = dx * Math.sin(mk.yaw) + dz * Math.cos(mk.yaw); } }
          const near = (1 - sm(Math.max(0, best - 0.75) / 0.6)) * (bf > -0.5 ? 1 : 0) * (this.contact < 0.3 ? 1 : 0);
          this.lanternW = damp(this.lanternW, bl > 0.2 ? near : 0, 6, dt); this.lanternR = damp(this.lanternR, bl < -0.2 ? near : 0, 6, dt);
          const w = this.lanternW, r2 = this.lanternR, T = mk.target;
          if (w > 0.01) mk.target = { ...T, armL: [(T.armL?.[0] ?? 0.05) * (1 - w) + 0.25 * w, (T.armL?.[1] ?? -0.8) * (1 - w) - 0.35 * w, (T.armL?.[2] ?? -1.05) * (1 - w) - 0.5 * w], foreL: [0, (T.foreL?.[1] ?? -1.75) * (1 - w) - 0.35 * w, 0], handL: [0, 0, (T.handL?.[2] ?? 0.55) * (1 - w) - 0.35 * w], head: [(T.head?.[0] ?? 0.08) + 0.12 * w, (T.head?.[1] ?? 0) + 0.35 * w, T.head?.[2] ?? 0] };
          if (r2 > 0.01) mk.target = { ...mk.target, chest: [(mk.target.chest?.[0] ?? 0.05), (mk.target.chest?.[1] ?? 0) + 0.12 * r2, (mk.target.chest?.[2] ?? 0) + 0.06 * r2] }; }
        // 待つあいだの手の仕草：ばらついた間隔で、錫杖を持ち直す（少し持ち上げて突き直す）／衣の襟を整える
        let gestStaff = 0;
        // 長く立っている（25秒を過ぎる）と、仕草が変わる：静かに片手で合掌する、空を見上げる（戦いの間はしない）
        if (speed < 0.3 && this.landT > 1) {
          this.gestIn -= dt; this.stillT += dt;
          if (this.gestIn <= 0 && this.gestT < 0) {
            this.gestT = 0;
            // 場所ごとの待機：地蔵の前では合掌を多く、山門の前では門を見上げる（立ち止まって3秒から）。ほかは長く立つと巡る
            const sj = this.scene.jizoPos, nearJizo = Math.hypot(mk.pos.x - sj.x, mk.pos.z - sj.z) < 4.5, nearGate = Math.abs(mk.pos.z - GATE_Z) < 9 && Math.abs(mk.pos.x - pathX(GATE_Z)) < 6;
            // 尊格の前で、どの尊格も静かに構えていない（間がある）ときは、立ち止まって最初の仕草に、尊格を見上げて小さく礼をする
            const calmD = this.mode === 'trial' && this.nio.length > 0 && this.nio.every(x => x.st === 'calm' || x.st === 'rest' || x.st === 'acknowledge') && this.nio.some(x => Math.hypot(x.h.pos.x - mk.pos.x, x.h.pos.z - mk.pos.z) < 12);
            this.gestKind = calmD && this.gestN++ === 0 ? 'bow' : this.mode === 'trial' ? (this.gestKind === 'staff' ? 'robe' : 'staff')
              : nearJizo && this.stillT > 3 ? (['gassho', 'robe', 'gassho', 'staff'] as const)[this.gestN++ % 4]
              : nearGate && this.stillT > 3 ? (['gate', 'staff', 'gate', 'robe'] as const)[this.gestN++ % 4]
              : this.stillT > 25 ? (['gassho', 'staff', 'sky', 'robe'] as const)[this.gestN++ % 4] : this.gestKind === 'staff' ? 'robe' : 'staff';
            this.gestIn = 4 + Math.random() * 7;
          }
        } else { this.gestT = -1; this.gestIn = Math.max(this.gestIn, 2); this.stillT = 0; this.gestN = 0; }
        if (this.gestT >= 0) {
          this.gestT += dt;
          const D = this.gestKind === 'staff' ? 1.3 : this.gestKind === 'gassho' ? 4.2 : this.gestKind === 'bow' ? 2.8 : this.gestKind === 'sky' || this.gestKind === 'gate' ? 3.4 : 1.6, u = this.gestT / D, env = sm(u / 0.3) * (1 - sm((u - 0.7) / 0.3));
          if (u >= 1) this.gestT = -1;
          if (this.gestKind === 'gassho') {   // 片手合掌：左手を胸の前へ立て、頭を少し垂れて目を閉じる
            const tg: Pose = {}; for (const k of new Set([...Object.keys(MONK_IDLE), ...Object.keys(P_PRAY)]) as Set<keyof Pose>) { const a = MONK_IDLE[k] ?? [0, 0, 0], b = P_PRAY[k] ?? [0, 0, 0]; tg[k] = [a[0] + (b[0] - a[0]) * env, a[1] + (b[1] - a[1]) * env, a[2] + (b[2] - a[2]) * env]; }
            mk.target = tg; mk.hand = [env, 0, 0]; mk.eyesShut = env > 0.6;
          } else if (this.gestKind === 'bow') {   // 尊格への礼：まず顔を上げて尊格を見上げ、それから胸と頭を前へ傾けて小さく礼をし、ゆっくり戻る
            let near = this.nio[0]; for (const x of this.nio) if (Math.hypot(x.h.pos.x - mk.pos.x, x.h.pos.z - mk.pos.z) < Math.hypot(near.h.pos.x - mk.pos.x, near.h.pos.z - mk.pos.z)) near = x;
            let ga = Math.atan2(near.h.pos.x - mk.pos.x, near.h.pos.z - mk.pos.z) - mk.yaw; ga = Math.max(-0.7, Math.min(0.7, Math.atan2(Math.sin(ga), Math.cos(ga))));
            const look = env * (1 - sm((u - 0.2) / 0.15)), bow = sm((u - 0.3) / 0.2) * (1 - sm((u - 0.7) / 0.25));
            mk.target = { ...MONK_IDLE, head: [0.08 - 0.35 * look + 0.35 * bow, ga * 0.6 * env, 0], chest: [0.05 - 0.06 * look + 0.32 * bow, ga * 0.3 * env, 0], spine: [0.12 * bow, ga * 0.1 * env, 0] };
            mk.eyesShut = bow > 0.7;
          } else if (this.gestKind === 'sky') {   // 空を見上げる：首だけでなく胸も少し反らせ、ゆっくり左右を見る
            mk.target = { ...MONK_IDLE, head: [0.08 - 0.5 * env, 0.25 * Math.sin(this.gestT * 1.3) * env, 0], chest: [0.05 - 0.12 * env, 0, 0], spine: [-0.05 * env, 0, 0] };
          } else if (this.gestKind === 'gate') {   // 山門を見上げる：門の方へ顔と胸を向け、屋根の高さまで仰ぐ
            let ga = Math.atan2(pathX(GATE_Z) - mk.pos.x, GATE_Z - mk.pos.z) - mk.yaw; ga = Math.max(-0.9, Math.min(0.9, Math.atan2(Math.sin(ga), Math.cos(ga))));
            mk.target = { ...MONK_IDLE, head: [0.08 - 0.55 * env, ga * 0.6 * env, 0], chest: [0.05 - 0.14 * env, ga * 0.3 * env, 0], spine: [-0.05 * env, ga * 0.1 * env, 0] };
          } else if (this.gestKind === 'staff') { mk.target = { ...MONK_IDLE, foreR: [0, 1.25 + 0.4 * env, 0], handR: [0, 0, 0.25 * env], chest: [0.05, -0.06 * env, 0] }; gestStaff = env; }
          else mk.target = { ...MONK_IDLE, armL: [0.05 - 0.35 * env, -0.8 - 0.1 * env, -1.05 + 0.1 * env], foreL: [0, -1.75 - 0.35 * env, 0], handL: [0.3 * env, 0, 0.55 + 0.35 * env], head: [0.08 + 0.12 * env, 0.1 * env, 0] };   // 衣を整えるときは手元へ目を落とす
        }
        // 躱しの着地：ひざで受けて、0.22 秒でなめらかに立ち上がる
        this.landT += dt; mk.hipDrop = 0.2 * (1 - sm(this.landT / 0.22)); mk.rate = 12;
        // 走りから止まるとき：勢いを受けて腰を落とし、上体を後ろへ引いて踏ん張る（0.4秒）。腕は前へ出して釣り合いを取る
        const vNow = Math.hypot(mk.vel.x, mk.vel.z);
        if (speed < 0.3 && this.runSp > 2.6 && this.braceT > 0.5) this.braceT = 0;
        this.runSp = speed > 0.3 ? Math.max(this.runSp * Math.exp(-dt * 2), vNow) : this.runSp * Math.exp(-dt * 8);
        this.braceT += dt;
        if (this.braceT < 0.4 && speed < 0.3) {
          const b = sm(this.braceT / 0.08) * (1 - sm((this.braceT - 0.15) / 0.25));
          mk.target = { ...mk.target, chest: [0.05 - 0.22 * b, 0, 0], spine: [-0.12 * b, 0, 0], head: [0.08 + 0.12 * b, 0, 0], armL: [0.05 - 0.4 * b, -0.8 + 0.25 * b, -1.05 + 0.3 * b] };
          mk.hipDrop = Math.max(mk.hipDrop, 0.16 * b); mk.rate = 16;
        }
        mk.fidget = speed > 0.3 || this.landT < 1 ? 0 : 1;
        this.staffEuler.set(speed > 0.3 ? 0.22 + 0.12 * this.staffTap : 0.06 - 0.18 * gestStaff, 0, 0);   // 突くときは杖先を少し前へ
        // 静かに立てば、心はゆっくり澄む
        this.mind = Math.min(1, this.mind + dt * (speed > 0 ? 0.02 : 0.045));
        break;
      }
      case 'guard': {
        speed = wl > 0.12 ? 1.6 : 0; faceTgt();
        mk.target = P_GUARD; mk.hipDrop = 0.1; mk.rate = 22; this.staffEuler.set(0.1, 0, 1.5);
        break;
      }
      case 'breathe': {
        this.breathHold += dt;
        const cyc = (this.breathHold % 3.2) / 3.2;
        if (cyc < dt / 3.2 && this.breathHold > 1) this.audio.sfx('breathIn', { gain: 0.6 });
        if (Math.abs(cyc - 0.5) < dt / 6.4) this.audio.sfx('breathOut', { gain: 0.6 });
        mk.target = { ...P_BREATHE, chest: [0.05 - Math.sin(cyc * Math.PI * 2) * 0.05, 0, 0] }; mk.hipDrop = 0.02; mk.rate = 5;
        this.staffEuler.set(0, 0, 0);
        const k = 1 + (this.virtue || this.has('kokyu') ? 0.5 : 0);   // 徳「呼吸」：調息が深い
        this.mind = Math.min(1, this.mind + dt * 0.3 * k); this.body = Math.min(1, this.body + dt * 0.07 * k);
        break;
      }
      case 'light': case 'heavy': {
        const heavy = this.ps === 'heavy', dur = heavy ? 1.05 : 0.52, hitAt = heavy ? 0.58 : 0.22;
        // 残心のあと、終わりまでに構え（立ち姿）へなめらかに戻す：技が終わってから杖が跳ね戻らないように
        const back = sm((this.pt - hitAt - 0.12) / (dur - hitAt - 0.12)), ap = atkPose(this.pt, heavy), tg: Pose = {};
        for (const k of new Set([...Object.keys(ap), ...Object.keys(MONK_IDLE)]) as Set<keyof Pose>) { const a = ap[k] ?? [0, 0, 0], b = MONK_IDLE[k] ?? [0, 0, 0]; tg[k] = [a[0] + (b[0] - a[0]) * back, a[1] + (b[1] - a[1]) * back, a[2] + (b[2] - a[2]) * back]; }
        faceTgt(); mk.target = tg; mk.rate = 26;
        const w = heavy ? sm(this.pt / 0.5) : sm(this.pt / 0.16), s = heavy ? sm((this.pt - 0.5) / 0.14) : sm((this.pt - 0.16) / 0.1);
        const settle = 1 - sm((this.pt - hitAt - 0.08) / 0.35);
        mk.hipDrop = (0.04 + 0.03 * w + (heavy ? 0.16 : 0.1) * s * settle) * (1 - back); mk.hipLean = ((heavy ? 0.09 : 0.06) * s * settle - 0.03 * w * (1 - s)) * (1 - back);
        const sx = -0.9 * w * (heavy ? 1.3 : 0.8) + 2.2 * s, sz = -0.5 * w + 0.5 * s;
        this.staffEuler.set(sx + (0.06 - sx) * back, 0, sz * (1 - back));
        speed = this.pt < hitAt + 0.04 ? Math.max(this.lungeV, this.pt > hitAt - 0.1 ? 3 : 0) : 0; wx = Math.sin(mk.yaw); wz = Math.cos(mk.yaw);
        if (!this.hitDone && this.pt >= hitAt) { this.hitDone = true; this.tryHit(heavy); }
        if (this.pt >= dur) { this.ps = 'free'; this.lastAtkEnd = this.time; }
        break;
      }
      case 'dodge': {
        const k = 1 - sm(this.pt / 0.42); speed = 9 * k; wx = this.dodgeDir.x; wz = this.dodgeDir.z;
        // 予備動作：最初の 0.06 秒は沈んで踏み切り、そこから山なりに跳ぶ（受けの判定の時間は変えない）
        const air = Math.max(0, Math.min(1, (this.pt - 0.06) / 0.34));
        mk.lift = Math.sin(Math.PI * air) * 0.22;
        // 跳ぶ向きで体の使い方を変える：前へは胸から突っ込み腕を後ろへ、後ろへは背を丸めて腕を前へ、横へは跳ぶ側へ体を倒して外の腕で釣り合う
        const fw = Math.sin(mk.yaw) * this.dodgeDir.x + Math.cos(mk.yaw) * this.dodgeDir.z, sd = Math.cos(mk.yaw) * this.dodgeDir.x - Math.sin(mk.yaw) * this.dodgeDir.z;
        const F = Math.max(0, fw), B = Math.max(0, -fw), roll = -sd * 0.5 * Math.sin(Math.PI * Math.min(1, this.pt / 0.42));
        mk.target = { chest: [0.3 + 0.3 * F + 0.15 * B, 0, roll], spine: [0.15 + 0.15 * F + 0.1 * B, 0, roll * 0.5], head: [-0.15 * F + 0.1 * B, 0, -roll * 0.6],
          armL: [0.6 - 1.0 * F + 0.0 * B - 0.4 * Math.max(0, -sd), 0, -1.2 - 0.25 * Math.max(0, sd)], armR: [0.6 - 1.0 * F - 0.4 * Math.max(0, sd), 0.2, 1.1 + 0.25 * Math.max(0, -sd)], foreR: [0, 1.0, 0] }; mk.rate = 20;
        mk.hipDrop = this.pt < 0.06 ? 0.24 * sm(this.pt / 0.05) : this.pt < 0.4 ? 0.24 - 0.1 * Math.sin(Math.PI * air) : 0.2;   // 踏み切りで沈み、宙で脚を伸ばし、着地で沈む
        this.landT = 0;
        this.staffEuler.set(0.9, 0, 0);
        // 着地：衣は跳んだ向きへ流れ、ふわりと沈む
        if (this.pt >= 0.4 && this.pt - dt < 0.4) { mk.squash(0.07); mk.kick(this.dodgeDir.x * 2.4, -2.2, this.dodgeDir.z * 2.4); mk.onStep?.(1); this.audio.sfx('step', { pos: this.p3(mk.pos), gain: 0.5, pitch: 0.8 }); this.dust(mk.pos, 10); }   // 着地は両足がそろって鳴る（いつもの足音に、低い音を重ねる）
        if (this.pt > 0.45) this.ps = 'free';
        break;
      }
      case 'hurt': {
        // 押された直後の 0.1 秒は、足が残ったまま上体が流れ（よろめき）、そこから大きく一歩踏み出して受け止め、小さな歩で立て直す
        const k = (0.35 + 0.65 * sm(this.pt / 0.1)) * (1 - sm(this.pt / 0.5)); speed = 5.6 * k; wx = this.dodgeDir.x; wz = this.dodgeDir.z;
        mk.stepBoost = this.pt < 0.35 ? 1.5 : 1;   // 受け止める一歩は大きく（歩幅を伸ばす）
        mk.stepLift = 0.35;   // 足は高く上げず、すって受け止める
        mk.spreadDrop = 0.35;   // 受け止める一歩は長いが、腰はそのぶん沈めず、ひざで受ける
        // やられ方は、受けた技と向きで変わる：押された向きへ体が流れ、大技はひざが折れ、波は足をすくわれ、受けた上から押されれば構えたまま下がる
        const fw = Math.sin(mk.yaw) * this.dodgeDir.x + Math.cos(mk.yaw) * this.dodgeDir.z, sd = Math.cos(mk.yaw) * this.dodgeDir.x - Math.sin(mk.yaw) * this.dodgeDir.z;
        const dur = (this.has('shojin') ? 0.45 : 0.62) + (this.hurtKind === 'heavy' ? 0.18 : this.hurtKind === 'trip' ? 0.1 : 0), u = Math.min(1, this.pt / dur);
        const wob = Math.sin(this.pt * 15) * 0.09 * (1 - u), lean = -sd * 0.4, pitch = fw > 0 ? 0.35 : -0.3;
        const hk = this.hurtKind;
        mk.target = hk === 'heavy' ? { chest: [0.45, 0.1, lean * 0.6 + wob], spine: [0.3, 0, 0], head: [0.25, 0, 0], armL: [0.5, 0.2, -0.9], armR: [0.5, -0.2, 0.9], foreR: [0, 0.9, 0] }
          : hk === 'trip' ? { chest: [0.3, 0, lean + wob], spine: [0.15, 0, 0], head: [-0.1, 0, 0], armL: [-0.4, 0, -0.35], armR: [-0.4, 0, 0.35] }
          : hk === 'block' ? { ...P_GUARD, chest: [-0.2, 0, lean * 0.5 + wob], spine: [-0.1, 0, 0] }
          : { ...P_HURT, chest: [pitch, 0.25 * Math.sign(sd || 1), lean + wob], spine: [pitch * 0.5, 0, lean * 0.4] };
        mk.rate = 18;
        mk.hipDrop = hk === 'heavy' ? 0.15 * (1 - sm((u - 0.6) / 0.4)) : hk === 'trip' ? (this.pt < 0.28 ? 0.02 : 0.2 * (1 - sm((u - 0.5) / 0.5))) : hk === 'block' ? 0.14 : 0.06 * (1 - sm((u - 0.5) / 0.5));   // 沈みは受けた強さの順（大技 > 足すくい > 受けの上から > ひるみ）。ひるみは浅く、すぐ戻る
        mk.lift = hk === 'trip' ? Math.sin(Math.PI * Math.min(1, this.pt / 0.28)) * 0.12 : 0;
        this.staffEuler.set(hk === 'block' ? 0.1 : 0.5, 0, hk === 'block' ? 1.5 : 0.3);
        if (this.pt > dur) { this.ps = 'free'; mk.lift = 0; mk.stepBoost = 1; mk.stepLift = 1; mk.spreadDrop = 1; }   // 徳「精進」：崩されても、すぐに構え直せる
        break;
      }
      case 'sit': mk.target = P_SIT; mk.hipDrop = 0.5; mk.rate = 4; this.staffEuler.set(0.2, 0, 0.2); break;
      case 'pray': mk.target = P_PRAY; mk.hipDrop = 0.04; mk.rate = 5; this.staffEuler.set(0.05, 0, 0); break;
    }
    // 移動と場の境界
    const l = Math.hypot(wx, wz) || 1;
    const vx = (wx / l) * speed, vz = (wz / l) * speed;
    // 走り出しと止まりは数歩かけて（歩く・走るときだけ。躱し・崩れ・打ちは鋭いまま）
    const kv = this.ps === 'free' ? (Math.hypot(vx, vz) > Math.hypot(mk.vel.x, mk.vel.z) ? 5.5 : 7) : 14;
    mk.vel.set(damp(mk.vel.x, vx, kv, dt), 0, damp(mk.vel.z, vz, kv, dt));
    let nx = mk.pos.x + mk.vel.x * dt, nz = mk.pos.z + mk.vel.z * dt;
    if (this.mode === 'trial' || (nz < STEP_Z0 && this.mode !== 'explore')) { const r = Math.hypot(nx, nz), R = COURT_R - 0.8; if (r > R) { nx *= R / r; nz *= R / r; } }
    else if (nz > STEP_Z0 - 1) { const px = pathX(nz); nx = Math.min(px + 2.1, Math.max(px - 2.1, nx)); nz = Math.min(STEP_Z1 - 1.5, nz); }
    else { const r = Math.hypot(nx, nz), R = COURT_R - 0.6; if (r > R && !(nz > 0 && Math.abs(nx) < 2.2)) { nx *= R / r; nz *= R / r; } }
    nz = Math.max(GATE_Z + 8.2, nz);
    let touch: Deity | null = null;
    for (const [lx, lz] of this.scene.lanterns ?? []) { const dx = nx - lx, dz = nz - lz, dd = Math.hypot(dx, dz); if (dd < 0.55 && dd > 0.001) { nx = lx + (dx / dd) * 0.55; nz = lz + (dz / dd) * 0.55; } }   // 石灯籠には当たる
    for (const d of this.nio) { const dx = nx - d.h.pos.x, dz = nz - d.h.pos.z, dd = Math.hypot(dx, dz), R = 1.9; if (dd < R && dd > 0.001) { nx = d.h.pos.x + (dx / dd) * R; nz = d.h.pos.z + (dz / dd) * R; touch = d; } }
    // 行き当たり：進もうとした分のうち、境や尊格に止められた割合。止められた分は速さからも引く（その場で足踏みしない）
    const want = Math.hypot(mk.vel.x, mk.vel.z) * dt, got = Math.hypot(nx - mk.pos.x, nz - mk.pos.z);
    const block = this.ps === 'free' && want > 0.5 * dt ? Math.max(0, 1 - got / want) : 0;
    this.contact = damp(this.contact, block, block > this.contact ? 10 : 4, dt);
    if (block > 0.2 && dt > 0) mk.vel.set((nx - mk.pos.x) / dt, 0, (nz - mk.pos.z) / dt);
    if (block > 0.2) this.touchD = touch;
    else if (this.contact < 0.05) this.touchD = null;
    mk.pos.x = nx; mk.pos.z = nz;
  }
  protected lungeV = 0;
  protected contact = 0; protected touchD: Deity | null = null;
  protected gestIn = 3; protected gestT = -1; protected gestKind: 'staff' | 'robe' | 'gassho' | 'sky' | 'gate' | 'bow' = 'robe'; protected stillT = 0; protected gestN = 0;
  protected smileT = -9; protected landT = 9; protected braceT = 9; protected runSp = 0; protected hurtKind: 'flinch' | 'heavy' | 'side' | 'trip' | 'block' = 'flinch';
  protected lanternW = 0; protected lanternR = 0; protected dodgeCam = 0; protected lookIdle = 9; protected trunkXZ: number[] | null = null;
  protected ray = new THREE.Raycaster(); protected occluders: THREE.Object3D[] | null = null; protected occN = 0; protected occDist = 1e9;
  protected dodgeDir = new THREE.Vector3(); protected botDir: THREE.Vector3 | null = null;
  virtue = false;

  protected updateStaff(dt: number): void {
    // 錫杖の向きは体（根）の空間で決め、手は位置だけを運ぶ
    const mk = this.monk, hand = mk.rig.b('handR');
    this.staffQ.slerp(_q.setFromEuler(this.staffEuler), 1 - Math.exp(-(this.ps === 'light' || this.ps === 'heavy' ? 30 : 10 + 20 * (1 - sm((this.time - this.lastAtkEnd) / 0.3))) * dt));   // 技が終わってもすぐには杖の追いを緩めない（連打のつなぎ目でつっかえないように）
    hand.getWorldQuaternion(_q).invert();
    mk.root.getWorldQuaternion(_q2);
    mk.staff.quaternion.copy(_q).multiply(_q2).multiply(this.staffQ);
    mk.staff.position.set(0, 0, 0);
    // 握る位置を杖の中ほどへ（杖のローカル +y が先端）
    _v.set(0, (this.ps === 'guard' ? 0.1 : 0.25) - this.staffSlide, 0).applyQuaternion(mk.staff.quaternion); mk.staff.position.copy(_v).add(GRIP);   // 手首ではなく、曲げた指が巻く手のひらの中を通す
    // 立ち止まって杖を立てているときは、握りを杖に沿ってすべらせ、石突きを地面に着ける（浮かせない）
    if (this.staffTipY === null) { const g = mk.staff.geometry; g.computeBoundingBox(); this.staffTipY = g.boundingBox!.min.y; }
    const sp = Math.hypot(mk.vel.x, mk.vel.z), plant = (this.ps === 'free' && sp < 0.3) || this.ps === 'pray' || this.ps === 'breathe', walk = this.ps === 'free' && !plant;
    let want = 0;
    if (plant || walk) {
      mk.root.updateMatrixWorld(true);   // 手の骨の位置をこのフレームのものにしてから測る
      const tip = _v.set(0, this.staffTipY, 0).applyMatrix4(mk.staff.matrixWorld), ax = _v2.set(0, 1, 0).applyQuaternion(mk.staff.getWorldQuaternion(_q));
      let gnd = mk.groundY(tip.x, tip.z);
      if (walk) {   // 運んでいる間は、すぐ先の段の角も越える高さで運ぶ（上りで石突きが段の鼻を引きずらないように）
        const fx = Math.sin(mk.yaw), fz = Math.cos(mk.yaw); let ga = gnd; for (const d of [0.12, 0.24, 0.36]) ga = Math.max(ga, mk.groundY(tip.x + fx * d, tip.z + fz * d));
        gnd = gnd + (ga - gnd) * (1 - this.staffTap);
      }
      if (ax.y > 0.5) want = Math.max(-0.12, Math.min(0.4, this.staffSlide + (tip.y - gnd) / ax.y));
      if (walk) {
        // 歩くときは二歩に一度（左足が着くころ）石突きで地を突き、あいだは少し浮かせて前へ運ぶ
        const ph = ((mk.gait % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI), u = (ph - (Math.PI - 0.45)) / 1.5;
        const p = u > 0 && u < 1 ? Math.sin(Math.PI * Math.min(1, u * 1.6)) ** 0.5 * (u < 0.625 ? 1 : Math.max(0, 1 - (u - 0.625) / 0.375)) : 0;
        this.staffTap = p;
        want = want - 0.09 * (1 - p);   // 突く間は地面に着け、あいだは 9cm ほど持ち上げる
        if (p > 0.6 && !this.staffDown) { this.staffDown = true; this.audio.sfx('step', { pos: [tip.x, tip.y, tip.z], surface: 'stone', gain: 0.22, pitch: 1.7 }); this.audio.sfx('rin', { pos: [tip.x, tip.y + 1.4, tip.z], gain: 0.08, pitch: 1.5 }); }
        if (p < 0.2) this.staffDown = false;
      }
    }
    if (walk && want < this.staffSlide) this.staffSlide = Math.max(want, this.staffSlide - 3.6 * dt);   // 持ち上げるときは速く、ただし1コマ6cmまで（めり込みは下の仕上げで防ぐ）
    else this.staffSlide += (want - this.staffSlide) * (1 - Math.exp(-dt * (plant ? 8 : walk ? 25 : 12)));
    // 突いている間は、石突きを突いた所に留め、体が前へ通り過ぎるぶん杖を握りのまわりで傾ける（杖先が体と一緒にすべらない）
    // 離すときに石突きのすぐ前に高い段があるなら、離さずに石突きを真上へ持ち上げ、段の角を越えてから前へ運ぶ
    if (walk && this.staffTap <= 0.5 && this.staffPin) {
      const fx = Math.sin(mk.yaw), fz = Math.cos(mk.yaw), P0 = this.staffPin; let ga = -9; for (const d of [0.06, 0.14, 0.22]) ga = Math.max(ga, mk.groundY(P0.x + fx * d, P0.z + fz * d));
      if (ga > P0.y - 0.02 && this.staffHold < 0.25) { P0.y = Math.min(ga + 0.03, P0.y + 3 * dt); this.staffHold += dt; } else this.staffHold = 9;
    } else if (!this.staffPin || this.staffTap > 0.5) this.staffHold = 0;
    if (walk && (this.staffTap > 0.5 || (this.staffPin && this.staffHold < 9))) {
      const par = mk.staff.parent!, pq = par.getWorldQuaternion(_q3);
      if (!this.staffPin) { _v.set(0, (0.25 - this.staffSlide - this.staffExt), 0).applyQuaternion(mk.staff.quaternion).add(GRIP); mk.staff.position.copy(_v); mk.staff.updateMatrixWorld(true); this.staffPin = new THREE.Vector3(0, this.staffTipY!, 0).applyMatrix4(mk.staff.matrixWorld); this.staffPin.y = mk.groundY(this.staffPin.x, this.staffPin.z); }
      const gw = _v.copy(GRIP).applyMatrix4(par.matrixWorld), want2 = _v2.copy(gw).sub(this.staffPin).normalize();
      const wq = _q4.copy(pq).multiply(mk.staff.quaternion), up = _v5.set(0, 1, 0).applyQuaternion(wq);
      const w = 1; this.staffRot.setFromUnitVectors(up, want2);
      mk.staff.quaternion.copy(pq.invert()).multiply(this.staffRot).multiply(wq);
      // 傾けたぶん石突きが浮くので、握りを杖に沿ってすべらせ、突いた所まで杖先を届かせる
      { const L = 0.25 - this.staffSlide - this.staffExt + this.staffTipY!; _v.set(0, 0.25 - this.staffSlide - this.staffExt, 0).applyQuaternion(mk.staff.quaternion).add(GRIP); mk.staff.position.copy(_v); mk.staff.updateMatrixWorld(true);
        const tip = _v5.set(0, this.staffTipY!, 0).applyMatrix4(mk.staff.matrixWorld), gw2 = _v.copy(GRIP).applyMatrix4(par.matrixWorld), cur = tip.distanceTo(gw2), need = this.staffPin.distanceTo(gw2);
        if (cur > 1e-3 && Math.abs(L) > 1e-3) { const dE = (need - cur) * w * Math.abs(L) / cur, cap = 2.4 * dt; this.staffExt = Math.max(-0.12 - this.staffSlide, Math.min(0.4 - this.staffSlide, this.staffExt + Math.max(-cap, Math.min(cap, dE)))); } }   // 突き下ろしは1コマ4cmまで（2コマほどで地に届く）
    } else {   // 離すときは、傾きを少しずつ戻す（杖先が一コマで前へ飛ばない）
      this.staffPin = null; const kk = walk ? 1 - Math.exp(-dt * 9) : 1, kr = walk ? kk * (0.15 + 0.85 * Math.min(1, Math.max(0, this.staffClr / 0.1))) : 1; this.staffRot.slerp(_qI, kr); this.staffExt -= this.staffExt * kk;   // 段の角より上がるまでは、杖を前へ戻すのを待つ（先に持ち上げてから振る）
      const par = mk.staff.parent!, pq = par.getWorldQuaternion(_q3), wq = _q4.copy(pq).multiply(mk.staff.quaternion);
      mk.staff.quaternion.copy(pq.invert()).multiply(this.staffRot).multiply(wq);
    }
    _v.set(0, (this.ps === 'guard' ? 0.1 : 0.25) - this.staffSlide - this.staffExt, 0).applyQuaternion(mk.staff.quaternion); mk.staff.position.copy(_v).add(GRIP);
    if (walk && !this.staffPin) {   // 歩くときは、どの瞬間も石突きを地面（段の踏面・角）より下へ入れない：入ったぶん握りを杖に沿ってすべらせて持ち上げる
      mk.staff.updateMatrixWorld(true);
      const tip = _v.set(0, this.staffTipY!, 0).applyMatrix4(mk.staff.matrixWorld), ax = _v2.set(0, 1, 0).applyQuaternion(mk.staff.getWorldQuaternion(_q));
      const under = Math.max(mk.groundY(tip.x, tip.z), mk.groundY(tip.x + 0.04, tip.z), mk.groundY(tip.x - 0.04, tip.z), mk.groundY(tip.x, tip.z + 0.04), mk.groundY(tip.x, tip.z - 0.04)) + 0.01 - tip.y;
      if (under > 0 && ax.y > 0.3) { const d = under / ax.y; this.staffSlide -= d; _v.set(0, 0.25 - this.staffSlide - this.staffExt, 0).applyQuaternion(mk.staff.quaternion); mk.staff.position.copy(_v).add(GRIP); }
      { mk.staff.updateMatrixWorld(true); const t2 = _v.set(0, this.staffTipY!, 0).applyMatrix4(mk.staff.matrixWorld), fx = Math.sin(mk.yaw), fz = Math.cos(mk.yaw); let ga = mk.groundY(t2.x, t2.z); for (const d of [0.1, 0.2, 0.3]) ga = Math.max(ga, mk.groundY(t2.x + fx * d, t2.z + fz * d)); this.staffClr = t2.y - ga; }   // 前方の段の角からの高さ（離すときの戻し方に使う）
    }
  }

  /** 蓮の一手が届いたか。尊格は傷つかず、金剛杵や腕で受け止める（印可が進む） */
  judgeLog: string[] = [];
  protected judge(text: string, sub: string, kind: Judge['kind']): void { if (kind === 'great' || kind === 'counter') this.smileT = this.time; this.judgeQ.push({ text, sub, kind }); this.judgeLog.push(text + (sub ? '（' + sub + '）' : '')); if (this.judgeLog.length > 80) this.judgeLog.shift(); }

  /** 墨しぶき：受け（藍）・返し（朱）・見事（金） */
  protected splash(kind: 0 | 1 | 2, at: THREE.Vector3, n: number, speed: number): void {
    const b = this.burst[kind];
    for (let k = 0; k < n; k++) {
      let i = 0; let best = 9;
      for (let j = 0; j < b.n; j++) { const life = b.p[j * 8 + 6]; if (life < best) { best = life; i = j; } if (life <= 0) { i = j; break; } }
      const a = Math.random() * 6.28, e = (Math.random() - 0.3) * 1.4, sp = speed * (0.4 + Math.random() * 0.8);
      b.p.set([at.x, at.y, at.z, Math.cos(a) * Math.cos(e) * sp, Math.sin(e) * sp + 1.5, Math.sin(a) * Math.cos(e) * sp, 1, 0.12 + Math.random() * 0.3], i * 8);
    }
  }
  /** 土ぼこり：着地で足もとから低く広がる、薄い砂色の粒（墨しぶきとは別。ゆっくり舞い上がって消える） */
  protected dustFx: { mesh: THREE.InstancedMesh; p: Float32Array; seed: Float32Array; n: number } | null = null;
  protected dust(at: THREE.Vector3, n: number, power = 1, size = 1): void {
    if (!this.dustFx) { const par = this.monk.root.parent; if (!par) return;
      const N = 24, mat = blotMaterial({ color: 0xa8916c, opacity: 0.75, soft: 0.6, edge: 0.4, billboard: true }), mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mat, N);
      const seed = new Float32Array(N * 4); for (let i = 0; i < N; i++) seed.set([Math.random(), Math.random(), Math.random(), 0], i * 4);
      mesh.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); mesh.frustumCulled = false; mesh.renderOrder = 20; mesh.visible = false; par.add(mesh);
      this.dustFx = { mesh, p: new Float32Array(N * 8), seed, n: N }; }
    const b = this.dustFx;
    for (let k = 0; k < n; k++) {
      let i = 0, best = 9; for (let j = 0; j < b.n; j++) { const life = b.p[j * 8 + 6]; if (life < best) { best = life; i = j; } if (life <= 0) { i = j; break; } }
      const a = (k / n) * 6.28 + Math.random() * 0.6, sp = power * (1.1 + Math.random() * 1.1), r = 0.12 + Math.random() * 0.1;
      b.p.set([at.x + Math.cos(a) * r, at.y + 0.05, at.z + Math.sin(a) * r, Math.cos(a) * sp, (0.25 + Math.random() * 0.45) * Math.max(1, power * size * 0.6), Math.sin(a) * sp, 1, (0.16 + Math.random() * 0.14) * size], i * 8);
    }
  }
  protected updateDust(dt: number): void {
    const b = this.dustFx; if (!b) return;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), tr = new THREE.Vector3(); let any = false;
    for (let i = 0; i < b.n; i++) { const o = i * 8; let life = b.p[o + 6];
      if (life > 0) { any = true; life -= dt * 1.4; b.p[o + 6] = life; b.p[o + 4] -= 0.4 * dt; for (let a = 0; a < 3; a++) { b.p[o + 3 + a] *= Math.exp(-4 * dt); b.p[o + a] += b.p[o + 3 + a] * dt; } }
      const sz = b.p[o + 7] * (2.6 - Math.max(0, life) * 1.6);   // 広がるほど大きく薄く
      m4.compose(tr.set(b.p[o], b.p[o + 1], b.p[o + 2]), q, sc.set(sz, sz, 1)); b.mesh.setMatrixAt(i, m4); b.seed[i * 4 + 3] = Math.max(0, life) * 0.5; }
    b.mesh.visible = any;
    if (any) { b.mesh.instanceMatrix.needsUpdate = true; (b.mesh.geometry.getAttribute('aSeed') as THREE.BufferAttribute).needsUpdate = true; }
  }
  protected updateBursts(dt: number): void {
    this.updateDust(dt);
    if (!this.burst) return;
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), tr = new THREE.Vector3();
    for (const b of this.burst) {
      let any = false;
      for (let i = 0; i < b.n; i++) {
        const o = i * 8; let life = b.p[o + 6];
        if (life > 0) {
          any = true; life -= dt * 1.6; b.p[o + 6] = life;
          b.p[o + 4] -= 6 * dt; for (let a = 0; a < 3; a++) { b.p[o + 3 + a] *= Math.exp(-2.5 * dt); b.p[o + a] += b.p[o + 3 + a] * dt; }
        }
        const sz = b.p[o + 7] * (1.6 - Math.max(0, life) * 0.6);
        m4.compose(tr.set(b.p[o], b.p[o + 1], b.p[o + 2]), q, sc.set(sz, sz, 1)); b.mesh.setMatrixAt(i, m4);
        b.seed[i * 4 + 3] = Math.max(0, life) * 0.5;
      }
      b.mesh.visible = any;
      if (any) { b.mesh.instanceMatrix.needsUpdate = true; (b.mesh.geometry.getAttribute('aSeed') as THREE.BufferAttribute).needsUpdate = true; }
    }
  }

  /** 蓮の一手。隙のある尊格には「返し」となり、そうでなければ尊格が受け止める */
  protected tryHit(heavy: boolean): void {
    const mk = this.monk, d = this.nearestActive(); if (!d) return;
    const dx = d.h.pos.x - mk.pos.x, dz = d.h.pos.z - mk.pos.z, dist = Math.hypot(dx, dz);
    if (dist > 5.2 || Math.abs(angDiff(mk.yaw, Math.atan2(dx, dz))) > 1.4) return;
    const df = DIFF[this.hooks.difficulty()];
    _v.copy(d.h.pos).lerp(mk.pos, 0.4).setY(mk.pos.y + 1.8);
    this.stats.hits++;
    if (d.st === 'open') {
      // 返し：大きな一手。尊格は傷つかず、金剛杵で受け止めて半歩下がる
      // 息が続くほど返しは深くなる（見事の連続：2連 ×1.25、3連以上 ×1.5）。二尊同時の隙なら ×1.3
      const chainMul = this.chain >= 3 ? 1.5 : this.chain >= 2 ? 1.25 : 1;
      const twin = this.nio.filter(x => x.st === 'open').length >= 2 ? 1.3 : 1;
      // 双返し：二尊同時の隙に強く打つと、錫杖を大きく薙いで二尊へ一振りで返す（もう一尊も間合いの内にいるとき）
      const other = heavy && twin > 1 ? this.nio.find(x => x !== d && x.st === 'open' && Math.hypot(x.h.pos.x - mk.pos.x, x.h.pos.z - mk.pos.z) < 6.5) : undefined;
      if (other) {
        const g = 0.34 * chainMul * 1.3 * df.inka * 1.15;   // 返し二つ分に、一振りで決めた分の上乗せ
        this.inka = Math.min(1, this.inka + g * ((d.bigOpen || other.bigOpen) ? (this.has('yudaneru') ? 1.7 : 1.5) : 1) * 2); this.stats.counter += 2;
        this.hitstop = 0.24; this.shake = 0.8; this.punch = 1.3; this.slow = 0.5;
        this.audio.sfx('hit', { pos: [_v.x, _v.y, _v.z], gain: 1.4 }); this.audio.sfx('bell', { gain: 0.8 }); this.audio.sfx('bell', { gain: 0.5, pitch: 1.5 });
        for (const x of [d, other]) {
          const pv = new THREE.Vector3().copy(x.h.pos).lerp(mk.pos, 0.4).setY(mk.pos.y + 1.8);
          this.splash(1, pv, 22, 7); this.splash(2, pv, 10, 5);
          x.recv = 1; x.h.squash(0.05); x.bigOpen = false; x.st = 'receive'; x.t = -0.45; x.push = 3; x.cool = 1.8;
        }
        this.judge('双返し', '二尊へ一振り ― 返しが二つ重なった', 'counter'); this.stats.twin++;
        this.flash.position.copy(_v); this.flashT = 0;
        return;
      }
      this.inka = Math.min(1, this.inka + (heavy ? 0.34 : 0.26) * (d.bigOpen ? (this.has('yudaneru') ? 1.7 : 1.5) : 1) * chainMul * twin * df.inka); this.stats.counter++; d.bigOpen = false;
      this.hitstop = 0.16; this.shake = 0.55; this.punch = 1;
      this.audio.sfx('hit', { pos: [_v.x, _v.y, _v.z], gain: 1.2 }); this.audio.sfx('bell', { gain: 0.5 });
      this.splash(1, _v, 22, 7); this.splash(2, _v, 8, 4);
      this.judge(heavy ? '大返し' : '返し', (twin > 1 ? '二尊の隙 ' : '') + (this.chain > 1 ? `見事 ${this.chain} 連 ― 返し ×${chainMul}` : ''), 'counter');
      this.flash.position.copy(_v); this.flashT = 0;
      d.recv = heavy && (chainMul > 1 || twin > 1) ? 1 : heavy ? 0.8 : 0.6; d.h.squash(0.03 + 0.03 * (d.recv ?? 0)); d.st = 'receive'; d.t = -0.35; d.push = 2.6 * (0.7 + 0.4 * (d.recv ?? 0)); d.cool = 1.5;
      return;
    }
    // ふだんの一手：尊格は動じずに受け止める（印可はわずか）
    this.inka = Math.min(1, this.inka + (heavy ? 0.03 : 0.015) * df.inka);
    this.audio.sfx('guard', { pos: [_v.x, _v.y, _v.z], gain: 0.7, pitch: 0.8 });
    this.splash(0, _v, 4, 3); this.flash.position.copy(_v); this.flashT = 0.15;
    d.spam += 1;
    if (d.st === 'approach' || d.st === 'recover') { d.st = 'receive'; d.t = 0; d.recv = heavy ? 0.3 : 0.1; }
  }

  // ───────── 金剛力士 ─────────
  protected updateTrial(_dt: number): void {
    if (this.busy) return;
    if (!this.virtueShown && this.phase === 1) {
      this.virtueShown = true;
      const on = Prologue.VIRTUE_FX.filter(([id]) => this.has(id)).map(([, n]) => n);
      if (on.length) this.judge('徳が働く', on.join('・') + ' ― これまでの印可が、この戦いを支える', 'good');
    }
    // 奥義：最後の段の終わり、印可が満ちる手前で、師が溜めの大技を放つ（二尊なら同時に、二尊目は少し遅れて）。受けきるか打たれるまで印可は満ちない
    const act = this.nio.filter(x => x.active);
    if (this.ougiPhase() > 0 && this.phase === this.ougiPhase() && act.length > 0 && this.ougi < 2) {
      if (this.inka > 0.9) this.inka = 0.9;
      const idle = (x: Deity): boolean => x.st !== 'windup' && x.st !== 'strike' && x.st !== 'wave' && x.st !== 'open' && x.st !== 'receive';
      if (this.ougi === 0 && this.inka >= 0.9 && act.every(idle)) {
        const st = this.ougiStyle(act.length);
        this.ougi = 1; this.ougiRound++;
        const last = this.ougiRound >= st.rounds;
        const round = this.ougiRound - 1;
        act.forEach((x, i) => {
          const mv = this.attackPattern(x).map(p => p[0]).find(m => m !== 'stomp' && m !== 'sweep') ?? 'smash';
          this.startAttack(x, false, mv); x.big = last || st.allBig; x.wind = x.wind * Math.max(1, st.wind - round * st.speedUp) + i * st.stagger; x.impactIn = x.wind;
          if (st.feintIdx === i) x.feint = 0.7;   // 幻の溜め：輪が止まっても、まだ来ない
        });
        this.audio.sfx('bell', { gain: 0.7, pitch: 0.7 + round * 0.12 }); this.slow = 0.4;
        this.judge(st.rounds > 1 ? `奥義・${'一二三四'[round]}の型` : '奥義', st.text[Math.min(round, st.text.length - 1)], 'great');
      } else if (this.ougi === 1 && act.every(x => x.st !== 'windup' && x.st !== 'strike')) {
        this.ougi = this.ougiRound < this.ougiStyle(act.length).rounds ? 0 : 2;
      }
    }
    if (this.inka >= 1) void this.phaseCleared();
    else if (this.body <= 0) void this.sitAgain();
  }
  protected ougi = 0;
  protected ougiRound = 0;
  /** 奥義の型。章ごとに上書きして形を変える（何度続くか・溜めの長さ・遅れ・幻の溜め・言葉） */
  protected ougiStyle(n: number): { rounds: number; wind: number; speedUp: number; stagger: number; feintIdx: number; allBig: boolean; text: string[] } {
    return { rounds: 1, wind: 1.9, speedUp: 0, stagger: 0.45, feintIdx: -1, allBig: true,
      text: [n > 1 ? '二尊が同時に溜める ― 朱の瞬間に「受」を二度' : '師が奥義を溜める ― 朱の瞬間に「受」'] };
  }
  /** 奥義を置く段（0 なら置かない）。教えが「動かない」「委ねる」の章や、特別な最終段をもつ章では 0 にする */
  protected ougiPhase(): number { return 3; }

  /** 構えに入る。段と尊格ごとに、攻めの型を順に変える */
  protected startAttack(d: Deity, rebuke = false, force?: Deity['move']): void {
    const df = DIFF[this.hooks.difficulty()], isA = d.h.kind === 'a';
    const pat = this.attackPattern(d);
    let [move, combo, feint] = pat[d.pat % pat.length];
    if (this.phase === 1 && d.pat < 2) combo = 1;
    if (rebuke) { move = isA ? 'smash' : 'palm'; combo = 1; feint = 0; }
    if (force) { move = force; combo = 1; feint = 0; }
    else {
      d.pat++;
      // 難しさで型の組み立てを変える：物語は連打を短く間外しを浅く、修行は連打を一つ重ね、偽の溜め（間外し）を混ぜる
      const dif = this.hooks.difficulty();
      if (dif === 'story') { combo = Math.min(combo, 2); feint *= 0.6; }
      else if (dif === 'ascetic' && this.phase >= 2) {
        if (combo > 1) combo = Math.min(combo + 1, 4);
        if (feint === 0 && move !== 'stomp' && move !== 'sweep' && d.pat % 3 === 1) feint = 0.55;
      }
    }
    const base = rebuke ? 0.85 : this.phase === 1 ? 1.6 : this.phase === 2 ? 1.35 : 1.15;
    d.big = !rebuke && this.phase >= 2 && move !== 'stomp' && move !== 'sweep' && d.pat % 4 === 0;
    if (d.big) { combo = 1; feint = 0; }
    d.move = move; d.combo = combo; d.feint = feint; d.wind = base * df.wind * (move === 'stomp' ? 1.1 : 1) * (d.big ? 1.9 : 1); d.chargeT = 0;
    if (d.big && !this.tutBig) { this.tutBig = true; this.setHint('溜めの大技 ― 朱の瞬間に「受」', 6); }
    d.impactIn = d.wind; d.st = 'windup'; d.t = 0; d.struck = false; d.grace = 0; d.spam = 0;
    this.audio.sfx('windup', { pos: this.p3(d.h.pos) });
    this.audio.sfx(isA ? 'voiceA' : 'voiceUn', { pos: this.p3(d.h.pos), gain: 0.55 });
    d.h.kick(0, 2.5, 0);
    if (rebuke) this.setHint('連打は戒められる ― 構えを観てから', 4);
    else if (feint > 0 && !this.tutFeint) { this.tutFeint = true; this.setHint('間外し ― 輪が止まっても、まだ押さない', 5); }
    else if (move === 'sweep' && !this.tutSweep) { this.tutSweep = true; this.setHint('薙ぎ払い ― 受けず「躱」で見切る', 6); }
    else if (move === 'stomp' && !this.tutWave) { this.tutWave = true; this.setHint('地を這う波 ― 届く寸前に「躱」で跳ぶ', 5); }
  }

  /** 尊格ごとの攻めの型の並び [技, 連打数, 間外し] */
  protected attackPattern(d: Deity): [Deity['move'], number, number][] {
    return d.h.kind === 'a'
      ? [['smash', 1, 0], ['smash', 1, 0], ['sweep', 1, 0], ['smash', 2, 0], ['sweep', 1, 0], ['smash', 1, 0]]
      : [['palm', 1, 0], ['palm', 1, 0.7], ['stomp', 1, 0], ['palm', 2, 0], ['palm', 1, 0.9], ['stomp', 1, 0]];
  }
  /** 尊格ごとの姿勢（構え・静まり・受け止め・技） */
  protected deityPoses(d: Deity): { stand: Pose; calm: Pose; receive: Pose; attack: (w: number, s: number) => Pose } {
    const isA = d.h.kind === 'a';
    return { stand: isA ? NIO_A_STAND : NIO_UN_STAND, calm: N_CALM, receive: isA ? N_RECEIVE_A : N_RECEIVE_U,
      attack: (w, s) => d.move === 'smash' ? N_SMASH(w, s) : d.move === 'palm' ? N_PALM(w, s) : d.move === 'sweep' ? N_SWEEP(w, s) : N_STOMP(w, s) };
  }

  protected updateDeity(d: Deity, dt: number): void {
    // 尊格の足音：その尊格らしい声（強さ・高さ・重さ）で、歩く速さに合わせて鳴らす（どの章の尊格も）
    if (!d.h.onStep) { const h = d.h; h.onStep = () => { if (d.st === 'windup' || (d.st === 'strike' && d.move !== 'stomp')) h.squash(d.big ? 0.04 : 0.03);   // 踏み込みの一歩が地に着く瞬間にも、小さくつぶして重さを出す
      const v = h.stepVoice, sp = Math.hypot(h.vel.x, h.vel.z) / h.scale; if (!v || sp < 0.15) return;
      const k = Math.min(1.3, 0.55 + sp * 0.45) * (d.st === 'approach' ? 1.15 : 1); this.audio.sfx(v.heavy ? 'stomp' : 'step', { pos: this.p3(h.pos), gain: v.gain * k, pitch: v.pitch * (0.97 + Math.random() * 0.06) }); }; }
    const h = d.h, mk = this.monk, isA = h.kind === 'a';
    d.t += dt; d.spam = Math.max(0, d.spam - dt * 0.7);
    const dx = mk.pos.x - h.pos.x, dz = mk.pos.z - h.pos.z, dist = Math.hypot(dx, dz), toP = Math.atan2(dx, dz);
    const turn = (yaw: number, k: number) => { h.yaw += angDiff(h.yaw, yaw) * (1 - Math.exp(-k * dt)); };
    const pvx = h.vel.x, pvz = h.vel.z;
    h.vel.set(0, 0, 0); d.ring.visible = false; h.hipLean = 0;
    const P = this.deityPoses(d), stand = P.stand;
    const pose = (w: number, s2: number) => P.attack(w, s2);
    switch (d.st) {
      case 'acknowledge': {
        // 構えを解き、蓮に向き直って静かに首を垂れる（傷つく・倒れる表現はしない）
        turn(toP, 2.2); h.target = { ...P.calm, head: [0.35, 0, 0], chest: [0.12, 0, 0] }; h.rate = 3; h.hipDrop = 0; h.wide = 0.15; h.hipLean = 0;
        break;
      }
      case 'rest': case 'calm': {
        const hx = d.home.x - h.pos.x, hz = d.home.z - h.pos.z, hd = Math.hypot(hx, hz);
        if (hd > 0.3) { h.vel.set((hx / hd) * 3.2, 0, (hz / hd) * 3.2); turn(Math.atan2(hx, hz), 3); } else turn(d.homeYaw, 2);
        h.target = d.st === 'calm' && hd < 0.5 ? P.calm : stand; h.rate = 3; h.hipDrop = 0; h.wide = d.st === 'calm' ? 0.1 : 0.5;
        break;
      }
      case 'approach': {
        turn(toP, 2.6); h.target = stand; h.rate = 4; h.hipDrop = 0.12; h.wide = 0.5;
        const want = isA ? 4.0 : 4.5;
        if (dist > want + 0.5) h.vel.set((dx / dist) * 3.2, 0, (dz / dist) * 3.2);
        else if (dist < want - 1.2) h.vel.set((-dx / dist) * 1.5, 0, (-dz / dist) * 1.5);
        for (const o of this.nio) if (o !== d && o.active) { const ox = h.pos.x - o.h.pos.x, oz = h.pos.z - o.h.pos.z, od = Math.hypot(ox, oz); if (od < 5.5 && od > 0.01) { h.vel.x += (ox / od) * 1.6; h.vel.z += (oz / od) * 1.6; } }
        d.cool -= dt;
        const other = this.nio.some(o => o !== d && o.active && (o.st === 'windup' || o.st === 'strike' || o.st === 'wave' || o.st === 'open' || o.st === 'receive'));
        if (d.spam >= 3 && !this.busy && dist < 8) { this.startAttack(d, true); break; }
        if (d.cool <= 0 && dist < 6.2 && !other && !this.busy) {
          // 第三段：阿形の 3 回に 1 回は二尊の挟み撃ち（振り下ろしを受けた直後に、吽形の地を踏む波が届く）
          const un = this.nio[1];
          if (this.phase === 3 && isA && un.active && un.st === 'approach' && (this.pincerN++ % 3 === 1)) {
            this.startAttack(d, false, 'smash');
            this.startAttack(un, false, 'stomp'); un.pincer = true;
            un.wind = un.impactIn = d.wind + 0.1;   // 吽形は阿形の打ち込みの直後に地を踏み、波は受けた後に足もとへ届く
            if (!this.tutPincer) { this.tutPincer = true; this.setHint('挟み撃ち ― 阿形を受け、波を「躱」', 7); }
          } else this.startAttack(d);
        }
        break;
      }
      case 'windup': {
        // 間外し：輪が途中で止まり、もう一度縮み始める
        if (d.feint > 0 && d.impactIn < d.wind * 0.5) d.feint -= dt; else d.impactIn -= dt;
        const w = sm(Math.pow(Math.max(0, 1 - d.impactIn / d.wind), h.windCurve));   // 溜めの入り方は尊格ごと（早く構えて待つ／ぎりぎりで一気に）。打つ瞬間は同じ
        if (d.move !== 'stomp') turn(toP, d.impactIn > 0.3 ? 2.8 : 0.4);
        h.target = pose(w, 0); h.rate = 6; h.hipDrop = 0.1 + 0.15 * w; h.hipLean = -0.1 * w;
        if (d.move === 'stomp') this.showWave(d, 0.6 + 0.4 * w, 1.2);
        if (d.big) {
          h.hipDrop += 0.12 * w; d.chargeT += dt;
          if (d.chargeT > 0.12) { d.chargeT = 0; d.h.boneWorld('handR', _v); _v.y += 0.2; this.splash(2, _v, 2, 0.8); }
          if (d.impactIn < 0.6 && d.impactIn + dt >= 0.6) { this.audio.sfx('windup', { pos: this.p3(h.pos), gain: 1, pitch: 0.7 }); this.shake = 0.15; }
        }
        // 最初の一回は、輪が重なる直前で時間を止めて教える
        if (this.canTeach() && d.impactIn <= 0.13 && dist < 8) {
          if (d.move === 'sweep' && !this.tutDodgeSw) { this.tutDodgeSw = true; this.tutWhy = '薙ぎ払いは受けでは止まらない'; this.tut = 'dodge'; this.ps = 'free'; }
          else if (d.big && !this.tutBigP) { this.tutBigP = true; this.tut = 'bigparry'; this.ps = 'free'; }
        }
        if (this.phase === 1 && !this.tutParry && !this.bot && this.hooks.difficulty() !== 'ascetic' && d.move !== 'stomp' && d.impactIn <= 0.13 && dist < 8) { this.tutWhy = ''; this.tut = 'parry'; this.ps = 'free'; }
        if (d.impactIn <= 0.11) { d.st = 'strike'; d.t = 0; h.kick(Math.sin(h.yaw) * 4, -1, Math.cos(h.yaw) * 4); }
        break;
      }
      case 'strike': {
        d.impactIn -= dt;
        const s2 = sm(d.t / 0.11);
        h.target = pose(1, s2); h.rate = 30; h.hipDrop = 0.3 * s2; h.hipLean = 0.16 * s2;
        if (d.t < 0.14 && d.move !== 'stomp') h.vel.set(Math.sin(h.yaw) * 5.5, 0, Math.cos(h.yaw) * 5.5);   // 踏み込み
        if (d.t < 0.02 && d.move !== 'stomp') this.audio.sfx('stomp', { pos: this.p3(h.pos), gain: 0.35 });
        if (!d.struck && d.impactIn <= 0) { d.struck = true; this.lastImpactT = this.time; h.squash(d.move === 'stomp' ? (d.big ? 0.09 : 0.07) : d.big ? 0.06 : 0.045); if (d.move === 'stomp') this.dust(_v.set(h.pos.x + Math.sin(h.yaw) * 0.5 * h.scale, h.pos.y, h.pos.z + Math.cos(h.yaw) * 0.5 * h.scale), d.big ? 20 : 14, d.big ? 1.9 : 1.5, h.scale * 0.8); this.resolveStrike(d, dist); }   // 尊格の踏みつけは、踏んだ足もとから大きな土ぼこりを上げる   // 打ち込み・地を踏む瞬間に、体を一瞬つぶして重さを出す（踏みつけと大技ほど深く）
        // 遅れの猶予：打ち込みの直後に受けても「見事」
        if (d.grace > 0) {
          d.grace -= dt;
          if (d.move === 'sweep') { if (this.ps === 'dodge' && this.pt < 0.15) { d.grace = 0; d.impactIn = 0; this.resolveStrike(d, dist); } else if (d.grace - dt <= 0) { d.grace = 0; this.struckBy(d); } }
          else if (this.ps === 'guard' && this.time - this.guardPressT < 0.12) { d.grace = 0; this.parried(d, true); }
          else if (d.grace <= 0) this.struckBy(d);
        }
        if (d.t > 0.45 && d.grace <= 0 && d.st === 'strike') this.afterStrike(d);
        break;
      }
      case 'wave': {
        h.target = pose(1, 1); h.rate = 8;
        d.waveR += dt * 8.5;
        // 挟み撃ちの初回：阿形を受けた直後、吽形の波が届く寸前で止めて教える
        if (d.pincer && !this.tutPincerDw && this.canTeach() && !d.waveHit && (dist - d.waveR) / 8.5 < 0.2) { this.tutPincerDw = this.tutDodgeWv = true; this.tutWhy = '挟み撃ち ― 阿形を受けたら、すぐ吽形の波を跳ぶ'; this.tut = 'dodge'; this.ps = 'free'; }
        if (!this.tutDodgeWv && this.canTeach() && !d.waveHit && (dist - d.waveR) / 8.5 < 0.2) { this.tutDodgeWv = true; this.tutWhy = '地を這う波は受けられない'; this.tut = 'dodge'; this.ps = 'free'; }
        this.showWave(d, d.waveR, 0.9);
        if (!d.waveHit && d.waveR >= dist - 0.3) { d.waveHit = true; this.waveReach(d); }
        if (d.waveR > 14) this.afterStrike(d);
        break;
      }
      case 'open': {
        // 隙：受けを崩されてのけぞる（傷つくのではなく、構えが開く）
        h.target = P.receive; h.rate = 10; h.hipDrop = 0.22; h.hipLean = -0.18; turn(toP, 1);
        if (this.phase === 1 && !this.tutCounter && !this.bot && this.hooks.difficulty() !== 'ascetic' && d.t > 0.12 && !this.tut) this.tut = 'counter';
        if (d.t > DIFF[this.hooks.difficulty()].open) { d.st = 'recover'; d.t = 0; d.cool = 0.9; this.chain = 0; }
        break;
      }
      case 'recover': {
        h.target = stand; h.rate = 3; h.hipDrop = 0.1; turn(toP, 1.2);
        if (d.t > 0.7) { d.st = d.active ? 'approach' : 'rest'; d.t = 0; }
        break;
      }
      case 'receive': {
        // 蓮の一手を受け止める。返しを受けたときは押されて半歩下がる
        // 受け止め方は打ちの強さで変わる（recv 0〜1）：ふだんの一手は動じず、返しは胸を引いて腰を落とし、大返しは片ひざが沈むほど深く受けて、ゆっくり起き上がる（傷つく・倒れる表現はしない）
        const R = d.recv ?? 0, up = d.t < 0 ? 1 : 1 - sm(d.t / (0.5 + 0.5 * R));
        h.target = { ...P.receive, chest: [(P.receive.chest?.[0] ?? 0) - 0.35 * R * up, P.receive.chest?.[1] ?? 0, P.receive.chest?.[2] ?? 0], spine: [-0.15 * R * up, 0, 0], head: [(P.receive.head?.[0] ?? 0) + 0.2 * R * up, 0, 0] };
        h.rate = 16 - 6 * R; h.hipDrop = 0.12 + 0.2 * R * R * up; h.wide = 0.5 + 0.3 * R; turn(toP, 4);
        if (d.push > 0) { const k = d.push * dt * 4; h.vel.set((-dx / dist) * k / dt, 0, (-dz / dist) * k / dt); d.push = Math.max(0, d.push - k); }
        if (d.t > 0.5 + 0.5 * (d.recv ?? 0)) { d.st = 'approach'; d.t = 0; d.recv = 0; }
        break;
      }
    }
    // 重さ：歩き寄る・下がる・戻るときは、大きな体ほどゆっくり動き出し、ゆっくり止まる（踏み込み・押されは鋭いまま）
    if (d.st === 'approach' || d.st === 'rest' || d.st === 'calm') { const k = 4.2 / Math.sqrt(h.scale); h.vel.x = damp(pvx, h.vel.x, k, dt); h.vel.z = damp(pvz, h.vel.z, k, dt); }
    h.pos.x += h.vel.x * dt; h.pos.z += h.vel.z * dt;
    const r = Math.hypot(h.pos.x, h.pos.z); if (d.active && r > COURT_R - 3) { h.pos.x *= (COURT_R - 3) / r; h.pos.z *= (COURT_R - 3) / r; }
    // 指：振り下ろしは溜めから右手を握り込み、掌打は左手を開いて突き出し、地を踏む・薙ぐ技は両手に力をこめ、受けでは左手も握る（指の形を持つ像だけが応じる）
    const atk = d.st === 'windup' || d.st === 'strike' || d.st === 'wave';
    h.hand = atk ? (d.move === 'smash' ? [0, 0.3, 1] : d.move === 'palm' ? [1, 0, 0.5] : [0, 0.7, 0.7]) : d.st === 'receive' ? [0, 1, 0.6] : [0, 0, 0];
  }

  /** 地を這う波（墨の輪が広がる） */
  protected showWave(d: Deity, r: number, op: number): void {
    d.ring.visible = true; d.ring.position.set(d.h.pos.x, d.h.pos.y + 0.06, d.h.pos.z); d.ring.rotation.y = 0;
    d.ring.scale.set(r, 1, r); d.ringMat.uniforms.uOpacity.value = op;
  }

  protected afterStrike(d: Deity): void {
    if (d.st === 'open') return;
    if (d.combo > 1 && d.active && !this.busy) {
      d.combo--; d.wind = 0.8 * DIFF[this.hooks.difficulty()].wind; d.impactIn = d.wind; d.st = 'windup'; d.t = 0; d.struck = false; d.feint = 0; d.grace = 0;
      this.audio.sfx('windup', { pos: this.p3(d.h.pos), gain: 0.7 });
      return;
    }
    d.st = 'recover'; d.t = 0; d.cool = this.phase === 3 ? 1.2 : 1.6;
  }

  /** 打ち込みの瞬間 */
  protected resolveStrike(d: Deity, dist: number): void {
    const mk = this.monk, df = DIFF[this.hooks.difficulty()];
    this.audio.sfx('stomp', { pos: this.p3(d.h.pos), gain: d.move === 'stomp' ? 1 : 0.6 });
    if (d.move === 'stomp') { d.st = 'wave'; d.t = 0; d.waveR = 1; d.waveHit = false; this.shake = 0.3; return; }
    if (dist > 7.8 || this.ps === 'sit') return;                       // 間合いの外
    if (d.move === 'sweep') {
      // 薙ぎ払い：躱して見切れば、払い抜けた尊格に隙が生まれる。受けでは止めきれない
      if (this.ps === 'dodge' && this.pt < 0.45) {
        this.stats.evade++; this.chain++; this.mind = Math.min(1, this.mind + 0.1); this.inka = Math.min(1, this.inka + 0.06 * df.inka);
        mk.squash(0.04); this.audio.sfx('perfectGuard', { pos: this.p3(mk.pos), gain: 0.8, pitch: 1.15 }); this.slow = 0.35; this.hitstop = 0.08;
        _v.copy(mk.pos).setY(mk.pos.y + 1.2); this.splash(2, _v, 10, 3);
        this.judge('見切り', '払い抜けた ― 隙あり「攻」', 'great'); d.missT = this.time;
        d.st = 'open'; d.t = 0.4; return;
      }
      if (this.ps === 'guard') {
        mk.squash(0.06); this.audio.sfx('guard', { pos: this.p3(mk.pos) }); this.chain = 0;
        this.body = Math.max(0, this.body - 0.1 * df.dmg); this.mind = Math.max(0, this.mind - 0.1); this.shake = 0.35;
        this.ps = 'hurt'; this.pt = 0.25; this.hurtKind = 'block';
        const kx = mk.pos.x - d.h.pos.x, kz = mk.pos.z - d.h.pos.z, kl = Math.hypot(kx, kz) || 1; this.dodgeDir.set(kx / kl, 0, kz / kl);
        this.judge('受けきれない', '薙ぎ払いは「躱」で見切る', 'bad'); return;
      }
      d.grace = 0.1; return;
    }
    if (this.ps === 'dodge' && this.pt < 0.4) { this.mind = Math.min(1, this.mind + 0.04); this.stats.evade++; this.judge('見切り', '跳ぶ間合いがよかった', 'good'); d.missT = this.time; return; }
    if (this.ps === 'guard') { this.parried(d, this.time - this.guardPressT <= df.perfect); return; }
    d.grace = 0.12;                                                   // まだ間に合う
    void mk;
  }

  /** 受けた。見事なら尊格に隙が生まれる */
  /** 受けを押してから当たるまでの秒数（判定の一言に使う） */
  protected lead(): string { return Math.max(0, this.time - this.guardPressT).toFixed(2); }
  protected parried(d: Deity, perfect: boolean): void {
    const mk = this.monk, df = DIFF[this.hooks.difficulty()];
    // 受けた衝撃で、衣は打たれた向きへ一度はためく
    { const kx = mk.pos.x - d.h.pos.x, kz = mk.pos.z - d.h.pos.z, kl = Math.hypot(kx, kz) || 1; mk.kick(kx / kl * (perfect ? 2.6 : 1.8), 0.8, kz / kl * (perfect ? 2.6 : 1.8)); }
    _v.copy(mk.pos).lerp(d.h.pos, 0.25).setY(mk.pos.y + 1.6);
    this.flash.position.copy(_v); this.flashT = 0;
    if (perfect) {
      d.surpT = this.time;   // 見事に受けられた尊格は、一瞬目を見開いて驚く（そのあと受け止めてほほえむ）
      this.stats.perfect++; this.chain++;
      this.audio.sfx('perfectGuard', { pos: this.p3(mk.pos) });
      this.mind = Math.min(1, this.mind + (this.has('fuse') ? 0.22 : 0.15)); this.inka = Math.min(1, this.inka + 0.1 * df.inka);   // 徳「布施」：見事のたびに心が澄む
      this.hitstop = 0.12; this.slow = 0.35; this.shake = 0.3;
      this.splash(0, _v, 14, 5); this.splash(2, _v, 10, 3);
      // 何が良かったかを一言：はじめの数回は、当たる何秒前に受けたかを示す
      const why = this.stats.perfect <= 3 ? `ぴったり ${this.lead()} 秒前 ― ` : '';
      if (d.combo > 1) { this.judge('見事', why + (this.chain > 1 ? `${this.chain} 連` : 'もう一打来る'), 'great'); return; }
      this.judge('見事', why + (this.chain > 1 ? `${this.chain} 連 ― 隙あり` : '隙に「攻」'), 'great');
      d.st = 'open'; d.t = 0; d.bigOpen = d.big;
      if (d.big) { d.t = -1.0; this.slow = 0.6; this.judge('大見事', '大きな隙 ―「重」で大返し', 'great'); }
    } else if (d.big) {
      // 大技を遅れて受けた：受けきれずに崩れる
      this.chain = 0; mk.squash(0.08); this.audio.sfx('guard', { pos: this.p3(mk.pos), pitch: 0.7 });
      this.body = Math.max(0, this.body - 0.12 * df.dmg * (this.has('jikai') ? 0.7 : 1)); this.mind = Math.max(0, this.mind - 0.12); this.shake = 0.45;
      this.ps = 'hurt'; this.pt = 0.2; this.hurtKind = 'heavy';
      const kx = mk.pos.x - d.h.pos.x, kz = mk.pos.z - d.h.pos.z, kl = Math.hypot(kx, kz) || 1; this.dodgeDir.set(kx / kl, 0, kz / kl);
      this.judge('受けきれない', '大技は輪が朱になる瞬間に', 'bad');
    } else {
      this.stats.guard++; this.chain = 0;
      this.audio.sfx('guard', { pos: this.p3(mk.pos) });
      const kj = this.has('jikai') ? 0.5 : 1;   // 徳「持戒」：受けの構えが崩れにくい
      this.mind = Math.max(0, this.mind - 0.04 * kj); this.body = Math.max(0, this.body - 0.03 * df.dmg * kj); this.inka = Math.min(1, this.inka + 0.025 * df.inka);
      this.shake = 0.15; this.splash(0, _v, 5, 3);
      this.judge('受け', `早すぎた（${this.lead()} 秒前）― 朱まで待つ`, 'good');
    }
  }

  /** 受け損ねた：傷や血は描かない。体勢が崩れ、心が乱れる */
  protected struckBy(d: Deity): void {
    const mk = this.monk, df = DIFF[this.hooks.difficulty()];
    this.audio.sfx('hurt', { pos: this.p3(mk.pos) }); this.stats.hurt++; this.chain = 0; d.sadT = this.time;   // 打ち込んだ尊格は、蓮を崩したあと少し悲しげに見守る
    this.body = Math.max(0, this.body - 0.22 * df.dmg); this.mind = Math.max(0, this.mind - (this.has('zenjo') ? 0.14 : 0.2));   // 徳「禅定」：崩されても心が乱れにくい
    // 崩された理由を毎回示す（状態を変える前に判定）
    const why = this.ps === 'light' || this.ps === 'heavy' ? '攻めている最中は受けられない ― 構えを観てから'
      : this.ps === 'breathe' ? '息を整えるのは、尊格から離れてから'
      : d.move === 'sweep' ? '薙ぎ払いは「躱」で見切る'
      : '遅すぎた ― 輪が朱になった瞬間に「受」';
    // 受けそびれたときは、あとで「受」を押した瞬間に、何秒遅れたかを教える
    this.lateFrom = this.ps !== 'light' && this.ps !== 'heavy' && this.ps !== 'breathe' && d.move !== 'sweep' && d.move !== 'stomp' && this.stats.hurt <= 4 ? this.lastImpactT : 0;
    this.ps = 'hurt'; this.pt = 0; this.shake = 0.5;
    this.hurtKind = d.move === 'stomp' ? 'trip' : d.move === 'smash' || d.big ? 'heavy' : d.move === 'sweep' ? 'side' : 'flinch'; this.monk.stepHold = 0.11;   // よろめいてから踏み出す
    const kx = mk.pos.x - d.h.pos.x, kz = mk.pos.z - d.h.pos.z, kl = Math.hypot(kx, kz) || 1; this.dodgeDir.set(kx / kl, 0, kz / kl);
    mk.kick(kx / kl * 3.4, 1.4, kz / kl * 3.4);   // 崩されると、衣は大きく煽られる
    this.judge('崩れ', why, 'bad');
  }

  /** 波が足もとに届いた */
  protected waveReach(d: Deity): void {
    const df = DIFF[this.hooks.difficulty()];
    if (this.ps === 'dodge' && this.pt < 0.45) {
      this.stats.evade++; this.chain++; this.inka = Math.min(1, this.inka + 0.1 * df.inka); this.mind = Math.min(1, this.mind + 0.1);
      this.audio.sfx('perfectGuard', { pos: this.p3(this.monk.pos), gain: 0.7, pitch: 1.2 }); this.slow = 0.3;
      _v.copy(this.monk.pos).setY(this.monk.pos.y + 0.3); this.splash(2, _v, 8, 3);
      if (d.pincer && this.nio.some(x => x !== d && x.st === 'open')) {
        // 挟み撃ちを「受けて、躱す」で越えた：踏み込んだ吽形にも隙が生まれ、二尊同時の隙になる
        d.st = 'open'; d.t = -0.4; this.slow = 0.6;
        this.judge('二尊の隙', '受けて躱した ― 強く打てば二尊へ一振り（双返し）', 'great');
      } else this.judge('見切り', '波を跳んだ', 'great');
      d.pincer = false;
    } else if (this.ps === 'guard') this.parried(d, false);
    else this.struckBy(d);
  }

  protected async phaseCleared(): Promise<void> {
    this.busy = true;
    this.tut = null;
    for (const d of this.nio) { if (d.st === 'windup' || d.st === 'strike' || d.st === 'wave' || d.st === 'open') d.st = 'recover'; d.t = 0; d.grace = 0; }
    this.audio.sfx('bell');
    if (this.phase === 1) {
      this.nio[0].active = false; this.nio[0].st = 'rest';
      this.audio.sfx('voiceUn', { pos: this.p3(this.nio[1].h.pos) });
      await this.ui.subtitle('……閉じよ。<br>打たれる、その刹那に受けて、澄ませ。', '吽形', 5000);
      await this.beginPhase(2);
    } else if (this.phase === 2) {
      this.audio.sfx('voiceA', { pos: this.p3(this.nio[0].h.pos) });
      await this.ui.subtitle('阿吽（あうん）、ひとつの息。<br>始まりと終わりは、離れていない。', '阿形', 5000);
      await this.beginPhase(3);
    } else { await this.inkaScene(); return; }
    this.busy = false;
  }

  /** 印可：二尊は静かに構えを解き、徳を授ける */
  protected async inkaScene(): Promise<void> {
    this.mode = 'cutscene'; this.ps = 'free'; this.phaseName = '';
    this.audio.setPhase(0); this.scene.setPhaseLook(4);
    // 二尊はその場で構えを解き、蓮に向き直る（門へ戻るのはあと）
    for (const d of this.nio) { d.active = false; d.st = 'acknowledge'; d.t = 0; }
    this.mind = 1;
    const mk = this.monk.pos, mid = new THREE.Vector3().addVectors(this.nio[0].h.pos, this.nio[1].h.pos).multiplyScalar(0.5);
    const toM = new THREE.Vector3(mk.x - mid.x, 0, mk.z - mid.z).normalize(), sideV = new THREE.Vector3(-toM.z, 0, toM.x);
    const P = (v: THREE.Vector3): [number, number, number] => [v.x, v.y, v.z];
    // ① 蓮の背中越しに、構えを解く二尊を低く見上げる
    const c1a = mk.clone().addScaledVector(toM, 3.2).addScaledVector(sideV, 1.4).setY(1.2), c1b = mk.clone().addScaledVector(toM, 2.4).addScaledVector(sideV, 0.6).setY(1.0);
    void this.cineTo(P(c1a), P(c1b), P(mid.clone().setY(4.6)), P(mid.clone().setY(5.0)), 4.2);
    await this.wait(2.0);
    this.monk.yaw = Math.atan2(mid.x - mk.x, mid.z - mk.z); this.ps = 'pray';
    await this.wait(2.2);
    // ② 二尊の顔：横から静かに回り込む
    const c2a = mid.clone().addScaledVector(toM, 6.5).addScaledVector(sideV, -4.5).setY(3.4), c2b = mid.clone().addScaledVector(toM, 6.0).addScaledVector(sideV, 4.5).setY(3.8);
    void this.cineTo(P(c2a), P(c2b), P(mid.clone().setY(5.2)), P(mid.clone().setY(5.4)), 7.5);
    this.audio.sfx('voiceA', { pos: this.p3(this.nio[0].h.pos), gain: 0.6 });
    await this.ui.subtitle('よい息だ。', '阿形', 2800);
    await this.ui.subtitle('……門は、はじめから開いている。', '吽形', 3800);
    // ③ 印可の鐘：合掌する蓮から高く引いて、二尊と山門を一枚の絵に
    // 最後は山門の屋根と杉の梢まで入る高さへ。蓮は石畳の上の小さな点になる
    // （参道の杉の葉の中に入らないよう、引いた先は前庭の縁の内側に収める）
    const c3a = mk.clone().addScaledVector(toM, 2.6).setY(1.8), c3b = mk.clone().addScaledVector(toM, 10).setY(0);
    if (c3b.length() > COURT_R - 1) c3b.setLength(COURT_R - 1);
    c3b.setY(11);
    void this.cineTo(P(c3a), P(c3b), P(mk.clone().setY(1.3)), [mid.x * 0.4, 6.5, (mid.z + GATE_Z) * 0.5], 11);
    this.audio.sfx('inka');
    this.virtue = true;
    await this.hooks.onInka();
    await this.ui.subtitle('吸う息で門は開き、吐く息で門は閉じる。<br>阿と吽のあいだに、自分の一息があった。', '蓮', 5200);
    await this.ui.subtitle('山門の向こうへ、道は続く。<br>次に待つのは、怒りを宿した少年の姿の師 ― <ruby>阿修羅<rt>あしゅら</rt></ruby>。', '', 5200);
    this.cine = null; this.mode = 'done'; this.busy = false;
    this.hooks.onDone();
  }

  /** 倒れても罰は軽く：「もう一度、座り直す」。その段の始めから */
  protected async sitAgain(): Promise<void> {
    this.busy = true; this.ps = 'sit'; this.stats.sat++;
    this.tut = null;
    for (const d of this.nio) { if (d.active) { d.st = 'recover'; d.t = -2.5; d.grace = 0; } }
    await this.wait(0.9);
    await this.ui.wash(true, 900);
    await this.ui.subtitle('もう一度、座り直す。', '', 2200);
    this.monk.place(0, COURT_R - 3, Math.PI);
    this.body = 1; this.mind = 0.8; this.inka = 0; this.ps = 'free';
    for (const d of this.nio) { d.cool = 2; d.grace = 0; }
    await this.ui.wash(false, 900);
    this.busy = false;
  }

  // ───────── カメラ（2D） ─────────
  /** カメラを動かし、一コマで大きく飛んだ（場面の切り替え）ときは、墨が画面の縁からにじんで引く短い暗転でつなぐ */
  cuts: number[] = []; private camPrev = new THREE.Vector3(); private camPrevOk = false; private cutEl: HTMLDivElement | null = null;
  protected camAndCut(dt: number, inp: InputState): void {
    this.updateCamera(dt, inp);
    const p = this.stage.camera.position, jump = this.camPrevOk ? p.distanceTo(this.camPrev) : 0;
    this.camPrev.copy(p); this.camPrevOk = true;
    if (jump > 3.5) { this.inkCut(); this.cuts.push(+this.time.toFixed(1)); }
  }
  protected inkCut(): void {
    if (typeof document === 'undefined') return;
    let e = this.cutEl;
    if (!e) { e = this.cutEl = document.createElement('div'); e.className = 'bd-inkcut';
      Object.assign(e.style, { position: 'fixed', inset: '0', pointerEvents: 'none', zIndex: '4', opacity: '0',
        background: 'radial-gradient(ellipse 75% 70% at 50% 50%, rgba(38,36,44,0.35) 0%, rgba(38,36,44,0.75) 45%, rgba(38,36,44,0.96) 72%, #26242c 100%)' });
      document.body.appendChild(e); }
    // にじみ：縁の墨が中へ寄ってから、0.5秒で引いていく
    e.style.transition = 'none'; e.style.opacity = '1'; e.style.transform = 'scale(1)'; void e.offsetWidth;
    e.style.transition = 'opacity 0.5s ease-out, transform 0.5s ease-out'; e.style.opacity = '0'; e.style.transform = 'scale(1.35)';
  }
  protected updateCamera(dt: number, inp: InputState): void {
    const cam = this.stage.camera, mk = this.monk;
    if (this.cine) {
      const c = this.cine; c.t = Math.min(c.dur, c.t + dt); const k = sm(c.t / c.dur);
      this.camPos.lerpVectors(c.from, c.to, k); this.camLook.lerpVectors(c.lf, c.lt, k);
      cam.position.copy(this.camPos); cam.lookAt(this.camLook); cam.fov = damp(cam.fov, 50, 2, dt); cam.updateProjectionMatrix();
      this.camFromCine = true;
      return;
    }
    this.camPitch = Math.min(1.1, Math.max(-0.25, this.camPitch + inp.lookY));
    let dist = 5.6, lookY = 1.35, fov = 46;
    _v.copy(mk.pos); _v.y += lookY;
    if (this.mode === 'trial' && !this.photo) {
      // 尊格の全身と蓮が美しく収まる構図を保つ：尊格→蓮の延長線上、蓮の後ろへ
      const f = this.focusPoint(_v2); const act = this.nio.filter(d => d.active);
      const cx = act.reduce((s, d) => s + d.h.pos.x, 0) / (act.length || 1), cz = act.reduce((s, d) => s + d.h.pos.z, 0) / (act.length || 1);
      let want = Math.atan2(mk.pos.x - cx, mk.pos.z - cz);
      // 蓮が二尊のあいだに立っているとき（挟み撃ち・奥義）は、二尊を結ぶ線の真横から見る（手前の尊格が蓮に重ならない）
      if (act.length === 2) {
        const [p, q] = act, ax = q.h.pos.x - p.h.pos.x, az = q.h.pos.z - p.h.pos.z, L2 = ax * ax + az * az || 1;
        const t = ((mk.pos.x - p.h.pos.x) * ax + (mk.pos.z - p.h.pos.z) * az) / L2;
        const off = Math.abs((mk.pos.x - p.h.pos.x) * az - (mk.pos.z - p.h.pos.z) * ax) / Math.sqrt(L2);
        if (t > 0.1 && t < 0.9 && off < 3.5) {
          const side = Math.atan2(-az, ax), alt = side + Math.PI;
          want = Math.abs(angDiff(this.camYaw, side)) < Math.abs(angDiff(this.camYaw, alt)) ? side : alt;
        }
      }
      this.camOff = damp(this.camOff + inp.lookX * -1, 0, 0.6, dt); this.camOff = Math.max(-1.3, Math.min(1.3, this.camOff));
      this.camYaw += angDiff(this.camYaw, want + this.camOff) * (1 - Math.exp(-2.6 * dt));
      const sep = Math.hypot(mk.pos.x - cx, mk.pos.z - cz);
      dist = 7.6 + sep * 0.3 + (act.length > 1 ? 2.0 : 0); fov = 52;
      _v.lerp(f, 0.4); _v.y = 2.3 + Math.min(1.2, 6 / Math.max(sep, 3));
      // 蓮を画面の左下三分の一に置く（中央下の呼吸の輪と重ねない）
      // 縦持ち（横幅が狭い）では、左右へのずらしを弱めて中央に寄せる
      const asp = (this.stage.camera as THREE.PerspectiveCamera).aspect || 1.6, shift = 1.6 * Math.min(1, Math.max(0, (asp - 0.6) / 0.8));
      _v.x += Math.cos(this.camYaw) * shift; _v.z -= Math.sin(this.camYaw) * shift;
      // 縦持ちでは横の画角が狭いので、横の広さが保てるところまで縦の画角を広げ、師と自分が両方入るようにする
      if (asp < 1) fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * Math.min(1.7, 0.8 / asp)) * 180 / Math.PI;
      this.camPitch = damp(this.camPitch, 0.3, 1.5, dt);
    } else {
      this.camYaw -= inp.lookX;
      // 歩いている間、しばらく視点を動かしていなければ、蓮の背中の側へゆっくり回り込む（横へ歩くと景色が少しずつ回る）
      this.lookIdle = Math.abs(inp.lookX) > 1e-4 ? 0 : this.lookIdle + dt;
      const spd = Math.hypot(mk.vel.x, mk.vel.z);
      if (this.mode === 'explore' && !this.photo && this.lookIdle > 1.2 && spd > 0.4) {
        const d = angDiff(this.camYaw, mk.yaw + Math.PI);
        // こちらへ向かって歩くときは回さない（ぐるりと振り回さない）。速さに応じて真横へ歩き続けると 0.45 rad/秒ほど
        if (Math.abs(d) < 2.3) this.camYaw += d * (1 - Math.exp(-dt * 0.3 * Math.min(1, spd / 3) * Math.min(1, (this.lookIdle - 1.2) / 1.5)));
      }
    }
    // 坂・石段では、カメラの上下の向きを地面の傾きに少し合わせる：上りは低く構えて上の段を見上げ、下りは高く上がって足もとの段を見下ろす
    { const fx = -Math.sin(this.camYaw), fz = -Math.cos(this.camYaw), gr = this.mode === 'trial' || this.photo ? 0 : (groundY(mk.pos.x + fx * 1.6, mk.pos.z + fz * 1.6) - groundY(mk.pos.x - fx * 1.6, mk.pos.z - fz * 1.6)) / 3.2;
      this.camSlope += (Math.max(-0.6, Math.min(0.6, gr)) - this.camSlope) * (1 - Math.exp(-dt * 1.5)); _v.y += this.camSlope * 1.2; }
    const pitchEff = Math.min(1.1, Math.max(-0.25, this.camPitch - this.camSlope * 0.45));
    const cp = Math.cos(pitchEff), sp = Math.sin(pitchEff);
    _v2.set(mk.pos.x + Math.sin(this.camYaw) * cp * dist, mk.pos.y + 1.5 + sp * dist + (this.mode === 'trial' ? 0.6 : 0), mk.pos.z + Math.cos(this.camYaw) * cp * dist);
    _v2.y = Math.max(_v2.y, groundY(_v2.x, _v2.z) + 0.5);
    // 柱や壁がカメラと蓮のあいだに入ったら、その手前までカメラを寄せる（画面が隠れないように）
    if (++this.occN % 2 === 0 || this.occDist < 1e8) {
      if (!this.occluders) { this.occluders = []; this.scene.group.traverse(o => { if (o.name === 'gate' || o.name === 'trunk') this.occluders!.push(o); }); }
      // 中心と、カメラの左右・上下へも見通しの線を伸ばす（カメラの脇の柱も見つける）
      const from = _occA.copy(mk.pos).setY(mk.pos.y + 1.4), base = _occB.copy(_v2).sub(from); const len = base.length();
      const fwd = base.clone().normalize(), side = new THREE.Vector3(-fwd.z, 0, fwd.x).normalize();
      let best = 1e9;
      for (const [sx, sy] of [[0, 0], [1.6, 0], [-1.6, 0], [0, 1.2], [0, -0.8]]) {
        const tgt = _v2.clone().addScaledVector(side, sx); tgt.y += sy;
        const dir = tgt.sub(from); const l = dir.length(); dir.normalize();
        this.ray.set(from, dir); this.ray.far = l; this.ray.near = 0.2;
        const hit = this.ray.intersectObjects(this.occluders, true)[0];
        if (hit) best = Math.min(best, hit.distance / l * len);
      }
      this.occDist = best < 1e8 ? Math.max(1.6, best - 0.6) : 1e9;
    }
    if (this.occDist < 1e8) { const from = _occA.copy(mk.pos).setY(mk.pos.y + 1.4); _v2.sub(from).setLength(Math.min(_v2.length(), this.occDist)).add(from); }
    // カメラのすぐそばに杉の幹があれば、蓮の方へ寄せる（画面の端を幹がふさがないように）
    {
      if (!this.trunkXZ) {
        this.trunkXZ = []; const m = new THREE.Matrix4(), p = new THREE.Vector3();
        this.scene.group.traverse(o => { const im = o as THREE.InstancedMesh; if (o.name === 'trunk' && im.isInstancedMesh) for (let i = 0; i < im.count; i++) { im.getMatrixAt(i, m); p.setFromMatrixPosition(m); this.trunkXZ!.push(p.x, p.z); } });
      }
      const A = _occA.copy(mk.pos).setY(mk.pos.y + 1.4);
      for (let it = 0; it < 6; it++) {
        let near = false;
        for (let i = 0; i < this.trunkXZ.length; i += 2) if (Math.hypot(_v2.x - this.trunkXZ[i], _v2.z - this.trunkXZ[i + 1]) < 2.4) { near = true; break; }
        if (!near) break;
        _v2.lerp(A, 0.18);
      }
    }
    // 尊格の体がカメラと蓮のあいだに入ったら、カメラを横と上へ逃がす
    {
      const A = _occA.copy(mk.pos).setY(mk.pos.y + 1.4);
      let push = 0, side = 0;
      for (const d of this.nio) {
        if (!d.active) continue;
        const ax = _v2.x - A.x, az = _v2.z - A.z, L2 = ax * ax + az * az || 1;
        const t = ((d.h.pos.x - A.x) * ax + (d.h.pos.z - A.z) * az) / L2;
        if (t < 0.05 || t > 1.1) continue;
        const px = A.x + ax * t, pz = A.z + az * t, dd = Math.hypot(d.h.pos.x - px, d.h.pos.z - pz);
        const need = 2.8;                                         // 尊格の体の太さ（像高 5m）＋腰布の広がり
        if (dd < need) { push = Math.max(push, (need - dd) / need); side = Math.sign((d.h.pos.x - px) * az - (d.h.pos.z - pz) * ax) || 1; }
      }
      this.dodgeCam = damp(this.dodgeCam, push * side, 5, dt);
      if (Math.abs(this.dodgeCam) > 0.01) {
        const ax = _v2.x - A.x, az = _v2.z - A.z, L = Math.hypot(ax, az) || 1;
        _v2.x += (-az / L) * this.dodgeCam * -4.6; _v2.z += (ax / L) * this.dodgeCam * -4.6; _v2.y += Math.abs(this.dodgeCam) * 3.2;
      }
    }
    // カメラが尊格の体そのものに重なったら（蓮が二尊のあいだに入ったときなど）、体の外へ押し出して少し上げる
    for (const d of this.nio) {
      if (!d.active) continue;
      const ex = _v2.x - d.h.pos.x, ez = _v2.z - d.h.pos.z, e = Math.hypot(ex, ez), R = 2.8;
      if (e < R) { const ux = e > 1e-3 ? ex / e : Math.sin(this.camYaw), uz = e > 1e-3 ? ez / e : Math.cos(this.camYaw); _v2.x = d.h.pos.x + ux * R; _v2.z = d.h.pos.z + uz * R; _v2.y += (R - e) * 0.9; }
    }
    // 演出が終わったら：近ければ、演出の構図から追いかけのカメラへ 1 秒ほどかけてなめらかにつなぐ（遠ければ切り替える）
    if (this.camFromCine) { this.camFromCine = false; this.cineBlend = this.camPos.distanceTo(_v2) < 12 ? 1 : 0; this.camInit = this.cineBlend > 0; }
    if (!this.camInit) { this.camPos.copy(_v2); this.camLook.copy(_v); this.camInit = true; }
    this.cineBlend = Math.max(0, this.cineBlend - dt / 1.1);
    const k = 1 - Math.exp(-(7 - 5.8 * sm(this.cineBlend)) * dt);
    this.camPos.lerp(_v2, k); this.camLook.lerp(_v, k);
    cam.position.copy(this.camPos);
    if (this.shake > 0) { const a = this.shake * this.shake * 0.35; cam.position.x += (Math.random() - 0.5) * a; cam.position.y += (Math.random() - 0.5) * a; }
    cam.lookAt(this.camLook);
    fov -= this.punch * 5;
    if (Math.abs(cam.fov - fov) > 0.05) { cam.fov = damp(cam.fov, fov, 2, dt); cam.updateProjectionMatrix(); }
  }

  /** 教える一時停止を出してよいか（自動操作・修行の難しさでは出さない） */
  /** 「押さずに見送る」型を教える止め（読み終わるころに自然に動き出す） */
  protected teachWatch(why: string, secs = 3.2): void { this.tutWhy = why; this.tutT = secs; this.tut = 'watch'; this.ps = 'free'; }
  protected canTeach(): boolean { return !this.bot && !this.tut && this.hooks.difficulty() !== 'ascetic'; }

  /** 構えの合図：蓮のまわりに縮む輪（画面上に描く）。k=0→1 で縮み、hot は「今」 */
  telegraph(): { pos: THREE.Vector3; k: number; hot: boolean } | null {
    if (this.mode !== 'trial') return null;
    const df = DIFF[this.hooks.difficulty()];
    for (const d of this.nio) {
      if ((d.st === 'windup' || d.st === 'strike') && !d.struck && d.move !== 'stomp' && d.move !== 'sweep' && d.h.pos.distanceTo(this.monk.pos) < 8.5) {
        const k = Math.min(1, Math.max(0, 1 - d.impactIn / d.wind));
        return { pos: _v2.copy(this.monk.pos).setY(this.monk.pos.y + 1.0), k, hot: d.impactIn <= df.perfect || !!this.tut };
      }
    }
    return null;
  }

  /** 画面上部の「次の一手」。修行（難）では、教える一時停止のとき以外は出さない */
  cue(): import('../ui/howto').Cue | null {
    if (this.tut === 'parry') return { text: '今！', sub: (this.tutWhy ? this.tutWhy + ' ― ' : '輪が重なった ―') + '「受」を押す', action: 'guard', urgent: true };
    if (this.tut === 'counter') return { text: '返す！', sub: '隙ができた ―「攻」を押す', action: 'light', urgent: true };
    if (this.tut === 'dodge') return { text: '躱す！', sub: this.tutWhy + ' ―「躱」を押す', action: 'dodge', urgent: true };
    if (this.tut === 'watch') return { text: '押さない', sub: this.tutWhy, action: null, urgent: true };
    if (this.tut === 'bigparry') return { text: '今！', sub: '溜めの大技 ― 輪が朱になった。「受」を押す', action: 'guard', urgent: true };
    if (this.mode !== 'trial' || this.busy || this.photo || this.hooks.difficulty() === 'ascetic') return null;
    const mk = this.monk, df = DIFF[this.hooks.difficulty()];
    { const [a2, u2] = this.nio; const busy = (x: Deity) => (x.st === 'windup' || x.st === 'strike') && !x.struck;
      if (a2.active && u2.active && busy(a2) && busy(u2) && u2.move === 'stomp' && a2.impactIn > DIFF[this.hooks.difficulty()].perfect) return { text: '挟み撃ち', sub: '阿形を受け → 吽形の波を躱す', action: 'guard', urgent: false }; }
    if (this.nio.filter(x => x.st === 'open').length >= 2) return { text: '双返し！', sub: '二尊同時の隙 ―「重」で一振りに', action: 'heavy', urgent: true };
    for (const d of this.nio) {
      if (d.st === 'open') return d.bigOpen ? { text: '大返し！', sub: '大きな隙 ―「重」', action: 'heavy', urgent: true } : { text: '返す！', sub: '隙あり ―「攻」', action: 'light', urgent: true };
      if (d.st === 'wave' && !d.waveHit) {
        const arrive = (d.h.pos.distanceTo(mk.pos) - d.waveR) / 8.5;
        return arrive < 0.35 ? { text: '躱す！', sub: '今「躱」で跳ぶ', action: 'dodge', urgent: true } : { text: '波が来る', sub: '届く寸前に「躱」', action: 'dodge', urgent: false };
      }
      if (d.st === 'windup' && d.move === 'stomp') return { text: '地を踏む', sub: '波が来る ―「躱」の用意', action: 'dodge', urgent: false };
      if ((d.st === 'windup' || d.st === 'strike') && !d.struck && d.move === 'sweep' && d.h.pos.distanceTo(mk.pos) < 8.5) {
        return d.impactIn <= 0.3 ? { text: '躱す！', sub: '薙ぎ払い ― 今「躱」', action: 'dodge', urgent: true } : { text: '薙ぎ払い', sub: '受けでは止まらない ―「躱」の用意', action: 'dodge', urgent: false };
      }
      if ((d.st === 'windup' || d.st === 'strike') && !d.struck && d.h.pos.distanceTo(mk.pos) < 8.5) {
        if (d.impactIn <= df.perfect) return { text: '受ける！', sub: d.big ? '大技 ― 今！' : '', action: 'guard', urgent: true };
        if (d.big) return { text: '溜めている', sub: '大技 ― 早く受けると崩される。輪が朱になるまで待つ', action: 'guard', urgent: false };
        if (d.feint > 0 && d.impactIn < d.wind * 0.5) return { text: '待て', sub: '輪が止まった ― まだ押さない', action: null, urgent: false };
        return { text: '構えた', sub: '輪が重なる瞬間に「受」', action: 'guard', urgent: false };
      }
    }
    if (this.ps === 'hurt') return { text: '崩された', sub: '離れて「息」で整える', action: 'breathe', urgent: false };
    if (this.mind < 0.35) return { text: '心が濁った', sub: '離れて「息」を長押し', action: 'breathe', urgent: false };
    const d = this.nearestActive();
    if (d && d.st === 'approach' && d.h.pos.distanceTo(mk.pos) > 9) return { text: '向き合う', sub: '尊格が近づいてくる ― 構えを観る', action: null, urgent: false };
    return null;
  }

  /** 判定の文字（「見事」「返し」など）を取り出す */
  /** 判定の文字を顔にかけないよう、いま見えている師の頭の位置（世界座標） */
  faces(): THREE.Vector3[] {
    const out: THREE.Vector3[] = [];
    for (const d of this.nio) {
      if (!d.active && d.st === 'rest') continue;
      try { const v = new THREE.Vector3(); d.h.rig.b('head').getWorldPosition(v); out.push(v); } catch { /* 頭の骨がない姿 */ }
    }
    return out;
  }
  takeJudges(): Judge[] { const j = this.judgeQ; this.judgeQ = []; return j; }

  hud(): HudState {
    const trial = this.mode === 'trial';
    const breathing = this.ps === 'breathe';
    const breath = breathing ? Math.max(0.002, (this.breathHold % 3.2) / 3.2) : 0, label: HudState['breathLabel'] = '';
    return {
      visible: (this.mode === 'explore' || trial) && !this.photo,
      mind: this.mind, body: this.body, inka: trial ? this.inka : 0, phase: trial ? this.phase : 0, phaseName: trial ? this.phaseName : '',
      breath, breathLabel: label,
      hint: this.hintT > 0 ? this.hint : '',
    };
  }

  // ───────── 自動操作（通し確認用） ─────────
  protected botInput(inp: InputState): InputState {
    const o: InputState = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, usingTouch: false, held: { ...inp.held }, pressed: { ...inp.pressed } };
    (Object.keys(o.held) as (keyof typeof o.held)[]).forEach(k => { o.held[k] = false; o.pressed[k] = false; });
    const mk = this.monk; this.botDir = null;
    if (this.mode === 'explore' && !this.busy) {
      let tx: number, tz: number;
      if (!this.checkpointDone) { tx = this.scene.jizoPos.x + 2.2; tz = this.scene.jizoPos.z; if (this.nearJizo && Math.hypot(mk.pos.x - tx, mk.pos.z - tz) < 1.5) { o.pressed.interact = true; return o; } }
      else { tz = mk.pos.z - 3; tx = mk.pos.z > STEP_Z0 ? pathX(tz) : 0; }
      this.botDir = _v2.set(tx - mk.pos.x, 0, tz - mk.pos.z).clone();
    } else if (this.mode === 'trial' && !this.busy) {
      const df = DIFF[this.hooks.difficulty()];
      const d = this.nearestActive();
      const wave = this.nio.find(x => x.st === 'wave' && !x.waveHit);
      if (wave && (wave.h.pos.distanceTo(mk.pos) - wave.waveR) / 8.5 < 0.18) { o.pressed.dodge = true; return o; }
      const waveSoon = this.nio.some(x => x.pincer || (x.st === 'wave' && !x.waveHit) || ((x.st === 'windup' || x.st === 'strike') && x.move === 'stomp' && !x.struck));
      { const op = this.nio.find(x => x.st === 'open' && x.t > 0); if (op && this.ps === 'free' && !waveSoon) { if (op.bigOpen || this.nio.filter(x => x.st === 'open').length >= 2) o.pressed.heavy = true; else o.pressed.light = true; return o; } }
      const sw = this.nio.find(x => (x.st === 'windup' || x.st === 'strike') && !x.struck && x.move === 'sweep');
      if (sw && sw.impactIn < 0.2 && this.ps === 'free') { o.pressed.dodge = true; return o; }
      const threat = this.nio.filter(x => (x.st === 'windup' || x.st === 'strike') && !x.struck && x.move !== 'stomp' && x.move !== 'sweep').sort((a, b) => a.impactIn - b.impactIn)[0];
      if (threat && threat.impactIn < Math.min(0.14, df.perfect * 0.6) && !(threat.feint > 0)) { o.held.guard = true; return o; }
      if (this.ps === 'guard' && threat && threat.impactIn < 0.3) { o.held.guard = true; return o; }
      if (!d) return o;
      const dx = d.h.pos.x - mk.pos.x, dz = d.h.pos.z - mk.pos.z, dist = Math.hypot(dx, dz);
      if (this.mind < 0.4 && !threat) { o.held.breathe = true; return o; }
      if (dist > 5.5) this.botDir = new THREE.Vector3(dx, 0, dz);
      else if (!threat && !waveSoon && this.ps === 'free' && this.time - this.botAtk > 2.4) { o.pressed.light = true; this.botAtk = this.time; }
    }
    return o;
  }

  dispose(): void { this.stage.scene.remove(this.scene.group, this.flash, this.monk.root, this.monk.shadow); for (const d of this.nio) this.stage.scene.remove(d.h.root, d.h.shadow, d.ring); this.scene.dispose(); }
}
export { NIO_SCALE };
