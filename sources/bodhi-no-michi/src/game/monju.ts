// 第5章「文殊・普賢 ― 智慧」。序章の二尊の仕組みをそのまま使い、月夜の庭で智慧の文殊と行の普賢に向き合う。
// 第二段からは「幻」：二尊が同時に構え、どちらか一方だけが真。月は真の姿にだけ影を落とす（docs/ch5-design.md）。
import * as THREE from 'three';
import { blotMaterial } from '../engine/watercolor';
import { Prologue, N_CALM, N_RECEIVE_U, N_SMASH, N_PALM, N_SWEEP, N_STOMP } from './prologue';
import { buildMonju, monjuGroundY } from '../scenes/monju';
import { createMonk, createBodhi, BODHI_STAND, BODHI_ARM, MONK_IDLE, type Bodhi, type BodhiKind } from './actors';
import type { Pose } from '../engine/humanoid';
import type { PrologueScene } from '../scenes/prologue';
import type { InputState, HudState } from './contracts';

type Deity = Prologue['nio'][number];
const NAME: Record<BodhiKind, string> = { monju: '文殊菩薩', fugen: '普賢菩薩', miroku: '弥勒菩薩', amida: '阿弥陀如来', dainichi: '大日如来' };
const GOAL = 4;

export class MonjuChapter extends Prologue {
  private started = false;
  /** 幻：同時の構えのうち、影を落とさない方 */
  private tutIllusion = false;
  private fake: Deity | null = null; private real: Deity | null = null; private lock = false;
  discern = 0; private discern0 = 0; wisdomLog = { illusions: 0, seen: 0, missed: 0 };
  private mark: THREE.Mesh | null = null;

  private kindOf(d: Deity): BodhiKind { return (d.h as unknown as Bodhi).kind; }
  private get M(): Deity { return this.nio[0]; }
  private get F(): Deity { return this.nio[1]; }

  override update(rdt: number, inp: InputState): void {
    super.update(rdt, inp);
    // 第二段は、幻を二度見極めるまで印可が満ちない
    if (this.mode === 'trial' && this.phase === 2 && this.discern - this.discern0 < 2) this.inka = Math.min(this.inka, 0.85);
    // 幻が終わったら影を戻す
    if (this.fake && !(this.fake.st === 'windup' || this.fake.st === 'strike')) this.endIllusion();
    this.updateMark();
    // 最初の幻は、真の一手が届く直前で時間を止め、影を見て選ぶことを教える
    const r = this.real;
    if (r && this.fake && !this.tutIllusion && this.canTeach() && r.st === 'windup' && r.impactIn <= 0.22) {
      this.tutIllusion = true; this.ps = 'free';
      if (r.move === 'sweep') { this.tutWhy = '影のある普賢が真 ― 払いは「受」で止まらない。影のない文殊は幻'; this.tut = 'dodge'; }
      else { this.tutWhy = '影のある文殊が真 ― 剣を受け止める。影のない普賢の払いは幻'; this.tut = 'parry'; }
    }
  }

  private endIllusion(): void {
    if (this.fake) { this.fake.h.shadow.visible = true; if (this.fake.st === 'windup' || this.fake.st === 'strike') { this.fake.st = 'recover'; this.fake.t = 0; this.fake.cool = 1.0; } }
    this.fake = null; this.real = null;
  }

  /** 真の姿の足もとに、濃い月影（幻は影を落とさない） */
  private updateMark(): void {
    if (!this.mark) {
      this.mark = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), blotMaterial({ color: 0x262c48, opacity: 0, soft: 0.7, edge: 0.5 }));
      this.mark.renderOrder = 3; this.stage.scene.add(this.mark);
    }
    const u = (this.mark.material as THREE.ShaderMaterial).uniforms.uOpacity, on = !!this.real;
    u.value += ((on ? (this.has('chie') ? 1 : 0.85) : 0) - u.value) * 0.25;   // 徳「智慧」（二周目以降）：真の影が濃く見える
    this.mark.visible = u.value > 0.01;
    if (this.real && this.mark.visible) {
      // 月（左奥の高み）の反対へ伸びる影
      const p = this.real.h.pos; this.mark.position.set(p.x + 1.0, p.y + 0.04, p.z + 1.4); this.mark.scale.set(1.9, 1, 3.4); this.mark.rotation.y = 0.45;
    }
  }

  protected override startAttack(d: Deity, rebuke = false, force?: Deity['move']): void {
    super.startAttack(d, rebuke, force);
    if (this.lock || rebuke || force || d.big || this.phase < 2) return;
    const o = d === this.M ? this.F : this.M;
    if (!o.active || ['windup', 'strike', 'wave', 'open', 'acknowledge'].includes(o.st) || (this.phase === 3 && d.pat % 2 !== 0)) return;
    // 幻：文殊は剣を振りおろし（受）、普賢は払う（躱）。真はどちらか一方
    this.lock = true;
    this.startAttack(this.M, false, 'smash'); this.startAttack(this.F, false, 'sweep');
    this.lock = false;
    const w = Math.max(this.M.wind, this.F.wind) * (this.phase === 3 ? 1.1 : 1.3);
    for (const x of [this.M, this.F]) { x.wind = x.impactIn = w; x.feint = 0; x.combo = 1; }
    this.real = Math.random() < 0.5 ? this.M : this.F; this.fake = this.real === this.M ? this.F : this.M;
    this.fake.h.shadow.visible = false; this.wisdomLog.illusions++;
    if (this.wisdomLog.illusions === 1 && !this.bot) this.setHint('一方は幻 ― 影のある方に合わせる', 8);
  }

  /** 幻の一手は届かない。真の一手が受け・見切りで越えられたかで、見極めを数える */
  protected override resolveStrike(d: Deity, dist: number): void {
    if (d === this.fake) return;
    if (d !== this.real) { super.resolveStrike(d, dist); return; }
    const ev = this.stats.evade;
    super.resolveStrike(d, dist);
    if (this.stats.evade > ev) this.seen(true);
    else if (d.move === 'sweep' && this.ps === 'hurt') this.seen(false);
    else if (d.move === 'smash' && this.ps === 'dodge') this.seen(false, '真は文殊の剣だった ―「受」で止める');
  }
  protected override parried(d: Deity, perfect: boolean): void {
    super.parried(d, perfect);
    if (d === this.real) this.seen(true);
  }
  protected override struckBy(d: Deity): void {
    super.struckBy(d);
    if (d === this.real) this.seen(false);
  }
  private seen(ok: boolean, why = ''): void {
    if (!this.real) return;
    const k = this.kindOf(this.real);
    if (ok) { this.discern++; this.wisdomLog.seen++; this.inka = Math.min(1, this.inka + 0.08); this.mind = Math.min(1, this.mind + 0.1); this.judge('見極めた', `影のある${NAME[k]}が真 ― 幻は消えた`, 'great'); }
    else { this.wisdomLog.missed++; this.judge('幻に惑う', why || `影のあったのは${NAME[k]} ― 影を観る`, 'bad'); }
    this.endIllusion();
  }

  /** この章の奥義の型 */
  protected override ougiStyle(n: number): ReturnType<Prologue['ougiStyle']> {
    void n;
    return { rounds: 1, wind: 1.9, speedUp: 0, stagger: 0, feintIdx: 1, allBig: true, text: ['真と幻が同時に溜める ― 先に朱になる方を受け、止まった輪はまだ待つ'] };
  }

  protected override attackPattern(d: Deity): [Deity['move'], number, number][] {
    const m = this.kindOf(d) === 'monju';
    if (this.phase === 3) return m ? [['smash', 2, 0], ['palm', 1, 0], ['smash', 1, 0], ['sweep', 1, 0]] : [['stomp', 1, 0], ['palm', 2, 0], ['sweep', 1, 0], ['palm', 1, 0]];
    if (this.phase === 2) return m ? [['smash', 1, 0], ['palm', 1, 0], ['smash', 2, 0]] : [['palm', 1, 0], ['stomp', 1, 0], ['palm', 1, 0]];
    return m ? [['smash', 1, 0], ['palm', 1, 0], ['smash', 2, 0], ['sweep', 1, 0]] : [['stomp', 1, 0], ['palm', 1, 0], ['palm', 2, 0], ['stomp', 1, 0]];
  }
  /** 骨組みは仁王と同じ。胴は仁王の技、右腕は持物の技（文殊は剣、普賢は手のひら）、左腕は構えのまま */
  protected override deityPoses(d: Deity): ReturnType<Prologue['deityPoses']> {
    const k = this.kindOf(d), stand = BODHI_STAND(k, this.time + (k === 'fugen' ? 1.7 : 0));
    const body = (w: number, s: number): Pose => d.move === 'smash' ? N_SMASH(w, s) : d.move === 'palm' ? N_PALM(w, s) : d.move === 'sweep' ? N_SWEEP(w, s) : N_STOMP(w, s);
    const attack = (w: number, s: number): Pose => ({ ...body(w, s), armL: stand.armL, foreL: stand.foreL, handL: stand.handL, armR: stand.armR, foreR: stand.foreR, handR: stand.handR, ...BODHI_ARM(k, d.move, w, s, stand) });
    return { stand, calm: { ...N_CALM, armL: stand.armL, foreL: stand.foreL }, receive: { ...N_RECEIVE_U, armL: stand.armL, foreL: stand.foreL }, attack };
  }

  override cue(): ReturnType<Prologue['cue']> {
    if (!this.tut && this.mode === 'trial' && !this.busy && this.real && (this.real.st === 'windup' || this.real.st === 'strike') && !this.real.struck) {
      const r = this.real, sword = r.move === 'smash';
      if (r.impactIn > 0.32) return { text: '見極め', sub: '二尊が同時に構えた ― 月の影を落とすのは、どちら', action: null, urgent: false };
      return sword ? { text: '受ける！', sub: '影は文殊 ― 剣を「受」', action: 'guard', urgent: r.impactIn <= 0.18 } : { text: '躱す！', sub: '影は普賢 ― 払いを「躱」', action: 'dodge', urgent: true };
    }
    return super.cue();
  }

  /** 幻のあいだは輪で答えを見せない（影を観て選ぶ） */
  override telegraph(): ReturnType<Prologue['telegraph']> { return this.fake ? null : super.telegraph(); }

  override takeJudges(): ReturnType<Prologue['takeJudges']> { const j = super.takeJudges(); return this.mode === 'cutscene' || this.mode === 'done' ? [] : j; }

  override hud(): HudState {
    const h = super.hud();
    if (this.mode !== 'trial' || this.phase < 2) return h;
    return { ...h, precept: { k: '智', text: '見極め　影のある方が真', beads: Math.min(this.discern, GOAL), max: GOAL } };
  }

  /** 自動操作：影のある方の技に合わせる */
  protected override botInput(inp: InputState): InputState {
    const o = super.botInput(inp);
    if (this.mode !== 'trial' || this.busy || !this.real) return o;
    const r = this.real;
    if (!(r.st === 'windup' || r.st === 'strike') || r.struck) return o;
    for (const k of Object.keys(o.pressed) as (keyof typeof o.pressed)[]) o.pressed[k] = false;
    o.held.guard = false;
    if (r.move === 'smash' && r.impactIn <= 0.1 && this.ps !== 'guard') o.pressed.guard = true;
    if (r.move === 'smash' && r.impactIn <= 0.1) o.held.guard = true;
    if (r.move === 'sweep' && r.impactIn <= 0.2 && r.impactIn > 0.06 && this.ps !== 'dodge') o.pressed.dodge = true;
    return o;
  }

  override async load(progress: (p: number, label: string) => void): Promise<void> {
    progress(0.1, '紙を湿らせています');
    const sc = await buildMonju();
    const far = new THREE.Vector3(0, 0, 999);
    this.scene = { group: sc.group, update: (dt, t) => sc.update(dt, t), jizoPos: far, nioHome: [sc.homes[0].clone(), sc.homes[1].clone()], setPhaseLook: () => {}, dispose: () => {} } satisfies PrologueScene;
    progress(0.35, '人の形を起こしています');
    this.monk = await createMonk();
    progress(0.55, '文殊と普賢を彫っています');
    const bs = await Promise.all((['monju', 'fugen'] as const).map(k => createBodhi(k)));
    const root = this.stage.scene; root.add(this.scene.group, this.flash);
    this.monk.groundY = monjuGroundY; root.add(this.monk.root, this.monk.shadow);
    this.monk.onStep = () => this.audio.sfx('step', { pos: [this.monk.pos.x, this.monk.pos.y + 1, this.monk.pos.z], surface: 'earth', ...this.monk.stepSound(), gain: 0.5 * this.monk.stepSound().gain });
    const ds = bs.map((h, i) => {
      const at = sc.homes[i].clone(); h.groundY = monjuGroundY;
      const ringMat = blotMaterial({ color: 0x3f4a66, opacity: 0, soft: 0.25, edge: 0.9 });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), ringMat); ring.renderOrder = 3; ring.visible = false;
      root.add(h.root, h.shadow, ring);
      const d: Deity = { h: h as unknown as Deity['h'], st: 'rest', t: 0, active: false, home: at, homeYaw: 0, move: 'smash', impactIn: 0, struck: false, ring, ringMat, lastCycle: -1, big: false, bigOpen: false, chargeT: 0, pincer: false, wind: 1, cool: 2, combo: 1, feint: 0, grace: 0, waveR: 0, waveHit: false, pat: 0, spam: 0, push: 0 };
      h.place(at.x, at.z, 0); h.aimProps(BODHI_STAND(h.kind, 0)); h.rate = 5;
      return d;
    });
    this.nio = [ds[0], ds[1]];
    (this as unknown as { burst: unknown }).burst = [0x4d5878, 0xd9c27a, 0xe9e4d6].map(col => {
      const n = 36, mat = blotMaterial({ color: col, opacity: 0.9, soft: 0.45, edge: 0.6, billboard: true });
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mat, n);
      const seed = new Float32Array(n * 4); for (let i = 0; i < n; i++) seed.set([Math.random(), Math.random(), Math.random(), 0], i * 4);
      mesh.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
      mesh.frustumCulled = false; mesh.renderOrder = 21; root.add(mesh);
      return { mesh, mat, p: new Float32Array(n * 8), seed, n };
    });
    this.monk.place(0, 10, Math.PI); this.monk.target = MONK_IDLE;
    (globalThis as unknown as { __ch5: unknown }).__ch5 = this;
    progress(1, '筆を執ります');
  }

  override start(): void {
    this.mode = 'explore'; this.phase = 0; this.mind = 1; this.body = 1; this.inka = 0; this.ps = 'free'; this.camInit = false; this.started = false; this.virtue = false;
    this.discern = 0; this.endIllusion(); this.tutSweep = this.tutDodgeSw = true; this.tutIllusion = false;   // 払いの言葉は幻の手引きで出す
    this.monk.place(0, 10.5, Math.PI); this.camYaw = 0; this.camPitch = 0.16; this.checkpointDone = true;
    this.audio.playChapter('monju'); this.audio.setPhase(0);
    this.setHint('月夜の庭。二人の師が待つ');
  }

  protected override updateExplore(): void {
    const m = this.monk.pos;
    if (!this.started && !this.busy && Math.hypot(m.x, m.z + 6) < 10) { this.started = true; void this.introCutscene(); }
  }

  protected override async introCutscene(): Promise<void> {
    this.busy = true; this.mode = 'cutscene'; this.setHint('');
    this.audio.sfx('bell');
    void this.cineTo([4, 1.4, 4], [1.5, 2.2, 1], [-14, 18, -60], [0, 3.8, -6], 9);
    await this.hooks.onZukan('monju');
    await this.ui.subtitle('月の庭に、二人の師。<br>剣と経巻を持つ師と、蓮華を持つ師。', '', 4600);
    await this.ui.subtitle('智慧とは、多くを知ることではない。<br>真と幻を、見分けることだ。', NAME.monju, 5000);
    await this.ui.subtitle('見分けたら、行え。<br>知って行わぬは、知らぬに同じ。', NAME.fugen, 4800);
    this.cine = null;
    await this.beginPhase(1);
    this.busy = false;
  }

  protected override async beginPhase(n: number): Promise<void> {
    this.phase = n; this.mode = 'trial'; this.inka = 0; this.endIllusion(); this.discern0 = this.discern;
    this.audio.setPhase(n);
    for (const d of this.nio) { d.active = true; d.st = 'approach'; d.t = 0; d.pat = 0; d.spam = 0; d.cool = d === this.M ? 1.4 : 2.6; }
    this.phaseName = ['', '第一段　二尊 ― 智と行', '第二段　幻 ― 月の影を観る', '第三段　問答 ― 見極めて、行う'][n];
    this.setHint(n === 1 ? '文殊の剣は「受」、普賢の地を踏む波と払いは「躱」。二人は交互に来る' : n === 2 ? '二尊が同時に構えたら、影のある方が真。その技に合わせる' : '幻も大技も交じる。影を観て、迷わず動く', 9);
  }

  protected override async phaseCleared(): Promise<void> {
    if (this.phase === 2 && this.discern - this.discern0 < 2) { this.inka = 0.85; return; }   // 第二段は、幻を二度見極めるまで終わらない
    this.busy = true; this.tut = null; this.endIllusion();
    for (const d of this.nio) { if (d.st === 'windup' || d.st === 'strike' || d.st === 'wave' || d.st === 'open') d.st = 'recover'; d.t = 0; d.grace = 0; d.active = false; d.st = 'acknowledge'; }
    this.audio.sfx('bell');
    if (this.phase === 1) { await this.ui.subtitle('剣を受け、波を跳んだ。<br>智と行の両方に、おまえの体は応えた。', NAME.fugen, 4800); for (const d of this.nio) d.st = 'calm'; await this.beginPhase(2); }
    else if (this.phase === 2) { await this.ui.subtitle('目に映るものが、すべて真とは限らぬ。<br>おまえは、影を観た。', NAME.monju, 4800); for (const d of this.nio) d.st = 'calm'; await this.beginPhase(3); }
    else { await this.inkaScene(); return; }
    this.busy = false;
  }

  protected override async inkaScene(): Promise<void> {
    this.mode = 'cutscene'; this.ps = 'free'; this.phaseName = ''; this.endIllusion(); this.judgeQ.length = 0;
    this.audio.setPhase(0);
    for (const d of this.nio) { d.active = false; d.st = 'acknowledge'; d.t = 0; }
    this.mind = 1; this.virtue = true;
    const mk = this.monk.pos.clone(), c = this.M.h.pos.clone().lerp(this.F.h.pos, 0.5);
    const toM = new THREE.Vector3(mk.x - c.x, 0, mk.z - c.z).normalize(), side = new THREE.Vector3(-toM.z, 0, toM.x);
    const P = (v: THREE.Vector3): [number, number, number] => [v.x, v.y, v.z];
    void this.cineTo(P(mk.clone().addScaledVector(toM, 2.4).addScaledVector(side, 1.3).setY(1.3)), P(mk.clone().addScaledVector(toM, 1.8).addScaledVector(side, 0.6).setY(1.2)), P(c.clone().setY(3.4)), P(c.clone().setY(3.7)), 4.6);
    await this.wait(1.4);
    this.monk.yaw = Math.atan2(c.x - mk.x, c.z - mk.z); this.ps = 'pray';
    await this.wait(1.8);
    await this.ui.subtitle('月は、真の姿にだけ影を落とす。<br>おまえは、それを観た。', NAME.monju, 4800);
    await this.ui.subtitle('観て、迷わずに動いた。<br>それが行だ。', NAME.fugen, 4200);
    void this.cineTo(P(c.clone().addScaledVector(toM, 6).setY(2.6)), P(c.clone().addScaledVector(toM, 18).addScaledVector(side, -5).setY(10)), P(c.clone().setY(2.4)), P(new THREE.Vector3(-8, 14, -40)), 10);
    this.audio.sfx('inka');
    await this.hooks.onInka();
    await this.ui.subtitle('見えたものを信じて、一歩を出す。<br>知ることと行うことは、一つだった。', '蓮', 4800);
    await this.ui.subtitle('山を下りて、道は続く。<br>次に待つのは、遠い未来に現れるという師 ― <ruby>弥勒<rt>みろく</rt></ruby>。', '', 5200);
    this.cine = null; this.mode = 'done'; this.busy = false;
    this.hooks.onDone();
  }
}
