// 第7章「阿弥陀 ― 委ねる」。夕日の沈む浄土の宝池で、来迎の光をさしのべる師に向き合う。
// 仕組み「光の流れ」：師の構えが金に光ったら、それは打ち込みではなく光の流れ。何も押さずに身を任せれば、
// 流れが師のかたわらへ運んでくれ、大きな隙に間に合う。抗えば、流れに足をとられる（docs/ch7-design.md）。
import * as THREE from 'three';
import { blotMaterial } from '../engine/watercolor';
import { Prologue, N_CALM, N_RECEIVE_U, N_PALM, N_SWEEP, N_STOMP } from './prologue';
import { buildAmida, amidaGroundY, type AmidaScene } from '../scenes/amida';
import { createMonk, createNio, createBodhi, BODHI_STAND, BODHI_ARM, MONK_IDLE } from './actors';
import type { Pose } from '../engine/humanoid';
import type { PrologueScene } from '../scenes/prologue';
import type { InputState, HudState } from './contracts';

type Deity = Prologue['nio'][number];
const NAME = '阿弥陀如来';
const GOAL = 4;
const CARRY = 1.7;

export class AmidaChapter extends Prologue {
  protected override ougiPhase(): number { return 0; }   // 奥義は置かない（この章の教えと最終段の作りに合わないため）
  protected started = false;
  protected sc!: AmidaScene;
  /** 光の流れ：この構えは打ち込みではない */
  protected flow: Deity | null = null; private tutFlow = false;
  protected carry: { t: number; from: THREE.Vector3; to: THREE.Vector3; mid: THREE.Vector3 } | null = null;
  private glowMesh: THREE.Mesh | null = null;
  trust = 0; protected trust0 = 0; trustLog = { flows: 0, trusted: 0, resisted: 0 };
  protected get d(): Deity { return this.nio[0]; }

  override update(rdt: number, inp: InputState): void {
    // 運ばれているあいだは、入力を体に伝えない（抗う気配だけを観る）
    const c = this.carry;
    if (c) {
      const fight = !this.bot && (Math.hypot(inp.moveX, inp.moveY) > 0.35 || Object.values(inp.pressed).some(Boolean));
      if (fight) this.resisted('流れに抗った ― 何も押さずに、身を任せる');
      else inp = { ...inp, moveX: 0, moveY: 0, held: Object.fromEntries(Object.keys(inp.held).map(k => [k, false])) as InputState['held'], pressed: Object.fromEntries(Object.keys(inp.pressed).map(k => [k, false])) as InputState['pressed'] };
    }
    super.update(rdt, inp);
    if (this.carry) this.updateCarry(rdt);
    if (this.flow && !(this.flow.st === 'windup' || this.flow.st === 'strike') && !this.carry) this.flow = null;
    // 最初の光の流れは、届く直前で時間を止めて「押さない」ことを教える
    if (this.flow && !this.carry && !this.tutFlow && this.canTeach() && this.flow.st === 'windup' && this.flow.impactIn <= 0.5) { this.tutFlow = true; this.teachWatch('金の光は打ち込みではなく流れ ― 受けも躱しもせず、身を任せれば運ばれる'); }
    if (this.mode === 'trial' && this.phase === 2 && this.trust - this.trust0 < 2) this.inka = Math.min(this.inka, 0.85);
    this.sc?.glow(this.mode === 'trial' ? Math.min(1, 0.2 + this.trust / GOAL) : 0.4);
    this.updateGlow();
  }

  private updateCarry(dt: number): void {
    const c = this.carry!; c.t += dt;
    const u = Math.min(1, c.t / CARRY), e = u * u * (3 - 2 * u);
    // 二次の弧：手前から、師のかたわらへ
    const a = c.from.clone().lerp(c.mid, e), b = c.mid.clone().lerp(c.to, e), p = a.lerp(b, e);
    this.monk.pos.x = p.x; this.monk.pos.z = p.z;
    const h = this.d.h.pos; this.monk.yaw = Math.atan2(h.x - p.x, h.z - p.z);
    this.ps = 'free';
    if (u >= 1) {
      this.carry = null; this.flow = null;
      this.trust++; this.trustLog.trusted++;
      this.inka = Math.min(1, this.inka + 0.1); this.mind = Math.min(1, this.mind + 0.15);
      this.judge('委ねた', '流れが師のかたわらへ運んだ ― 大きな隙「重」', 'great');
      const d = this.d; d.st = 'open'; d.t = -0.6; d.bigOpen = true; this.slow = 0.4;
    }
  }

  private resisted(why: string): void {
    this.carry = null; this.flow = null; this.trustLog.resisted++;
    this.mind = Math.max(0.2, this.mind - 0.15); this.ps = 'hurt'; this.pt = 0;
    this.judge('抗った', why, 'bad');
    const d = this.d; if (d.st === 'windup' || d.st === 'strike') { d.st = 'recover'; d.t = 0; } d.cool = 1.0;
  }

  /** 光の流れの構えのあいだ、師の胸の前に金の光 */
  private updateGlow(): void {
    if (!this.glowMesh) {
      this.glowMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blotMaterial({ color: 0xf0b040, opacity: 0, soft: 0.7, edge: 0.4, billboard: true, white: 0.2 }));
      this.glowMesh.renderOrder = 12; this.glowMesh.frustumCulled = false; this.stage.scene.add(this.glowMesh);
    }
    const u = (this.glowMesh.material as THREE.ShaderMaterial).uniforms.uOpacity, on = !!this.flow && !this.carry;
    u.value += ((on ? 0.85 : 0) - u.value) * 0.2;
    this.glowMesh.visible = u.value > 0.01;
    if (this.glowMesh.visible) {
      const h = this.d.h.pos, m = this.monk.pos, dir = new THREE.Vector3(m.x - h.x, 0, m.z - h.z).normalize();
      this.d.h.boneWorld('chest', this.glowMesh.position); this.glowMesh.position.x += dir.x * 0.9; this.glowMesh.position.z += dir.z * 0.9; this.glowMesh.position.y += 0.2;
      this.glowMesh.scale.setScalar(1.3 + Math.sin(this.time * 5) * 0.12);
    }
  }

  protected override startAttack(d: Deity, rebuke = false, force?: Deity['move']): void {
    super.startAttack(d, rebuke, force);
    if (rebuke || force || d.big || d !== this.d || this.mode !== 'trial') return;
    const p = this.phase === 2 ? 0.5 : this.phase === 3 ? 0.3 : 0.28;
    const first = this.trustLog.flows === 0 && d.pat >= 2;
    if (d.pat < 2 && this.phase === 1) return;
    if (first || Math.random() < p) {
      this.flow = d; this.trustLog.flows++;
      d.move = 'palm'; d.feint = 0; d.combo = 1; d.wind = d.impactIn = Math.max(d.wind, 1.15);
      if (first && !this.bot) this.setHint('金の光は流れ ― 何も押さず、身を任せる', 9);
    }
  }

  /** 光の流れが届いたとき：受け・躱しで構えていたら抗ったことになる。何もしていなければ運ばれる */
  protected override resolveStrike(d: Deity, dist: number): void {
    if (d !== this.flow) { super.resolveStrike(d, dist); return; }
    if (dist > 9) { this.flow = null; d.st = 'recover'; d.t = 0; d.cool = 0.8; return; }
    if (this.ps === 'guard' || this.ps === 'dodge' || this.ps === 'light' || this.ps === 'heavy') { this.resisted(this.ps === 'guard' ? '光を受けで拒んだ ― 構えを解いて任せる' : '光から跳びのいた ― 動かずに任せる'); return; }
    const h = d.h.pos, m = this.monk.pos.clone();
    const to = new THREE.Vector3(m.x - h.x, 0, m.z - h.z).normalize();
    const sideSign = Math.sin(this.time * 3.1) > 0 ? 1 : -1;
    const side = new THREE.Vector3(-to.z, 0, to.x).multiplyScalar(sideSign);
    const end = h.clone().addScaledVector(to, 2.3).addScaledVector(side, 1.6); end.y = 0;
    const mid = m.clone().lerp(end, 0.5).addScaledVector(side, 3.2); mid.y = 0;
    this.carry = { t: 0, from: m.setY(0), to: end, mid };
    this.audio.sfx('rin', { gain: 0.3, pitch: 1.3 });
    d.st = 'recover'; d.t = 0; d.cool = 9;   // 運び終わるまで、師は次の手を出さない
  }

  protected override attackPattern(): [Deity['move'], number, number][] {
    if (this.phase === 3) return [['palm', 2, 0], ['sweep', 1, 0], ['palm', 1, 0], ['stomp', 1, 0], ['palm', 2, 0], ['sweep', 1, 0]];
    if (this.phase === 2) return [['palm', 1, 0], ['sweep', 1, 0], ['palm', 1, 0], ['stomp', 1, 0]];
    return [['palm', 1, 0], ['sweep', 1, 0], ['palm', 1, 0], ['stomp', 1, 0], ['palm', 1, 0]];
  }
  protected override deityPoses(d: Deity): ReturnType<Prologue['deityPoses']> {
    const stand = BODHI_STAND('amida', this.time);
    const body = (w: number, s: number): Pose => d.move === 'palm' ? N_PALM(w, s) : d.move === 'sweep' ? N_SWEEP(w, s) : N_STOMP(w, s);
    // 光の流れは、来迎印のまま身をわずかに傾けて、手のひらをさしのべる
    const attack = (w: number, s: number): Pose => d === this.flow
      ? { ...stand, spine: [0.06 * w, 0, 0], chest: [0.1 * w, 0, 0], head: [0.24 * w, 0, 0], armR: [-0.5 * w - 0.3, 0.45, 1.0 - 0.3 * w], foreR: [0, 1.9 - 0.8 * w, 0] }
      : ({ ...body(w, s), armL: stand.armL, foreL: stand.foreL, handL: stand.handL, armR: stand.armR, foreR: stand.foreR, handR: stand.handR, ...BODHI_ARM('amida', d.move, w, s, stand) });
    return { stand, calm: { ...N_CALM, ...stand }, receive: { ...N_RECEIVE_U, armL: stand.armL, foreL: stand.foreL }, attack };
  }

  /** 光の流れには受けの輪を出さない（打ち込みではないので） */
  override telegraph(): ReturnType<Prologue['telegraph']> { return this.flow || this.carry ? null : super.telegraph(); }

  override cue(): ReturnType<Prologue['cue']> {
    if (!this.tut && this.mode === 'trial' && !this.busy) {
      if (this.carry) return { text: '委ねる', sub: '流れに運ばれている ― 何も押さない', action: null, urgent: false };
      if (this.flow && (this.flow.st === 'windup' || this.flow.st === 'strike')) return { text: '光の流れ', sub: '金の光は打ち込みではない ― 構えを解いて、身を任せる', action: null, urgent: false };
    }
    return super.cue();
  }

  override takeJudges(): ReturnType<Prologue['takeJudges']> { const j = super.takeJudges(); return this.mode === 'cutscene' || this.mode === 'done' ? [] : j; }

  override hud(): HudState {
    const h = super.hud();
    if (this.mode !== 'trial' || !this.phase) return h;
    return { ...h, precept: { k: '委', text: '光の流れに、身を任せる', beads: Math.min(this.trust, GOAL), max: GOAL } };
  }

  /** 自動操作：光の流れのあいだは何もしない（運ばれたら大返し） */
  protected override botInput(inp: InputState): InputState {
    const o = super.botInput(inp);
    if (this.mode === 'trial' && !this.busy && (this.carry || (this.flow && (this.flow.st === 'windup' || this.flow.st === 'strike')))) {
      for (const k of Object.keys(o.pressed) as (keyof typeof o.pressed)[]) o.pressed[k] = false;
      for (const k of Object.keys(o.held) as (keyof typeof o.held)[]) o.held[k] = false;
      o.moveX = 0; o.moveY = 0;
    }
    return o;
  }

  override async load(progress: (p: number, label: string) => void): Promise<void> {
    progress(0.1, '紙を湿らせています');
    this.sc = await buildAmida();
    const far = new THREE.Vector3(0, 0, 999), home = this.sc.home.clone();
    this.scene = { group: this.sc.group, update: (dt, t) => this.sc.update(dt, t), jizoPos: far, nioHome: [home, far.clone()], setPhaseLook: () => {}, dispose: () => {} } satisfies PrologueScene;
    progress(0.4, '人の形を起こしています');
    this.monk = await createMonk();
    progress(0.6, '阿弥陀を彫っています');
    const am = await createBodhi('amida');
    const spare = await createNio('un');   // 序章の仕組みは二尊が前提。二人目は舞台に出さない控え
    const root = this.stage.scene; root.add(this.scene.group, this.flash);
    this.monk.groundY = amidaGroundY; root.add(this.monk.root, this.monk.shadow);
    this.monk.onStep = () => this.audio.sfx('step', { pos: [this.monk.pos.x, this.monk.pos.y + 1, this.monk.pos.z], surface: 'stone', ...this.monk.stepSound(), gain: 0.5 * this.monk.stepSound().gain });
    const mk = (h: Deity['h'], at: THREE.Vector3, show: boolean): Deity => {
      h.groundY = amidaGroundY;
      const ringMat = blotMaterial({ color: 0x4f5a5a, opacity: 0, soft: 0.25, edge: 0.9 });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), ringMat); ring.renderOrder = 3; ring.visible = false;
      if (show) root.add(h.root, h.shadow, ring);
      const d: Deity = { h, st: 'rest', t: 0, active: false, home: at, homeYaw: 0, move: 'palm', impactIn: 0, struck: false, ring, ringMat, lastCycle: -1, big: false, bigOpen: false, chargeT: 0, pincer: false, wind: 1, cool: 2, combo: 1, feint: 0, grace: 0, waveR: 0, waveHit: false, pat: 0, spam: 0, push: 0 };
      h.place(at.x, at.z, 0); h.rate = 5;
      return d;
    };
    const m = am as unknown as Deity['h']; m.kind = 'a';
    am.aimProps(BODHI_STAND('amida', 0));
    this.nio = [mk(m, home, true), mk(spare, far.clone(), false)];
    (this as unknown as { burst: unknown }).burst = [0xe6a860, 0xfbe2a0, 0x9cc2b4].map(col => {
      const n = 36, mat = blotMaterial({ color: col, opacity: 0.9, soft: 0.45, edge: 0.6, billboard: true });
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mat, n);
      const seed = new Float32Array(n * 4); for (let i = 0; i < n; i++) seed.set([Math.random(), Math.random(), Math.random(), 0], i * 4);
      mesh.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
      mesh.frustumCulled = false; mesh.renderOrder = 21; root.add(mesh);
      return { mesh, mat, p: new Float32Array(n * 8), seed, n };
    });
    this.monk.place(0, 10, Math.PI); this.monk.target = MONK_IDLE;
    (globalThis as unknown as { __ch7: unknown }).__ch7 = this;
    progress(1, '筆を執ります');
  }

  override start(): void {
    this.mode = 'explore'; this.phase = 0; this.mind = 1; this.body = 1; this.inka = 0; this.ps = 'free'; this.camInit = false; this.started = false; this.virtue = false;
    this.trust = 0; this.flow = null; this.carry = null; this.tutSweep = true;
    this.monk.place(0, 10.5, Math.PI); this.camYaw = 0; this.camPitch = 0.16; this.checkpointDone = true;
    this.audio.playChapter('amida'); this.audio.setPhase(0);
    this.setHint('夕日の宝池。蓮の台で師が待つ');
  }

  protected override updateExplore(): void {
    const m = this.monk.pos;
    if (!this.started && !this.busy && Math.hypot(m.x, m.z + 6) < 10) { this.started = true; void this.introCutscene(); }
  }

  protected override async introCutscene(): Promise<void> {
    this.busy = true; this.mode = 'cutscene'; this.setHint('');
    this.audio.sfx('bell');
    void this.cineTo([3, 1.4, 3], [1.4, 2.4, -1.4], [0, 8, -60], [0, 3.4, -6], 9);
    await this.hooks.onZukan('amida');
    await this.ui.subtitle('夕日の沈む池に、蓮の台。<br>光を背にした師が、手をさしのべている。', '', 4600);
    await this.ui.subtitle('ここまで、よく自分の力で歩いてきた。<br>今度は、力を抜くことを学ぶ。', NAME, 5000);
    await this.ui.subtitle('光が来たら、構えを解きなさい。<br>流れは、おまえを運んでくれる。', NAME, 4800);
    this.cine = null;
    await this.beginPhase(1);
    this.busy = false;
  }

  protected override async beginPhase(n: number): Promise<void> {
    this.phase = n; this.mode = 'trial'; this.inka = 0; this.flow = null; this.carry = null; this.trust0 = this.trust;
    this.audio.setPhase(n);
    const d = this.d; d.active = true; d.st = 'approach'; d.t = 0; d.pat = 0; d.spam = 0; d.cool = 1.6;
    this.nio[1].active = false; this.nio[1].st = 'rest';
    this.phaseName = ['', '第一段　来迎 ― 光を観る', '第二段　流れ ― 身を任せる', '第三段　委ねる ― 力を抜いて、間に合う'][n];
    this.setHint(n === 1 ? '手のひらは「受」、払いと踏みの波は「躱」。金に光ったら、何も押さない' : n === 2 ? '光の流れが増える。運ばれたら、着いた先で「重」の大返し' : '打ち込みと光が交じる。光のときだけ、力を抜く', 9);
  }

  protected override async phaseCleared(): Promise<void> {
    if (this.phase === 2 && this.trust - this.trust0 < 2) { this.inka = 0.85; return; }   // 第二段は、二度委ねるまで終わらない
    this.busy = true; this.tut = null; this.flow = null; this.carry = null;
    for (const d of this.nio) { if (d.st === 'windup' || d.st === 'strike' || d.st === 'wave' || d.st === 'open') d.st = 'recover'; d.t = 0; d.grace = 0; d.active = false; d.st = 'acknowledge'; }
    this.audio.sfx('bell');
    if (this.phase === 1) { await this.ui.subtitle('力を入れることは、もう知っている。<br>抜くことのほうが、ずっと難しい。', NAME, 4800); this.d.st = 'calm'; await this.beginPhase(2); }
    else if (this.phase === 2) { await this.ui.subtitle('自分で行こうとしなくても、<br>行くべき所へ、運ばれていく。', NAME, 4800); this.d.st = 'calm'; await this.beginPhase(3); }
    else { await this.inkaScene(); return; }
    this.busy = false;
  }

  protected override async inkaScene(): Promise<void> {
    this.mode = 'cutscene'; this.ps = 'free'; this.phaseName = ''; this.flow = null; this.carry = null; this.judgeQ.length = 0;
    this.audio.setPhase(0);
    for (const d of this.nio) { d.active = false; d.st = 'acknowledge'; d.t = 0; }
    this.mind = 1; this.virtue = true;
    const h = this.d.h.pos.clone(), mk = this.monk.pos.clone();
    const toM = new THREE.Vector3(mk.x - h.x, 0, mk.z - h.z).normalize(), side = new THREE.Vector3(-toM.z, 0, toM.x);
    const P = (v: THREE.Vector3): [number, number, number] => [v.x, v.y, v.z];
    void this.cineTo(P(mk.clone().addScaledVector(toM, 2.4).addScaledVector(side, 1.2).setY(1.3)), P(mk.clone().addScaledVector(toM, 1.8).addScaledVector(side, 0.6).setY(1.2)), P(h.clone().setY(3.6)), P(h.clone().setY(3.9)), 4.6);
    await this.wait(1.4);
    this.monk.yaw = Math.atan2(h.x - mk.x, h.z - mk.z); this.ps = 'pray';
    await this.wait(1.8);
    await this.ui.subtitle('すべてを自分で背負わなくてよい。<br>光は、はじめから届いていた。', NAME, 4800);
    await this.ui.subtitle('委ねるとは、あきらめることではない。<br>信じて、力を抜くことだ。', NAME, 4800);
    void this.cineTo(P(h.clone().addScaledVector(toM, 6).setY(2.6)), P(h.clone().addScaledVector(toM, 20).addScaledVector(side, -6).setY(10)), P(h.clone().setY(2.4)), P(new THREE.Vector3(0, 6, -60)), 10);
    this.audio.sfx('inka');
    await this.hooks.onInka();
    await this.ui.subtitle('力を抜いたら、<br>かえって遠くまで来られた。', '蓮', 4200);
    await this.ui.subtitle('夕日を越えて、道は続く。<br>次に待つのは、すべてを照らす光の中心 ― <ruby>大日<rt>だいにち</rt></ruby>。', '', 5200);
    this.cine = null; this.mode = 'done'; this.busy = false;
    this.hooks.onDone();
  }
}
