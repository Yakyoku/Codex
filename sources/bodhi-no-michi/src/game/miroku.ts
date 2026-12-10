// 第6章「弥勒 ― 禅定」。雲の上の兜率天で、遠い未来を待ちながら思惟する師に向き合う。
// 仕組み「不動」：師の構えの中には、最後の一瞬で止まる「空（くう）の手」が交じる。早く動いた心は乱れ、
// 最後の一瞬まで動かずに待てた者だけが、本物の一手に間に合う（docs/ch6-design.md）。
import * as THREE from 'three';
import { blotMaterial } from '../engine/watercolor';
import { Prologue, N_CALM, N_RECEIVE_U, N_PALM, N_SWEEP, N_STOMP } from './prologue';
import { buildMiroku, mirokuGroundY, type MirokuScene } from '../scenes/miroku';
import { createMonk, createNio, createBodhi, BODHI_STAND, BODHI_ARM, MONK_IDLE, MIROKU_SEAT, mirokuStool } from './actors';
import type { Pose } from '../engine/humanoid';
import type { PrologueScene } from '../scenes/prologue';
import type { InputState, HudState } from './contracts';

type Deity = Prologue['nio'][number];
const NAME = '弥勒菩薩';
const GOAL = 5;
/** 空の手が止まる残り時間（受けの見事・躱しの間合いより前） */
const ABORT_AT = 0.3;

export class MirokuChapter extends Prologue {
  protected override ougiPhase(): number { return 0; }   // 奥義は置かない（この章の教えと最終段の作りに合わないため）
  private started = false;
  private sc!: MirokuScene;
  /** 空の手：この構えは最後の一瞬で止まる */
  private tutEmpty = false;
  private empty: Deity | null = null; private moved = false; private lastPs = '';
  still = 0; private still0 = 0; stillLog = { empty: 0, still: 0, moved: 0 };
  private get d(): Deity { return this.nio[0]; }
  /** 半跏の腰掛け。章の始まりと印可のときだけ、師はこれに腰かけて思惟する */
  private stool!: THREE.Group;
  private sitDown(on: boolean): void {
    const h = this.d.h;
    if (on) { const f = new THREE.Vector3(Math.sin(h.yaw), 0, Math.cos(h.yaw)); this.stool.position.copy(h.pos).addScaledVector(f, -0.08 * h.scale).setY(this.d.h.groundY(h.pos.x, h.pos.z)); this.stool.rotation.y = h.yaw; }
    this.stool.visible = on && !(h as { seatBody?(on: boolean): void }).seatBody; h.seat = on ? MIROKU_SEAT : null; (h as { seatBody?(on: boolean): void }).seatBody?.(on);
  }

  override update(rdt: number, inp: InputState): void {
    super.update(rdt, inp);
    const e = this.empty, enter = this.ps !== this.lastPs; this.lastPs = this.ps;
    if (e) {
      if (!(e.st === 'windup' || e.st === 'strike')) { this.empty = null; }
      else {
        if (enter && ['guard', 'dodge', 'light', 'heavy'].includes(this.ps)) this.moved = true;   // 構えの前から続いていた動きは数えない
        if (!this.tutEmpty && this.canTeach() && e.impactIn <= ABORT_AT + 0.25 && e.impactIn > ABORT_AT) { this.tutEmpty = true; this.teachWatch('空の手 ― この構えは最後の一瞬で止まる。何も押さずに見送れば「不動」'); }
        if (e.impactIn <= ABORT_AT) this.settle(e);
      }
    }
    // 第二段は、空の手を三度動かずに見送るまで印可が満ちない
    if (this.mode === 'trial' && this.phase === 2 && this.still - this.still0 < 3) this.inka = Math.min(this.inka, 0.85);
    this.sc?.calm(this.mode === 'trial' ? Math.min(1, this.still / GOAL) : 0.3);
  }

  /** 空の手が止まる：動かずにいたか */
  private settle(e: Deity): void {
    e.st = 'recover'; e.t = 0; e.cool = 1.1; e.combo = 0; e.ring.visible = false; this.empty = null;
    if (this.moved) { this.stillLog.moved++; this.mind = Math.max(0.2, this.mind - (this.has('zenjo') ? 0.08 : 0.12)); this.judge('心が動いた', '師の手は止まっていた ― 最後の一瞬まで待つ', 'bad'); }
    else { this.still++; this.stillLog.still++; this.inka = Math.min(1, this.inka + (this.phase === 1 ? 0.12 : 0.1)); this.mind = Math.min(1, this.mind + 0.1); this.judge('不動', '動かずに観た ― 空の手は、ひとりでに止まる', 'great'); }
    this.moved = false;
  }

  protected override startAttack(d: Deity, rebuke = false, force?: Deity['move']): void {
    super.startAttack(d, rebuke, force);
    if (rebuke || force || d.big || d !== this.d || this.mode !== 'trial') return;
    const p = this.phase === 2 ? 0.55 : this.phase === 3 ? 0.35 : 0.3;
    // 最初の二手は必ず本物（受け・躱しを先に覚える）、その次は必ず空の手
    const first = this.stillLog.empty === 0 && d.pat >= 2;
    if (d.pat < 2 && this.phase === 1) return;
    if (first || Math.random() < p) {
      this.empty = d; this.moved = false; this.stillLog.empty++;
      d.feint = 0; d.combo = 1; d.wind = d.impactIn = Math.max(d.wind, 0.95);
      if (first && !this.bot) this.setHint('止まる手がある ― 朱になるまで待つ', 8);
    }
  }

  protected override attackPattern(): [Deity['move'], number, number][] {
    if (this.phase === 3) return [['palm', 2, 0], ['sweep', 1, 0], ['palm', 1, 0], ['stomp', 1, 0], ['palm', 2, 0], ['sweep', 1, 0]];
    if (this.phase === 2) return [['palm', 1, 0], ['sweep', 1, 0], ['palm', 1, 0], ['stomp', 1, 0]];
    return [['palm', 1, 0], ['sweep', 1, 0], ['palm', 1, 0], ['stomp', 1, 0], ['palm', 1, 0]];
  }
  /** 立ち姿は思惟の手（右の指先を頬に）。打つときだけ手を解き、終われば思惟に戻る */
  protected override deityPoses(d: Deity): ReturnType<Prologue['deityPoses']> {
    const stand = BODHI_STAND('miroku', this.time);
    const body = (w: number, s: number): Pose => d.move === 'palm' ? N_PALM(w, s) : d.move === 'sweep' ? N_SWEEP(w, s) : N_STOMP(w, s);
    const attack = (w: number, s: number): Pose => ({ ...body(w, s), armL: stand.armL, foreL: stand.foreL, handL: stand.handL, armR: stand.armR, foreR: stand.foreR, handR: stand.handR, ...BODHI_ARM('miroku', d.move, w, s, stand) });
    return { stand, calm: { ...N_CALM, ...stand, head: [0.3, 0.1, -0.2] }, receive: { ...N_RECEIVE_U, armL: stand.armL, foreL: stand.foreL }, attack };
  }

  override cue(): ReturnType<Prologue['cue']> {
    const d = this.d;
    // 構えの前半は、本物も空の手も同じ言葉（答えを見せない）
    if (!this.tut && this.mode === 'trial' && !this.busy && d.st === 'windup' && !d.big && d.move !== 'stomp' && d.impactIn > ABORT_AT)
      return { text: '待つ', sub: '最後の一瞬まで動かない ― 止まるか、来るか', action: null, urgent: false };
    if (!this.tut && this.mode === 'trial' && !this.busy && d.st === 'windup' && d.move === 'stomp' && d.impactIn > ABORT_AT)
      return { text: '待つ', sub: '地を踏むか、止まるか ― まだ跳ばない', action: null, urgent: false };
    return super.cue();
  }

  override takeJudges(): ReturnType<Prologue['takeJudges']> { const j = super.takeJudges(); return this.mode === 'cutscene' || this.mode === 'done' ? [] : j; }

  override hud(): HudState {
    const h = super.hud();
    if (this.mode !== 'trial' || !this.phase) return h;
    return { ...h, precept: { k: '定', text: '不動　最後の一瞬まで待つ', beads: Math.min(this.still, GOAL), max: GOAL } };
  }

  /** 自動操作：構えの前半は何もしない（最後の一瞬まで待つ手本） */
  protected override botInput(inp: InputState): InputState {
    const o = super.botInput(inp), d = this.d;
    if (this.mode === 'trial' && !this.busy && d.st === 'windup' && d.impactIn > ABORT_AT) {
      for (const k of Object.keys(o.pressed) as (keyof typeof o.pressed)[]) o.pressed[k] = false;
      o.held.guard = false;
    }
    return o;
  }

  override async load(progress: (p: number, label: string) => void): Promise<void> {
    progress(0.1, '紙を湿らせています');
    this.sc = await buildMiroku();
    const far = new THREE.Vector3(0, 0, 999), home = this.sc.home.clone();
    this.scene = { group: this.sc.group, update: (dt, t) => this.sc.update(dt, t), jizoPos: far, nioHome: [home, far.clone()], setPhaseLook: () => {}, dispose: () => {} } satisfies PrologueScene;
    progress(0.4, '人の形を起こしています');
    this.monk = await createMonk();
    progress(0.6, '弥勒を彫っています');
    const mr = await createBodhi('miroku');
    const spare = await createNio('un');   // 序章の仕組みは二尊が前提。二人目は舞台に出さない控え
    const root = this.stage.scene; root.add(this.scene.group, this.flash);
    this.monk.groundY = mirokuGroundY; root.add(this.monk.root, this.monk.shadow);
    this.monk.onStep = () => this.audio.sfx('step', { pos: [this.monk.pos.x, this.monk.pos.y + 1, this.monk.pos.z], surface: 'stone', ...this.monk.stepSound(), gain: 0.5 * this.monk.stepSound().gain });
    const mk = (h: Deity['h'], at: THREE.Vector3, show: boolean): Deity => {
      h.groundY = mirokuGroundY;
      const ringMat = blotMaterial({ color: 0x5a4f6a, opacity: 0, soft: 0.25, edge: 0.9 });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), ringMat); ring.renderOrder = 3; ring.visible = false;
      if (show) root.add(h.root, h.shadow, ring);
      const d: Deity = { h, st: 'rest', t: 0, active: false, home: at, homeYaw: 0, move: 'palm', impactIn: 0, struck: false, ring, ringMat, lastCycle: -1, big: false, bigOpen: false, chargeT: 0, pincer: false, wind: 1, cool: 2, combo: 1, feint: 0, grace: 0, waveR: 0, waveHit: false, pat: 0, spam: 0, push: 0 };
      h.place(at.x, at.z, 0); h.rate = 5;
      return d;
    };
    const m = mr as unknown as Deity['h']; m.kind = 'a';
    mr.target = BODHI_STAND('miroku', 0);
    this.stool = mirokuStool(); root.add(this.stool);
    this.nio = [mk(m, home, true), mk(spare, far.clone(), false)];
    (this as unknown as { burst: unknown }).burst = [0xb79ab4, 0xf0d0b8, 0xd9b45a].map(col => {
      const n = 36, mat = blotMaterial({ color: col, opacity: 0.9, soft: 0.45, edge: 0.6, billboard: true });
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mat, n);
      const seed = new Float32Array(n * 4); for (let i = 0; i < n; i++) seed.set([Math.random(), Math.random(), Math.random(), 0], i * 4);
      mesh.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
      mesh.frustumCulled = false; mesh.renderOrder = 21; root.add(mesh);
      return { mesh, mat, p: new Float32Array(n * 8), seed, n };
    });
    this.monk.place(0, 10, Math.PI); this.monk.target = MONK_IDLE;
    (globalThis as unknown as { __ch6: unknown }).__ch6 = this;
    progress(1, '筆を執ります');
  }

  override start(): void {
    this.mode = 'explore'; this.phase = 0; this.mind = 1; this.body = 1; this.inka = 0; this.ps = 'free'; this.camInit = false; this.started = false; this.virtue = false;
    this.still = 0; this.empty = null; this.tutSweep = true; this.tutEmpty = false;
    this.monk.place(0, 10.5, Math.PI); this.camYaw = 0; this.camPitch = 0.16; this.checkpointDone = true;
    this.audio.playChapter('miroku'); this.audio.setPhase(0);
    this.d.h.place(this.d.home.x, this.d.home.z, 0); this.sitDown(true);
    this.setHint('雲の上の宮殿。思惟の師が待つ');
  }

  protected override updateExplore(): void {
    const m = this.monk.pos;
    if (!this.started && !this.busy && Math.hypot(m.x, m.z + 6) < 10) { this.started = true; void this.introCutscene(); }
  }

  protected override async introCutscene(): Promise<void> {
    this.busy = true; this.mode = 'cutscene'; this.setHint('');
    this.audio.sfx('bell');
    void this.cineTo([3, 1.4, 3], [1.4, 2.6, -1.6], [-6, 10, -40], [0, 3.4, -6], 9);
    await this.hooks.onZukan('miroku');
    await this.ui.subtitle('雲の上の宮殿に、頬に指を寄せて<br>考えつづける師がいる。', '', 4600);
    await this.ui.subtitle('わたしは、遠い未来を待っている。<br>待つことは、何もしないことではない。', NAME, 5000);
    await this.ui.subtitle('動きたい心を観て、動かずにいる。<br>それが<ruby>禅定<rt>ぜんじょう</rt></ruby>だ。', NAME, 4800);
    this.cine = null;
    await this.beginPhase(1);
    this.busy = false;
  }

  protected override async beginPhase(n: number): Promise<void> {
    this.phase = n; this.mode = 'trial'; this.inka = 0; this.empty = null; this.still0 = this.still;
    this.audio.setPhase(n);
    if (this.d.h.seat) this.sitDown(false);   // 立ち上がって、手合わせへ
    const d = this.d; d.active = true; d.st = 'approach'; d.t = 0; d.pat = 0; d.spam = 0; d.cool = 1.6;
    this.nio[1].active = false; this.nio[1].st = 'rest';
    this.phaseName = ['', '第一段　思惟 ― 手を観る', '第二段　坐 ― 空の手', '第三段　定 ― 動かずに、間に合う'][n];
    this.setHint(n === 1 ? '手のひらは「受」、払いと踏みの波は「躱」。どれも、最後の一瞬で' : n === 2 ? '空の手が増える。動きたい心が起きても、輪が朱になるまで待つ' : '大技も交じる。最後の一瞬まで観て、間に合わせる', 9);
  }

  protected override async phaseCleared(): Promise<void> {
    if (this.phase === 2 && this.still - this.still0 < 3) { this.inka = 0.85; return; }   // 第二段は、空の手を三度見送るまで終わらない
    this.busy = true; this.tut = null; this.empty = null;
    for (const d of this.nio) { if (d.st === 'windup' || d.st === 'strike' || d.st === 'wave' || d.st === 'open') d.st = 'recover'; d.t = 0; d.grace = 0; d.active = false; d.st = 'acknowledge'; }
    this.audio.sfx('bell');
    if (this.phase === 1) { await this.ui.subtitle('手が来ると思うと、心が先に走る。<br>走った心を、ここへ戻す。', NAME, 4800); this.d.st = 'calm'; await this.beginPhase(2); }
    else if (this.phase === 2) { await this.ui.subtitle('止まる手を、止まるまで観ていた。<br>おまえの心は、もう揺れにくい。', NAME, 4800); this.d.st = 'calm'; await this.beginPhase(3); }
    else { await this.inkaScene(); return; }
    this.busy = false;
  }

  protected override async inkaScene(): Promise<void> {
    this.mode = 'cutscene'; this.ps = 'free'; this.phaseName = ''; this.empty = null; this.judgeQ.length = 0;
    this.audio.setPhase(0);
    for (const d of this.nio) { d.active = false; d.st = 'acknowledge'; d.t = 0; }
    this.mind = 1; this.virtue = true;
    const h = this.d.h.pos.clone(), mk = this.monk.pos.clone();
    const toM = new THREE.Vector3(mk.x - h.x, 0, mk.z - h.z).normalize(), side = new THREE.Vector3(-toM.z, 0, toM.x);
    const P = (v: THREE.Vector3): [number, number, number] => [v.x, v.y, v.z];
    void this.cineTo(P(mk.clone().addScaledVector(toM, 2.4).addScaledVector(side, 1.2).setY(1.3)), P(mk.clone().addScaledVector(toM, 1.8).addScaledVector(side, 0.6).setY(1.2)), P(h.clone().setY(3.6)), P(h.clone().setY(3.9)), 4.6);
    await this.wait(0.6);
    this.sitDown(true);   // 思惟の座に戻る
    await this.wait(0.8);
    this.monk.yaw = Math.atan2(h.x - mk.x, h.z - mk.z); this.ps = 'pray';
    await this.wait(1.8);
    await this.ui.subtitle('五十六億七千万年。<br>わたしが待つ時の長さだ。', NAME, 4800);
    await this.ui.subtitle('長い時も、一つの息の連なり。<br>おまえは今、一つの息を待てた。', NAME, 4800);
    void this.cineTo(P(h.clone().addScaledVector(toM, 6).setY(2.6)), P(h.clone().addScaledVector(toM, 20).addScaledVector(side, 6).setY(12)), P(h.clone().setY(2.4)), P(new THREE.Vector3(0, 6, -26)), 10);
    this.audio.sfx('inka');
    await this.hooks.onInka();
    await this.ui.subtitle('動かずにいたら、<br>間に合った。', '蓮', 4200);
    await this.ui.subtitle('雲を下りて、道は続く。<br>次に待つのは、西の果ての光の師 ― <ruby>阿弥陀<rt>あみだ</rt></ruby>。', '', 5200);
    this.cine = null; this.mode = 'done'; this.busy = false;
    this.hooks.onDone();
  }
}
