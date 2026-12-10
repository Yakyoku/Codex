// 第8章「大日 ― 一如」。曼荼羅そのものの宇宙で、すべてを照らす光の中心の師に向き合う。
// 仕組み「八葉の光」：中央の八枚の花弁に、これまでの師たちの光が眠っている。見事に応える（見事・見切り・委ねた）たびに
// 一枚ずつ灯り、その師の徳の名が浮かぶ。打ち込みには「受」「躱」、金の光には何もせず身を任せる（第七章の光の流れ）――
// これまでの学びを一つに束ねて使う。段ごとに灯す数が決まっていて（三・六・八枚）、八枚そろうと一如（docs/ch8-design.md）。
import * as THREE from 'three';
import { blotMaterial } from '../engine/watercolor';
import { N_CALM, N_RECEIVE_U, N_PALM, N_SWEEP, N_STOMP, type Prologue } from './prologue';
import { AmidaChapter } from './amida';
import { buildDainichi, dainichiGroundY, PETAL_TEACHERS, type DainichiScene } from '../scenes/dainichi';
import { createMonk, createNio, createBodhi, BODHI_STAND, BODHI_ARM, MONK_IDLE, DAINICHI_SEAT, lotusSeat } from './actors';
import type { Pose } from '../engine/humanoid';
import type { PrologueScene } from '../scenes/prologue';
import type { HudState } from './contracts';

type Deity = Prologue['nio'][number];
type Judge = Parameters<Prologue['judge']>[2];
const NAME = '大日如来';
/** 段ごとに、ここまでに灯っているべき花弁の数 */
const PETAL_GOAL = [0, 3, 6, 8];

export class DainichiChapter extends AmidaChapter {
  private ds!: DainichiScene;
  petals = 0; petalLog: string[] = [];
  /** 蓮台。章の始まりと印可のときだけ、師はこれに結跏趺坐する */
  private seatMesh!: THREE.Group;
  private sit(on: boolean): void {
    const h = this.d.h;
    if (on) { this.seatMesh.position.set(h.pos.x, h.groundY(h.pos.x, h.pos.z), h.pos.z); this.seatMesh.rotation.y = h.yaw; }
    this.seatMesh.visible = on; h.seat = on ? DAINICHI_SEAT : null;
  }

  override update(rdt: number, inp: Parameters<AmidaChapter['update']>[1]): void {
    super.update(rdt, inp);
    if (this.mode === 'trial' && this.phase > 0 && this.petals < PETAL_GOAL[this.phase]) this.inka = Math.min(this.inka, 0.85);
    this.ds?.glow(this.mode === 'trial' ? this.petals / 8 : 0.3);
  }

  /** 見事に応えるたびに、花弁を一枚灯す */
  protected override judge(text: string, sub: string, kind: Judge): void {
    super.judge(text, sub, kind);
    // 段ごとに灯せるのは目標の枚数まで（第三段に最後の二枚を残す）
    if (kind !== 'great' || this.mode !== 'trial' || this.petals >= PETAL_GOAL[this.phase] || !this.ds) return;
    const i = this.petals++, t = PETAL_TEACHERS[i];
    const at = this.ds.light(i);
    this.petalLog.push(t.name);
    this.audio.sfx('rin', { gain: 0.25, pitch: 1 + i * 0.06, pos: [at.x, at.y, at.z] });
    this.setHint(`${t.name}の光が灯った ― ${t.virtue}（${this.petals}／8）`, 3.5);
  }

  protected override deityPoses(d: Deity): ReturnType<Prologue['deityPoses']> {
    const stand = BODHI_STAND('dainichi', this.time);
    const body = (w: number, s: number): Pose => d.move === 'palm' ? N_PALM(w, s) : d.move === 'sweep' ? N_SWEEP(w, s) : N_STOMP(w, s);
    // 光の流れは、智拳印をほどいて両の手のひらをさしのべる
    const attack = (w: number, s: number): Pose => d === this.flow
      ? { ...stand, chest: [0.1 * w, 0, 0], head: [0.2 * w, 0, 0], armR: [-0.5 * w - 0.2, 0.5, 0.9 - 0.3 * w], foreR: [0, 1.8 - 0.8 * w, 0], armL: [-0.5 * w - 0.2, -0.5, -0.9 + 0.3 * w], foreL: [0, -1.8 + 0.8 * w, 0] }
      : ({ ...body(w, s), armL: stand.armL, foreL: stand.foreL, handL: stand.handL, armR: stand.armR, foreR: stand.foreR, handR: stand.handR, ...BODHI_ARM('dainichi', d.move, w, s, stand) });
    return { stand, calm: { ...N_CALM, ...stand }, receive: { ...N_RECEIVE_U, armL: stand.armL, foreL: stand.foreL }, attack };
  }

  override hud(): HudState {
    const h = super.hud();
    if (this.mode !== 'trial' || !this.phase) return h;
    return { ...h, precept: { k: '葉', text: '八葉の光を灯す', beads: this.petals, max: 8 } };
  }

  override async load(progress: (p: number, label: string) => void): Promise<void> {
    progress(0.1, '紙を湿らせています');
    this.ds = await buildDainichi(); this.sc = this.ds;
    const far = new THREE.Vector3(0, 0, 999), home = this.ds.home.clone();
    this.scene = { group: this.ds.group, update: (dt, t) => this.ds.update(dt, t), jizoPos: far, nioHome: [home, far.clone()], setPhaseLook: () => {}, dispose: () => {} } satisfies PrologueScene;
    progress(0.4, '人の形を起こしています');
    this.monk = await createMonk();
    progress(0.6, '大日を彫っています');
    const dn = await createBodhi('dainichi');
    const spare = await createNio('un');   // 序章の仕組みは二尊が前提。二人目は舞台に出さない控え
    const root = this.stage.scene; root.add(this.scene.group, this.flash);
    this.monk.groundY = dainichiGroundY; root.add(this.monk.root, this.monk.shadow);
    this.monk.onStep = () => this.audio.sfx('step', { pos: [this.monk.pos.x, this.monk.pos.y + 1, this.monk.pos.z], surface: 'stone', ...this.monk.stepSound(), gain: 0.5 * this.monk.stepSound().gain });
    const mk = (h: Deity['h'], at: THREE.Vector3, show: boolean): Deity => {
      h.groundY = dainichiGroundY;
      const ringMat = blotMaterial({ color: 0x3e4478, opacity: 0, soft: 0.25, edge: 0.9 });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), ringMat); ring.renderOrder = 3; ring.visible = false;
      if (show) root.add(h.root, h.shadow, ring);
      const d: Deity = { h, st: 'rest', t: 0, active: false, home: at, homeYaw: 0, move: 'palm', impactIn: 0, struck: false, ring, ringMat, lastCycle: -1, big: false, bigOpen: false, chargeT: 0, pincer: false, wind: 1, cool: 2, combo: 1, feint: 0, grace: 0, waveR: 0, waveHit: false, pat: 0, spam: 0, push: 0 };
      h.place(at.x, at.z, 0); h.rate = 5;
      return d;
    };
    const m = dn as unknown as Deity['h']; m.kind = 'a';
    dn.aimProps(BODHI_STAND('dainichi', 0));
    this.seatMesh = lotusSeat(); root.add(this.seatMesh);
    this.nio = [mk(m, home, true), mk(spare, far.clone(), false)];
    (this as unknown as { burst: unknown }).burst = PETAL_TEACHERS.filter((_, i) => i % 3 === 0).map(t => t.color).map(col => {
      const n = 36, mat = blotMaterial({ color: col, opacity: 0.9, soft: 0.45, edge: 0.6, billboard: true });
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mat, n);
      const seed = new Float32Array(n * 4); for (let i = 0; i < n; i++) seed.set([Math.random(), Math.random(), Math.random(), 0], i * 4);
      mesh.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
      mesh.frustumCulled = false; mesh.renderOrder = 21; root.add(mesh);
      return { mesh, mat, p: new Float32Array(n * 8), seed, n };
    });
    this.monk.place(0, 11, Math.PI); this.monk.target = MONK_IDLE;
    (globalThis as unknown as { __ch8: unknown }).__ch8 = this;
    progress(1, '筆を執ります');
  }

  override start(): void {
    super.start();
    this.petals = 0; this.petalLog = [];
    this.monk.place(0, 11.5, Math.PI);
    this.d.h.place(this.d.home.x, this.d.home.z, 0); this.sit(true);
    this.audio.playChapter('amida');
    this.setHint('曼荼羅の壇。中央の蓮で、光の師が待つ');
  }

  protected override updateExplore(): void {
    const m = this.monk.pos;
    if (!this.started && !this.busy && Math.hypot(m.x, m.z) < 9.5) { this.started = true; void this.introCutscene(); }
  }

  protected override async introCutscene(): Promise<void> {
    this.busy = true; this.mode = 'cutscene'; this.setHint('');
    this.audio.sfx('bell');
    void this.cineTo([4, 2.2, 6], [2, 3.2, 1.5], [0, 2, -1], [0, 3.6, -1], 9);
    await this.hooks.onZukan('dainichi');
    await this.ui.subtitle('藍の空に浮かぶ、円い壇。<br>中央の蓮に、光そのもののような師が坐している。', '', 4800);
    await this.ui.subtitle('よく来た。<br>おまえが出会った師たちは、みな、この光の一つの顔だった。', NAME, 5200);
    await this.ui.subtitle('受けること、待つこと、任せること。<br>ばらばらに学んだものを、一つにして見せなさい。', NAME, 5000);
    this.cine = null;
    await this.beginPhase(1);
    this.busy = false;
  }

  protected override async beginPhase(n: number): Promise<void> {
    if (this.d.h.seat) this.sit(false);   // 蓮台から立ち上がって、手合わせへ
    await super.beginPhase(n);
    this.phaseName = ['', '第一段　光明 ― 八葉を灯す', '第二段　束ねる ― 受けて、任せる', '第三段　一如 ― 八つの光を一つに'][n];
    this.setHint(n === 1 ? '見事に応えるたび、花弁が一枚灯る。三枚灯すまで' : n === 2 ? '金の光には何もせず任せる。六枚まで灯す' : '八枚すべてを灯して、一つの光に', 9);
  }

  protected override async phaseCleared(): Promise<void> {
    if (this.petals < PETAL_GOAL[this.phase]) { this.inka = 0.85; return; }
    if (this.phase === 2 && this.trust - this.trust0 < 2) { this.inka = 0.85; return; }
    this.busy = true; this.tut = null; this.flow = null; this.carry = null;
    for (const d of this.nio) { if (d.st === 'windup' || d.st === 'strike' || d.st === 'wave' || d.st === 'open') d.st = 'recover'; d.t = 0; d.grace = 0; d.active = false; d.st = 'acknowledge'; }
    this.audio.sfx('bell');
    if (this.phase === 1) { await this.ui.subtitle('灯った光は、おまえの中にもともとあったものだ。<br>思い出しただけのこと。', NAME, 4800); this.d.st = 'calm'; await this.beginPhase(2); }
    else if (this.phase === 2) { await this.ui.subtitle('力を込めることと、力を抜くこと。<br>二つに見えて、もとは一つ。', NAME, 4800); this.d.st = 'calm'; await this.beginPhase(3); }
    else { await this.inkaScene(); return; }
    this.busy = false;
  }

  protected override async inkaScene(): Promise<void> {
    this.mode = 'cutscene'; this.ps = 'free'; this.phaseName = ''; this.flow = null; this.carry = null; this.judgeQ.length = 0;
    this.audio.setPhase(0);
    for (const d of this.nio) { d.active = false; d.st = 'acknowledge'; d.t = 0; }
    for (let i = this.petals; i < 8; i++) this.ds.light(i);
    this.petals = 8;
    this.mind = 1; this.virtue = true;
    const h = this.d.h.pos.clone(), mk = this.monk.pos.clone();
    const toM = new THREE.Vector3(mk.x - h.x, 0, mk.z - h.z).normalize(), side = new THREE.Vector3(-toM.z, 0, toM.x);
    const P = (v: THREE.Vector3): [number, number, number] => [v.x, v.y, v.z];
    void this.cineTo(P(mk.clone().addScaledVector(toM, 2.4).addScaledVector(side, 1.2).setY(1.3)), P(mk.clone().addScaledVector(toM, 1.8).addScaledVector(side, 0.6).setY(1.2)), P(h.clone().setY(3.6)), P(h.clone().setY(3.9)), 4.6);
    await this.wait(0.6);
    this.sit(true);   // ふたたび蓮台に坐る
    await this.wait(0.8);
    this.monk.yaw = Math.atan2(h.x - mk.x, h.z - mk.z); this.ps = 'pray';
    await this.wait(1.8);
    await this.ui.subtitle('八つの光は、はじめから一つだった。<br>おまえと、わたしも。', NAME, 4800);
    await this.ui.subtitle('一如とは、分けずに観ること。<br>師も、道も、おまえの中にある。', NAME, 4800);
    void this.cineTo(P(h.clone().addScaledVector(toM, 7).setY(4)), P(new THREE.Vector3(0, 30, 22)), P(h.clone().setY(2.4)), P(new THREE.Vector3(0, 0, -2)), 10);
    this.audio.sfx('inka');
    await this.hooks.onInka();
    await this.ui.subtitle('ばらばらだった学びが、<br>一つの息のように感じられる。', '蓮', 4200);
    await this.ui.subtitle('光の中心を越えて、道は最後の場所へ。<br>川辺の一本の<ruby>菩提樹<rt>ぼだいじゅ</rt></ruby>の<ruby>下<rt>もと</rt></ruby>へ。', '', 5200);
    this.cine = null; this.mode = 'done'; this.busy = false;
    this.hooks.onDone();
  }
}
