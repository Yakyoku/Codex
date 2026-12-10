// 第1章「阿修羅 ― 忍辱」。序章の受け・返し・輪・判定・手引きをそのまま受け継ぎ、舞台・師・流れを差し替える。
// 怒りの火（瞋）と阿修羅の技（雨・挑発・三面）は docs/ch1-design.md の順に足していく。
import * as THREE from 'three';
import { blotMaterial } from '../engine/watercolor';
import { Prologue } from './prologue';
import { buildAshura, ashuraGroundY } from '../scenes/ashura';
import { createMonk, createNio, createAshura, ASHURA_STAND, MONK_IDLE } from './actors';
import type { Pose } from '../engine/humanoid';
import type { PrologueScene } from '../scenes/prologue';
import type { InputState, HudState } from './contracts';

type Deity = Prologue['nio'][number];

export class AshuraChapter extends Prologue {
  private started = false;
  /** 怒りの火（瞋）0..1：隙のない所を打つ・打ち急ぐと上がり、受けきる・調息・静かに立つと鎮まる */
  anger = 0; lostT = 0; angerLog = { rise: 0, lost: 0, blocked: 0 };
  private lastHitT = -9; private tutAnger = false;

  private raise(v: number, why: string): void {
    if (this.lostT > 0 || this.mode !== 'trial') return;
    this.anger = Math.min(1, this.anger + v * (this.has('ninniku') ? 0.75 : 1)); this.angerLog.rise++;   // 徳「忍辱」（二周目以降）：怒りの火が上がりにくい
    // 最初に火が上がったときだけ、時間を止めて鎮め方を教える（「息」を押すまで待つ）
    if (!this.tutAnger && this.anger >= 0.25 && !this.bot) { this.tutAnger = true; this.tut = 'breathe'; return; }
    if (this.anger >= 1) {
      this.lostT = 3.5; this.angerLog.lost++; this.mind = Math.min(this.mind, 0.3);
      this.judge('我を失う', '怒りの火が満ちた ― 打たずに、息を整えよ', 'bad');
      this.audio.sfx('windup', { gain: 0.8, pitch: 0.6 });
    } else if (why && this.anger > 0.55) this.setHint(why, 3);
  }

  override update(rdt: number, inp: InputState): void {
    // 我を失っているあいだは、打ちが勝手に出る（受けも躱しも遅れる）
    if (this.lostT > 0 && this.mode === 'trial' && !this.tut) {
      inp = { ...inp, held: { ...inp.held, guard: false }, pressed: { ...inp.pressed, dodge: false, light: inp.pressed.light || Math.random() < rdt * 1.2 } };
    }
    super.update(rdt, inp);
    this.updateHalo();
    const dt = rdt;
    if (this.lostT > 0) { this.lostT -= dt; if (this.lostT <= 0) { this.anger = 0.45; this.setHint('火が静まった。受けて、待つ', 4); } return; }
    // 鎮まり：調息で速く、静かに立てば少しずつ、受けの構えでも少し
    const k = this.ps === 'breathe' ? 0.32 : this.ps === 'guard' ? 0.07 : this.ps === 'free' && this.monk.vel.length() < 0.3 ? 0.05 : 0.02;
    this.anger = Math.max(0, this.anger - dt * k);
  }

  protected override tryHit(heavy: boolean): void {
    const d = this.nearestActive();
    if (!d || this.mode !== 'trial') { super.tryHit(heavy); return; }
    const mk = this.monk, near = d.h.pos.distanceTo(mk.pos) < 5.2;
    const rushed = this.time - this.lastHitT < 0.9; this.lastHitT = this.time;
    if (d.st === 'open') {
      // 怒りの一手は届かない：火が高い（または我を失っている）ときの返しは印可を進めない
      if (this.anger >= 0.6 || this.lostT > 0) {
        const before = this.inka; super.tryHit(heavy); this.inka = before; this.angerLog.blocked++;
        this.judgeQ.pop(); this.judgeLog.pop();
        this.judge('届かない', '怒りで打った一手は届かない ― 火を鎮めてから', 'bad');
        this.raise(0.1, '');
        return;
      }
      super.tryHit(heavy);
      this.anger = Math.max(0, this.anger - 0.12);
      return;
    }
    super.tryHit(heavy);
    if (near) this.raise((heavy ? 0.24 : 0.16) + (rushed ? 0.1 : 0), '隙のない所を打てば、火が上がる ―「受」で待つ');
  }

  protected override parried(d: Parameters<Prologue['parried']>[0], perfect: boolean): void {
    super.parried(d, perfect);
    if (this.mode === 'trial') this.anger = Math.max(0, this.anger - (perfect ? 0.14 : 0.07));
  }

  /** 自動操作：忍辱の手本（隙のない所は打たず、火が上がれば息を整える）。rash=true なら打ち急ぐ悪い手本 */
  rash = false;
  protected override botInput(inp: InputState): InputState {
    const o = super.botInput(inp);
    if (this.mode !== 'trial' || this.busy) return o;
    const open = this.nio.some(x => x.st === 'open' && x.t > 0);
    if (this.rash) { if (this.ps === 'free' && Math.random() < 0.15) o.pressed.light = true; return o; }
    if ((o.pressed.light || o.pressed.heavy) && !open) { o.pressed.light = o.pressed.heavy = false; }
    const busyIn = Object.values(o.pressed).some(Boolean) || o.held.guard;
    if (!busyIn && this.anger > 0.3) o.held.breathe = true;
    return o;
  }

  /** 三面：第三段の払いでは、左右どちらかの顔が蓮を見る（その顔を向けるために頭を回す）。正面の顔のときは打ちおろし */
  faceSide = 0; private tutFace = false;
  protected override startAttack(d: Deity, rebuke = false, force?: Deity['move']): void {
    super.startAttack(d, rebuke, force);
    this.faceSide = this.phase === 3 && d.move === 'sweep' ? (Math.random() < 0.5 ? -1 : 1) : 0;
    // 横の顔が向いた合図：頭のあたりに紙の白が閃き、朱のしぶきが散る（遠くからでも分かるように）
    if (this.faceSide) { d.h.rig.b('head').getWorldPosition(this.flash.position); this.flashT = 0; this.splash(1, this.flash.position.clone(), 10, 3); this.slow = 0.35; }
    if (this.faceSide && !this.tutFace) { this.tutFace = true; this.setHint('横の顔なら「躱」、正面の顔なら「受」', 7); }
  }

  /** 阿修羅の型：第一段は六臂の連打（雨）、第二段は間外しで誘う（挑発）、第三段は払いも交える */
  /** この章の奥義の型 */
  protected override ougiStyle(n: number): ReturnType<Prologue['ougiStyle']> {
    void n;
    return { rounds: 3, wind: 1.35, speedUp: 0.2, stagger: 0.45, feintIdx: -1, allBig: false, text: ['六臂が続けて溜める ― 受けて返す', '間が詰まる ― まだ続く', '最後は大技 ― 朱の瞬間に「受」'] };
  }

  protected override attackPattern(): [Deity['move'], number, number][] {
    if (this.phase === 2) return [['smash', 1, 0.8], ['palm', 1, 0], ['smash', 2, 0.9], ['palm', 1, 0.7]];
    if (this.phase === 3) return [['smash', 2, 0], ['sweep', 1, 0], ['palm', 2, 0.6], ['sweep', 1, 0], ['smash', 3, 0]];
    return [['smash', 2, 0], ['palm', 1, 0], ['smash', 3, 0], ['palm', 2, 0]];
  }
  /** 阿修羅の姿勢：腕の四本は胸に固く付いているので、胸と背の大きな反り・ひねりで六臂ごと振りおろす */
  protected override deityPoses(d: Deity): ReturnType<Prologue['deityPoses']> {
    const t = this.time, st = ASHURA_STAND(t);
    const calm: Pose = { ...st, head: [0.25, 0, 0], chest: [0.06, 0, 0] };
    const receive: Pose = { spine: [-0.12, 0, 0], chest: [-0.2, 0.25, 0], head: [0.1, -0.2, 0] };
    const attack = (w: number, s: number): Pose => {
      if (d.move === 'palm') return { hips: [0, -0.35 * w + 0.45 * s, 0], spine: [0.1 * s, -0.3 * w + 0.35 * s, 0], chest: [-0.12 * w + 0.32 * s, -0.45 * w + 0.55 * s, 0], head: [0.1, 0.4 * w - 0.4 * s, 0] };
      if (d.move === 'sweep') {
        // 横の顔を蓮へ向ける：体のひねりを打ち消したうえで、頭を約78°回す（左右の顔は正面から78°の向き）
        const f = this.faceSide * 1.36 * Math.min(1, w * 1.6) * (1 - s * 0.6), k = this.faceSide ? 0.4 : 1;
        const tw = k * (-1.7 * w + 2.55 * s);     // 体のひねりの合計（頭はこれを打ち消して、選んだ顔だけを向ける）
        return { hips: [0, k * (-0.5 * w + 0.8 * s), 0], spine: [0.05, k * (-0.45 * w + 0.6 * s), 0], chest: [0.05, k * (-0.75 * w + 1.15 * s), 0], head: [0.15, (this.faceSide ? -tw : 0.6 * w - 0.6 * s) - f, 0] };
      }
      // 雨：大きく反って六臂を天へ、そこから前へ打ちおろす
      return { spine: [-0.18 * w + 0.32 * s, 0, 0], chest: [-0.32 * w + 0.6 * s, 0.12 * w - 0.12 * s, 0], head: [-0.2 * w + 0.35 * s, 0, 0] };
    };
    return { stand: st, calm, receive, attack };
  }

  /** 向いた顔の後光：横の顔が蓮を見ているあいだ、その顔の後ろに朱のにじみを置く（遠目でも向きが読めるように） */
  private halo: THREE.Mesh | null = null;
  private updateHalo(): void {
    const d = this.nio[0];
    if (!this.halo) {
      this.halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blotMaterial({ color: 0xfffaf0, opacity: 0.0, soft: 0.42, edge: 0.5, billboard: true, white: 0.85 }));
      this.halo.renderOrder = 4; this.halo.frustumCulled = false; this.stage.scene.add(this.halo);
    }
    const on = this.faceSide !== 0 && (d.st === 'windup' || d.st === 'strike') && !d.struck;
    const m = (this.halo.material as THREE.ShaderMaterial).uniforms.uOpacity;
    m.value += ((on ? 0.95 : 0) - m.value) * 0.2;
    this.halo.visible = m.value > 0.01;
    if (this.halo.visible) {
      d.h.rig.b('head').getWorldPosition(this.halo.position);
      // 頭の骨は首の付け根にあるので、顔の高さへ上げる。頭の少し奥に置き、向いた顔の側へずらして縁取る
      const cam = this.stage.camera.position, dir = this.halo.position.clone().sub(cam).setY(0).normalize();
      const right = new THREE.Vector3(-dir.z, 0, dir.x);
      this.halo.position.y += 0.32;
      this.halo.position.addScaledVector(dir, 0.3).addScaledVector(right, -this.faceSide * 0.18);
      this.halo.scale.setScalar(1.25);
    }
  }

  override cue(): ReturnType<Prologue['cue']> {
    if (this.tut === 'breathe') return { text: '火が上がった', sub: '隙のない所を打つと、怒りの火（瞋）が上がる ―「息」を押して鎮める', action: 'breathe', urgent: true };
    const d = this.nio[0];
    if (!this.tut && this.mode === 'trial' && !this.busy && (d.st === 'windup' || d.st === 'strike') && !d.struck) {
      if (this.faceSide) return d.impactIn <= 0.3 ? { text: '躱す！', sub: '横の顔の払い ― 今「躱」', action: 'dodge', urgent: true } : { text: '横の顔', sub: '払いが来る ― 受けずに「躱」の用意', action: 'dodge', urgent: false };
    }
    if (!this.tut && this.mode === 'trial' && this.lostT <= 0 && this.anger >= 0.6 && d.st !== 'open' && !(d.st === 'windup' || d.st === 'strike')) return { text: '火が高い', sub: '打たずに「息」― 怒りの一手は届かない', action: 'breathe', urgent: false };
    return super.cue();
  }

  /** 見せ場のあいだは判定の文字を出さない（直前の返しの判定が字幕の合間に遅れて出ないように） */
  override takeJudges(): ReturnType<Prologue['takeJudges']> { const j = super.takeJudges(); return this.mode === 'cutscene' || this.mode === 'done' ? [] : j; }

  override hud(): HudState {
    const h = super.hud();
    return { ...h, anger: this.mode === 'trial' ? this.anger : undefined, lost: this.lostT > 0 };
  }

  override async load(progress: (p: number, label: string) => void): Promise<void> {
    progress(0.1, '紙を湿らせています');
    const sc = await buildAshura();
    const far = new THREE.Vector3(0, 0, 999), home = sc.deityHome.clone();
    // 序章の舞台と同じ形にそろえる（地蔵はいない。尊格の定位置は阿修羅ひとり）
    this.scene = { group: sc.group, update: (dt, t) => sc.update(dt, t), jizoPos: far, nioHome: [home, far.clone()], setPhaseLook: () => {}, dispose: () => {} } satisfies PrologueScene;
    progress(0.45, '人の形を起こしています');
    this.monk = await createMonk();
    progress(0.65, '阿修羅を彫っています');
    const ash = await createAshura();
    // 序章の仕組みは二尊を前提にしているので、二人目は舞台に出さない控え（常に休み）として置く
    const spare = await createNio('un');
    const root = this.stage.scene; root.add(this.scene.group, this.flash);
    this.monk.groundY = ashuraGroundY; root.add(this.monk.root, this.monk.shadow);
    this.monk.onStep = () => this.audio.sfx('step', { pos: [this.monk.pos.x, this.monk.pos.y + 1, this.monk.pos.z], surface: 'earth', ...this.monk.stepSound(), gain: 0.6 * this.monk.stepSound().gain });
    const mk = (h: Deity['h'], at: THREE.Vector3, show: boolean): Deity => {
      h.groundY = ashuraGroundY;
      const ringMat = blotMaterial({ color: 0x3f4a66, opacity: 0, soft: 0.25, edge: 0.9 });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), ringMat); ring.renderOrder = 3; ring.visible = false;
      if (show) root.add(h.root, h.shadow, ring);
      const d: Deity = { h, st: 'rest', t: 0, active: false, home: at, homeYaw: 0, move: 'smash', impactIn: 0, struck: false, ring, ringMat, lastCycle: -1, big: false, bigOpen: false, chargeT: 0, pincer: false, wind: 1, cool: 2, combo: 1, feint: 0, grace: 0, waveR: 0, waveHit: false, pat: 0, spam: 0, push: 0 };
      h.place(at.x, at.z, 0); h.target = ASHURA_STAND(0); h.rate = 5;
      return d;
    };
    const a = ash as Deity['h']; a.kind = 'a';
    this.nio = [mk(a, home, true), mk(spare, far.clone(), false)];
    // 墨しぶき（序章と同じ）
    (this as unknown as { burst: unknown }).burst = [0x2b3350, 0xb5432e, 0xd9a441].map(col => {
      const n = 36, mat = blotMaterial({ color: col, opacity: 0.9, soft: 0.45, edge: 0.6, billboard: true });
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mat, n);
      const seed = new Float32Array(n * 4); for (let i = 0; i < n; i++) seed.set([Math.random(), Math.random(), Math.random(), 0], i * 4);
      mesh.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
      mesh.frustumCulled = false; mesh.renderOrder = 21; root.add(mesh);
      return { mesh, mat, p: new Float32Array(n * 8), seed, n };
    });
    this.monk.place(0, 8, Math.PI); this.monk.target = MONK_IDLE;
    (globalThis as unknown as { __ch1: unknown }).__ch1 = this;   // 確認用（自動の撮影で状態を読む）
    progress(1, '筆を執ります');
  }

  override start(): void {
    this.mode = 'explore'; this.phase = 0; this.mind = 1; this.body = 1; this.inka = 0; this.ps = 'free'; this.camInit = false; this.started = false;
    this.monk.place(0, 9, Math.PI); this.camYaw = 0; this.camPitch = 0.16; this.checkpointDone = true;
    this.audio.playChapter('ashura'); this.audio.setPhase(0);
    this.setHint('荒れた都の奥へ。阿修羅が待っている');
  }

  protected override updateExplore(): void {
    const m = this.monk.pos, h = this.nio[0].h.pos;
    if (!this.started && !this.busy && Math.hypot(m.x - h.x, m.z - h.z) < 9) { this.started = true; void this.introCutscene(); }
  }

  protected override async introCutscene(): Promise<void> {
    this.busy = true; this.mode = 'cutscene'; this.setHint('');
    this.audio.sfx('bell');
    const h = this.nio[0].h.pos;
    void this.cineTo([1.6, 2.0, h.z + 9], [1.0, 2.6, h.z + 6], [h.x, 3.2, h.z], [h.x, 3.6, h.z], 8);
    await this.hooks.onZukan('ashura');
    await this.ui.subtitle('……また、争いの跡に人が来た。', '阿修羅', 3400);
    await this.ui.subtitle('打ってみよ。<br>怒りで打つなら、その一手は届かない。', '阿修羅', 5200);
    this.cine = null;
    await this.beginPhase(1);
    this.busy = false;
  }

  protected override async beginPhase(n: number): Promise<void> {
    this.phase = n; this.mode = 'trial'; this.inka = 0; this.lostT = 0; this.anger = Math.min(this.anger, 0.3);
    this.audio.setPhase(n);
    const [a, b] = this.nio;
    a.active = true; b.active = false; b.st = 'rest';
    a.st = 'approach'; a.t = 0; a.cool = 1.6; a.pat = 0; a.spam = 0;
    this.phaseName = ['', '第一段　雨 ― 受けとめる', '第二段　挑発 ― 偽りの隙', '第三段　三面 ― 向けられた顔'][n];
    this.setHint(n === 1 ? '輪が重なった瞬間に「受」。返すのは、本当の隙だけ' : n === 2 ? '構えを解いて誘ってくる。急いで打てば、心が乱れる' : '三つの顔のうち、どれが見ているかを観る', 9);
  }

  protected override async phaseCleared(): Promise<void> {
    this.busy = true; this.tut = null;
    for (const d of this.nio) { if (d.st === 'windup' || d.st === 'strike' || d.st === 'wave' || d.st === 'open') d.st = 'recover'; d.t = 0; d.grace = 0; }
    this.audio.sfx('bell');
    if (this.phase === 1) { await this.ui.subtitle('……受けるだけか。<br>それとも、耐えているのか。', '阿修羅', 4600); await this.beginPhase(2); }
    else if (this.phase === 2) { await this.ui.subtitle('誘いに乗らぬ者は、久しぶりだ。', '阿修羅', 4200); await this.beginPhase(3); }
    else { await this.inkaScene(); return; }
    this.busy = false;
  }

  protected override async inkaScene(): Promise<void> {
    this.mode = 'cutscene'; this.ps = 'free'; this.phaseName = ''; this.faceSide = 0; this.anger = 0; this.lostT = 0; this.judgeQ.length = 0;
    this.audio.setPhase(0);
    for (const d of this.nio) { d.active = false; d.st = 'acknowledge'; d.t = 0; }
    this.mind = 1;
    const h = this.nio[0].h.pos.clone(), mk = this.monk.pos.clone();
    const toM = new THREE.Vector3(mk.x - h.x, 0, mk.z - h.z).normalize(), side = new THREE.Vector3(-toM.z, 0, toM.x);
    const P = (v: THREE.Vector3): [number, number, number] => [v.x, v.y, v.z];
    // ① 蓮の肩越しに、六臂を静かにおさめる阿修羅を低く見上げる
    const a1 = mk.clone().addScaledVector(toM, 2.6).addScaledVector(side, 1.2).setY(1.1), a2 = mk.clone().addScaledVector(toM, 2.0).addScaledVector(side, 0.5).setY(1.0);
    void this.cineTo(P(a1), P(a2), P(h.clone().setY(3.0)), P(h.clone().setY(3.3)), 4.4);
    await this.wait(1.8);
    this.monk.yaw = Math.atan2(h.x - mk.x, h.z - mk.z); this.ps = 'pray';
    await this.wait(2.4);
    // ② 三面：正面から横へ、ゆっくり回り込んで顔を順に見る
    const b1 = h.clone().addScaledVector(toM, 3.2).addScaledVector(side, -2.6).setY(3.0), b2 = h.clone().addScaledVector(toM, 3.0).addScaledVector(side, 2.6).setY(3.2);
    void this.cineTo(P(b1), P(b2), P(h.clone().setY(2.9)), P(h.clone().setY(3.0)), 8);
    await this.ui.subtitle('怒りは、己を焼く火だった。', '阿修羅', 4000);
    await this.ui.subtitle('争いの跡に立ち続けて、ようやく分かった。<br>耐えることは、負けることではない。', '阿修羅', 4600);
    // ③ 夕空の下の荒れた都：合掌する二人を高く引いて一枚の絵に
    const c1 = mk.clone().lerp(h, 0.5).addScaledVector(toM, 4).setY(2.2), c2 = mk.clone().lerp(h, 0.5).addScaledVector(toM, 16).addScaledVector(side, 3).setY(9);
    void this.cineTo(P(c1), P(c2), P(mk.clone().lerp(h, 0.5).setY(2.0)), P(mk.clone().lerp(h, 0.5).setY(3.5)), 9);
    this.audio.sfx('inka'); this.virtue = true;
    await this.hooks.onInka();
    await this.ui.subtitle('打たずに受けた一手が、いちばん深く届いた。', '蓮', 4800);
    await this.ui.subtitle('都の先へ、道は続く。<br>次に待つのは、四方を護る四人の師 ― <ruby>四天王<rt>してんのう</rt></ruby>。', '', 5200);
    this.cine = null; this.mode = 'done'; this.busy = false;
    this.hooks.onDone();
  }

}
