// 人型の動き：姿勢の目標へなめらかに寄せる、足の接地（簡易IK）、揺れもの（ばね）。
import * as THREE from 'three';
import { Rig } from './model';
import { blotMaterial } from './watercolor';
let shadowMat: THREE.ShaderMaterial | null = null;
import { BONES, type BoneName, type Joints } from '../models/skeleton';

export type Pose = Partial<Record<BoneName, [number, number, number]>>;
/** ばねの速さの倍率：胴は先に、末端は遅れて */
const LAG: Partial<Record<BoneName, number>> = { hips: 1.1, spine: 1.05, chest: 1, neck: 0.85, head: 0.75, clavL: 1, clavR: 1, armL: 0.95, armR: 0.95, foreL: 0.8, foreR: 0.8, handL: 0.65, handR: 0.65, extra: 0.6 }; // オイラー角（ラジアン, XYZ）
const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q2 = new THREE.Quaternion();
const DOWN = new THREE.Vector3(0, -1, 0);

interface Foot { pos: THREE.Vector3; from: THREE.Vector3; to: THREE.Vector3; t: number; stepping: boolean; side: 1 | -1; planted: number; pitch: number; yo: number; yw: number; yw0: number }

const FEET_UP = 1.0;   // 上りで足が載った段の高さに腰を合わせる割合
const CLAV_R = 0.16, CLAV_L = 0.09;   // 走りで肩が上下する量（鎖骨の回転、ラジアン）
let CLAV_K = 1;
if (typeof window !== 'undefined') (window as unknown as { __clavK?: (k: number) => void }).__clavK = k => { CLAV_K = k; };
const SWING_K = 1.8, SWING_V = 2.5;   // 宙の足の水平の速さの上限：体の速さ×SWING_K＋SWING_V（m/秒）
const HOP_OVER = 0.003, RUN_BOB = 0.05, RUN_TWIST = 0.9, RUN_ARM = 0.6;   // 走りの腰の上下（片側の振れ幅、基本の大きさあたり）
const ACC_LOOK = -0.5;   // 加速の見越し：速さが増えている間は踏み出す先を手前に（置いた足に脚が届かず、かかとが着いた直後に足首が引きずられるのを防ぐ）
const _fp = new THREE.Vector3();
const _sw = new THREE.Vector3(), _sw2 = new THREE.Vector3();
const TURN_HIP = +((globalThis as { __turnHip?: number }).__turnHip ?? 0.5);   // 曲がるとき腰を内へ寄せる量（傾き1ラジアンあたり）
const TURN_SIGN = +((globalThis as { __turnSign?: number }).__turnSign ?? -1);   // 骨の z 回転の向きと、内側の向きの対応（測って決めた）
const sm01 = (t: number): number => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
export class Humanoid {
  rig: Rig;
  root: THREE.Group;
  pos = new THREE.Vector3(); yaw = 0; scale = 1;
  vel = new THREE.Vector3();
  target: Pose = {};
  rate = 12;                 // 姿勢を寄せる速さ
  private cur = new Map<BoneName, number[]>(); private vel3 = new Map<BoneName, number[]>(); private breathT = Math.random() * 6;
  /** 指の形の目標（左手を開く, 左手を握る, 右手を握り込む）0〜1。形を持つ造形だけが使う */
  hand: [number, number, number] = [0, 0, 0];
  /** 踏み出しを我慢する度合い（押されてよろめくとき 1.5：足が残ってから大きく一歩） */
  stepBoost = 1;
  /** この秒数のあいだは新しく踏み出さない（押された瞬間、足が残って上体だけが流れる） */
  stepHold = 0;
  /** 足を上げる高さの倍率（押されてよろめくときは低く、すり足で受け止める） */
  stepLift = 1;
  hipDrop = 0; hipLean = 0; private gaitS = 0; private gaitUp = 0; private reach = 0; private reachNext = 0; private overLast = 0; dbgHip = [0, 0, 0, 0];  // 腰の沈みと前傾（姿勢から指定）
  /** 腰かける姿：脚の骨の向きを直接与え（足の IK を止める）、腰の高さを seatY（造形の座標）にする。null で歩く脚に戻る */
  seat: { seatY: number; legs: Partial<Record<'thighL' | 'thighR' | 'shinL' | 'shinR' | 'footL' | 'footR', [number, number, number]>> } | null = null;
  lift = 0;                  // 体全体の浮き（跳ぶとき）
  mats: THREE.ShaderMaterial[] = [];
  private feet: Foot[];
  private sway = new THREE.Vector3(); private swayV = new THREE.Vector3(); private sway2 = new THREE.Vector3(); private swayV2 = new THREE.Vector3(); private lastPos = new THREE.Vector3(); private lastYaw = 0; private flutT = Math.random() * 9;
  private thighLen: number; private shinLen: number; private hipW: number; private footH: number;
  onStep?: (side: number) => void;
  /** 足もとの影の染み。シーンに別途 add する */
  shadow: THREE.Mesh;
  groundY: (x: number, z: number) => number = () => 0;
  stride = 0.42; stepTime = 0.26;
  leadMax = 0.4; 
  /** 歩みの位相（0〜2π）：左足を踏み出す間に 0→π、右足で π→2π。腕振りをこれに合わせる */
  gait = 0;           // 踏み出す先の前寄せの上限（造形の座標）

  constructor(J: Joints, scale = 1) {
    this.rig = new Rig(J); this.root = this.rig.root; this.scale = scale;
    this.root.scale.setScalar(scale);
    this.thighLen = J.thighL[1] - J.shinL[1]; this.shinLen = J.shinL[1] - J.footL[1]; this.hipW = J.thighL[0]; this.footH = J.footL[1];
    shadowMat ??= blotMaterial({ color: 0x55647e, opacity: 0.42, soft: 0.75, edge: 0.5 });
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), shadowMat);
    this.shadow.renderOrder = 2;
    this.feet = [1, -1].map(s => ({ pos: new THREE.Vector3(), from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1, stepping: false, side: s as 1 | -1, planted: 9, pitch: 0, yo: 0, yw: 0, yw0: 0 }));
  }
  add(geo: THREE.BufferGeometry, mat: THREE.ShaderMaterial): THREE.SkinnedMesh { this.mats.push(mat); return this.rig.add(geo, mat); }
  place(x: number, z: number, yaw: number): void {
    this.pos.set(x, this.groundY(x, z), z); this.yaw = yaw; this.lastPos.copy(this.pos); this.lastYaw = yaw; for (const f of this.feet ?? []) f.yw = yaw; this.sway.set(0, 0, 0); this.swayV.set(0, 0, 0); this.sway2.set(0, 0, 0); this.swayV2.set(0, 0, 0);
    for (const f of this.feet) { this.home(f, _v); f.pos.copy(_v); f.stepping = false; f.t = 1; }
  }
  private home(f: Foot, out: THREE.Vector3, prev?: THREE.Vector3): THREE.Vector3 {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw), w = this.hipW * this.scale * 1.25 * f.side * (1 + this.wide);
    out.set(this.pos.x + c * w, 0, this.pos.z - s * w);
    // 踏み出す先は速さの分だけ前へ。ただし脚が届く範囲まで（届かない先に置くと、着地後に足が引きずられる）
    const ah = this.stepTime * Math.sqrt(this.scale) * ACC_LOOK, sp0 = Math.hypot(this.vel.x, this.vel.z), along = sp0 > 0.05 ? Math.min(0.35 * sp0 / Math.abs(ah), Math.max(0, (this.accX * this.vel.x + this.accZ * this.vel.z) / sp0)) * Math.max(0, 1 - Math.abs(this.slopeLean) * 12) : 0;   // ずらすのは今の速さの35%まで。段や坂の上では使わない（段の上の置き場所を乱さない）
    const vx = this.vel.x + (sp0 > 0.05 ? this.vel.x / sp0 : 0) * along * ah, vz = this.vel.z + (sp0 > 0.05 ? this.vel.z / sp0 : 0) * along * ah;
    let lx = vx * this.stepTime * 0.9, lz = vz * this.stepTime * 0.9; const ll = Math.hypot(lx, lz), lmax = this.leadMax * this.scale;
    if (ll > lmax) { lx *= lmax / ll; lz *= lmax / ll; }
    out.x += lx; out.z += lz;
    // 段の縁にかからない所へ：つま先とかかとの下の高さが違えば、前後へずらして足裏が一つの段に乗る位置を探す
    const toe = 0.14 * this.scale, heel = 0.08 * this.scale, lvl = (d: number): number => Math.abs(this.groundY(out.x + s * (d + toe), out.z + c * (d + toe)) - this.groundY(out.x + s * (d - heel), out.z + c * (d - heel)));
    // 踏み出している途中（prev あり）は、置ける位置のうち前のコマの行き先にいちばん近いものを選ぶ（段の縁をまたぐ瞬間に、前後どちらへずらすかが入れ替わって足が飛ばないように）
    if (prev) {
      let best = 0, bd = Infinity;
      for (const d of [0, 0.05, -0.05, 0.1, -0.1, 0.15, -0.15, 0.2, -0.2]) if (lvl(d * this.scale) <= 0.03) { const e = Math.hypot(out.x + s * d * this.scale - prev.x, out.z + c * d * this.scale - prev.z) + Math.abs(d) * 0.1; if (e < bd) { bd = e; best = d; } }
      out.x += s * best * this.scale; out.z += c * best * this.scale;
    } else if (lvl(0) > 0.03) for (const d of [0.05, -0.05, 0.1, -0.1, 0.15, -0.15, 0.2, -0.2]) if (lvl(d * this.scale) <= 0.03) { out.x += s * d * this.scale; out.z += c * d * this.scale; break; }
    out.y = this.groundY(out.x, out.z);
    return out;
  }
  /** 踏み出し中の足の高さ（段を上り下りするときは、高い方の段の高さを先に越えてから下ろす）。toY は行き先の高さ */
  private swingY(f: Foot, toY: number): number {
    const top = Math.max(f.from.y, toY), sc = this.scale, speed = Math.hypot(this.vel.x, this.vel.z);
    return (f.t < 0.5 ? f.from.y + (top - f.from.y) * sm01(f.t / 0.4) : top + (toY - top) * sm01((f.t - 0.6) / 0.4)) + Math.sin(Math.PI * f.t) * 0.13 * sc * Math.min(1, 0.4 + speed / (2 * sc)) * this.stepLift;
  }
  wide = 0; // 足幅の広げ（構え）
  /** 目で追う先（世界座標）。null なら正面。首と胸が分けて向き、ばねで遅れて付く */
  look: THREE.Vector3 | null = null;
  private lookY = 0; private lookP = 0; private lookWY = 0; private lookWP = 0; blinkReq = false;
  /** 目が先に動く：見る先と、まだ追いついていない頭の向きの差（-1..1）。描いた瞳を寄せるのに使う */
  gazeX = 0; gazeY = 0; private sacIn = 1 + Math.random() * 2; private sacX = 0; private sacY = 0;

  update(dt: number): void {
    const sc = this.scale;
    this.pos.y += (this.groundY(this.pos.x, this.pos.z) - this.pos.y) * (1 - Math.exp(-dt * 14));
    // 足運び：離れすぎた足を、もう一方が接地している時に踏み出す（走りでは、もう一方が着く少し前に踏み切り、両足が浮く瞬間を作る）
    const speed = Math.hypot(this.vel.x, this.vel.z);
    // 加速の度合い（踏み出す先を決めるのに使う）
    if (dt > 0 && dt < 0.5) { const ax = (this.vel.x - this.pvX) / dt, az = (this.vel.z - this.pvZ) / dt, k = 1 - Math.exp(-dt * 10); this.accX += (ax - this.accX) * k; this.accZ += (az - this.accZ) * k; this.pvX = this.vel.x; this.pvZ = this.vel.z; }
    // 大きな体ほど一歩がゆっくり（振り子の周期は脚の長さの平方根に比例する）
    const stT = this.stepTime * Math.sqrt(sc) * (speed > 3.2 * sc ? 0.75 : 1);
    let maxSpread = 0;
    // コマが粗いとき（1/30 秒より長い）は、体の位置を補いながら足運びを細かく刻む（踏み出しの判定が遅れて歩幅が伸びないように）
    const fsub = Math.min(6, Math.ceil(dt / 0.034)), fdt = dt / fsub;
    this.stepHold -= dt;
    _fp.copy(this.pos);
    for (let s = 0; s < fsub; s++) {
    if (fsub > 1) this.pos.lerpVectors(this.lastPos, _fp, (s + 1) / fsub);
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i], o = this.feet[1 - i];
      this.home(f, _v, f.stepping ? f.to : undefined);
      const d = Math.hypot(_v.x - f.pos.x, _v.z - f.pos.z);
      if (f.stepping) {
        // 行き先が一コマで大きく変わったら（段の上の置き場所が隣の段へ移るなど）、今の足の位置がそのままつながるように出発点を置き直す
        { const e0 = f.t * f.t * (3 - 2 * f.t), jump = Math.hypot(_v.x - f.to.x, _v.z - f.to.z) > 0.08 * sc || Math.abs(_v.y - f.to.y) > 0.05 * sc;
          const fs0 = Math.sin(this.yaw), fc0 = Math.cos(this.yaw), toLvl = Math.abs(this.groundY(f.to.x + fs0 * 0.14 * sc, f.to.z + fc0 * 0.14 * sc) - this.groundY(f.to.x - fs0 * 0.08 * sc, f.to.z - fc0 * 0.08 * sc)) <= 0.03 * sc;   // 体の向きが変わって、前の行き先が段の縁にかかるようになったら使わない
          if (jump && e0 >= 0.6 && toLvl) _v.copy(f.to);   // 下ろしかけの足は、置き場所が隣の段へ移っても前の行き先に下ろす（一つの段に載ることは前の行き先で確かめ済み）
          else if (jump && e0 > 0.02) { const k = e0 / (1 - e0); f.from.set(f.from.x + (f.to.x - _v.x) * k, f.from.y, f.from.z + (f.to.z - _v.z) * k); }
          if (Math.abs(_v.y - f.to.y) > 0.01 * sc) f.yo += this.swingY(f, f.to.y) - this.swingY(f, _v.y);   // 高さも、今の足の高さから続ける（差は0.1秒ほどでならす）
          f.yo *= Math.exp(-fdt * 12); }
        f.t = Math.min(1, f.t + fdt / stT * (1 + Math.min(1.5, this.overLast * 25)));   // 着いた脚が伸びきりそうなら、宙の足を急いで下ろす（引きずらせない）
        f.to.copy(_v);
        const e = f.t * f.t * (3 - 2 * f.t);
        const px0 = f.pos.x, py0 = f.pos.y, pz0 = f.pos.z;
        f.pos.lerpVectors(f.from, f.to, e);
        { // 宙の足の水平の速さに上限（体の速さの1.8倍＋2.5m/秒）：行き先が前へ逃げ続けても、最後の一コマで足が飛ばないように。届くまでは下ろさない
          const cap = (SWING_K * speed + SWING_V * sc) * fdt, hx = f.pos.x - px0, hz = f.pos.z - pz0, hd = Math.hypot(hx, hz);
          if (hd > cap) { f.pos.x = px0 + hx * cap / hd; f.pos.z = pz0 + hz * cap / hd; if (f.t >= 1 && Math.hypot(f.to.x - f.pos.x, f.to.z - f.pos.z) > 0.01 * sc) f.t = 0.995; }
        }
        // 段を上り下りするときは、高い方の段の高さを先に越えてから下ろす（上りは前半で上げ、下りは後半で下げる）
        f.pos.y = this.swingY(f, f.to.y) + f.yo * (1 - sm01((f.t - 0.75) / 0.25));
        { // つま先・かかとが段の角にめり込まないように
          const fs = Math.sin(this.yaw), fc = Math.cos(this.yaw);
          const need = Math.max(this.groundY(f.pos.x + fs * 0.14 * sc, f.pos.z + fc * 0.14 * sc), this.groundY(f.pos.x - fs * 0.08 * sc, f.pos.z - fc * 0.08 * sc)) + 0.02 * sc;
          if (f.t < 0.92 && need > f.pos.y) {
            // つま先が上の段の蹴上げにかかったら、一コマで持ち上げず、先に足を上げてから前へ出す（めり込ませず、飛ばさない）
            const cap = py0 + 3 * sc * fdt;
            if (need > cap && f.t > 0.02) { f.pos.x = px0; f.pos.z = pz0; f.pos.y = Math.max(f.pos.y, Math.min(cap, Math.max(py0, this.groundY(px0 + fs * 0.14 * sc, pz0 + fc * 0.14 * sc) + 0.02 * sc, this.groundY(px0 - fs * 0.08 * sc, pz0 - fc * 0.08 * sc) + 0.02 * sc))); }
            else f.pos.y = need;
          }
        }
        { let dy = this.yaw - f.yw0; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); f.yw = f.yw0 + dy * e; }   // 宙にある足は、体の向きへ回りながら下ろす
        if (f.t >= 1) { f.stepping = false; f.pos.copy(f.to); f.planted = 0; f.yw = this.yaw; this.onStep?.(f.side);
          // 足が着くたびに、裾は着いた足の逆側へ小さく振られる（一歩ごとの揺れ）
          { const mv = Math.min(1, speed / (1.5 * sc)), c = Math.cos(this.yaw), sn = Math.sin(this.yaw); this.swayV.x -= c * f.side * 1.0 * sc * mv; this.swayV.z += sn * f.side * 1.0 * sc * mv; this.swayV.y -= 0.25 * sc * mv; } }
      } else if ((() => { let dy = this.yaw - f.yw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); return Math.abs(dy) > 0.6; })() && !o.stepping && this.stepHold <= 0 || d > this.stride * sc * (speed > 0.2 ? 0.55 : 0.3) * this.stepBoost && (!o.stepping || (speed > 3.4 * sc && o.t > 0.72)) && this.stepHold <= 0 || d > this.stride * sc * 1.6 * this.stepBoost || this.stepBoost > 1 && o.stepping && o.t > 0.1 && this.overLast > HOP_OVER) {   // 押されて軸足が伸びきりそうなら、宙の足が着く前に軸足も浮かせて付いていく（小さく跳ぶ）
        f.stepping = true; f.t = 0; f.from.copy(f.pos); f.yo = 0; f.yw0 = f.yw;   f.to.copy(_v);   // 行き先は、踏み出しを決めた置き場所から始める（古い行き先＝今の足の位置のままだと、次のコマで「前の行き先に近い置き場所」としてその場が選ばれ、長さ0の踏み替えを繰り返す）
      }
      maxSpread = Math.max(maxSpread, d);
    }
    }
    this.pos.copy(_fp);
    // 歩みの位相：踏み出している足の進み具合から（両足が着いている間は保つ）
    { const L = this.feet[0], R = this.feet[1];
      if (L.stepping) this.gait = Math.PI * L.t; else if (R.stepping) this.gait = Math.PI + Math.PI * R.t; }
    // 根の位置と向き
    this.root.position.copy(this.pos); this.root.position.y += this.lift;
    this.shadow.position.set(this.pos.x + 0.25 * sc, this.pos.y + 0.03, this.pos.z - 0.2 * sc); this.shadow.scale.set(0.62 * sc, 1, 0.5 * sc);
    this.root.rotation.y = this.yaw;
    { this.sqT += dt; const e = this.sqT < 0.035 ? sm01(this.sqT / 0.035) : Math.exp(-(this.sqT - 0.035) * 11) * Math.cos((this.sqT - 0.035) * 9), a = this.sqA * e;
      this.root.scale.set(this.scale * (1 + a * 0.5), this.scale * (1 - a), this.scale * (1 + a * 0.5)); }
    // 姿勢を目標へ寄せる（動き出しと止めに緩急）
    // 姿勢はばねで追う：溜めから振り抜くと少し行き過ぎて戻り、末端（前腕・手・頭）は胴より遅れて付いてくる
    this.breathT += dt * this.breathRate;
    const sub = Math.max(1, Math.ceil(dt / 0.008)), h = dt / sub;
    // 曲がる速さ×進む速さ（向心の強さ）から、内側への傾きを決める
    if (dt > 0 && dt < 0.5) {
      let dyw = this.yaw - this.leanYaw; dyw = Math.atan2(Math.sin(dyw), Math.cos(dyw)); this.leanYaw = this.yaw;
      const want = Math.max(-0.45, Math.min(0.45, (dyw / dt) * speed / sc * 0.085));
      this.turnLean += (want - this.turnLean) * (1 - Math.exp(-dt * 8));
    }
    // 段や坂の勾配（進む向きの前後の地面の高さの差）：上りは体を前へ、下りは少し後ろへ傾け、下りでは足もとを見る
    if (dt > 0 && dt < 0.5) {
      const sp = Math.hypot(this.vel.x, this.vel.z), sc0 = this.scale; let gr = 0;
      if (sp > 0.3 * sc0) { const ux = this.vel.x / sp, uz = this.vel.z / sp, L = 0.9 * sc0;
        gr = (this.groundY(this.pos.x + ux * L, this.pos.z + uz * L) - this.groundY(this.pos.x - ux * L, this.pos.z - uz * L)) / (2 * L);
        gr = Math.max(-0.5, Math.min(0.5, gr)) * Math.min(1, sp / (1.2 * sc0)); }
      this.slopeLean += (gr - this.slopeLean) * (1 - Math.exp(-dt * 4));
    }
    // 待つあいだの仕草：ばらついた間隔で、重心を左右の足へ移し、ときどき周りを見る
    if (dt < 0.5) {
      this.fidW += (this.fidget - this.fidW) * (1 - Math.exp(-dt * 2));
      this.fidIn -= dt * (this.fidget > 0 ? 1 : 0);
      if (this.fidIn <= 0) {
        this.fidIn = (2.5 + Math.random() * 6) * this.fidEvery;
        if (++this.fidN % 3 !== 0) this.fidTo = (this.fidTo >= 0 ? -1 : 1) * (0.6 + Math.random() * 0.4);
        else { this.glT = 0; this.glTo = (Math.random() < 0.5 ? -1 : 1) * (0.35 + Math.random() * 0.5); }
      }
      this.fidSide += (this.fidTo * 0.035 * this.fidAmp - this.fidSide) * (1 - Math.exp(-dt * 1.8));
      this.glT += dt; const gt = this.glT;
      this.glance = this.glTo * this.fidAmp * this.fidW * (gt < 0.6 ? gt / 0.6 * (gt / 0.6) * (3 - 2 * gt / 0.6) : gt < 1.8 ? 1 : Math.max(0, 1 - (gt - 1.8) / 0.7));
    }
    {
      let wy = 0, wp = 0;
      if (this.look) {
        const dx = this.look.x - this.pos.x, dz = this.look.z - this.pos.z, dist = Math.hypot(dx, dz);
        if (dist > 0.3 * this.scale) {
          let a = Math.atan2(dx, dz) - this.yaw; a = Math.atan2(Math.sin(a), Math.cos(a));
          if (Math.abs(a) < 1.9) { wy = Math.max(-0.95, Math.min(0.95, a)); wp = Math.max(-0.35, Math.min(0.4, Math.atan2(this.look.y - (this.pos.y + 1.6 * this.scale), dist))); }
        }
      }
      // 見る先が大きく移るときは、まばたきを一つ挟む（目を移すときに瞬きする人の癖）
      if (Math.hypot(wy - this.lookWY, wp - this.lookWP) > 0.3) this.blinkReq = true;
      this.lookWY = wy; this.lookWP = wp;
      const k = 1 - Math.exp(-5 * dt); this.lookY += (wy - this.lookY) * k; this.lookP += (wp - this.lookP) * k;
      let ex = (wy - this.lookY) * 2.2, ey = (wp - this.lookP) * 3;   // 頭が追いつくまで、目が先に見る先へ寄る
      if (!this.look) {
        // 見る先がないとき：ちら見でも目が先に動き、ときどき瞳だけで周りへ目を移す（すぐ正面へ戻すことも多い）
        const gt = this.glT, glGoal = gt < 1.8 ? this.glTo * this.fidAmp * this.fidW : 0;
        ex += (glGoal - this.glance) * 2.2;
        this.sacIn -= dt;
        if (this.sacIn <= 0) {
          this.sacIn = 0.8 + Math.random() * 2.6;
          if (this.sacX !== 0 || this.sacY !== 0 ? Math.random() < 0.6 : Math.random() < 0.15) { this.sacX = 0; this.sacY = 0; }
          else { this.sacX = (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.4); this.sacY = (Math.random() - 0.6) * 0.5; }
          if (Math.abs(this.sacX) > 0.5) this.blinkReq = Math.random() < 0.3;
        }
        ex += this.sacX; ey += this.sacY;
      } else { this.sacX = 0; this.sacY = 0; }
      this.gazeX = Math.max(-1, Math.min(1, ex)); this.gazeY = Math.max(-1, Math.min(1, ey));
    }
    // 歩き方：踏み出している足の進み具合 t から、上下・ひねり・傾き・腕の振りを作る（片足で立つ中ほどがいちばん大きい）
    let gs = 0, gSwing = 0;
    { const sf = this.feet.find(f => f.stepping), mv = Math.min(1, speed / (0.9 * sc));
      if (sf && mv > 0.05) { gSwing = Math.sin(Math.PI * sf.t) * mv; gs = sf.side * gSwing; }
      // 走りの弾み：着いた足の上で沈み、両足が浮いている間（踏み出しの終わり、0.72〜1）の中ほどで最も高い
      { const rk = sm01((speed / sc - 2.8) / 1.2), want = sf ? Math.cos(2 * Math.PI * (sf.t - 0.86)) * rk : this.runBob * 0.9; this.runBob += (want - this.runBob) * (1 - Math.exp(-dt * 30)); }
      this.gaitS += (gs - this.gaitS) * (1 - Math.exp(-dt * 14)); this.gaitUp += (gSwing - this.gaitUp) * (1 - Math.exp(-dt * 14)); }
    const G = this.gaitS, rkA = sm01((speed / sc - 2.8) / 1.2), GT = this.gaitTwist * G * (1 + RUN_TWIST * rkA), GR = this.gaitRoll * G, GA = this.gaitArm * G * (1 + RUN_ARM * rkA);   // 走りは胸のひねりと腕の振りを大きく
    { const m = this.mw; for (const k of Object.keys(m) as (keyof typeof m)[]) { const on = this.mood === k ? this.moodBody : 0; m[k] += (on - m[k]) * (1 - Math.exp(-dt * (k === 'surprise' || k === 'pain' ? (on > m[k] ? 14 : 3) : 3.5))); } }
    const MW = this.mw, moodX = (n: string) => n === 'head' ? 0.28 * MW.sad - 0.2 * MW.surprise - 0.05 * MW.smile + 0.12 * MW.pain + 0.1 * MW.stern : n === 'chest' ? 0.12 * MW.sad - 0.1 * MW.surprise - 0.04 * MW.smile + 0.16 * MW.pain + 0.05 * MW.stern : n === 'spine' ? 0.05 * MW.sad - 0.03 * MW.surprise + 0.08 * MW.pain : 0;   // 悲しみはうなだれ、驚きはのけぞり、痛みは身を縮め、厳しさは顎を引いて上目に見据え、ほほえみは胸を開く
    const moodZ = (n: string) => n === 'head' ? 0.08 * MW.smile : 0;   // ほほえむと首を少しかしげる
    for (const n of BONES) {
      if (n === 'thighL' || n === 'thighR' || n === 'shinL' || n === 'shinR' || n === 'footL' || n === 'footR') continue;
      const t = this.target[n];
      let cur = this.cur.get(n), vel = this.vel3.get(n);
      if (!cur) { cur = [0, 0, 0]; vel = [0, 0, 0]; this.cur.set(n, cur); this.vel3.set(n, vel); }
      const lag = LAG[n] ?? 1;
      const w = this.rate * lag, zeta = this.rate > 14 ? 0.62 : 0.85;   // 速い動きほど余韻（行き過ぎ）を残す
      const tx = (t ? t[0] : 0) + (n === 'chest' ? Math.sin(this.breathT * 1.6) * 0.018 * this.breathAmp : 0) + (n === 'head' ? Math.sin(this.breathT * 1.6 - 0.6) * 0.008 * this.breathAmp : 0);
      const lookX = n === 'head' ? -this.lookP * 0.7 : n === 'chest' ? -this.lookP * 0.2 : 0, lookYw = n === 'head' ? this.lookY * 0.6 : n === 'chest' ? this.lookY * 0.3 : n === 'spine' ? this.lookY * 0.1 : 0;
      const fz = (n === 'chest' ? -this.fidSide * this.fidW * 1.6 : n === 'spine' ? this.fidSide * this.fidW * 0.8 : 0) + (n === 'spine' ? 0.6 : n === 'chest' ? 0.4 : 0) * this.turnLean * TURN_SIGN;   // 曲がるときは内側へ体を傾ける   // 重心を移すと、胸は逆へ少し傾いて釣り合う
      const fy2 = this.look ? 0 : (n === 'head' ? 0.65 : n === 'chest' ? 0.25 : 0) * this.glance;
      const gx = n === 'armL' ? GA : n === 'armR' ? GA : 0, gy = n === 'chest' ? GT : n === 'hips' ? -GT * 0.5 : 0, gz = n === 'hips' ? GR : n === 'chest' ? -GR * 0.6 : 0;
      const sl = this.slopeLean, slx = n === 'spine' ? (sl > 0 ? 0.75 : 0.45) * sl : n === 'chest' ? (sl > 0 ? 0.45 : 0.25) * sl : n === 'head' ? (sl < 0 ? -1.4 * sl : 0.3 * sl) : 0;   // 上りは前へかがみ、下りは胴を起こして足もとへ目を落とす
      const tgt = [tx + lookX + gx + slx + moodX(n), (t ? t[1] : 0) + lookYw + fy2 + gy, (t ? t[2] : 0) + fz + gz + moodZ(n)];
      for (let s2 = 0; s2 < sub; s2++) for (let i = 0; i < 3; i++) {
        const acc = w * w * (tgt[i] - cur[i]) - 2 * zeta * w * vel![i];
        vel![i] += acc * h; cur[i] += vel![i] * h;
      }
      this.rig.bones[n].quaternion.setFromEuler(_e.set(cur[0], cur[1], cur[2], 'XYZ'));
    }
    // 走りの肩：弾みに合わせて肩を直接上下させる（骨のばねを通すと細かい上下がならされるため）。着地で沈み、浮いている間に上がる。錫杖を持つ右の肩ほど大きい
    { const MW = this.mw, sh = 0.14 * MW.sad - 0.13 * MW.surprise - 0.07 * MW.pain - 0.04 * MW.stern;   // 肩：悲しみで落ち、驚き・痛み・厳しさで上がってこわばる
      if (Math.abs(sh) > 1e-3) {
        if (!this.clavSgn) {   // 骨の向きは造形ごとに違うので、肩（腕の付け根）が下がる回し方を一度だけ測る
          const sg = (c: THREE.Bone, a: THREE.Bone) => { this.root.updateMatrixWorld(true); const y0 = _v.setFromMatrixPosition(a.matrixWorld).y; c.rotateZ(0.1); c.updateMatrixWorld(true); const y1 = _v.setFromMatrixPosition(a.matrixWorld).y; c.rotateZ(-0.1); c.updateMatrixWorld(true); return y1 < y0 ? 1 : -1; };
          this.clavSgn = [sg(this.rig.bones.clavR, this.rig.bones.armR), sg(this.rig.bones.clavL, this.rig.bones.armL)];
        }
        this.rig.bones.clavR.rotateZ(sh * this.clavSgn[0]); this.rig.bones.clavL.rotateZ(sh * this.clavSgn[1]); } }
    if (rkA > 0.01) { const k = this.runBob * rkA * CLAV_K; this.rig.bones.clavR.rotateZ(-k * CLAV_R); this.rig.bones.clavL.rotateZ(k * CLAV_L); }
    // 腰：歩幅に応じた沈み＋姿勢の沈み
    const hips = this.rig.bones.hips, rest = this.rig.rest.hips;
    const spread = Math.hypot(this.feet[0].pos.x - this.feet[1].pos.x, this.feet[0].pos.z - this.feet[1].pos.z) / sc;
    const legMax = this.thighLen + this.shinLen;
    const drop = Math.max(0, spread - this.hipW * 2.6) * 0.22 * this.spreadDrop + this.hipDrop;
    const fy = (this.feet[0].pos.y + this.feet[1].pos.y) / 2 - this.pos.y;
    const fyT = this.feet.reduce((m, f) => m + (f.stepping ? f.to.y : f.pos.y), 0) / 2 - this.pos.y;   // 振り出し中の足は下ろす先の高さで数える（振り上げで腰が上がらない）
    // 脚が届かない（踏みしめた足が遠い）ぶんだけ腰を落とす：大きな歩幅でも足が地面をすべらない
    this.reach += (this.reachNext - this.reach) * (1 - Math.exp(-dt * (this.reachNext > this.reach ? 30 : 6)));
    const hy = this.seat ? this.seat.seatY : rest[1] - drop - this.reach + (this.gaitUp - 0.5) * this.gaitBob * (1 - sm01((speed / sc - 2.8) / 1.2)) + Math.min(0, fy / sc) * 0.5 + Math.max(0, fyT / sc) * FEET_UP;   // 上りで足が体の下の地面より高い段に載っているときは、そのぶん腰も上げる（しゃがみ込まない）
    this.dbgHip = [drop, this.reach, Math.min(0, fy / sc) * 0.5, Math.max(0, fyT / sc) * FEET_UP];
    if (!(this.hipBase > -9)) this.hipBase = hips.position.y; this.hipBase += (hy - this.hipBase) * (1 - Math.exp(-dt * 10)); hips.position.y = this.seat ? hy : this.hipBase + this.runBob * RUN_BOB;   // 走りの弾みは、なめらかにした後に足す（なめらかにすると速い上下が消える）
    hips.position.z += (rest[2] + this.hipLean - hips.position.z) * (1 - Math.exp(-dt * 10));
    hips.position.x = rest[0] + this.fidSide * this.fidW - this.turnLean * TURN_SIGN * TURN_HIP;   // 曲がるときは腰も内側へ寄せ、足から頭まで体全体を内へ傾ける
    this.root.updateMatrixWorld(true);
    // 脚のIK（腰かけているときは、与えた向きをそのまま使う）
    if (this.seat) for (const n of ['thighL', 'thighR', 'shinL', 'shinR', 'footL', 'footR'] as const) { const e = this.seat.legs[n] ?? [0, 0, 0]; this.rig.bones[n].quaternion.setFromEuler(_e.set(e[0], e[1], e[2], 'XYZ')); }
    let over = -1, planted = 0;
    if (!this.seat) for (const f of this.feet) {
      const L = f.side > 0;
      const thigh = this.rig.bones[L ? 'thighL' : 'thighR'], shin = this.rig.bones[L ? 'shinL' : 'shinR'], foot = this.rig.bones[L ? 'footL' : 'footR'];
      // 目標（足首）を腰のローカルへ
      // 足の転がり：着地はかかとから（つま先が上がる）→ 足裏が着く → 体が前へ出るとかかとが上がり → つま先で蹴って離れる
      { const k = Math.min(1, speed / (1.4 * sc)), vl = speed || 1;
        let pitch: number;
        if (f.stepping) { const t = f.t; pitch = k * (0.5 * (1 - sm01(t / 0.35)) + 0.12 * Math.sin(Math.PI * t) - 0.32 * sm01((t - 0.65) / 0.35)); }
        else {
          f.planted += dt;
          const proj = ((f.pos.x - this.pos.x) * this.vel.x + (f.pos.z - this.pos.z) * this.vel.z) / vl;   // 体より前ならプラス
          pitch = k * (-0.32 * Math.max(0, 1 - f.planted / 0.12) + 0.5 * sm01(-proj / (this.stride * sc * 0.55)));
        }
        // 体の下の地面より低い段に着いている足は、かかとを上げてつま先で立つ（石段で後ろの足が伸びきって腰が沈むのを防ぐ）
        if (!f.stepping) { const need = (this.pos.y - f.pos.y) / sc - 0.02; if (need > 0) pitch = Math.max(pitch, Math.asin(Math.min(0.6, need / 0.12))); }
        f.pitch = pitch; }
      _v.set(f.pos.x, f.pos.y + this.footH * sc + (!f.stepping && f.pitch > 0 ? Math.sin(f.pitch) * 0.12 * sc : 0), f.pos.z);   // かかとが上がるときは、つま先を支点に足首が持ち上がる
      hips.worldToLocal(_v); _v.sub(thigh.position);
      const a = this.thighLen, b = this.shinLen;
      let d = _v.length(); if (!f.stepping) { over = Math.max(over, d - (a + b) * 0.985); planted++; } d = Math.min(Math.max(d, Math.abs(a - b) + 0.02), (a + b) * 0.999);
      const cosK = (a * a + b * b - d * d) / (2 * a * b), bend = Math.PI - Math.acos(Math.min(1, Math.max(-1, cosK)));
      const cosA = (a * a + d * d - b * b) / (2 * a * d), A = Math.acos(Math.min(1, Math.max(-1, cosA)));
      _q.setFromUnitVectors(DOWN, _v2.copy(_v).normalize());
      _q2.setFromEuler(_e.set(-A, 0, 0));
      thigh.quaternion.copy(_q).multiply(_q2);
      shin.quaternion.setFromEuler(_e.set(bend, 0, 0));
      // 足裏は地面に平らに（踏み出し中はつま先を少し下げる）
      _q.copy(hips.quaternion).multiply(thigh.quaternion).multiply(shin.quaternion).invert();
      // 着いている足は地面の上で回さない：体が向きを変えても、足は着いたときの向きのまま（ねじれが大きくなると踏み替える）
      { let dy = f.yw - this.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); _q2.setFromEuler(_e.set(f.pitch, dy, 0, 'YXZ')); }
      foot.quaternion.copy(_q).multiply(_q2);
      void legMax;
    }
    // 着いた脚が伸びきりそうなぶんだけ腰を落とし、脚にゆとりが戻れば（3cm以上）少しずつ腰も戻す（落としたまま戻らない、を防ぐ）
    const give = planted === 0 ? 0 : over > 0 ? over : over < -0.015 ? Math.max(-0.02, over + 0.015) : 0;
    this.reachNext = this.seat ? 0 : Math.min(0.12, Math.max(0, this.reach + give)); this.overLast = Math.max(0, over);
    // 揺れもの：根の動きに遅れて付いてくるばね
    _v.copy(this.pos).sub(this.lastPos); this.lastPos.copy(this.pos);
    this.swayV.addScaledVector(_v, -6);                      // 動いた分だけ後ろへ引かれる
    // 向きを変えると、裾は回った向きと逆へ振り出される（遠心）
    let dy = this.yaw - this.lastYaw; this.lastYaw = this.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    if (Math.abs(dy) < 1.2) { this.swayV.x += Math.cos(this.yaw) * dy * 1.3 * sc; this.swayV.z -= Math.sin(this.yaw) * dy * 1.3 * sc; }
    // 立ち止まっていても、裾はかすかに風をはらむ
    this.flutT += dt;
    this.swayV.x += Math.sin(this.flutT * 1.7) * 1.8 * sc * dt; this.swayV.z += Math.sin(this.flutT * 1.1 + 1.3) * 1.4 * sc * dt;   // 振れ幅およそ 0.03
    this.swayV.addScaledVector(this.sway, -60 * dt);         // ばね
    this.swayV.multiplyScalar(Math.exp(-7 * dt));            // 減衰
    this.sway.addScaledVector(this.swayV, dt);
    this.sway.clampLength(0, 0.7 * sc);
    // 見せる振れは上限へなめらかに寄せる（硬く切ると、走る間ずっと上限に張り付いて裾が止まって見える）
    { const L = this.sway.length(), M = 0.35 * sc, k = L > 1e-6 ? M * Math.tanh(L / M) / L : 1; _sw.copy(this.sway).multiplyScalar(k); }
    // 二つ目のばね：一つ目の揺れに引かれて遅れて付いてくる（周期 約1.3秒。一つ目は約0.8秒）
    this.swayV2.addScaledVector(_v.copy(this.sway).sub(this.sway2), 24 * dt); this.swayV2.multiplyScalar(Math.exp(-4.5 * dt)); this.sway2.addScaledVector(this.swayV2, dt); this.sway2.clampLength(0, 0.7 * sc);
    { const L = this.sway2.length(), M = 0.35 * sc, k = L > 1e-6 ? M * Math.tanh(L / M) / L : 1; _sw2.copy(this.sway2).multiplyScalar(k); }
    for (const m of this.mats) { (m.uniforms.uSwayVec.value as THREE.Vector3).copy(_sw); (m.uniforms.uSwayVec2?.value as THREE.Vector3 | undefined)?.copy(_sw2); }
    this.face?.(dt);
  }
  /** 個性：呼吸の速さと深さ、待つ仕草の大きさと間隔（1 がふつう） */
  breathRate = 0.9 + Math.random() * 0.2; breathAmp = 1; fidAmp = 1; fidEvery = 1;
  /** 技の溜めの入り方（1 がふつう、小さいほど早く構えて待ち、大きいほどぎりぎりで一気に構える） */
  windCurve = 1;
  /** 歩き方の個性：一歩ごとの上下（造形の単位）・胸のひねり・腰の傾き・腕の振り（ラジアン） */
  gaitBob = 0; gaitTwist = 0; gaitRoll = 0; gaitArm = 0;
  /** 歩幅が広いときの腰の沈みの効き（押されて大きく踏み出すときは抑える） */
  spreadDrop = 1;
  /** つぶし：着地や受けの瞬間に、体を一瞬だけ縦につぶして横へふくらませ、すぐ戻す（アニメの誇張。体積はほぼ保つ） */
  private sqT = 9; private sqA = 0;
  squash(amp: number): void { if (this.sqT < 0.12 && this.sqA > amp) return; this.sqT = 0; this.sqA = amp; }
  /** 足音の強さと高さ：速いほど強く、少し高く（そろりと歩けば小さく鈍い） */
  stepSound(): { gain: number; pitch: number } { const k = Math.min(1, Math.hypot(this.vel.x, this.vel.z) / (4.4 * this.scale)); return { gain: 0.45 + 0.75 * k, pitch: 0.9 + 0.2 * k }; }
  /** 足音の声：その者らしい足音（強さ・高さ・重い踏みしめか軽い足音か）。尊格の足音に使う */
  stepVoice: { gain: number; pitch: number; heavy: boolean } | null = null;
  voice(gain: number, pitch: number, heavy: boolean): this { this.stepVoice = { gain, pitch, heavy }; return this; }
  walkStyle(bob: number, twist: number, roll: number, arm: number): this { this.gaitBob = bob; this.gaitTwist = twist; this.gaitRoll = roll; this.gaitArm = arm; return this; }
  persona(rate: number, amp: number, fid: number, every: number, wind = 1): this { this.windCurve = wind; this.breathRate = rate * (0.95 + Math.random() * 0.1); this.breathAmp = amp; this.fidAmp = fid; this.fidEvery = every; return this; }
  /** 待つ仕草の強さ（0〜1）。止まって待つ状態のときに 1 を入れる */
  fidget = 0;
  private turnLean = 0; private leanYaw = 0; slopeLean = 0; private runBob = 0; private hipBase = NaN; private accX = 0; private accZ = 0; private pvX = 0; private pvZ = 0;
  private fidW = 0; private fidN = Math.floor(Math.random() * 3); private fidIn = 1 + Math.random() * 3; private fidTo = 0; private fidSide = 0; private glT = 9; private glTo = 0; private glance = 0;
  /** 顔の動き（まばたき・口・表情）。顔を描いた像だけが持つ */
  face?: (dt: number) => void;
  /** 顔の今の値（測定用） */
  faceState?: { close: number; mouth: number; smile: number; stern: number; width?: number; surprise?: number; pain?: number };
  /** 表情：calm 静か / smile ほほえみ / stern 厳しい */
  mood: 'calm' | 'smile' | 'stern' | 'surprise' | 'pain' | 'sad' = 'calm';
  /** 気持ちを体でも見せる強さ（顔は遊ぶ距離では20〜50ピクセルしかないため、頭・胸・肩の構えで伝える） */
  moodBody = 1; private clavSgn: [number, number] | null = null; private mw = { sad: 0, surprise: 0, smile: 0, pain: 0, stern: 0 };
  /** 目を閉じる（瞑想・祈り） */
  eyesShut = false;
  /** 揺れに一押し（腕を振った時など） */
  kick(x: number, y: number, z: number): void { this.swayV.x += x; this.swayV.y += y; this.swayV.z += z; }
  boneWorld(n: BoneName, out: THREE.Vector3): THREE.Vector3 { return out.setFromMatrixPosition(this.rig.bones[n].matrixWorld); }
}

/** 姿勢の合成：a に b を重ねる */
export function mixPose(a: Pose, b: Pose, t: number): Pose {
  const o: Pose = {};
  for (const n of BONES) {
    const x = a[n], y = b[n];
    if (!x && !y) continue;
    const p = x ?? [0, 0, 0], q = y ?? [0, 0, 0];
    o[n] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
  }
  return o;
}
