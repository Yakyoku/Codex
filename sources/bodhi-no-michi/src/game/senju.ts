// 第4章「千手観音 ― 布施」。序章の受け・返し・輪・判定・手引きを受け継ぎ、蓮池の堂で千の手を持つ師と向き合う。
// 見事に受ける・見切ると蓮の花びらを授かり、「息」で池の灯籠へ渡すと火がともる（docs/ch4-design.md）。
import * as THREE from 'three';
import { blotMaterial } from '../engine/watercolor';
import { Prologue } from './prologue';
import { buildSenju, senjuGroundY } from '../scenes/senju';
import { createMonk, createNio, createSenju, SENJU_STAND, MONK_IDLE } from './actors';
import type { Pose } from '../engine/humanoid';
import type { PrologueScene } from '../scenes/prologue';
import type { InputState, HudState } from './contracts';

type Deity = Prologue['nio'][number];
const HOLD = 3;

export class SenjuChapter extends Prologue {
  private started = false;
  private sc!: Awaited<ReturnType<typeof buildSenju>>;
  /** 施しの花びら：手もと（0..3）と、渡して火をともした灯籠の数 */
  petals = 0; given = 0; petalLog = { got: 0, wilted: 0, given: 0, gifts: 0, scattered: 0, side: 0 };
  private seen = { perfect: 0, evade: 0 };
  /** 脇の手：第一段・第三段で、千手観音が蓮の脇へ回り込んで打つ（-1 左 / 1 右 / 0 正面） */
  side = 0; private sideFrom = new THREE.Vector3(); private sideTo = new THREE.Vector3();
  /** 差しのべる手：打ち込みではなく花を差し出す */
  gift = false; private breathT = -9;
  private glow: THREE.Mesh | null = null;

  private get d(): Deity { return this.nio[0]; }

  /** 花びらを授かる。三枚を抱えていると、新しい花びらは萎れて散る */
  private receivePetal(n = 1): void {
    for (let i = 0; i < n; i++) {
      if (this.petals >= HOLD) {
        this.petalLog.wilted++;
        this.judge('萎れた', '抱えたままでは実らない ―「息」で灯籠へ渡す', 'bad');
        if (this.petalLog.wilted === 1 && !this.bot) this.setHint('花びらは三枚まで ― 間に「息」で渡す', 6);
        continue;
      }
      this.petals++; this.petalLog.got++;
      this.audio.sfx('rin', { gain: 0.3, pitch: 1.4 + this.petals * 0.1 });
    }
  }
  /** 手もとの花びらを、池の灯籠へ渡す */
  private offer(): void {
    if (this.petals <= 0 || this.mode !== 'trial') return;
    const n = this.petals; this.petals = 0;
    for (let i = 0; i < n; i++) { if (this.given < this.sc.lanterns.length) this.sc.light(this.given, true); this.given++; }
    this.petalLog.given += n;
    this.inka = Math.min(1, this.inka + 0.05 * n); this.mind = Math.min(1, this.mind + 0.08 * n);
    this.audio.sfx('bell', { gain: 0.5, pitch: 1.2 });
    const lit = Math.min(this.given, this.sc.lanterns.length);
    this.judge('施し', `花びら ${n} 枚を灯籠へ ― ともった灯 ${lit}`, 'great');
    const m = this.monk.pos; this.splash(2, new THREE.Vector3(m.x, m.y + 1.6, m.z), 8 + n * 4, 3);
  }

  override update(rdt: number, inp: InputState): void {
    if (inp.pressed.breathe || inp.held.breathe) this.breathT = this.time;
    if (this.mode === 'trial' && !this.busy && !this.tut && inp.pressed.breathe && !this.bot) this.offer();
    super.update(rdt, inp);
    const d = this.d;
    if (this.mode === 'trial' && !this.busy && !this.tut) {
      const s = this.stats;
      if (s.perfect > this.seen.perfect) this.receivePetal(s.perfect - this.seen.perfect);
      if (s.evade > this.seen.evade) this.receivePetal(s.evade - this.seen.evade);
      // 脇の手：構えの前半で、蓮の脇へすべるように回り込む
      if (this.side && d.st === 'windup') {
        const k = Math.min(1, (1 - d.impactIn / Math.max(0.01, d.wind)) * 2.2);
        d.h.pos.lerpVectors(this.sideFrom, this.sideTo, k * k * (3 - 2 * k));
      }
    }
    this.seen.perfect = this.stats.perfect; this.seen.evade = this.stats.evade;
    if (d.st !== 'windup' && d.st !== 'strike') { this.side = 0; if (d.st !== 'recover') this.gift = false; }
    this.updateGlow();
  }

  protected override startAttack(d: Deity, rebuke = false, force?: Deity['move']): void {
    super.startAttack(d, rebuke, force);
    this.side = 0; this.gift = false;
    if (rebuke || force || d.big) return;
    const n = d.pat;
    // 差しのべる手（第二段は三手に一度、第三段は五手に一度）
    if ((this.phase === 2 && n % 3 === 2) || (this.phase === 3 && n % 5 === 3)) {
      this.gift = true; d.move = 'palm'; d.combo = 1; d.feint = 0; d.wind *= 1.25; d.impactIn = d.wind; this.petalLog.gifts++;
      if (this.petalLog.gifts === 1 && !this.bot) this.setHint('金の手は花 ― 打たずに「息」で受け取る', 7);
      return;
    }
    // 脇の手（第一段は二手に一度、第三段は三手に一度）
    if ((this.phase === 1 && n % 2 === 0 && n > 1) || (this.phase === 3 && n % 3 === 1)) {
      this.side = Math.random() < 0.5 ? -1 : 1; this.petalLog.side++;
      const m = this.monk.pos, h = d.h.pos, ang = Math.atan2(h.x - m.x, h.z - m.z) + this.side * 1.25, r = 4.3;
      this.sideFrom.copy(h); this.sideTo.set(m.x + Math.sin(ang) * r, h.y, m.z + Math.cos(ang) * r);
      d.wind *= 1.15; d.impactIn = d.wind;
      if (this.petalLog.side === 1 && !this.bot) this.setHint('脇からも来る ― 輪の方へ向いて「受」', 6);
    }
  }

  /** 差しのべる手が届いた：息で受け取れば花びら二枚。受けや見切りでは受け取れない（崩されはしない） */
  protected override resolveStrike(d: Deity, dist: number): void {
    if (!this.gift) { super.resolveStrike(d, dist); return; }
    this.gift = false;
    if (this.time - this.breathT < 0.35 || this.ps === 'breathe') {
      this.judge('受け取った', '差しのべられた花を、合掌で受け取った', 'great');
      this.audio.sfx('perfectGuard', { gain: 0.6, pitch: 1.3, pos: this.p3(this.monk.pos) });
      this.inka = Math.min(1, this.inka + 0.08); this.receivePetal(2);
    } else this.judge('見送った', '金の手は花を差し出していた ―「息」で受け取れる', 'good');
    d.st = 'recover'; d.t = 0; d.cool = 1.2;
  }

  /** 与えた分だけ、返しが深く届く。差しのべる手を打つと、花は散る */
  protected override tryHit(heavy: boolean): void {
    const d = this.nearestActive();
    if (d && this.gift && (d.st === 'windup' || d.st === 'strike') && d.h.pos.distanceTo(this.monk.pos) < 5.2) {
      this.gift = false; this.petalLog.scattered++;
      d.st = 'recover'; d.t = 0; d.cool = 1.2;
      this.judge('花が散った', '差しのべられた手を打った ― 金の手には「息」', 'bad');
      this.audio.sfx('guard', { gain: 0.6, pitch: 0.6 });
      this.inka = Math.max(0, this.inka - 0.05);
      return;
    }
    const before = this.inka;
    super.tryHit(heavy);
    if (d && this.mode === 'trial' && this.inka > before + 0.1) this.inka = Math.min(1, this.inka + 0.012 * Math.min(this.given, 12));
  }

  /** 金の光：差しのべる手のまわりに、朝日の金のにじみ */
  private updateGlow(): void {
    if (!this.glow) {
      this.glow = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blotMaterial({ color: 0xf2c25a, opacity: 0, soft: 0.7, edge: 0.4, billboard: true, white: 0.2 }));
      this.glow.renderOrder = 9; this.glow.frustumCulled = false; this.stage.scene.add(this.glow);
    }
    const d = this.d, on = this.gift && (d.st === 'windup' || d.st === 'strike');
    const u = (this.glow.material as THREE.ShaderMaterial).uniforms.uOpacity;
    u.value += ((on ? 0.95 : 0) - u.value) * 0.2;
    this.glow.visible = u.value > 0.01;
    if (this.glow.visible) {
      // 胸の前から、蓮の方へ半歩差し出された金の光（花）
      d.h.boneWorld('chest', this.glow.position);
      const m = this.monk.pos, dx = m.x - d.h.pos.x, dz = m.z - d.h.pos.z, l = Math.hypot(dx, dz) || 1;
      const k = 1.1 + (1 - Math.max(0, d.impactIn) / Math.max(0.01, d.wind)) * 0.9;
      this.glow.position.x += (dx / l) * k; this.glow.position.z += (dz / l) * k; this.glow.position.y += 0.2;
      this.glow.scale.setScalar(1.15 + Math.sin(this.time * 6) * 0.1);
    }
  }

  /** この章の奥義の型 */
  protected override ougiStyle(n: number): ReturnType<Prologue['ougiStyle']> {
    void n;
    return { rounds: 2, wind: 1.7, speedUp: 0.3, stagger: 0.45, feintIdx: -1, allBig: true, text: ['千の手が溜める ― 朱の瞬間に「受」', '脇手がもう一度、間を詰めて ― 受けきれば大きな隙'] };
  }

  protected override attackPattern(): [Deity['move'], number, number][] {
    if (this.phase === 2) return [['smash', 1, 0], ['palm', 2, 0], ['smash', 1, 0], ['sweep', 1, 0], ['palm', 1, 0], ['smash', 2, 0]];
    if (this.phase === 3) return [['smash', 2, 0], ['palm', 2, 0], ['sweep', 1, 0], ['smash', 3, 0], ['palm', 1, 0], ['smash', 2, 0], ['sweep', 1, 0]];
    return [['smash', 1, 0], ['palm', 1, 0], ['smash', 2, 0], ['palm', 1, 0], ['smash', 1, 0], ['palm', 2, 0]];
  }

  /** 千手観音の姿勢：脇手と千手は胸に固定なので、胸と背のゆるやかな傾きで千の手ごと打つ。差しのべる手は合掌を解いて右手を前へ */
  protected override deityPoses(d: Deity): ReturnType<Prologue['deityPoses']> {
    const st = SENJU_STAND(this.time);
    const calm: Pose = { ...st, head: [0.22, 0, 0], chest: [0.06, 0, 0] };
    const receive: Pose = { spine: [-0.1, 0, 0], chest: [-0.16, 0.2, 0], head: [0.1, -0.15, 0] };
    const attack = (w: number, s: number): Pose => {
      if (this.gift) return { ...st, spine: [0.08 * w, 0, 0], chest: [0.16 * w, 0, 0], head: [0.24 * w, 0, 0] };   // 身を少し傾け、花を差し出す（光は胸の前に）
      if (d.move === 'palm') return { hips: [0, -0.3 * w + 0.4 * s, 0], spine: [0.08 * s, -0.25 * w + 0.3 * s, 0], chest: [-0.1 * w + 0.28 * s, -0.4 * w + 0.5 * s, 0], head: [0.1, 0.35 * w - 0.35 * s, 0] };
      if (d.move === 'sweep') return { hips: [0, -0.45 * w + 0.7 * s, 0], spine: [0.05, -0.4 * w + 0.55 * s, 0], chest: [0.05, -0.7 * w + 1.0 * s, 0], head: [0.15, 0.55 * w - 0.55 * s, 0] };
      return { spine: [-0.16 * w + 0.3 * s, 0, 0], chest: [-0.28 * w + 0.55 * s, 0.1 * w - 0.1 * s, 0], head: [-0.15 * w + 0.3 * s, 0, 0] };
    };
    return { stand: st, calm, receive, attack };
  }

  /** 差しのべる手には受けの輪を出さない（打ち込みではないので） */
  override telegraph(): ReturnType<Prologue['telegraph']> { return this.gift ? null : super.telegraph(); }

  override cue(): ReturnType<Prologue['cue']> {
    const d = this.d;
    if (!this.tut && this.mode === 'trial' && !this.busy && (d.st === 'windup' || d.st === 'strike') && !d.struck) {
      if (this.gift) return { text: '差しのべる手', sub: '金の手は花を差し出している ― 打たずに「息」で受け取る', action: 'breathe', urgent: d.impactIn <= 0.35 };
      if (this.side && d.impactIn > 0.3) return { text: this.side < 0 ? '左の手' : '右の手', sub: '脇から来る ― 向き直って「受」の用意', action: 'guard', urgent: false };
    }
    if (!this.tut && this.mode === 'trial' && !this.busy && this.petals >= 2 && !(d.st === 'windup' || d.st === 'strike'))
      return { text: '施す', sub: `花びら ${this.petals} 枚 ― 間のある今、「息」で灯籠へ渡す`, action: 'breathe', urgent: this.petals >= HOLD };
    return super.cue();
  }

  override takeJudges(): ReturnType<Prologue['takeJudges']> { const j = super.takeJudges(); return this.mode === 'cutscene' || this.mode === 'done' ? [] : j; }

  override hud(): HudState {
    const h = super.hud();
    if (this.mode !== 'trial' || !this.phase) return h;
    return { ...h, petals: { held: this.petals, max: HOLD, lit: Math.min(this.given, this.sc.lanterns.length), total: this.sc.lanterns.length } };
  }

  /** 自動操作：布施の手本（金の手は息で受け取り、花びらは間のあるときに渡す） */
  protected override botInput(inp: InputState): InputState {
    const o = super.botInput(inp);
    if (this.mode !== 'trial' || this.busy) return o;
    const d = this.d, atk = d.st === 'windup' || d.st === 'strike';
    if (this.gift && atk) {
      for (const k of Object.keys(o.pressed) as (keyof typeof o.pressed)[]) o.pressed[k] = false;
      o.held.guard = false; o.held.breathe = d.impactIn < 0.45; return o;
    }
    if (this.petals >= 2 && !atk && d.st !== 'open') { this.offer(); }
    return o;
  }

  override async load(progress: (p: number, label: string) => void): Promise<void> {
    progress(0.1, '紙を湿らせています');
    this.sc = await buildSenju();
    const far = new THREE.Vector3(0, 0, 999), home = this.sc.deityHome.clone();
    this.scene = { group: this.sc.group, update: (dt, t) => this.sc.update(dt, t), jizoPos: far, nioHome: [home, far.clone()], setPhaseLook: () => {}, dispose: () => {} } satisfies PrologueScene;
    progress(0.4, '人の形を起こしています');
    this.monk = await createMonk();
    progress(0.6, '千手観音を彫っています');
    const sj = await createSenju();
    const spare = await createNio('un');   // 序章の仕組みは二尊が前提。二人目は舞台に出さない控え
    const root = this.stage.scene; root.add(this.scene.group, this.flash);
    this.monk.groundY = senjuGroundY; root.add(this.monk.root, this.monk.shadow);
    this.monk.onStep = () => this.audio.sfx('step', { pos: [this.monk.pos.x, this.monk.pos.y + 1, this.monk.pos.z], surface: 'stone', ...this.monk.stepSound(), gain: 0.6 * this.monk.stepSound().gain });
    const mk = (h: Deity['h'], at: THREE.Vector3, show: boolean): Deity => {
      h.groundY = senjuGroundY;
      const ringMat = blotMaterial({ color: 0x3f4a66, opacity: 0, soft: 0.25, edge: 0.9 });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48).rotateX(-Math.PI / 2), ringMat); ring.renderOrder = 3; ring.visible = false;
      if (show) root.add(h.root, h.shadow, ring);
      const d: Deity = { h, st: 'rest', t: 0, active: false, home: at, homeYaw: 0, move: 'smash', impactIn: 0, struck: false, ring, ringMat, lastCycle: -1, big: false, bigOpen: false, chargeT: 0, pincer: false, wind: 1, cool: 2, combo: 1, feint: 0, grace: 0, waveR: 0, waveHit: false, pat: 0, spam: 0, push: 0 };
      h.place(at.x, at.z, 0); h.target = SENJU_STAND(0); h.rate = 5;
      return d;
    };
    const s = sj as Deity['h']; s.kind = 'a';
    this.nio = [mk(s, home, true), mk(spare, far.clone(), false)];
    (this as unknown as { burst: unknown }).burst = [0x5d7f86, 0xe8b8b4, 0xe6b75a].map(col => {
      const n = 36, mat = blotMaterial({ color: col, opacity: 0.9, soft: 0.45, edge: 0.6, billboard: true });
      const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2), mat, n);
      const seed = new Float32Array(n * 4); for (let i = 0; i < n; i++) seed.set([Math.random(), Math.random(), Math.random(), 0], i * 4);
      mesh.geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
      mesh.frustumCulled = false; mesh.renderOrder = 21; root.add(mesh);
      return { mesh, mat, p: new Float32Array(n * 8), seed, n };
    });
    this.monk.place(0, 10, Math.PI); this.monk.target = MONK_IDLE;
    (globalThis as unknown as { __ch4: unknown }).__ch4 = this;
    progress(1, '筆を執ります');
  }

  override start(): void {
    this.mode = 'explore'; this.phase = 0; this.mind = 1; this.body = 1; this.inka = 0; this.ps = 'free'; this.camInit = false; this.started = false; this.virtue = false;
    this.petals = 0; this.given = 0; for (let i = 0; i < this.sc.lanterns.length; i++) this.sc.light(i, false);
    this.monk.place(0, 10.5, Math.PI); this.camYaw = 0; this.camPitch = 0.16; this.checkpointDone = true;
    this.audio.playChapter('senju'); this.audio.setPhase(0);
    this.setHint('朝霧の蓮池。千の手の師が待つ');
  }

  protected override updateExplore(): void {
    const m = this.monk.pos, h = this.d.h.pos;
    if (!this.started && !this.busy && Math.hypot(m.x - h.x, m.z - h.z) < 10) { this.started = true; void this.introCutscene(); }
  }

  protected override async introCutscene(): Promise<void> {
    this.busy = true; this.mode = 'cutscene'; this.setHint('');
    this.audio.sfx('bell');
    const h = this.d.h.pos;
    // 池に漂う灯籠をなめてから、千の手を広げた師へ
    void this.cineTo([-9, 1.4, h.z + 12], [-2, 2.6, h.z + 7], [-12, 0, h.z + 10], [h.x, 4.4, h.z], 9);
    await this.hooks.onZukan('senju');
    await this.ui.subtitle('池に、火の入らない灯籠がいくつも漂っている。', '', 3600);
    await this.ui.subtitle('千の手は、千の人に差しのべるためにある。<br>おまえの手は、何を握っている。', '千手観音', 5200);
    await this.ui.subtitle('受けて得たものを、抱えこむな。<br>渡せば、灯がともる。', '千手観音', 5200);
    this.cine = null;
    await this.beginPhase(1);
    this.busy = false;
  }

  protected override async beginPhase(n: number): Promise<void> {
    this.phase = n; this.mode = 'trial'; this.inka = 0; this.side = 0; this.gift = false;
    this.audio.setPhase(n);
    const [a, b] = this.nio;
    a.active = true; b.active = false; b.st = 'rest';
    a.st = 'approach'; a.t = 0; a.cool = 1.6; a.pat = 0; a.spam = 0;
    this.phaseName = ['', '第一段　千の手 ― 脇からも来る', '第二段　差しのべる手 ― 打たずに受け取る', '第三段　慈悲の雨 ― ともした灯の数だけ'][n];
    this.setHint(n === 1 ? '見事に受けると花びらを授かる。間のあるときに「息」で灯籠へ渡す' : n === 2 ? '金に光る手は花を差し出している ― 打たずに「息」で受け取る' : '脇の手も金の手も来る。ともした灯籠が多いほど、返しが深く届く', 9);
  }

  protected override async phaseCleared(): Promise<void> {
    this.busy = true; this.tut = null; this.side = 0; this.gift = false;
    for (const d of this.nio) { if (d.st === 'windup' || d.st === 'strike' || d.st === 'wave' || d.st === 'open') d.st = 'recover'; d.t = 0; d.grace = 0; }
    this.audio.sfx('bell');
    this.d.active = false; this.d.st = 'acknowledge'; this.d.t = 0;
    if (this.phase === 1) { await this.ui.subtitle('脇から来る手にも、向き直れたな。<br>人の苦しみも、正面からばかりは来ぬ。', '千手観音', 5000); this.d.st = 'calm'; await this.beginPhase(2); }
    else if (this.phase === 2) { await this.ui.subtitle('差し出されたものを、受け取ることもまた施しだ。', '千手観音', 4400); this.d.st = 'calm'; await this.beginPhase(3); }
    else { await this.inkaScene(); return; }
    this.busy = false;
  }

  protected override async inkaScene(): Promise<void> {
    this.mode = 'cutscene'; this.ps = 'free'; this.phaseName = ''; this.side = 0; this.gift = false; this.judgeQ.length = 0;
    this.audio.setPhase(0);
    for (const d of this.nio) { d.active = false; d.st = 'acknowledge'; d.t = 0; }
    this.mind = 1; this.virtue = true;
    const h = this.d.h.pos.clone(), mk = this.monk.pos.clone();
    const toM = new THREE.Vector3(mk.x - h.x, 0, mk.z - h.z).normalize(), side = new THREE.Vector3(-toM.z, 0, toM.x);
    const P = (v: THREE.Vector3): [number, number, number] => [v.x, v.y, v.z];
    // ① 千手観音が千の手を静かに合わせ、池じゅうの灯籠に火がともっていく
    const a1 = mk.clone().addScaledVector(toM, 2.4).addScaledVector(side, 1.2).setY(1.3), a2 = mk.clone().addScaledVector(toM, 1.8).addScaledVector(side, 0.6).setY(1.2);
    void this.cineTo(P(a1), P(a2), P(h.clone().setY(4.0)), P(h.clone().setY(4.4)), 4.6);
    await this.wait(1.4);
    this.monk.yaw = Math.atan2(h.x - mk.x, h.z - mk.z); this.ps = 'pray';
    for (let i = Math.min(this.given, this.sc.lanterns.length); i < this.sc.lanterns.length; i++) { this.sc.light(i, true); this.audio.sfx('rin', { gain: 0.18, pitch: 1.2 + i * 0.05 }); await this.wait(0.18); }
    await this.ui.subtitle('与えた手は、空になるのではない。<br>次のものを受け取れる手になるのだ。', '千手観音', 5200);
    // ② 灯のともった蓮池を、高く引いて一枚の絵に
    const c1 = mk.clone().lerp(h, 0.5).addScaledVector(toM, 6).setY(3), c2 = mk.clone().lerp(h, 0.5).addScaledVector(toM, 20).addScaledVector(side, 6).setY(11);
    void this.cineTo(P(c1), P(c2), P(mk.clone().lerp(h, 0.5).setY(2.4)), P(new THREE.Vector3(0, 1, -4)), 10);
    this.audio.sfx('inka');
    await this.hooks.onInka();
    await this.ui.subtitle('受け取ったものを渡したら、<br>手が軽くなった。', '蓮', 4600);
    await this.ui.subtitle('池を渡って、道は続く。<br>次に待つのは、智慧と行いの二人の師 ― <ruby>文殊<rt>もんじゅ</rt></ruby>と<ruby>普賢<rt>ふげん</rt></ruby>。', '', 5400);
    this.cine = null; this.mode = 'done'; this.busy = false;
    this.hooks.onDone();
  }
}
